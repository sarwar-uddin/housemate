"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { guardCall } from "@/lib/safe-action";
import { addItem, assignItem, markBought, removeItem } from "../actions";
import type { ShoppingItem } from "../queries";

export function ShoppingList({
  items,
  residents,
  me,
}: {
  items: ShoppingItem[];
  residents: { id: string; name: string }[];
  me: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [selected, setSelected] = useState<string[]>([]);

  const run = (
    fn: () => Promise<{ ok: true } | { ok: false; error: string }>,
    after?: () => void,
  ) =>
    start(async () => {
      setError(undefined);
      const result = await guardCall(fn);
      if (!result.ok) setError(result.error);
      else {
        after?.();
        router.refresh();
      }
    });

  return (
    <div className="flex flex-col gap-5">
      <form
        className="flex flex-col gap-3 rounded-xl border p-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => addItem({ name, quantity, assignedTo }),
            () => {
              setName("");
              setQuantity("");
            },
          );
        }}
      >
        <div className="flex gap-2">
          <div className="flex flex-1 flex-col gap-2">
            <Label htmlFor="item-name">Add something to buy</Label>
            <Input
              id="item-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Eggs"
              maxLength={120}
              required
            />
          </div>
          <div className="flex w-28 flex-col gap-2">
            <Label htmlFor="item-qty">How much</Label>
            <Input
              id="item-qty"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="2 dozen"
              maxLength={40}
            />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="item-who">Who should buy it?</Label>
          <select
            id="item-who"
            className="h-11 rounded-lg border bg-background px-3 text-base"
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
          >
            <option value="">Anyone</option>
            {residents.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id === me ? `${r.name} (me)` : r.name}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? "Adding…" : "Add to the list"}
        </Button>
      </form>

      <FormMessage error={error} />

      {items.length === 0 ? (
        <p className="text-muted-foreground">Nothing to buy right now.</p>
      ) : (
        <section aria-labelledby="to-buy" className="flex flex-col gap-2">
          <h2 id="to-buy" className="font-medium">
            To buy ({items.length})
          </h2>
          <ul className="flex flex-col divide-y rounded-xl border">
            {items.map((item) => (
              <li
                key={item.id}
                aria-label={item.name}
                className="flex items-center gap-3 p-3"
              >
                <input
                  type="checkbox"
                  aria-label={`Select ${item.name}`}
                  className="size-6 accent-[var(--primary)]"
                  checked={selected.includes(item.id)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked
                        ? [...selected, item.id]
                        : selected.filter((id) => id !== item.id),
                    )
                  }
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {item.name}
                    {item.quantity && (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · {item.quantity}
                      </span>
                    )}
                  </p>
                  <select
                    aria-label={`Who should buy ${item.name}?`}
                    className="mt-1 h-9 max-w-full rounded-md border bg-background px-2 text-sm"
                    value={item.assignedTo ?? ""}
                    disabled={pending}
                    onChange={(e) =>
                      run(() => assignItem(item.id, e.target.value || null))
                    }
                  >
                    <option value="">Anyone</option>
                    {residents.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  aria-label={`Take ${item.name} off the list`}
                  className="flex size-11 items-center justify-center rounded-full text-muted-foreground"
                  disabled={pending}
                  onClick={() => run(() => removeItem(item.id))}
                >
                  <X aria-hidden className="size-5" />
                </button>
              </li>
            ))}
          </ul>

          {selected.length > 0 && (
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                size="lg"
                disabled={pending}
                onClick={() =>
                  router.push(`/expenses/new?items=${selected.join(",")}`)
                }
              >
                Bought{" "}
                {selected.length === 1 ? "it" : `these ${selected.length}`}, add
                the cost
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() =>
                  run(
                    () => markBought(selected),
                    () => setSelected([]),
                  )
                }
              >
                Bought (cost added some other way)
              </Button>
            </div>
          )}
          {selected.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Tick what you bought, then record the cost in one go.
              {items.some((i) => i.assignedTo === me) &&
                ` ${items.filter((i) => i.assignedTo === me).length} on the list are for you.`}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
