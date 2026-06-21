// Bot control: start / pause / reset. Protected by CRON_SECRET (when set).
// Mode (TEST/LIVE) is intentionally controlled only by env vars for safety, not here.
//
//   POST /api/bot   body: { action: "start" | "pause" | "reset", key?: string }

import { NextRequest, NextResponse } from "next/server";
import { config } from "@/lib/config";
import { freshState, loadState, saveState } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(req: NextRequest, bodyKey?: string): boolean {
  if (!config.cronSecret) return true;
  const auth = req.headers.get("authorization") || "";
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const xheader = req.headers.get("x-cron-secret") || "";
  return [bodyKey || "", bearer, xheader].includes(config.cronSecret);
}

export async function POST(req: NextRequest) {
  let body: { action?: string; key?: string } = {};
  try {
    body = await req.json();
  } catch {
    // allow empty body
  }
  if (!authorized(req, body.key)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const action = (body.action || "").toLowerCase();
  if (action === "reset") {
    const s = freshState();
    await saveState(s);
    return NextResponse.json({ ok: true, action, running: s.running });
  }

  const state = await loadState();
  if (action === "start") {
    state.running = true;
    state.logs.unshift({ t: Date.now(), level: "info", msg: "Bot started (web)" });
  } else if (action === "pause") {
    state.running = false;
    state.logs.unshift({ t: Date.now(), level: "info", msg: "Bot paused (web)" });
  } else {
    return NextResponse.json(
      { ok: false, error: `unknown action: ${action}` },
      { status: 400 }
    );
  }
  await saveState(state);
  return NextResponse.json({ ok: true, action, running: state.running });
}
