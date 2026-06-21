// Offline self-test for the core logic (no network needed).
//   1 indicators  2 strategy  3 PnL accounting  4 smart exits  5 stats  6 backtest
// Run with:  npm run selftest

import { ema, rsi, atr, supportResistance } from "../lib/indicators";
import { evaluate } from "../lib/strategy";
import { positionSize } from "../lib/risk";
import { openPosition, closeTrade, recomputeEquity } from "../lib/engine";
import { managePosition } from "../lib/exits";
import { computeStats } from "../lib/stats";
import { backtest } from "../lib/backtest";
import { freshState } from "../lib/storage";
import type { Candle, Position, Signal, Trade } from "../lib/types";

let passed = 0;
let failed = 0;

function ok(name: string, cond: boolean, extra = "") {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}${extra ? ` — ${extra}` : ""}`);
  } else {
    failed++;
    console.log(`  ✗ ${name}${extra ? ` — ${extra}` : ""}`);
  }
}
const approx = (a: number, b: number, tol = 0.01) => Math.abs(a - b) <= tol;

// ---------------------------------------------------------------- 1. indicators
console.log("\n[1] Indicators");
{
  const series = Array.from({ length: 60 }, (_, i) => 100 + i);
  const e = ema(series, 10);
  const r = rsi(series, 14);
  ok("EMA last finite & < last price", Number.isFinite(e[59]) && e[59] < 159, `ema=${e[59].toFixed(2)}`);
  ok("RSI of a pure uptrend ~100", r[59] > 95, `rsi=${r[59].toFixed(2)}`);
  const candles: Candle[] = series.map((c, i) => ({
    openTime: i, open: c - 0.5, high: c + 1, low: c - 1, close: c, volume: 100, closeTime: i,
  }));
  const a = atr(candles, 14);
  ok("ATR last finite & > 0", Number.isFinite(a[59]) && a[59] > 0, `atr=${a[59].toFixed(3)}`);
}

// ----------------------------------------------------- 2. strategy integration
console.log("\n[2] Strategy — synthetic uptrend + pullback to support");
{
  const n = 250;
  const candles: Candle[] = [];
  for (let i = 0; i < n; i++) {
    let close: number;
    let vol = 100;
    if (i <= 243) close = 50000 + i * 40;
    else if (i === 244) close = 59660;
    else if (i === 245) close = 59500;
    else if (i === 246) close = 59620;
    else if (i === 247) close = 59700;
    else if (i === 248) { close = 59650; vol = 320; }
    else close = 59670;
    const low = i === 245 ? 59450 : close - 15;
    const high = i === 243 ? 59735 : close + 15;
    candles.push({ openTime: i, open: close - 5, high, low, close, volume: vol, closeTime: i });
  }
  const sr = supportResistance(candles.slice(0, 249), 50);
  const sig = evaluate(candles);
  console.log(`  nearestSupport=${sr.nearestSupport}  signal=${sig.side}  passed=${sig.checklist.passed}/4`);
  ok("evaluate returns valid checklist (0..4)", sig.checklist.passed >= 0 && sig.checklist.passed <= 4);
  ok("support detected near price", sr.nearestSupport === 59450);
  ok("at least 3/4 conditions pass", sig.checklist.passed >= 3);
  if (sig.side === "LONG") {
    ok("LONG: SL < entry < TP", sig.stopLoss < sig.entry && sig.entry < sig.takeProfit);
    ok("RR within 2..3", sig.rr >= 2 && sig.rr <= 3, `rr=${sig.rr}`);
  }
}

// ----------------------------------------------------------- 3. PnL accounting
console.log("\n[3] Position sizing & PnL accounting");
{
  const sz = positionSize(800, 800, 100, 98);
  ok("risk ≈ $12 (1.5% of 800)", approx(sz.riskAmount, 12, 0.001), `risk=${sz.riskAmount}`);
  ok("qty = 6", approx(sz.qty, 6, 1e-9), `qty=${sz.qty}`);

  const mkSignal = (): Signal => ({
    side: "LONG", entry: 100, stopLoss: 98, takeProfit: 104, rr: 2, atr: 1, reason: "test",
    checklist: { trend: true, supportResistance: true, rsi: true, volume: true, passed: 4, details: {} },
  });

  const win = freshState();
  openPosition(win, mkSignal(), { fillPrice: 100, qty: 6 }, 12, "TEST");
  recomputeEquity(win, 100);
  ok("after open: cash ≈ 199.40", approx(win.cash, 199.4, 0.001), `cash=${win.cash.toFixed(3)}`);
  closeTrade(win, win.positions[0], 104, "TP");
  win.positions = [];
  recomputeEquity(win, 104);
  ok("WIN: pnl ≈ 22.776", approx(win.trades[0].pnl, 22.776, 0.01), `pnl=${win.trades[0].pnl.toFixed(3)}`);
  ok("WIN: equity ≈ 822.776", approx(win.equity, 822.776, 0.01), `eq=${win.equity.toFixed(3)}`);

  const loss = freshState();
  openPosition(loss, mkSignal(), { fillPrice: 100, qty: 6 }, 12, "TEST");
  closeTrade(loss, loss.positions[0], 98, "SL");
  loss.positions = [];
  recomputeEquity(loss, 98);
  ok("LOSS: pnl ≈ -13.188", approx(loss.trades[0].pnl, -13.188, 0.01), `pnl=${loss.trades[0].pnl.toFixed(3)}`);
}

// -------------------------------------------------------------- 4. smart exits
console.log("\n[4] Smart exits (breakeven + ATR trailing)");
{
  const mkPos = (tp: number, sl = 98): Position => ({
    id: "p", side: "LONG", symbol: "BTCUSDT", entryPrice: 100, qty: 1,
    stopLoss: sl, takeProfit: tp, riskPerUnit: 100 - sl, riskAmount: 100 - sl,
    openedAt: 0, mode: "TEST", reason: "t", peakPrice: 100, breakevenDone: false,
  });

  // breakeven + trailing ratchet (TP far away so it can't interfere)
  const p1 = mkPos(200);
  const r1 = managePosition(p1, { high: 103, low: 99.5 }, 0.5);
  ok("bar1: no exit yet", !r1.exit);
  ok("bar1: breakeven armed", p1.breakevenDone === true);
  ok("bar1: stop trailed up to ~102", approx(p1.stopLoss, 102, 0.001), `sl=${p1.stopLoss}`);
  const r2 = managePosition(p1, { high: 103.5, low: 101.9 }, 0.5);
  ok("bar2: TRAIL exit at trailed stop", r2.exit?.reason === "TRAIL" && approx(r2.exit!.price, 102, 0.001));

  // plain stop loss
  const p2 = mkPos(110);
  const r3 = managePosition(p2, { high: 100.5, low: 97 }, 0.5);
  ok("plain SL exit at 98", r3.exit?.reason === "SL" && approx(r3.exit!.price, 98, 1e-9));

  // take profit
  const p3 = mkPos(104);
  const r4 = managePosition(p3, { high: 104.2, low: 99.8 }, 0.5);
  ok("TP exit at 104", r4.exit?.reason === "TP" && approx(r4.exit!.price, 104, 1e-9));
}

// -------------------------------------------------------------------- 5. stats
console.log("\n[5] Performance stats");
{
  const mkTrade = (pnl: number, r: number): Trade => ({
    id: "t", side: "LONG", symbol: "BTCUSDT", entryPrice: 100, qty: 1, stopLoss: 98,
    takeProfit: 104, riskPerUnit: 2, riskAmount: 2, openedAt: 0, mode: "TEST", reason: "t",
    exitPrice: 101, closedAt: 0, pnl, pnlPct: 0, outcome: pnl >= 0 ? "WIN" : "LOSS",
    rMultiple: r, exitReason: "TP",
  });
  const trades = [mkTrade(20, 2), mkTrade(-10, -1), mkTrade(5, 0.5)];
  const curve = [
    { t: 1, equity: 800 }, { t: 2, equity: 820 }, { t: 3, equity: 810 }, { t: 4, equity: 815 },
  ];
  const s = computeStats(trades, curve);
  ok("profitFactor = 2.5", approx(s.profitFactor, 2.5, 0.001), `pf=${s.profitFactor}`);
  ok("expectancy = 0.5R", approx(s.expectancyR, 0.5, 0.001), `e=${s.expectancyR}`);
  ok("winRate ≈ 66.7%", approx(s.winRate, 66.667, 0.01));
  ok("maxConsecLosses = 1", s.maxConsecLosses === 1);
  ok("maxDrawdown ≈ 1.22%", approx(s.maxDrawdownPct, 1.2195, 0.01), `dd=${s.maxDrawdownPct.toFixed(3)}`);
}

// ----------------------------------------------------------------- 6. backtest
console.log("\n[6] Backtest pipeline (synthetic)");
{
  const n = 400;
  const candles: Candle[] = [];
  for (let i = 0; i < n; i++) {
    const dip = i % 20 >= 17 ? -120 : 0; // periodic pullbacks
    const close = 40000 + i * 25 + dip;
    const volSpike = i % 20 === 0 ? 320 : 100;
    candles.push({
      openTime: i * 900000, open: close - 5,
      high: close + 30, low: close - 30, close, volume: volSpike, closeTime: i * 900000,
    });
  }
  const res = backtest(candles);
  ok("backtest produced an equity curve", res.equityCurve.length > 0, `points=${res.equityCurve.length}`);
  ok("final equity is finite", Number.isFinite(res.finalEquity), `final=$${res.finalEquity.toFixed(2)}`);
  ok("stats total >= 0", res.stats.total >= 0, `trades=${res.stats.total}`);
  ok("return % is finite", Number.isFinite(res.returnPct), `ret=${res.returnPct.toFixed(2)}%`);
}

console.log(`\n=== ${passed} passed, ${failed} failed ===`);
process.exit(failed > 0 ? 1 : 0);
