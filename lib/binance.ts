// Binance REST helpers.
//   - Public market data via data-api.binance.vision (no auth, not geo-blocked).
//   - Signed (HMAC SHA256) endpoints via api.binance.com for LIVE trading.

import crypto from "crypto";
import { config } from "./config";
import type { Candle } from "./types";

const BINANCE_INTERVALS = new Set([
  "1m", "3m", "5m", "15m", "30m",
  "1h", "2h", "4h", "6h", "8h", "12h",
  "1d", "3d", "1w", "1M",
]);

export function isValidInterval(tf: string): boolean {
  return BINANCE_INTERVALS.has(tf);
}

/** Fetch recent OHLCV candles (public). */
export async function fetchCandles(
  symbol = config.symbol,
  interval = config.timeframe,
  limit = 300
): Promise<Candle[]> {
  const url = `${config.binanceDataBase}/api/v3/klines?symbol=${encodeURIComponent(
    symbol
  )}&interval=${encodeURIComponent(interval)}&limit=${limit}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Binance klines ${res.status}: ${await safeText(res)}`);
  }
  const raw = (await res.json()) as unknown[];
  if (!Array.isArray(raw)) throw new Error("Unexpected klines response");
  return raw.map((r) => {
    const a = r as (string | number)[];
    return {
      openTime: Number(a[0]),
      open: Number(a[1]),
      high: Number(a[2]),
      low: Number(a[3]),
      close: Number(a[4]),
      volume: Number(a[5]),
      closeTime: Number(a[6]),
    } satisfies Candle;
  });
}

/** Fetch up to `total` recent candles by paging backwards (for backtests). */
export async function fetchCandlesPaged(
  symbol = config.symbol,
  interval = config.timeframe,
  total = 1500
): Promise<Candle[]> {
  const out: Candle[] = [];
  let end = Date.now();
  let guard = 0;
  while (out.length < total && guard < 50) {
    guard++;
    const limit = Math.min(1000, total - out.length);
    const url = `${config.binanceDataBase}/api/v3/klines?symbol=${encodeURIComponent(
      symbol
    )}&interval=${encodeURIComponent(interval)}&limit=${limit}&endTime=${end}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`Binance klines ${res.status}: ${await safeText(res)}`);
    const raw = (await res.json()) as (string | number)[][];
    if (!Array.isArray(raw) || raw.length === 0) break;
    const batch = raw.map((a) => ({
      openTime: Number(a[0]),
      open: Number(a[1]),
      high: Number(a[2]),
      low: Number(a[3]),
      close: Number(a[4]),
      volume: Number(a[5]),
      closeTime: Number(a[6]),
    }));
    out.unshift(...batch);
    end = batch[0].openTime - 1;
    if (batch.length < limit) break;
  }
  return out;
}

/** Fetch the latest trade price (public). */
export async function fetchPrice(symbol = config.symbol): Promise<number> {
  const url = `${config.binanceDataBase}/api/v3/ticker/price?symbol=${encodeURIComponent(
    symbol
  )}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Binance price ${res.status}: ${await safeText(res)}`);
  }
  const j = (await res.json()) as { price: string };
  return Number(j.price);
}

// ---------------- Signed (LIVE) endpoints ----------------

function sign(query: string): string {
  return crypto
    .createHmac("sha256", config.binanceSecret)
    .update(query)
    .digest("hex");
}

async function signedRequest<T>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  params: Record<string, string | number>
): Promise<T> {
  if (!config.binanceKey || !config.binanceSecret) {
    throw new Error("Binance API key/secret not configured");
  }
  const ts = Date.now();
  const query = new URLSearchParams({
    ...Object.fromEntries(
      Object.entries(params).map(([k, v]) => [k, String(v)])
    ),
    timestamp: String(ts),
    recvWindow: "5000",
  }).toString();
  const signature = sign(query);
  const url = `${config.binanceTradeBase}${path}?${query}&signature=${signature}`;
  const res = await fetch(url, {
    method,
    headers: { "X-MBX-APIKEY": config.binanceKey },
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Binance ${path} ${res.status}: ${text}`);
  }
  return JSON.parse(text) as T;
}

export interface SymbolFilters {
  stepSize: number; // LOT_SIZE quantity increment
  tickSize: number; // PRICE_FILTER price increment
  minQty: number;
  minNotional: number;
}

let filtersCache: { symbol: string; filters: SymbolFilters } | null = null;

export async function getSymbolFilters(
  symbol = config.symbol
): Promise<SymbolFilters> {
  if (filtersCache && filtersCache.symbol === symbol) return filtersCache.filters;
  const url = `${config.binanceTradeBase}/api/v3/exchangeInfo?symbol=${encodeURIComponent(
    symbol
  )}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Binance exchangeInfo ${res.status}`);
  const j = (await res.json()) as {
    symbols: { filters: Record<string, string>[] }[];
  };
  const sym = j.symbols?.[0];
  const f = (type: string) => sym?.filters?.find((x) => x.filterType === type);
  const lot = f("LOT_SIZE");
  const price = f("PRICE_FILTER");
  const notional = f("NOTIONAL") || f("MIN_NOTIONAL");
  const filters: SymbolFilters = {
    stepSize: Number(lot?.stepSize ?? "0.00000001"),
    tickSize: Number(price?.tickSize ?? "0.01"),
    minQty: Number(lot?.minQty ?? "0"),
    minNotional: Number(notional?.minNotional ?? "0"),
  };
  filtersCache = { symbol, filters };
  return filters;
}

export function roundStep(value: number, step: number): number {
  if (step <= 0) return value;
  const precision = Math.max(0, Math.round(-Math.log10(step)));
  const rounded = Math.floor(value / step) * step;
  return Number(rounded.toFixed(precision));
}

export interface BinanceOrderResult {
  orderId: number;
  status: string;
  executedQty: string;
  cummulativeQuoteQty: string;
  fills?: { price: string; qty: string }[];
}

/** Place a MARKET order (LIVE). side = BUY | SELL. */
export async function placeMarketOrder(
  side: "BUY" | "SELL",
  quantity: number,
  symbol = config.symbol
): Promise<BinanceOrderResult> {
  const filters = await getSymbolFilters(symbol);
  const qty = roundStep(quantity, filters.stepSize);
  return signedRequest<BinanceOrderResult>("POST", "/api/v3/order", {
    symbol,
    side,
    type: "MARKET",
    quantity: qty,
  });
}

export interface AccountBalance {
  asset: string;
  free: number;
  locked: number;
}

export async function getAccountBalances(): Promise<AccountBalance[]> {
  const j = await signedRequest<{
    balances: { asset: string; free: string; locked: string }[];
  }>("GET", "/api/v3/account", {});
  return j.balances.map((b) => ({
    asset: b.asset,
    free: Number(b.free),
    locked: Number(b.locked),
  }));
}

async function safeText(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 300);
  } catch {
    return "";
  }
}
