import type { ChecklistResult } from "@/lib/types";

const ITEMS: { key: keyof ChecklistResult; label: string }[] = [
  { key: "trend", label: "Тренд" },
  { key: "supportResistance", label: "S/R" },
  { key: "rsi", label: "RSI" },
  { key: "volume", label: "Volume" },
];

export default function ChecklistBadges({
  checklist,
}: {
  checklist?: ChecklistResult | null;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {ITEMS.map((it) => {
        const ok = checklist ? Boolean(checklist[it.key]) : false;
        const detail = checklist?.details?.[it.key as string] ?? "";
        return (
          <div
            key={it.key as string}
            title={detail}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
              ok
                ? "border-up/40 bg-up/10 text-up"
                : "border-border bg-panel2 text-muted"
            }`}
          >
            <span>{ok ? "✓" : "○"}</span>
            <span className="font-medium">{it.label}</span>
          </div>
        );
      })}
    </div>
  );
}
