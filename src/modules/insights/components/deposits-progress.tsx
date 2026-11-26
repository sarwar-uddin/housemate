import { MeterList } from "@/components/charts/meter-list";
import { type DepositPayment, depositProgress } from "@/domain/insights";
import { formatTaka } from "@/domain/money";

/**
 * Each housemate's deposit paid against the Manager's target, as a meter per
 * person. Undone deposits don't count.
 */
export function DepositsProgress({
  targets,
  payments,
  names,
}: {
  targets: readonly { memberId: string; amount: number }[];
  payments: readonly DepositPayment[];
  names: ReadonlyMap<string, string> | undefined;
}) {
  const lines = depositProgress(targets, payments);
  if (lines.length === 0) return null;
  const done = lines.filter((l) => l.remaining === 0).length;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground">
        Deposits · {done} of {lines.length} paid in full
      </p>
      <MeterList
        label="Deposits paid this month"
        meters={lines.map((l) => ({
          key: l.memberId,
          label: names?.get(l.memberId) ?? "Someone",
          figure:
            l.remaining === 0
              ? formatTaka(l.paid)
              : `${formatTaka(l.paid)} of ${formatTaka(l.target)}`,
          done:
            l.remaining > 0
              ? undefined
              : l.extra > 0
                ? `Paid, ${formatTaka(l.extra)} extra`
                : "Paid",
          fill: l.fill,
        }))}
      />
    </div>
  );
}
