// Storage selector + state bootstrap.
// Priority: Upstash Redis (if configured) > forced memory > JSON file (default).

import { config } from "../config";
import { dayKey } from "../risk";
import type { BotState } from "../types";
import { fileStorage } from "./fileStorage";
import { memoryStorage } from "./memoryStorage";
import { redisStorage } from "./redisStorage";

export interface StorageAdapter {
  load(): Promise<BotState | null>;
  save(state: BotState): Promise<void>;
}

export function storageBackend(): { name: string; store: StorageAdapter } {
  if (
    process.env.UPSTASH_REDIS_REST_URL &&
    process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    return { name: "upstash-redis", store: redisStorage };
  }
  if ((process.env.STORAGE || "").toLowerCase() === "memory") {
    return { name: "memory", store: memoryStorage };
  }
  return { name: "file", store: fileStorage };
}

export function freshState(): BotState {
  const now = Date.now();
  const bal = config.startBalance;
  return {
    version: 2,
    mode: config.mode,
    running: true,
    symbol: config.symbol,
    timeframe: config.timeframe,
    startBalance: bal,
    goal: config.goal,
    cash: bal,
    equity: bal,
    peakEquity: bal,
    dayStartEquity: bal,
    positions: [],
    trades: [],
    dayKey: dayKey(now),
    tradesToday: 0,
    haltedReason: "",
    equityCurve: [{ t: now, equity: bal }],
    logs: [
      {
        t: now,
        level: "info",
        msg: `Bot initialized in ${config.mode} mode — ${config.symbol} ${config.timeframe}, balance $${bal}, goal $${config.goal}`,
      },
    ],
    lastSignal: null,
    lastPrice: 0,
    lastTickAt: 0,
    lastEntryCandleTime: 0,
    createdAt: now,
  };
}

export async function loadState(): Promise<BotState> {
  const { store } = storageBackend();
  const s = await store.load();
  return s ?? freshState();
}

export async function saveState(state: BotState): Promise<void> {
  await storageBackend().store.save(state);
}
