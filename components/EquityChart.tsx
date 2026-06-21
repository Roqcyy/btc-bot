import type { EquityPoint } from "@/lib/types";

export default function EquityChart({
  points,
  start,
}: {
  points: EquityPoint[];
  start: number;
}) {
  if (!points || points.length < 2) {
    return (
      <div className="flex h-[140px] items-center justify-center text-sm text-muted">
        Equity муруй гарахад хангалттай дата алга байна
      </div>
    );
  }

  const w = 600;
  const h = 140;
  const pad = 8;
  const eqs = points.map((p) => p.equity);
  let min = Math.min(...eqs, start);
  let max = Math.max(...eqs, start);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const range = max - min;
  const n = points.length;

  const x = (i: number) => pad + (i / (n - 1)) * (w - 2 * pad);
  const y = (v: number) => h - pad - ((v - min) / range) * (h - 2 * pad);

  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.equity).toFixed(1)}`).join(" ");
  const last = points[n - 1].equity;
  const up = last >= start;
  const color = up ? "#16c784" : "#ea3943";
  const startY = y(start);

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="h-[140px] w-full"
    >
      {/* start baseline */}
      {start >= min && start <= max ? (
        <line
          x1={pad}
          x2={w - pad}
          y1={startY}
          y2={startY}
          stroke="#3a4150"
          strokeDasharray="4 4"
          strokeWidth={1}
        />
      ) : null}
      {/* area fill */}
      <path
        d={`${path} L${x(n - 1)},${h - pad} L${x(0)},${h - pad} Z`}
        fill={color}
        opacity={0.08}
      />
      {/* line */}
      <path d={path} fill="none" stroke={color} strokeWidth={2} />
    </svg>
  );
}
