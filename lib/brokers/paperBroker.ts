// Paper broker: simulates fills at the reference price (+ modeled slippage).
// Used in TEST mode. Uses real Binance prices (passed by the engine) but sends no orders.

import { applySlippage } from "../risk";
import type { Side } from "../types";
import type { Broker, CloseResult, OpenResult } from "./types";

export const paperBroker: Broker = {
  name: "paper",
  async open(side: Side, qty: number, refPrice: number): Promise<OpenResult> {
    return { fillPrice: applySlippage(refPrice, side, true), qty };
  },
  async close(side: Side, _qty: number, refPrice: number): Promise<CloseResult> {
    return { fillPrice: applySlippage(refPrice, side, false) };
  },
};
