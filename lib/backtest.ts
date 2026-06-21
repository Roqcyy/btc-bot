// Historical backtester. Reuses the SAME accounting (openPosition/closeTrade),
// exit logic (managePosition) and strategy (evaluate) as the live engine, so the
// results reflect how the bot would actually behave (incl. fees, slippage, guards).
//
// No look-ahead: the signal is taken from the last CLOSED candle and the entry is
// filled at the NEXT bar's open.

import { config } from "./config";
import { closeTrade, openPosition, recomputeEquity } from "./engine";
import { managePosition } from "./exits";
import { atr as calcAtr } from "./indicators";
import { applySlippage, canOpenNewTrade, dayKey, positionSize } from "./risk";
import type { Stats } from "./stats";
import { computeStats } from "./stats";
import { freshState } from "./storage";
import { evaluate } from "./strategy";
import type { Candle, EquityPoint, Signal, Trade } from "./types";

export interface BacktestResult {
  trades: Trade[];
  equityCurve: EquityPoint[];
  stats: Stats;
  startBalance: number;
  finalEquity: number;
  returnPct: number;
  bars: number;
  from: number;
  to: number;
}

export function backtest(candles: Candle[]): BacktestResult {
  const state = freshState();
  state.logs = [];
  const allTrades: Trade[] = [];
  const curve: EquityPoint[] = [];
  const atrArr = calcAtr(candles, config.atrPeriod);
  const warmup = Math.max(config.emaSlow + 5, config.atrPeriod + 2);
  let day = "";
  let stopEntries = false; // drawdown kill-switch latched

  const exitNow = (px: number, reason: Trade["exitReason"]) => {
    const pos = state.positions[0];
    const fill = applySlippage(px, pos.side, false);
    allTrades.push(closeTrade(state, pos, fill, reason));
    state.positions = [];
  };

  for (let b = warmup; b < candles.length; b++) {
    const bar = candles[b];
    const d = dayKey(bar.openTime);
    if (d !== day) {
      day = d;
      state.dayKey = d;
      state.tradesToday = 0;
      state.dayStartEquity = state.equity;
    }
    const atrNow = atrArr[b - 1] || atrArr[b] || 0;

    // manage open position against this bar
    if (state.positions.length) {
      const res = managePosition(state.positions[0], bar, atrNow);
      if (res.exit) exitNow(res.exit.price, res.exit.reason);
    }

    recomputeEquity(state, bar.close);
    state.peakEquity = Math.max(state.peakEquity, state.equity);

    // risk guards (mirror live)
    if (config.maxDrawdownPct > 0 && state.peakEquity > 0) {
      const dd = ((state.peakEquity - state.equity) / state.peakEquity) * 100;
      if (dd >= config.maxDrawdownPct) stopEntries = true;
    }
    let dailyHalt = false;
    if (config.dailyMaxLossPct > 0 && state.dayStartEquity > 0) {
      const dl = ((state.dayStartEquity - state.equity) / state.dayStartEquity) * 100;
      if (dl >= config.dailyMaxLossPct) dailyHalt = true;
    }

    // entry (signal from closed candle b-1, fill at bar b open)
    if (
      !stopEntries &&
      !dailyHalt &&
      state.positions.length === 0 &&
      canOpenNewTrade(state.tradesToday, 0).ok
    ) {
      const sig = evaluateAt(candles, b);
      if (sig && sig.side !== "NONE") {
        const entry = applySlippage(bar.open, sig.side, true);
        const size = positionSize(state.equity, state.cash, entry, sig.stopLoss);
        if (size.qty > 0 && size.notional > 0) {
          openPosition(state, sig, { fillPrice: entry, qty: size.qty }, size.riskAmount, "TEST");
          state.tradesToday += 1;
          // same-bar exit possibility
          const res = managePosition(state.positions[0], bar, atrNow);
          if (res.exit) exitNow(res.exit.price, res.exit.reason);
        }
      }
    }

    recomputeEquity(state, bar.close);
    state.peakEquity = Math.max(state.peakEquity, state.equity);
    curve.push({ t: bar.openTime, equity: state.equity });
  }

  // close any still-open position at the last close
  if (state.positions.length) {
    exitNow(candles[candles.length - 1].close, "MANUAL");
    recomputeEquity(state, candles[candles.length - 1].close);
  }

  return {
    trades: allTrades,
    equityCurve: curve,
    stats: computeStats(allTrades, curve),
    startBalance: config.startBalance,
    finalEquity: state.equity,
    returnPct: ((state.equity - config.startBalance) / config.startBalance) * 100,
    bars: candles.length,
    from: candles[0]?.openTime ?? 0,
    to: candles[candles.length - 1]?.openTime ?? 0,
  };
}

// evaluate() expects the last element to be the (ignored) forming candle and uses
// index length-2 as the signal candle. Passing slice(0, b+1) makes candle b-1 the
// signal and candle b the (unused) forming bar — no look-ahead into bar b.
function evaluateAt(candles: Candle[], b: number): Signal | null {
  if (b < 1) return null;
  return evaluate(candles.slice(0, b + 1));
}
