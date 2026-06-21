"use client";

import { useEffect, useState } from "react";

export default function Controls({
  running,
  onChanged,
}: {
  running: boolean;
  onChanged: () => void;
}) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    setKey(localStorage.getItem("cronSecret") || "");
  }, []);

  async function act(action: "start" | "pause" | "reset") {
    if (action === "reset" && !confirm("Бүх state-ийг устгаж эхнээс эхлүүлэх үү?")) {
      return;
    }
    setBusy(action);
    setMsg("");
    localStorage.setItem("cronSecret", key);
    try {
      const res = await fetch("/api/bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, key }),
      });
      const j = await res.json();
      if (!res.ok || !j.ok) {
        setMsg(`Алдаа: ${j.error || res.status}`);
      } else {
        setMsg("OK");
        onChanged();
      }
    } catch (e) {
      setMsg(`Алдаа: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  async function tickNow() {
    setBusy("tick");
    setMsg("");
    localStorage.setItem("cronSecret", key);
    try {
      const res = await fetch(
        `/api/cron/tick${key ? `?key=${encodeURIComponent(key)}` : ""}`,
        { method: "POST" }
      );
      const j = await res.json();
      if (!res.ok || !j.ok) {
        setMsg(`Алдаа: ${j.error || res.status}`);
      } else {
        setMsg(j.actions?.length ? j.actions.join(", ") : "tick OK");
        onChanged();
      }
    } catch (e) {
      setMsg(`Алдаа: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-xl border border-border bg-panel p-3 sm:p-4">
      <div className="mb-2 text-xs uppercase tracking-wide text-muted">Удирдлага</div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="CRON_SECRET (хэрэв тохируулсан бол)"
          className="w-full rounded-lg border border-border bg-panel2 px-3 py-2 text-sm outline-none focus:border-accent sm:max-w-[260px]"
        />
        <div className="flex gap-2">
          <button
            onClick={() => act("start")}
            disabled={busy !== null || running}
            className="rounded-lg bg-up/20 px-3 py-2 text-sm font-medium text-up disabled:opacity-40"
          >
            ▶ Эхлүүлэх
          </button>
          <button
            onClick={() => act("pause")}
            disabled={busy !== null || !running}
            className="rounded-lg bg-yellow-500/20 px-3 py-2 text-sm font-medium text-yellow-400 disabled:opacity-40"
          >
            ⏸ Зогсоох
          </button>
          <button
            onClick={() => act("reset")}
            disabled={busy !== null}
            className="rounded-lg bg-down/20 px-3 py-2 text-sm font-medium text-down disabled:opacity-40"
          >
            ⟲ Reset
          </button>
          <button
            onClick={tickNow}
            disabled={busy !== null}
            className="rounded-lg bg-accent/20 px-3 py-2 text-sm font-medium text-accent disabled:opacity-40"
          >
            ⚡ Tick
          </button>
        </div>
        {msg ? <span className="text-xs text-muted">{msg}</span> : null}
      </div>
    </div>
  );
}
