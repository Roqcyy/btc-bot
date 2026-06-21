import { config } from "../config";
import { liveBroker } from "./liveBroker";
import { paperBroker } from "./paperBroker";
import type { Broker } from "./types";

export type { Broker, OpenResult, CloseResult } from "./types";

export interface BrokerChoice {
  broker: Broker;
  mode: "TEST" | "LIVE";
  note: string;
}

/**
 * Decide which broker to use. LIVE requires ALL of:
 *   BOT_MODE=LIVE, LIVE_CONFIRMED=true, and Binance key+secret present.
 * Otherwise we fall back to the paper broker (safe by default).
 */
export function getBroker(): BrokerChoice {
  if (config.mode === "LIVE") {
    if (config.liveConfirmed && config.binanceKey && config.binanceSecret) {
      return { broker: liveBroker, mode: "LIVE", note: "live orders enabled" };
    }
    return {
      broker: paperBroker,
      mode: "TEST",
      note: "LIVE requested but not confirmed/keys missing → staying in paper mode",
    };
  }
  return { broker: paperBroker, mode: "TEST", note: "paper trading" };
}
