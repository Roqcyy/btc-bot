// Backtest the strategy on historical Binance data:
//   npm run backtest            (default 1500 bars of TIMEFRAME)
//   npm run backtest -- 3000    (3000 bars)
// Requires outbound access to Binance market data (works locally / on Vercel).

import { promises as fs } from "fs";
import path from "path";

async function loadEnv() {
  try {
    const txt = await fs.readFile(path.join(process.cwd(), ".env"), "utf8");
    for (const line of txt.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      let val = m[2];
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[m[1]] === undefined) process.env[m[1]] = val;
    }
  } catch {
    /* no .env */
  }
}

function fmt(n: number, d = 2) {
  return Number.isFinite(n) ? n.toFixed(d) : "-";
}

async function main() {
  await loadEnv();
  const bars = Number(process.argv[2] || process.env.BACKTEST_BARS || 1500);
  const { config } = await import("../lib/config");
  const { fetchCandlesPaged } = await import("../lib/binance");
  const { backtest } = await import("../lib/backtest");

  console.log(
    `Fetching ${bars} × ${config.timeframe} candles for ${config.symbol} ...`
  );
  const candles = await fetchCandlesPaged(config.symbol, config.timeframe, bars);
  if (candles.length < config.emaSlow + 10) {
    console.error(`Not enough candles (${candles.length}). Try more bars.`);
    process.exit(1);
  }

  const r = backtest(candles);
  const s = r.stats;
  const period = `${new Date(r.from).toISOString().slice(0, 10)} → ${new Date(
    r.to
  ).toISOString().slice(0, 10)}`;

  console.log("\n========== BACKTEST RESULT ==========");
  console.log(`Symbol/TF      : ${config.symbol} ${config.timeframe}`);
  console.log(`Period         : ${period} (${r.bars} bars)`);
  console.log(`Start → Final  : $${fmt(r.startBalance)} → $${fmt(r.finalEquity)}`);
  console.log(`Return         : ${fmt(r.returnPct)}%`);
  console.log(`Trades         : ${s.total}  (W ${s.wins} / L ${s.losses})`);
  console.log(`Win rate       : ${fmt(s.winRate)}%`);
  console.log(`Profit factor  : ${fmt(s.profitFactor)}`);
  console.log(`Expectancy     : ${fmt(s.expectancyR)} R / trade`);
  console.log(`Avg win/loss   : $${fmt(s.avgWin)} / $${fmt(s.avgLoss)}`);
  console.log(`Max drawdown   : ${fmt(s.maxDrawdownPct)}%`);
  console.log(`Max consec loss: ${s.maxConsecLosses}`);
  console.log("=====================================");
  console.log(
    "\nNote: past performance does not guarantee future results. Tune params via .env and re-run."
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
