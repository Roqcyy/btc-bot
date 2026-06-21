import { fmtMoney } from "@/lib/format";
import { computeStats } from "@/lib/stats";
import type { EquityPoint, Trade } from "@/lib/types";

export default function StatsPanel({
  trades,
  equityCurve,
}: {
  trades: Trade[];
  equityCurve: EquityPoint[];
}) {
  const s = computeStats(trades, equityCurve);
  if (!s.total) {
    return (
      <div className="rounded-lg border border-border bg-panel p-4 text-sm text-muted">
        Хийгдсэн арилжаа гармагц гүйцэтгэлийн үзүүлэлт энд харагдана.
      </div>
    );
  }

  const items: { label: string; value: string; tone: string }[] = [
    {
      label: "Profit Factor",
      value: s.profitFactor >= 99 ? "≥99" : s.profitFactor.toFixed(2),
      tone: s.profitFactor >= 1.3 ? "text-up" : s.profitFactor >= 1 ? "text-white" : "text-down",
    },
    {
      label: "Expectancy",
      value: `${s.expectancyR >= 0 ? "+" : ""}${s.expectancyR.toFixed(2)}R`,
      tone: s.expectancyR > 0 ? "text-up" : "text-down",
    },
    {
      label: "Max Drawdown",
      value: `${s.maxDrawdownPct.toFixed(1)}%`,
      tone: s.maxDrawdownPct > 20 ? "text-down" : "text-white",
    },
    { label: "Дундаж ашиг", value: `$${fmtMoney(s.avgWin)}`, tone: "text-up" },
    { label: "Дундаж алдагдал", value: `$${fmtMoney(s.avgLoss)}`, tone: "text-down" },
    {
      label: "Дараалсан алдагдал",
      value: `${s.maxConsecLosses}`,
      tone: "text-white",
    },
  ];

  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
      {items.map((it) => (
        <div key={it.label} className="rounded-xl border border-border bg-panel p-3">
          <div className="text-[10px] uppercase tracking-wide text-muted">{it.label}</div>
          <div className={`mt-1 text-base font-semibold sm:text-lg ${it.tone}`}>
            {it.value}
          </div>
        </div>
      ))}
    </div>
  );
}
