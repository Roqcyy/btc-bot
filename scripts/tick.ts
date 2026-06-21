// Run a single engine tick from the command line:  npm run tick
// Loads .env (if present) then executes one decision cycle. Handy for local cron.

import { promises as fs } from "fs";
import path from "path";

async function loadEnv() {
  try {
    const txt = await fs.readFile(path.join(process.cwd(), ".env"), "utf8");
    for (const line of txt.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const key = m[1];
      let val = m[2];
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
  } catch {
    // no .env file — rely on real environment
  }
}

async function main() {
  await loadEnv();
  // Import AFTER env is loaded so config picks it up.
  const { runTick } = await import("../lib/engine");
  const { state, actions, storage } = await runTick();
  console.log(
    JSON.stringify(
      {
        mode: state.mode,
        running: state.running,
        storage,
        price: state.lastPrice,
        equity: Number(state.equity.toFixed(2)),
        openPositions: state.positions.length,
        tradesToday: state.tradesToday,
        signal: state.lastSignal?.side,
        checklistPassed: state.lastSignal?.checklist?.passed,
        actions,
      },
      null,
      2
    )
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
