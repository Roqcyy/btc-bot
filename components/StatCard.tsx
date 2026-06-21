type Tone = "up" | "down" | "neutral" | "accent";

const toneClass: Record<Tone, string> = {
  up: "text-up",
  down: "text-down",
  neutral: "text-white",
  accent: "text-accent",
};

export default function StatCard({
  label,
  value,
  sub,
  tone = "neutral",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: Tone;
}) {
  return (
    <div className="rounded-xl border border-border bg-panel p-3 sm:p-4">
      <div className="text-[11px] uppercase tracking-wide text-muted">{label}</div>
      <div className={`mt-1 text-lg sm:text-2xl font-semibold ${toneClass[tone]}`}>
        {value}
      </div>
      {sub ? <div className="mt-0.5 text-xs text-muted">{sub}</div> : null}
    </div>
  );
}
