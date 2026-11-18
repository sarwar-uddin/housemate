// Unsaved meal changes, kept on this phone until the server confirms them.
// Saves set absolute numbers, so sending one twice is harmless.

export type OutboxItem = {
  householdId: string;
  memberId: string;
  date: string;
  value: { personal: number; guests: number } | null;
};

const KEY = "housemate-meal-outbox";
const keyOf = (i: Pick<OutboxItem, "householdId" | "memberId" | "date">) =>
  `${i.householdId}|${i.date}|${i.memberId}`;

function read(): Record<string, OutboxItem> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<
      string,
      OutboxItem
    >;
  } catch {
    return {};
  }
}

function write(items: Record<string, OutboxItem>) {
  try {
    if (Object.keys(items).length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // storage blocked: we still save normally, just without this safety net
  }
}

export function remember(item: OutboxItem) {
  const items = read();
  items[keyOf(item)] = item;
  write(items);
}

/** Forget an item once saved, unless it changed again in the meantime. */
export function forget(item: OutboxItem) {
  const items = read();
  const current = items[keyOf(item)];
  if (current && JSON.stringify(current.value) === JSON.stringify(item.value)) {
    delete items[keyOf(item)];
    write(items);
  }
}

export function pendingFor(householdId: string): OutboxItem[] {
  return Object.values(read()).filter((i) => i.householdId === householdId);
}
