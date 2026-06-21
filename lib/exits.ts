// Shared position-exit logic (breakeven + ATR trailing + SL/TP), used by BOTH the
// live engine and the backtester so results are consistent. Mutates pos.stopLoss
// (and peak/breakeven tracking) and returns an exit instruction if triggered.
//
// IMPORTANT (no intrabar look-ahead): we first check exits against the stop/TP that
// were set on PREVIOUS bars, and only THEN ratchet the breakeven/trailing stop for
// the NEXT bar. This avoids the bug of raising the stop using a bar's high and then
// "stopping out" on the same bar's low at the raised level.

import { config } from "./config";
import type { ExitReason, Position } from "./types";

export interface ManageResult {
  exit?: { reason: ExitReason; price: number };
}

export function managePosition(
  pos: Position,
  bar: { high: number; low: number },
  atr: number
): ManageResult {
  const isLong = pos.side === "LONG";

  // 1) Exit checks against the CURRENT levels (set on prior bars). Stop has priority.
  if (isLong) {
    if (bar.low <= pos.stopLoss) {
      return { exit: { reason: stopReason(pos), price: pos.stopLoss } };
    }
    if (bar.high >= pos.takeProfit) {
      return { exit: { reason: "TP", price: pos.takeProfit } };
    }
  } else {
    if (bar.high >= pos.stopLoss) {
      return { exit: { reason: stopReason(pos), price: pos.stopLoss } };
    }
    if (bar.low <= pos.takeProfit) {
      return { exit: { reason: "TP", price: pos.takeProfit } };
    }
  }

  // 2) No exit — ratchet protective stop for subsequent bars.
  const risk = pos.riskPerUnit;
  if (isLong) pos.peakPrice = Math.max(pos.peakPrice ?? pos.entryPrice, bar.high);
  else pos.peakPrice = Math.min(pos.peakPrice ?? pos.entryPrice, bar.low);

  const feeBuf = pos.entryPrice * (config.makerTakerFeePct / 100) * 2;

  // Breakeven: once price has moved +Nx risk in favour, lock the stop at entry.
  if (config.breakevenAtR > 0 && !pos.breakevenDone && risk > 0) {
    if (isLong && bar.high >= pos.entryPrice + config.breakevenAtR * risk) {
      pos.stopLoss = Math.max(pos.stopLoss, pos.entryPrice + feeBuf);
      pos.breakevenDone = true;
    } else if (!isLong && bar.low <= pos.entryPrice - config.breakevenAtR * risk) {
      pos.stopLoss = Math.min(pos.stopLoss, pos.entryPrice - feeBuf);
      pos.breakevenDone = true;
    }
  }

  // ATR trailing stop: ratchet the stop toward price as it runs.
  if (config.trailEnabled && atr > 0 && pos.peakPrice != null) {
    if (isLong) {
      const cand = pos.peakPrice - config.trailAtrMult * atr;
      if (cand > pos.stopLoss) pos.stopLoss = cand;
    } else {
      const cand = pos.peakPrice + config.trailAtrMult * atr;
      if (cand < pos.stopLoss) pos.stopLoss = cand;
    }
  }

  return {};
}

// A stop that sits in profit is reported as a TRAIL exit (vs a plain SL loss).
function stopReason(pos: Position): ExitReason {
  const inProfit =
    pos.side === "LONG"
      ? pos.stopLoss > pos.entryPrice
      : pos.stopLoss < pos.entryPrice;
  return inProfit ? "TRAIL" : "SL";
}
