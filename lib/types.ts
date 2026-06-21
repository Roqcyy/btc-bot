// Core domain types for the trade bot.

export type Side = "LONG" | "SHORT";
export type Mode = "TEST" | "LIVE";
export type Outcome = "WIN" | "LOSS";
export type ExitReason = "TP" | "SL" | "TRAIL" | "MANUAL";

/** A single OHLCV candle. */
export interface Candle {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
}

/** A trade signal produced by the strategy. */
export interface Signal {
  side: Side | "NONE";
  entry: number;
  stopLoss: number;
  takeProfit: number;
  rr: number;
  /** Which of the 4 checklist conditions passed. */
  checklist: ChecklistResult;
  reason: string;
  atr: number;
}

/** The "4 Checklist" confluence result. All must be true to enter. */
export interface ChecklistResult {
  trend: boolean;
  supportResistance: boolean;
  rsi: boolean;
  volume: boolean;
  passed: number; // 0..4
  details: Record<string, string>;
}

/** An open position. */
export interface Position {
  id: string;
  side: Side;
  symbol: string;
  entryPrice: number;
  qty: number;
  stopLoss: number;
  takeProfit: number;
  /** Initial per-unit risk (|entry - initial stop|); stays constant for R-multiple math. */
  riskPerUnit: number;
  riskAmount: number;
  openedAt: number;
  mode: Mode;
  reason: string;
  /** Best price reached since entry (for trailing). */
  peakPrice?: number;
  /** Whether the stop has been moved to breakeven. */
  breakevenDone?: boolean;
  /** Exchange order id for LIVE mode (if any). */
  entryOrderId?: string;
}

/** A closed trade (history). */
export interface Trade extends Position {
  exitPrice: number;
  closedAt: number;
  pnl: number;
  pnlPct: number;
  outcome: Outcome;
  rMultiple: number;
  exitReason: ExitReason;
}

export interface LogEntry {
  t: number;
  level: "info" | "trade" | "warn" | "error";
  msg: string;
}

export interface EquityPoint {
  t: number;
  equity: number;
}

/** The full persisted bot state. */
export interface BotState {
  version: number;
  mode: Mode;
  running: boolean;
  symbol: string;
  timeframe: string;

  startBalance: number;
  goal: number;
  cash: number; // free balance not locked in a position
  equity: number; // cash + open position value (mark-to-market)
  peakEquity: number; // highest equity ever (for drawdown kill-switch)
  dayStartEquity: number; // equity at the start of the current day (daily loss limit)

  positions: Position[];
  trades: Trade[];

  dayKey: string;
  tradesToday: number;
  haltedReason: string; // non-empty when entries are paused by a risk guard

  equityCurve: EquityPoint[];
  logs: LogEntry[];

  lastSignal: Signal | null;
  lastPrice: number;
  lastTickAt: number;
  /** openTime of the candle we last opened a trade on (dedupe entries within a candle). */
  lastEntryCandleTime: number;
  createdAt: number;
}
