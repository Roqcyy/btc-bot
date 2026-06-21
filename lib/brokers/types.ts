import type { Side } from "../types";

export interface OpenResult {
  fillPrice: number;
  qty: number;
  orderId?: string;
}

export interface CloseResult {
  fillPrice: number;
  orderId?: string;
}

export interface Broker {
  name: string;
  /** Open a position. `refPrice` is the current market price. */
  open(side: Side, qty: number, refPrice: number): Promise<OpenResult>;
  /** Close a position. `refPrice` is the intended exit price (SL/TP level). */
  close(side: Side, qty: number, refPrice: number): Promise<CloseResult>;
}
