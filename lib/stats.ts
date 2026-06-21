// Performance analytics computed from closed trades (+ optional equity curve).

import type { EquityPoint, Trade } from "./types";

export interface Stats {
  total: number;
  wins: number;
  losses: number;
  winRate: number; // %
  totalPnl: number;
  grossProfit: number;
  grossLoss: number; // positive number
  profitFactor: number; // grossProfit / grossLoss (capped at 99)
  expectancyR: number; // average R-multiple per trade
  avgWin: number; // $
  avgLoss: number; // $ (negative)
  maxConsecLosses: number;
  maxConsecWins: number;
  maxDrawdownPct: number; // peak-to-trough on the equity curve
}

export function computeStats(
  trades: Trade[],
  equityCurve?: EquityPoint[]
): Stats {
  const total = trades.length;
  let wins = 0;
  let losses = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let totalPnl = 0;
  let rSum = 0;
  let curWin = 0;
  let curLoss = 0;
  let maxConsecWins = 0;
  let maxConsecLosses = 0;

  // trades may be newest-first; order doesn't affect these aggregates except streaks,
  // which we compute over the given order (good enough for display).
  for (const t of trades) {
    totalPnl += t.pnl;
    rSum += t.rMultiple;
    if (t.pnl >= 0) {
      wins++;
      grossProfit += t.pnl;
      curWin++;
      curLoss = 0;
      if (curWin > maxConsecWins) maxConsecWins = curWin;
    } else {
      losses++;
      grossLoss += -t.pnl;
      curLoss++;
      curWin = 0;
      if (curLoss > maxConsecLosses) maxConsecLosses = curLoss;
    }
  }

  const winRate = total > 0 ? (wins / total) * 100 : 0;
  const profitFactor =
    grossLoss > 0 ? Math.min(99, grossProfit / grossLoss) : grossProfit > 0 ? 99 : 0;
  const expectancyR = total > 0 ? rSum / total : 0;
  const avgWin = wins > 0 ? grossProfit / wins : 0;
  const avgLoss = losses > 0 ? -grossLoss / losses : 0;

  return {
    total,
    wins,
    losses,
    winRate,
    totalPnl,
    grossProfit,
    grossLoss,
    profitFactor,
    expectancyR,
    avgWin,
    avgLoss,
    maxConsecLosses,
    maxConsecWins,
    maxDrawdownPct: equityCurve ? maxDrawdown(equityCurve) : 0,
  };
}

/** Maximum peak-to-trough decline (%) over an equity curve. */
export function maxDrawdown(curve: EquityPoint[]): number {
  let peak = -Infinity;
  let maxDd = 0;
  for (const p of curve) {
    if (p.equity > peak) peak = p.equity;
    if (peak > 0) {
      const dd = ((peak - p.equity) / peak) * 100;
      if (dd > maxDd) maxDd = dd;
    }
  }
  return maxDd;
}
