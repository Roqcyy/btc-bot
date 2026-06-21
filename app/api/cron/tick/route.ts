// Cron endpoint — call this every minute from an external cron (cron-job.org),
// GitHub Actions, or Vercel Cron. Protected by CRON_SECRET when set.
//
//   GET/POST /api/cron/tick?key=YOUR_CRON_SECRET
//   or header:  Authorization: Bearer YOUR_CRON_SECRET

import { NextRequest, NextResponse } from "next/server";
import { config } from "@/lib/config";
import { runTick } from "@/lib/engine";
import { acquireLock, releaseLock } from "@/lib/lock";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: NextRequest): boolean {
  if (!config.cronSecret) return true; // no secret configured → allow (dev)
  const url = new URL(req.url);
  const key = url.searchParams.get("key") || url.searchParams.get("secret") || "";
  const auth = req.headers.get("authorization") || "";
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const xheader = req.headers.get("x-cron-secret") || "";
  return [key, bearer, xheader].includes(config.cronSecret);
}

async function handle(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  if (!(await acquireLock())) {
    return NextResponse.json({ ok: true, skipped: "another tick is running" });
  }
  try {
    const { state, actions, storage } = await runTick();
    return NextResponse.json({
      ok: true,
      at: state.lastTickAt,
      mode: state.mode,
      running: state.running,
      storage,
      price: state.lastPrice,
      equity: Number(state.equity.toFixed(2)),
      cash: Number(state.cash.toFixed(2)),
      openPositions: state.positions.length,
      tradesToday: state.tradesToday,
      haltedReason: state.haltedReason || undefined,
      signal: state.lastSignal?.side ?? "NONE",
      checklistPassed: state.lastSignal?.checklist?.passed ?? 0,
      actions,
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: (e as Error).message },
      { status: 500 }
    );
  } finally {
    await releaseLock();
  }
}

export const GET = handle;
export const POST = handle;
