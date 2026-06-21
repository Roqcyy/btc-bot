import { fmtMoney, fmtPct, fmtTime } from "@/lib/format";
import type { Trade } from "@/lib/types";

export default function TradesTable({ trades }: { trades: Trade[] }) {
  if (!trades.length) {
    return (
      <div className="rounded-lg border border-border bg-panel p-4 text-sm text-muted">
        Хийгдсэн арилжаа хараахан алга байна.
      </div>
    );
  }
  return (
    <div className="scrollbar-thin overflow-x-auto rounded-lg border border-border bg-panel">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted">
            <Th>Хаагдсан</Th>
            <Th>Чиглэл</Th>
            <Th>Орц</Th>
            <Th>Гарц</Th>
            <Th>PnL $</Th>
            <Th>PnL %</Th>
            <Th>R</Th>
            <Th>Шалтгаан</Th>
            <Th>Үр дүн</Th>
          </tr>
        </thead>
        <tbody>
          {trades.map((t) => {
            const tone = t.pnl >= 0 ? "text-up" : "text-down";
            return (
              <tr key={t.id} className="border-b border-border/50">
                <Td className="text-muted">{fmtTime(t.closedAt)}</Td>
                <Td>
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                      t.side === "LONG"
                        ? "bg-up/15 text-up"
                        : "bg-down/15 text-down"
                    }`}
                  >
                    {t.side}
                  </span>
                </Td>
                <Td>{fmtMoney(t.entryPrice)}</Td>
                <Td>{fmtMoney(t.exitPrice)}</Td>
                <Td className={tone}>{fmtMoney(t.pnl)}</Td>
                <Td className={tone}>{fmtPct(t.pnlPct)}</Td>
                <Td className={tone}>{t.rMultiple.toFixed(2)}R</Td>
                <Td className="text-muted">{t.exitReason}</Td>
                <Td>
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                      t.outcome === "WIN"
                        ? "bg-up/15 text-up"
                        : "bg-down/15 text-down"
                    }`}
                  >
                    {t.outcome}
                  </span>
                </Td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="px-3 py-2 font-medium">{children}</th>;
}
function Td({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <td className={`whitespace-nowrap px-3 py-2 ${className}`}>{children}</td>;
}
