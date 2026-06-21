// Live broker: places real MARKET orders on Binance (spot). Used only in LIVE mode
// with LIVE_CONFIRMED=true and valid API keys. SHORT is not supported on spot.

import { placeMarketOrder } from "../binance";
import type { Side } from "../types";
import type { Broker, CloseResult, OpenResult } from "./types";

function avgFill(
  cummQuote: string,
  executed: string,
  fallback: number
): number {
  const q = Number(cummQuote);
  const e = Number(executed);
  if (e > 0 && q > 0) return q / e;
  return fallback;
}

export const liveBroker: Broker = {
  name: "live-binance",
  async open(side: Side, qty: number, refPrice: number): Promise<OpenResult> {
    if (side === "SHORT") {
      throw new Error("SHORT not supported on spot LIVE broker");
    }
    const r = await placeMarketOrder("BUY", qty);
    return {
      fillPrice: avgFill(r.cummulativeQuoteQty, r.executedQty, refPrice),
      qty: Number(r.executedQty) || qty,
      orderId: String(r.orderId),
    };
  },
  async close(side: Side, qty: number, refPrice: number): Promise<CloseResult> {
    if (side === "SHORT") {
      throw new Error("SHORT not supported on spot LIVE broker");
    }
    const r = await placeMarketOrder("SELL", qty);
    return {
      fillPrice: avgFill(r.cummulativeQuoteQty, r.executedQty, refPrice),
      orderId: String(r.orderId),
    };
  },
};
