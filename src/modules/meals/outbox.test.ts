import { beforeEach, describe, expect, it } from "vitest";
import { forget, pendingFor, remember } from "./outbox";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
} as Storage;

const item = (personal: number) => ({
  householdId: "h",
  memberId: "m",
  date: "2026-11-18",
  value: { personal, guests: 0 },
});

describe("meal outbox", () => {
  beforeEach(() => store.clear());

  it("keeps the latest unsaved value per person and day", () => {
    remember(item(1));
    remember(item(2));
    expect(pendingFor("h")).toEqual([item(2)]);
    expect(pendingFor("other")).toEqual([]);
  });

  it("forgets it once saved", () => {
    remember(item(2));
    forget(item(2));
    expect(pendingFor("h")).toEqual([]);
  });

  it("doesn't forget a newer change when an older save finishes", () => {
    remember(item(3));
    forget(item(2)); // the save for "2" came back after the user tapped to 3
    expect(pendingFor("h")).toEqual([item(3)]);
  });

  it("works (without the safety net) when storage is blocked", () => {
    const original = globalThis.localStorage;
    globalThis.localStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {},
    } as unknown as Storage;
    expect(() => remember(item(1))).not.toThrow();
    expect(pendingFor("h")).toEqual([]);
    globalThis.localStorage = original;
  });
});
