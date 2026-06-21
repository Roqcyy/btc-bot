// The "4 Checklist" confluence strategy: Trend + Support/Resistance + RSI + Volume.
// A signal is only produced when ALL four conditions agree. SL/TP derived from ATR
// (and nearest S/R), with reward:reward ratio clamped to [rrMin, rrMax].

import { config } from "./config";
import {
  atr as calcAtr,
  ema,
  rsi as calcRsi,
  sma,
  supportResistance,
} from "./indicators";
import type { Candle, ChecklistResult, Signal } from "./types";

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function noSignal(reason: string, atr = 0): Signal {
  return {
    side: "NONE",
    entry: 0,
    stopLoss: 0,
    takeProfit: 0,
    rr: 0,
    atr,
    reason,
    checklist: {
      trend: false,
      supportResistance: false,
      rsi: false,
      volume: false,
      passed: 0,
      details: {},
    },
  };
}

/**
 * Evaluate the strategy on the last CLOSED candle (index n-2) to avoid acting on a
 * partially-formed candle (incomplete volume / repainting).
 */
export function evaluate(candles: Candle[]): Signal {
  const need = config.emaSlow + 5;
  if (candles.length < need) {
    return noSignal(`Not enough candles (${candles.length}/${need})`);
  }

  // i = last closed candle.
  const i = candles.length - 2;
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);

  const emaFastArr = ema(closes, config.emaFast);
  const emaSlowArr = ema(closes, config.emaSlow);
  const rsiArr = calcRsi(closes, config.rsiPeriod);
  const atrArr = calcAtr(candles, config.atrPeriod);
  const volAvgArr = sma(volumes, config.volPeriod);
  const sr = supportResistance(candles.slice(0, i + 1), config.srLookback);

  const price = closes[i];
  const emaF = emaFastArr[i];
  const emaS = emaSlowArr[i];
  const rsiVal = rsiArr[i];
  const rsiPrev = rsiArr[i - 1];
  const atr = atrArr[i];
  const volAvg = volAvgArr[i];
  const vol = volumes[i];

  if (
    [price, emaF, emaS, rsiVal, rsiPrev, atr, volAvg].some(
      (x) => !Number.isFinite(x)
    )
  ) {
    return noSignal("Indicators not ready", atr || 0);
  }

  const details: Record<string, string> = {};

  // ---------- Try LONG ----------
  const long = buildSide("LONG", {
    price, emaF, emaS, rsiVal, rsiPrev, atr, vol, volAvg, sr, details,
  });
  if (long) return long;

  // ---------- Try SHORT (only if enabled) ----------
  if (config.allowShort) {
    const short = buildSide("SHORT", {
      price, emaF, emaS, rsiVal, rsiPrev, atr, vol, volAvg, sr, details,
    });
    if (short) return short;
  }

  // No full confluence — report how many conditions passed (best of long checks).
  const checklist = longChecklist({
    price, emaF, emaS, rsiVal, rsiPrev, atr, vol, volAvg, sr, details,
  });
  return {
    ...noSignal(`No confluence (${checklist.passed}/4)`, atr),
    checklist,
  };
}

interface Ctx {
  price: number;
  emaF: number;
  emaS: number;
  rsiVal: number;
  rsiPrev: number;
  atr: number;
  vol: number;
  volAvg: number;
  sr: ReturnType<typeof supportResistance>;
  details: Record<string, string>;
}

function longChecklist(c: Ctx): ChecklistResult {
  const trend = c.emaF > c.emaS && c.price > c.emaF;
  const sup = c.sr.nearestSupport;
  const supDistPct =
    sup != null ? ((c.price - sup) / c.price) * 100 : Infinity;
  const supportResistance = sup != null && supDistPct <= config.srProximityPct;
  const rsiOk =
    c.rsiVal >= config.rsiLongMin &&
    c.rsiVal <= config.rsiLongMax &&
    c.rsiVal >= c.rsiPrev;
  const volume = c.vol > c.volAvg * config.volMult;

  const details: Record<string, string> = {
    trend: `EMA${config.emaFast}=${c.emaF.toFixed(2)} ${
      trend ? ">" : "≤"
    } EMA${config.emaSlow}=${c.emaS.toFixed(2)}, price ${
      c.price > c.emaF ? "above" : "below"
    } fast`,
    supportResistance:
      sup != null
        ? `support ${sup.toFixed(2)} (${supDistPct.toFixed(2)}% away, need ≤${config.srProximityPct}%)`
        : "no support found",
    rsi: `RSI=${c.rsiVal.toFixed(1)} (need ${config.rsiLongMin}-${config.rsiLongMax}, rising)`,
    volume: `vol=${c.vol.toFixed(1)} vs avg×${config.volMult}=${(
      c.volAvg * config.volMult
    ).toFixed(1)}`,
  };
  Object.assign(c.details, details);

  const passed = [trend, supportResistance, rsiOk, volume].filter(Boolean).length;
  return { trend, supportResistance, rsi: rsiOk, volume, passed, details };
}

function shortChecklist(c: Ctx): ChecklistResult {
  const trend = c.emaF < c.emaS && c.price < c.emaF;
  const res = c.sr.nearestResistance;
  const resDistPct =
    res != null ? ((res - c.price) / c.price) * 100 : Infinity;
  const supportResistance = res != null && resDistPct <= config.srProximityPct;
  const rsiOk =
    c.rsiVal >= config.rsiShortMin &&
    c.rsiVal <= config.rsiShortMax &&
    c.rsiVal <= c.rsiPrev;
  const volume = c.vol > c.volAvg * config.volMult;

  const details: Record<string, string> = {
    trend: `EMA${config.emaFast} ${trend ? "<" : "≥"} EMA${config.emaSlow}`,
    supportResistance:
      res != null
        ? `resistance ${res.toFixed(2)} (${resDistPct.toFixed(2)}% away)`
        : "no resistance found",
    rsi: `RSI=${c.rsiVal.toFixed(1)} (need ${config.rsiShortMin}-${config.rsiShortMax}, falling)`,
    volume: `vol=${c.vol.toFixed(1)} vs avg×${config.volMult}=${(
      c.volAvg * config.volMult
    ).toFixed(1)}`,
  };
  Object.assign(c.details, details);

  const passed = [trend, supportResistance, rsiOk, volume].filter(Boolean).length;
  return { trend, supportResistance, rsi: rsiOk, volume, passed, details };
}

function buildSide(side: "LONG" | "SHORT", c: Ctx): Signal | null {
  const checklist = side === "LONG" ? longChecklist(c) : shortChecklist(c);
  if (checklist.passed < 4) return null;

  // Regime filter: skip dead / low-volatility markets where this style bleeds.
  if (config.minAtrPct > 0 && (c.atr / c.price) * 100 < config.minAtrPct) {
    return null;
  }

  const rr = clamp(config.rrTarget, config.rrMin, config.rrMax);
  const entry = c.price;
  const atrDist = c.atr * config.atrStopMult;
  let stopLoss: number;
  let takeProfit: number;

  if (side === "LONG") {
    const sup = c.sr.nearestSupport ?? entry - atrDist;
    // Stop just below the further of ATR-stop and support, to survive support wicks.
    stopLoss = Math.min(entry - atrDist, sup * (1 - 0.0015));
    const risk = entry - stopLoss;
    takeProfit = entry + risk * rr;
  } else {
    const res = c.sr.nearestResistance ?? entry + atrDist;
    stopLoss = Math.max(entry + atrDist, res * (1 + 0.0015));
    const risk = stopLoss - entry;
    takeProfit = entry - risk * rr;
  }

  // Optional: require enough room to the next S/R level for a realistic target.
  if (config.requireTpRoom) {
    const risk = Math.abs(entry - stopLoss);
    if (side === "LONG") {
      const res = c.sr.nearestResistance;
      if (res != null && res - entry < risk * config.rrMin) return null;
    } else {
      const sup = c.sr.nearestSupport;
      if (sup != null && entry - sup < risk * config.rrMin) return null;
    }
  }

  return {
    side,
    entry,
    stopLoss,
    takeProfit,
    rr,
    atr: c.atr,
    reason: `${side} confluence 4/4`,
    checklist,
  };
}
