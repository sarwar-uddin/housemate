import { describe, expect, it } from "vitest";
import { type Deps, dispatchQueued, type SendOutcome } from "./dispatch";

function fakes(outcomes: Record<string, SendOutcome>) {
  const marks: Record<string, string> = {};
  const subMarks: Record<string, string[]> = {};
  const sent: string[] = [];
  const deps: Deps = {
    queued: async () => [
      {
        id: "n1",
        userId: "u1",
        title: "A deposit to confirm",
        body: "৳500",
        href: "/money/payments",
      },
      {
        id: "n2",
        userId: "u2",
        title: "Meals not recorded",
        body: "",
        href: "/meals",
      },
    ],
    subscriptionsFor: async (userId) =>
      userId === "u1"
        ? [
            { id: "phone", endpoint: "e1", p256dh: "k", auth: "a" },
            { id: "old-phone", endpoint: "e2", p256dh: "k", auth: "a" },
          ]
        : [],
    send: async (sub, payload) => {
      sent.push(`${sub.id}:${JSON.parse(payload).title}`);
      return outcomes[sub.id] ?? { ok: true };
    },
    markNotification: async (id, status) => {
      marks[id] = status;
    },
    markSubscription: async (id, outcome) => {
      subMarks[id] = [...(subMarks[id] ?? []), outcome];
    },
  };
  return { deps, marks, subMarks, sent };
}

describe("dispatchQueued", () => {
  it("accepted if any of the person's phones took it; a gone phone is marked for removal", async () => {
    const f = fakes({ "old-phone": { ok: false, gone: true } });
    expect(await dispatchQueued(f.deps)).toEqual({ accepted: 1, failed: 1 });
    expect(f.sent).toEqual([
      "phone:A deposit to confirm",
      "old-phone:A deposit to confirm",
    ]);
    expect(f.marks).toEqual({ n1: "accepted", n2: "failed" }); // n2: no phone at all
    expect(f.subMarks).toEqual({ phone: ["ok"], "old-phone": ["gone"] });
  });

  it("failed when every phone refused", async () => {
    const f = fakes({
      phone: { ok: false, gone: false },
      "old-phone": { ok: false, gone: false },
    });
    await dispatchQueued(f.deps);
    expect(f.marks.n1).toBe("failed");
  });
});
