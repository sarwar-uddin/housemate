"use client";

import { Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { forget, pendingFor, remember } from "../outbox";
import type { MealEntry, MealPerson } from "../queries";

type Status = "idle" | "saving" | "saved" | "error";
const SAVE_DELAY_MS = 500;

/**
 * Today's meals for everyone. Taps change the numbers instantly; each person's
 * count is saved half a second after the last tap (one save, not one per tap),
 * and anything still waiting is saved when you leave the page.
 */
export function MealDayEditor({
  householdId,
  date,
  people,
  locked,
}: {
  householdId: string;
  date: string;
  people: MealPerson[];
  locked: boolean;
}) {
  const initial = Object.fromEntries(
    people.map((p) => [p.id, p.entry]),
  ) as Record<string, MealEntry | null>;
  const [entries, setEntries] = useState(initial);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const saved = useRef({ ...initial });
  const pending = useRef(new Map<string, MealEntry | null>());
  const timers = useRef(new Map<string, number>());

  // One request at a time per person, so an older save can't overtake a newer one.
  const chains = useRef(new Map<string, Promise<void>>());

  const send = useCallback(
    async (
      memberId: string,
      value: MealEntry | null,
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      try {
        const response = await fetch("/api/meals", {
          method: "POST",
          headers: { "content-type": "application/json" },
          // keepalive: finishes even if the page is closing
          keepalive: true,
          body: JSON.stringify(
            value === null
              ? { action: "clear", memberId, date }
              : { action: "save", householdId, memberId, date, ...value },
          ),
        });
        const result = (await response.json()) as
          | { ok: true }
          | { ok: false; error: string };
        // saved, or refused for good (e.g. a finalized month): either way, done
        if (result.ok || response.status < 500)
          forget({ householdId, memberId, date, value });
        return result;
      } catch {
        return { ok: false, error: "Not saved: check your connection." };
      }
    },
    [date, householdId],
  );

  const flush = useCallback(
    (memberId: string, leaving = false) => {
      window.clearTimeout(timers.current.get(memberId));
      if (!pending.current.has(memberId)) return;
      const value = pending.current.get(memberId) ?? null;
      pending.current.delete(memberId);

      if (leaving) {
        // The page is closing: start the request right now, inside this event.
        // Anything scheduled for later (even a promise callback) may never run.
        void send(memberId, value);
        return;
      }

      const previous = chains.current.get(memberId) ?? Promise.resolve();
      const next = previous.then(async () => {
        const result = await send(memberId, value);
        if (pending.current.has(memberId)) return; // a newer change will report for itself
        if (result.ok) {
          saved.current[memberId] = value;
          setStatus((s) => ({ ...s, [memberId]: "saved" }));
          setErrors(({ [memberId]: _, ...rest }) => rest);
        } else {
          setEntries((e) => ({
            ...e,
            [memberId]: saved.current[memberId] ?? null,
          }));
          setStatus((s) => ({ ...s, [memberId]: "error" }));
          setErrors((e) => ({ ...e, [memberId]: result.error }));
        }
      });
      chains.current.set(memberId, next);
    },
    [send],
  );

  // Anything left unsaved last time (page closed, connection dropped):
  // show it if it's for this day, and send it again.
  useEffect(() => {
    for (const item of pendingFor(householdId)) {
      if (item.date === date) {
        setEntries((e) => ({ ...e, [item.memberId]: item.value }));
        pending.current.set(item.memberId, item.value);
        setStatus((s) => ({ ...s, [item.memberId]: "saving" }));
        flush(item.memberId);
      } else {
        void (async () => {
          const response = await fetch("/api/meals", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(
              item.value === null
                ? { action: "clear", memberId: item.memberId, date: item.date }
                : {
                    action: "save",
                    householdId,
                    memberId: item.memberId,
                    date: item.date,
                    ...item.value,
                  },
            ),
          }).catch(() => null);
          if (response && response.status < 500) forget(item);
        })();
      }
    }
  }, [date, householdId, flush]);

  useEffect(() => {
    const flushAll = () => {
      for (const id of [...pending.current.keys()]) flush(id, true);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") flushAll();
    };
    window.addEventListener("pagehide", flushAll);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flushAll);
      document.removeEventListener("visibilitychange", onHide);
      flushAll();
    };
  }, [flush]);

  const change = (memberId: string, next: MealEntry | null) => {
    setEntries((e) => ({ ...e, [memberId]: next }));
    setStatus((s) => ({ ...s, [memberId]: "saving" }));
    pending.current.set(memberId, next);
    remember({ householdId, memberId, date, value: next });
    window.clearTimeout(timers.current.get(memberId));
    timers.current.set(
      memberId,
      window.setTimeout(() => flush(memberId), SAVE_DELAY_MS),
    );
  };

  const recorded = people.filter((p) => entries[p.id]);
  const meals = recorded.reduce(
    (t, p) => t + (entries[p.id]?.personal ?? 0),
    0,
  );
  const guests = recorded.reduce((t, p) => t + (entries[p.id]?.guests ?? 0), 0);
  const notRecorded = people.length - recorded.length;

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {people.map((person) => {
          const entry = entries[person.id] ?? null;
          const state = status[person.id] ?? "idle";
          const set = (field: keyof MealEntry, delta: number) => {
            const base = entry ?? { personal: 0, guests: 0 };
            change(person.id, {
              ...base,
              [field]: Math.max(0, base[field] + delta),
            });
          };
          return (
            <li
              key={person.id}
              aria-label={person.name}
              className={cn(
                "flex flex-col gap-3 rounded-xl border p-4",
                !entry && "border-dashed",
              )}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-medium">{person.name}</h2>
                <StatusText
                  state={state}
                  recorded={entry !== null}
                  error={errors[person.id]}
                />
              </div>
              <Counter
                label="Meals"
                who={person.name}
                value={entry?.personal}
                disabled={locked}
                max={20}
                onChange={(d) => set("personal", d)}
              />
              <Counter
                label="Guests"
                who={person.name}
                value={entry?.guests}
                disabled={locked}
                max={50}
                onChange={(d) => set("guests", d)}
              />
              {!locked &&
                (entry ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="self-start text-muted-foreground"
                    onClick={() => change(person.id, null)}
                  >
                    Clear (back to not recorded)
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      change(person.id, { personal: 0, guests: 0 })
                    }
                  >
                    No meals for {person.name}
                  </Button>
                ))}
            </li>
          );
        })}
      </ul>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {meals + guests} meal{meals + guests === 1 ? "" : "s"} this day
        {guests > 0 && ` (${guests} guest${guests === 1 ? "" : "s"})`}
        {notRecorded > 0 && ` · ${notRecorded} not recorded yet`}
      </p>
    </div>
  );
}

function StatusText({
  state,
  recorded,
  error,
}: {
  state: Status;
  recorded: boolean;
  error?: string;
}) {
  if (state === "error") {
    return (
      <span role="alert" className="text-sm text-destructive">
        {error ?? "Not saved"}
      </span>
    );
  }
  if (state === "saving")
    return <span className="text-sm text-muted-foreground">Saving…</span>;
  if (!recorded)
    return (
      <span className="text-sm font-medium text-amber-700 dark:text-amber-400">
        Not recorded
      </span>
    );
  if (state === "saved")
    return <span className="text-sm text-muted-foreground">Saved</span>;
  return null;
}

function Counter({
  label,
  who,
  value,
  disabled,
  max,
  onChange,
}: {
  label: string;
  who: string;
  value: number | undefined;
  disabled: boolean;
  max: number;
  onChange: (delta: number) => void;
}) {
  const noun = label === "Meals" ? "meal" : "guest";
  return (
    <fieldset className="m-0 flex min-w-0 items-center justify-between gap-3 border-0 p-0">
      <legend className="sr-only">{`${who}'s ${noun}s`}</legend>
      <span className="text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`One ${noun} fewer for ${who}`}
          disabled={disabled || !value}
          onClick={() => onChange(-1)}
          className="flex size-14 items-center justify-center rounded-full border text-foreground transition-colors active:bg-muted disabled:opacity-30"
        >
          <Minus aria-hidden className="size-6" />
        </button>
        <output
          aria-label={`${who}'s ${noun}s`}
          className={cn(
            "w-12 text-center text-3xl font-semibold tabular-nums",
            value === undefined && "text-muted-foreground",
          )}
        >
          {value ?? "–"}
        </output>
        <button
          type="button"
          aria-label={`One more ${noun} for ${who}`}
          disabled={disabled || (value ?? 0) >= max}
          onClick={() => onChange(1)}
          className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity active:opacity-80 disabled:opacity-30"
        >
          <Plus aria-hidden className="size-6" />
        </button>
      </div>
    </fieldset>
  );
}
