// In-memory storage. Only persists within a single running process (local dev).
// NOT suitable for Vercel serverless (each invocation may be a fresh instance).

import type { BotState } from "../types";

let mem: BotState | null = null;

export const memoryStorage = {
  async load(): Promise<BotState | null> {
    return mem;
  },
  async save(state: BotState): Promise<void> {
    mem = state;
  },
};
