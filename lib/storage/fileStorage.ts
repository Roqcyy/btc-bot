// JSON-file storage. Persists across restarts on a normal server / VPS / local dev.
// On Vercel it falls back to /tmp, which is ephemeral and NOT shared between
// serverless invocations — use Upstash Redis there (see storage/index.ts).

import { promises as fs } from "fs";
import path from "path";
import type { BotState } from "../types";

const dir =
  process.env.DATA_DIR ||
  (process.env.VERCEL ? "/tmp" : path.join(process.cwd(), "data"));
const file = path.join(dir, "botstate.json");

export const fileStorage = {
  async load(): Promise<BotState | null> {
    try {
      const txt = await fs.readFile(file, "utf8");
      return JSON.parse(txt) as BotState;
    } catch (e: unknown) {
      if ((e as NodeJS.ErrnoException)?.code === "ENOENT") return null;
      throw e;
    }
  },
  async save(state: BotState): Promise<void> {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(file, JSON.stringify(state), "utf8");
  },
};
