// The trading engine. One `runTick()` = one decision cycle:
//   1. daily reset & data fetch
//   2. manage open positions (breakeven / trailing / SL / TP)
//   3. risk guards (daily-loss pause, drawdown kill-switch)
//   4. evaluate the 4-checklist strategy and (maybe) open a new trade
//   5. mark-to-market equity and persist

import { fetchCandles, fetchPrice } from "./binance";
import { getBroker } from "./brokers";
import { config } from "./config";
import { managePosition } from "./exits";
import { atr as calcAtr } from "./indicators";
import { evaluate } from "./strategy";
import { canOpenNewTrade, dayKey, positionSize } from "./risk";
import { loadState, saveState, storageBackend } from "./storage";
import type {
  BotState,
  Candle,
  ExitReason,
  LogEntry,
  Position,
  Signal,
  Trade,
} from "./types";

function genId(): string {
  return (
    Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
  ).toUpperCase();
}

function log(state: BotState, level: LogEntry["level"], msg: string): void {
  state.logs.unshift({ t: Date.now(), level, msg });
  if (state.logs.length > config.maxLogEntries) {
    state.logs.length = config.maxLogEntries;
  }
  // eslint-disable-next-line no-console
  console.log(`[${level}] ${msg}`);
}

const feePct = () => config.makerTakerFeePct / 100;

export function openPosition(
  state: BotState,
  signal: Signal,
  fill: { fillPrice: number; qty: number; orderId?: string },
  riskAmount: number,
  mode: "TEST" | "LIVE"
): void {
  const entryPrice = fill.fillPrice;
  const qty = fill.qty;
  const notional = qty * entryPrice;
  const entryFee = notional * feePct();

  // Cash accounting: LONG locks notional (spot), SHORT only pays fee (simplified).
  state.cash -= signal.side === "LONG" ? notional + entryFee : entryFee;

  const pos: Position = {
    id: genId(),
    side: signal.side as "LONG" | "SHORT",
    symbol: state.symbol,
    entryPrice,
    qty,
    stopLoss: signal.stopLoss,
    takeProfit: signal.takeProfit,
    riskPerUnit: Math.abs(entryPrice - signal.stopLoss),
    riskAmount,
    openedAt: Date.now(),
    mode,
    reason: signal.reason,
    peakPrice: entryPrice,
    breakevenDone: false,
    entryOrderId: fill.orderId,
  };
  state.positions.push(pos);
  log(
    state,
    "trade",
    `OPEN ${pos.side} ${qty.toFixed(6)} @ ${entryPrice.toFixed(2)} | SL ${pos.stopLoss.toFixed(
      2
    )} TP ${pos.takeProfit.toFixed(2)} | RR ${signal.rr} | risk $${riskAmount.toFixed(2)} [${mode}]`
  );
}

export function closeTrade(
  state: BotState,
  pos: Position,
  exitPrice: number,
  exitReason: ExitReason,
  orderId?: string
): Trade {
  const qty = pos.qty;
  const entryNotional = qty * pos.entryPrice;
  const exitNotional = qty * exitPrice;
  const entryFee = entryNotional * feePct();
  const exitFee = exitNotional * feePct();
  const gross =
    pos.side === "LONG"
      ? (exitPrice - pos.entryPrice) * qty
      : (pos.entryPrice - exitPrice) * qty;
  const pnl = gross - entryFee - exitFee;

  // Return funds to cash.
  if (pos.side === "LONG") {
    state.cash += exitNotional - exitFee;
  } else {
    state.cash += (pos.entryPrice - exitPrice) * qty - exitFee;
  }

  const rUnitRisk = pos.riskPerUnit * qty;
  const trade: Trade = {
    ...pos,
    exitPrice,
    closedAt: Date.now(),
    pnl,
    pnlPct: entryNotional > 0 ? (pnl / entryNotional) * 100 : 0,
    outcome: pnl >= 0 ? "WIN" : "LOSS",
    rMultiple: rUnitRisk > 0 ? pnl / rUnitRisk : 0,
    exitReason,
  };
  state.trades.unshift(trade);
  if (state.trades.length > config.maxTradeHistory) {
    state.trades.length = config.maxTradeHistory;
  }
  log(
    state,
    "trade",
    `CLOSE ${pos.side} @ ${exitPrice.toFixed(2)} (${exitReason}) | PnL $${pnl.toFixed(
      2
    )} (${trade.pnlPct.toFixed(2)}%, ${trade.rMultiple.toFixed(2)}R) | ${trade.outcome}${
      orderId ? ` | exitOrder ${orderId}` : ""
    }`
  );
  return trade;
}

export function recomputeEquity(state: BotState, price: number): void {
  let eq = state.cash;
  for (const pos of state.positions) {
    eq += pos.side === "LONG" ? pos.qty * price : (pos.entryPrice - price) * pos.qty;
  }
  state.equity = eq;
}

function pushEquityPoint(state: BotState): void {
  const now = Date.now();
  const lastPt = state.equityCurve[state.equityCurve.length - 1];
  if (!lastPt || now - lastPt.t >= 55_000) {
    state.equityCurve.push({ t: now, equity: state.equity });
    if (state.equityCurve.length > config.maxEquityPoints) {
      state.equityCurve.splice(0, state.equityCurve.length - config.maxEquityPoints);
    }
  } else {
    lastPt.equity = state.equity;
  }
}

// Fill in fields that may be missing on states/positions saved by older versions.
function migrate(state: BotState): void {
  if (state.peakEquity == null) state.peakEquity = state.equity ?? state.startBalance;
  if (state.dayStartEquity == null)
    state.dayStartEquity = state.equity ?? state.startBalance;
  if (state.haltedReason == null) state.haltedReason = "";
  for (const p of state.positions) {
    if (p.riskPerUnit == null) p.riskPerUnit = Math.abs(p.entryPrice - p.stopLoss);
    if (p.peakPrice == null) p.peakPrice = p.entryPrice;
    if (p.breakevenDone == null) p.breakevenDone = false;
  }
}

export interface TickResult {
  state: BotState;
  actions: string[];
  storage: string;
}

export async function runTick(): Promise<TickResult> {
  const state = await loadState();
  migrate(state);
  const actions: string[] = [];
  state.lastTickAt = Date.now();
  state.mode = config.mode;

  // 1a. daily reset
  const today = dayKey();
  if (state.dayKey !== today) {
    state.dayKey = today;
    state.tradesToday = 0;
    state.dayStartEquity = state.equity;
    state.haltedReason = "";
    log(state, "info", `New day ${today} — daily counters reset`);
  }

  if (!state.running) {
    log(state, "info", "Bot is paused (running=false) — skipping tick");
    await saveState(state);
    return { state, actions, storage: storageBackend().name };
  }

  // 1b. fetch data
  let candles: Candle[];
  let price: number;
  try {
    candles = await fetchCandles(
      config.symbol,
      config.timeframe,
      Math.max(config.emaSlow + 60, 260)
    );
    price =
      candles.length > 0 ? candles[candles.length - 1].close : await fetchPrice();
  } catch (e) {
    log(state, "error", `Data fetch failed: ${(e as Error).message}`);
    await saveState(state);
    return { state, actions, storage: storageBackend().name };
  }
  state.lastPrice = price;
  const atrArr = calcAtr(candles, config.atrPeriod);
  const atrNow = atrArr[candles.length - 2] || atrArr[candles.length - 1] || 0;

  const { broker, mode, note } = getBroker();
  if (config.mode === "LIVE" && mode === "TEST") log(state, "warn", note);

  // 2. manage open positions (breakeven / trailing / SL / TP).
  // Live ticks every minute, so we evaluate exits/trailing against the CURRENT price
  // (point-in-time) to avoid intrabar look-ahead from re-reading a forming candle's
  // full high/low each tick. The backtester (bar-by-bar) passes real high/low instead.
  const stillOpen: Position[] = [];
  for (const pos of state.positions) {
    const res = managePosition(pos, { high: price, low: price }, atrNow);
    if (!res.exit) {
      stillOpen.push(pos);
      continue;
    }
    try {
      const r = await broker.close(pos.side, pos.qty, res.exit.price);
      closeTrade(state, pos, r.fillPrice, res.exit.reason, r.orderId);
      actions.push(`closed ${pos.side} (${res.exit.reason})`);
    } catch (e) {
      log(state, "error", `Close failed: ${(e as Error).message}`);
      stillOpen.push(pos);
    }
  }
  state.positions = stillOpen;

  // 3. risk guards (after marking equity)
  recomputeEquity(state, price);
  state.peakEquity = Math.max(state.peakEquity, state.equity);

  if (config.maxDrawdownPct > 0 && state.peakEquity > 0) {
    const dd = ((state.peakEquity - state.equity) / state.peakEquity) * 100;
    if (dd >= config.maxDrawdownPct) {
      state.running = false;
      state.haltedReason = `kill-switch: drawdown ${dd.toFixed(1)}% ≥ ${config.maxDrawdownPct}%`;
      log(state, "error", `KILL-SWITCH triggered — ${state.haltedReason}. Bot stopped.`);
      pushEquityPoint(state);
      await saveState(state);
      return { state, actions, storage: storageBackend().name };
    }
  }

  let dailyLossHalt = false;
  if (config.dailyMaxLossPct > 0 && state.dayStartEquity > 0) {
    const dl = ((state.dayStartEquity - state.equity) / state.dayStartEquity) * 100;
    if (dl >= config.dailyMaxLossPct) {
      dailyLossHalt = true;
      if (!state.haltedReason) {
        state.haltedReason = `daily loss ${dl.toFixed(1)}% ≥ ${config.dailyMaxLossPct}% — entries paused until tomorrow`;
        log(state, "warn", state.haltedReason);
      }
    }
  }

  // 4. evaluate strategy & maybe open a new trade
  const signal = evaluate(candles);
  state.lastSignal = signal;
  const signalCandleTime =
    candles.length >= 2 ? candles[candles.length - 2].openTime : 0;

  if (signal.side !== "NONE" && !dailyLossHalt) {
    const gate = canOpenNewTrade(state.tradesToday, state.positions.length);
    if (!gate.ok) {
      log(state, "info", `Signal ${signal.side} ignored: ${gate.reason}`);
    } else if (state.lastEntryCandleTime === signalCandleTime) {
      // Already entered for this candle — avoid duplicates across 1-min ticks.
    } else {
      const size = positionSize(state.equity, state.cash, price, signal.stopLoss);
      if (size.qty <= 0 || size.notional <= 0) {
        log(state, "warn", "Signal valid but position size is zero (insufficient cash)");
      } else {
        try {
          const r = await broker.open(signal.side, size.qty, price);
          openPosition(state, signal, r, size.riskAmount, mode);
          state.tradesToday += 1;
          state.lastEntryCandleTime = signalCandleTime;
          if (size.capped) log(state, "warn", "Position size capped by available cash");
          actions.push(`opened ${signal.side}`);
        } catch (e) {
          log(state, "error", `Open failed: ${(e as Error).message}`);
        }
      }
    }
  }

  // 5. mark-to-market & persist
  recomputeEquity(state, price);
  state.peakEquity = Math.max(state.peakEquity, state.equity);
  pushEquityPoint(state);
  state.lastTickAt = Date.now();
  await saveState(state);

  return { state, actions, storage: storageBackend().name };
}
