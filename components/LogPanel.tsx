import { fmtTime } from "@/lib/format";
import type { LogEntry } from "@/lib/types";

const levelColor: Record<LogEntry["level"], string> = {
  info: "text-muted",
  trade: "text-accent",
  warn: "text-yellow-400",
  error: "text-down",
};

export default function LogPanel({ logs }: { logs: LogEntry[] }) {
  if (!logs?.length) {
    return (
      <div className="rounded-lg border border-border bg-panel p-4 text-sm text-muted">
        Лог хоосон.
      </div>
    );
  }
  return (
    <div className="scrollbar-thin max-h-[360px] overflow-y-auto rounded-lg border border-border bg-panel p-3">
      <ul className="space-y-1.5 font-mono text-xs">
        {logs.map((l, i) => (
          <li key={`${l.t}-${i}`} className="flex gap-2">
            <span className="shrink-0 text-muted">{fmtTime(l.t)}</span>
            <span className={`${levelColor[l.level]} break-words`}>{l.msg}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
