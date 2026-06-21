import { fmtMoney, fmtPct, timeAgo } from "@/lib/format";
import type { Position } from "@/lib/types";

export default function PositionsTable({
  positions,
  price,
}: {
  positions: Position[];
  price: number;
}) {
  if (!positions.length) {
    return (
      <div className="rounded-lg border border-border bg-panel p-4 text-sm text-muted">
        Идэвхтэй арилжаа алга байна.
      </div>
    );
  }
  return (
    <div className="scrollbar-thin overflow-x-auto rounded-lg border border-border bg-panel">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted">
            <Th>Чиглэл</Th>
            <Th>Орц</Th>
            <Th>Тоо</Th>
            <Th>SL</Th>
            <Th>TP</Th>
            <Th>uPnL</Th>
            <Th>Нээгдсэн</Th>
          </tr>
        </thead>
        <tbody>
          {positions.map((p) => {
            const uPnl =
              p.side === "LONG"
                ? (price - p.entryPrice) * p.qty
                : (p.entryPrice - price) * p.qty;
            const uPnlPct =
              p.entryPrice > 0
                ? (uPnl / (p.entryPrice * p.qty)) * 100
                : 0;
            const tone = uPnl >= 0 ? "text-up" : "text-down";
            return (
              <tr key={p.id} className="border-b border-border/50">
                <Td>
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                      p.side === "LONG"
                        ? "bg-up/15 text-up"
                        : "bg-down/15 text-down"
                    }`}
                  >
                    {p.side}
                  </span>
                </Td>
                <Td>{fmtMoney(p.entryPrice)}</Td>
                <Td className="font-mono">{p.qty.toFixed(6)}</Td>
                <Td className="text-down">{fmtMoney(p.stopLoss)}</Td>
                <Td className="text-up">{fmtMoney(p.takeProfit)}</Td>
                <Td className={tone}>
                  {fmtMoney(uPnl)} ({fmtPct(uPnlPct)})
                </Td>
                <Td className="text-muted">{timeAgo(p.openedAt)}</Td>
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
