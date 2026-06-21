// Read-only state for the dashboard.

import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { loadState, storageBackend } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const state = await loadState();
  return NextResponse.json({
    state,
    meta: {
      symbol: config.symbol,
      timeframe: config.timeframe,
      startBalance: config.startBalance,
      goal: config.goal,
      maxTradesPerDay: config.maxTradesPerDay,
      maxConcurrent: config.maxConcurrent,
      riskPerTradePct: config.riskPerTradePct,
      rrTarget: config.rrTarget,
      rrMin: config.rrMin,
      rrMax: config.rrMax,
      allowShort: config.allowShort,
      dailyMaxLossPct: config.dailyMaxLossPct,
      maxDrawdownPct: config.maxDrawdownPct,
      breakevenAtR: config.breakevenAtR,
      trailEnabled: config.trailEnabled,
      trailAtrMult: config.trailAtrMult,
      mode: config.mode,
      liveConfirmed: config.liveConfirmed,
      storage: storageBackend().name,
      strategy: "Trend + Support/Resistance + RSI + Volume (4/4 confluence)",
    },
  });
}
