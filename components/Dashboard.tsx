"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ChecklistBadges from "./ChecklistBadges";
import Controls from "./Controls";
import EquityChart from "./EquityChart";
import LogPanel from "./LogPanel";
import PositionsTable from "./PositionsTable";
import StatCard from "./StatCard";
import StatsPanel from "./StatsPanel";
import TradesTable from "./TradesTable";
import { fmtMoney, fmtPct, timeAgo } from "@/lib/format";
import type { BotState } from "@/lib/types";

interface Meta {
  symbol: string;
  timeframe: string;
  startBalance: number;
  goal: number;
  maxTradesPerDay: number;
  maxConcurrent: number;
  riskPerTradePct: number;
  rrTarget: number;
  rrMin: number;
  rrMax: number;
  allowShort: boolean;
  dailyMaxLossPct: number;
  maxDrawdownPct: number;
  breakevenAtR: number;
  trailEnabled: boolean;
  trailAtrMult: number;
  mode: "TEST" | "LIVE";
  liveConfirmed: boolean;
  storage: string;
  strategy: string;
}

interface ApiResponse {
  state: BotState;
  meta: Meta;
}

export default function Dashboard() {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      const j = (await res.json()) as ApiResponse;
      setData(j);
      setError("");
      setUpdatedAt(Date.now());
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 10_000);
    return () => clearInterval(id);
  }, [load]);

  const stats = useMemo(() => {
    if (!data) return null;
    const { state, meta } = data;
    const pnl = state.equity - meta.startBalance;
    const pnlPct = meta.startBalance > 0 ? (pnl / meta.startBalance) * 100 : 0;
    const denom = meta.goal - meta.startBalance;
    const progress =
      denom > 0
        ? Math.max(0, Math.min(100, ((state.equity - meta.startBalance) / denom) * 100))
        : 0;
    const wins = state.trades.filter((t) => t.outcome === "WIN").length;
    const total = state.trades.length;
    const winRate = total > 0 ? (wins / total) * 100 : 0;
    const closedPnl = state.trades.reduce((s, t) => s + t.pnl, 0);
    return { pnl, pnlPct, progress, wins, losses: total - wins, total, winRate, closedPnl };
  }, [data]);

  if (!data || !stats) {
    return (
      <main className="mx-auto max-w-6xl p-4">
        <div className="mt-20 text-center text-muted">
          {error ? `Алдаа: ${error}` : "Ачааллаж байна…"}
        </div>
      </main>
    );
  }

  const { state, meta } = data;
  const liveActive = meta.mode === "LIVE" && meta.liveConfirmed;
  const effectiveMode = liveActive ? "LIVE" : "TEST";

  return (
    <main className="mx-auto max-w-6xl space-y-4 p-3 sm:p-5">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold sm:text-2xl">
            ₿ BTC Trade Bot
            <span
              className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                effectiveMode === "LIVE"
                  ? "bg-down/20 text-down"
                  : "bg-accent/20 text-accent"
              }`}
            >
              {effectiveMode}
            </span>
          </h1>
          <p className="mt-0.5 text-xs text-muted sm:text-sm">
            {meta.symbol} · {meta.timeframe} · {meta.strategy}
          </p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="flex items-center gap-1.5">
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full ${
                state.running ? "bg-up animate-pulse" : "bg-muted"
              }`}
            />
            {state.running ? "Ажиллаж байна" : "Зогссон"}
          </span>
          <button
            onClick={load}
            className="rounded-lg border border-border bg-panel px-3 py-1.5 text-xs hover:border-accent"
          >
            ↻ Шинэчлэх
          </button>
        </div>
      </header>

      {/* Warnings */}
      {meta.mode === "LIVE" && !meta.liveConfirmed ? (
        <Banner tone="warn">
          BOT_MODE=LIVE боловч LIVE_CONFIRMED=true биш тул аюулгүйн үүднээс PAPER
          (TEST) горимоор ажиллаж байна.
        </Banner>
      ) : null}
      {meta.storage === "file" ? (
        <Banner tone="info">
          Хадгалалт: <b>file</b>. Vercel дээр найдвартай 24/7 ажиллахын тулд үнэгүй
          Upstash Redis залгана уу (UPSTASH_REDIS_REST_URL/TOKEN). Эс бөгөөс tick
          бүрийн хооронд төлөв алдагдаж болзошгүй.
        </Banner>
      ) : null}
      {state.haltedReason ? (
        <Banner tone="warn">⛔ Эрсдэлийн хамгаалалт: {state.haltedReason}</Banner>
      ) : null}

      {/* Stat cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <StatCard
          label="Үлдэгдэл (Equity)"
          value={`$${fmtMoney(state.equity)}`}
          sub={`Эхлэл $${fmtMoney(meta.startBalance)}`}
          tone="neutral"
        />
        <StatCard
          label="Нийт ашиг/алдагдал"
          value={`$${fmtMoney(stats.pnl)}`}
          sub={fmtPct(stats.pnlPct)}
          tone={stats.pnl >= 0 ? "up" : "down"}
        />
        <StatCard
          label="Зорилго $1500"
          value={`${stats.progress.toFixed(1)}%`}
          sub={`Зорилго $${fmtMoney(meta.goal)}`}
          tone="accent"
        />
        <StatCard
          label="Win rate"
          value={`${stats.winRate.toFixed(0)}%`}
          sub={`${stats.wins}W / ${stats.losses}L (${stats.total})`}
          tone={stats.winRate >= 50 ? "up" : "neutral"}
        />
        <StatCard
          label="Өнөөдрийн арилжаа"
          value={`${state.tradesToday} / ${meta.maxTradesPerDay}`}
          sub="Өдрийн дээд хязгаар"
          tone="neutral"
        />
        <StatCard
          label="BTC үнэ"
          value={`$${fmtMoney(state.lastPrice)}`}
          sub={`Сүүлд: ${timeAgo(state.lastTickAt)} өмнө`}
          tone="neutral"
        />
        <StatCard
          label="Бэлэн мөнгө"
          value={`$${fmtMoney(state.cash)}`}
          sub={`Идэвхтэй: ${state.positions.length}`}
          tone="neutral"
        />
        <StatCard
          label="RR / Эрсдэл"
          value={`1:${meta.rrMin}-${meta.rrMax}`}
          sub={`Trade тутам ${meta.riskPerTradePct}%`}
          tone="neutral"
        />
      </section>

      {/* Progress bar */}
      <section className="rounded-xl border border-border bg-panel p-4">
        <div className="mb-2 flex items-center justify-between text-xs text-muted">
          <span>Зорилгын явц: ${fmtMoney(meta.startBalance)} → ${fmtMoney(meta.goal)}</span>
          <span>{stats.progress.toFixed(1)}%</span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-panel2">
          <div
            className="h-full rounded-full bg-gradient-to-r from-accent to-up transition-all"
            style={{ width: `${stats.progress}%` }}
          />
        </div>
      </section>

      {/* Equity chart */}
      <section className="rounded-xl border border-border bg-panel p-4">
        <div className="mb-1 text-sm font-medium">Equity муруй</div>
        <EquityChart points={state.equityCurve} start={meta.startBalance} />
      </section>

      {/* Performance analytics */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Гүйцэтгэлийн аналитик</h2>
        <StatsPanel trades={state.trades} equityCurve={state.equityCurve} />
      </section>

      {/* Engine settings */}
      <div className="rounded-xl border border-border bg-panel p-3 text-xs text-muted">
        ⚙️ Гарц:{" "}
        {meta.breakevenAtR > 0 ? `Breakeven ${meta.breakevenAtR}R` : "Breakeven идэвхгүй"} ·{" "}
        {meta.trailEnabled ? `ATR trail ×${meta.trailAtrMult}` : "Trailing идэвхгүй"} ·
        Хамгаалалт: өдөр −{meta.dailyMaxLossPct}% зогсоолт / нийт −{meta.maxDrawdownPct}%
        kill-switch
      </div>

      {/* Current signal checklist */}
      <section className="rounded-xl border border-border bg-panel p-4">
        <div className="mb-2 flex items-center justify-between">
          <div className="text-sm font-medium">Одоогийн дохио (4 Checklist)</div>
          <div className="text-xs text-muted">
            {state.lastSignal
              ? `${state.lastSignal.checklist.passed}/4 · ${state.lastSignal.side}`
              : "—"}
          </div>
        </div>
        <ChecklistBadges checklist={state.lastSignal?.checklist} />
        {state.lastSignal && state.lastSignal.side !== "NONE" ? (
          <div className="mt-3 text-xs text-muted">
            Орц {fmtMoney(state.lastSignal.entry)} · SL{" "}
            <span className="text-down">{fmtMoney(state.lastSignal.stopLoss)}</span> · TP{" "}
            <span className="text-up">{fmtMoney(state.lastSignal.takeProfit)}</span> · RR 1:
            {state.lastSignal.rr}
          </div>
        ) : (
          <div className="mt-3 text-xs text-muted">{state.lastSignal?.reason ?? ""}</div>
        )}
      </section>

      {/* Controls */}
      <Controls running={state.running} onChanged={load} />

      {/* Active positions */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Идэвхтэй арилжаа</h2>
        <PositionsTable positions={state.positions} price={state.lastPrice} />
      </section>

      {/* Closed trades */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">
          Хийгдсэн арилжаа{" "}
          <span className="text-muted">
            (нийт {stats.total}, PnL ${fmtMoney(stats.closedPnl)})
          </span>
        </h2>
        <TradesTable trades={state.trades} />
      </section>

      {/* Logs */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Лог</h2>
        <LogPanel logs={state.logs} />
      </section>

      <footer className="pb-8 pt-2 text-center text-xs text-muted">
        Шинэчлэгдсэн: {timeAgo(updatedAt)} өмнө · Хадгалалт: {meta.storage} ·{" "}
        {error ? `Алдаа: ${error}` : "OK"}
        <div className="mt-1">
          ⚠️ Арилжаа эрсдэлтэй. Энэ бол санхүүгийн зөвлөгөө биш. Зөвхөн алдаж болох
          мөнгөөр арилжаа хий.
        </div>
      </footer>
    </main>
  );
}

function Banner({
  children,
  tone,
}: {
  children: React.ReactNode;
  tone: "warn" | "info";
}) {
  const cls =
    tone === "warn"
      ? "border-yellow-500/40 bg-yellow-500/10 text-yellow-300"
      : "border-accent/40 bg-accent/10 text-accent";
  return (
    <div className={`rounded-lg border px-3 py-2 text-xs sm:text-sm ${cls}`}>
      {children}
    </div>
  );
}
