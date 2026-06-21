// Upstash Redis (REST) storage — serverless-friendly, persistent, free tier.
// Activated automatically when UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN are set.

import type { BotState } from "../types";

const url = process.env.UPSTASH_REDIS_REST_URL || "";
const token = process.env.UPSTASH_REDIS_REST_TOKEN || "";
const KEY = process.env.STATE_KEY || "botstate:v1";

function auth() {
  return { Authorization: `Bearer ${token}` };
}

export const redisStorage = {
  async load(): Promise<BotState | null> {
    const res = await fetch(`${url}/get/${encodeURIComponent(KEY)}`, {
      headers: auth(),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Upstash GET ${res.status}`);
    const j = (await res.json()) as { result: string | null };
    return j.result ? (JSON.parse(j.result) as BotState) : null;
  },
  async save(state: BotState): Promise<void> {
    const res = await fetch(`${url}/set/${encodeURIComponent(KEY)}`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify(state),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Upstash SET ${res.status}`);
  },
};
