// Central configuration, read from environment variables with safe defaults.
// All money values are in quote currency (USDT).

function num(name: string, def: number): number {
  const v = process.env[name];
  if (v === undefined || v === "") return def;
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

function str(name: string, def: string): string {
  const v = process.env[name];
  return v === undefined || v === "" ? def : v;
}

function bool(name: string, def: boolean): boolean {
  const v = process.env[name];
  if (v === undefined || v === "") return def;
  return ["1", "true", "yes", "on"].includes(v.toLowerCase());
}

export const config = {
  // --- Market ---
  symbol: str("SYMBOL", "BTCUSDT"),
  timeframe: str("TIMEFRAME", "15m"),

  // --- Capital & goal ---
  startBalance: num("START_BALANCE", 800),
  goal: num("GOAL_BALANCE", 1500),

  // --- Risk management ---
  riskPerTradePct: num("RISK_PER_TRADE_PCT", 1.5), // % of equity risked per trade
  maxTradesPerDay: num("MAX_TRADES_PER_DAY", 5),
  maxConcurrent: num("MAX_CONCURRENT", 1), // open positions at once
  rrTarget: num("RR_TARGET", 2.5), // reward:risk; clamped to [rrMin, rrMax]
  rrMin: num("RR_MIN", 2),
  rrMax: num("RR_MAX", 3),
  makerTakerFeePct: num("FEE_PCT", 0.1), // per-side fee approximation
  slippagePct: num("SLIPPAGE_PCT", 0.02), // modeled slippage per side (paper realism)

  // --- Capital-protection guards ---
  dailyMaxLossPct: num("DAILY_MAX_LOSS_PCT", 6), // pause new entries if day down this %
  maxDrawdownPct: num("MAX_DRAWDOWN_PCT", 25), // kill-switch (stop bot) at this DD from peak

  // --- Smart exits ---
  breakevenAtR: num("BREAKEVEN_AT_R", 1.0), // move SL to entry after +Nx risk (0 = off)
  trailEnabled: bool("TRAIL_ENABLED", true), // ATR trailing stop
  trailAtrMult: num("TRAIL_ATR_MULT", 2.0),

  // --- Strategy params (Trend + S/R + RSI + Volume) ---
  emaFast: num("EMA_FAST", 50),
  emaSlow: num("EMA_SLOW", 200),
  rsiPeriod: num("RSI_PERIOD", 14),
  rsiLongMin: num("RSI_LONG_MIN", 45),
  rsiLongMax: num("RSI_LONG_MAX", 68),
  rsiShortMin: num("RSI_SHORT_MIN", 32),
  rsiShortMax: num("RSI_SHORT_MAX", 55),
  atrPeriod: num("ATR_PERIOD", 14),
  atrStopMult: num("ATR_STOP_MULT", 1.5),
  volPeriod: num("VOL_PERIOD", 20),
  volMult: num("VOL_MULT", 1.2), // current volume must exceed avg * volMult
  srLookback: num("SR_LOOKBACK", 50), // candles to scan for swing S/R
  srProximityPct: num("SR_PROXIMITY_PCT", 0.6), // price within X% of a S/R level
  minAtrPct: num("MIN_ATR_PCT", 0), // regime filter: skip if ATR/price% below this (0 = off)
  requireTpRoom: bool("REQUIRE_TP_ROOM", false), // need >= rrMin room to nearest S/R

  allowShort: bool("ALLOW_SHORT", false), // spot can't short; needs futures/margin

  // --- Mode & execution ---
  mode: (str("BOT_MODE", "TEST").toUpperCase() === "LIVE" ? "LIVE" : "TEST") as
    | "TEST"
    | "LIVE",
  // Hard safety switch: even with BOT_MODE=LIVE, live orders require this = true.
  liveConfirmed: bool("LIVE_CONFIRMED", false),

  // --- Binance ---
  // data-api.binance.vision is the public, no-auth, non-geo-blocked market-data host.
  binanceDataBase: str("BINANCE_DATA_BASE", "https://data-api.binance.vision"),
  binanceTradeBase: str("BINANCE_TRADE_BASE", "https://api.binance.com"),
  binanceKey: str("BINANCE_API_KEY", ""),
  binanceSecret: str("BINANCE_API_SECRET", ""),

  // --- Misc ---
  cronSecret: str("CRON_SECRET", ""),
  maxLogEntries: num("MAX_LOG_ENTRIES", 200),
  maxEquityPoints: num("MAX_EQUITY_POINTS", 1000),
  maxTradeHistory: num("MAX_TRADE_HISTORY", 500),
} as const;

export type AppConfig = typeof config;
