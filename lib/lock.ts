// Lightweight distributed lock to stop overlapping cron ticks from running at once
// (e.g. external cron + Vercel cron firing together). Uses Upstash Redis SET NX EX.
// When Redis isn't configured (file/memory mode = single instance) it's a no-op.

const url = process.env.UPSTASH_REDIS_REST_URL || "";
const token = process.env.UPSTASH_REDIS_REST_TOKEN || "";
const KEY = process.env.LOCK_KEY || "botlock";

async function cmd(args: (string | number)[]): Promise<unknown> {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Upstash cmd ${res.status}`);
  return (await res.json()) as { result: unknown };
}

/** Try to acquire the lock. Returns true if acquired (or if no lock backend). */
export async function acquireLock(ttlSec = 50): Promise<boolean> {
  if (!url || !token) return true; // single-instance: no lock needed
  try {
    const r = (await cmd(["SET", KEY, String(Date.now()), "NX", "EX", String(ttlSec)])) as {
      result: string | null;
    };
    return r.result === "OK";
  } catch {
    // On lock backend error, don't block trading.
    return true;
  }
}

export async function releaseLock(): Promise<void> {
  if (!url || !token) return;
  try {
    await cmd(["DEL", KEY]);
  } catch {
    /* ignore */
  }
}
