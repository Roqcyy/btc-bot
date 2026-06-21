// Position sizing, slippage & daily-limit helpers.

import { config } from "./config";
import type { Side } from "./types";

export interface SizeResult {
  qty: number;
  riskAmount: number;
  notional: number;
  capped: boolean;
}

/**
 * Risk-based position sizing: risk a fixed % of equity per trade.
 * qty = (equity * risk%) / |entry - stopLoss|, capped by available cash (spot, no leverage).
 */
export function positionSize(
  equity: number,
  cash: number,
  entry: number,
  stopLoss: number
): SizeResult {
  const perUnitRisk = Math.abs(entry - stopLoss);
  if (perUnitRisk <= 0 || entry <= 0) {
    return { qty: 0, riskAmount: 0, notional: 0, capped: false };
  }
  const desiredRisk = (equity * config.riskPerTradePct) / 100;
  let qty = desiredRisk / perUnitRisk;
  let notional = qty * entry;

  // Spot: can't spend more than available cash (keep a small fee buffer).
  const maxNotional = cash * (1 - config.makerTakerFeePct / 100);
  let capped = false;
  if (notional > maxNotional) {
    notional = maxNotional;
    qty = notional / entry;
    capped = true;
  }

  const riskAmount = qty * perUnitRisk;
  return { qty, riskAmount, notional, capped };
}

/** Apply modeled slippage to a fill price (used by paper broker & backtest, not live). */
export function applySlippage(
  price: number,
  side: Side,
  isEntry: boolean
): number {
  const s = config.slippagePct / 100;
  // Buying pays a bit more, selling receives a bit less.
  const buying = (side === "LONG") === isEntry;
  return buying ? price * (1 + s) : price * (1 - s);
}

/** UTC day key, e.g. "2026-06-18". Used to reset the daily trade counter. */
export function dayKey(ts = Date.now()): string {
  return new Date(ts).toISOString().slice(0, 10);
}

export function canOpenNewTrade(
  tradesToday: number,
  openPositions: number
): { ok: boolean; reason: string } {
  if (openPositions >= config.maxConcurrent) {
    return { ok: false, reason: `max concurrent positions (${config.maxConcurrent}) reached` };
  }
  if (tradesToday >= config.maxTradesPerDay) {
    return { ok: false, reason: `daily trade limit (${config.maxTradesPerDay}) reached` };
  }
  return { ok: true, reason: "" };
}
