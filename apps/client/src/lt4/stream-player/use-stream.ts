// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Hält den Stand eines Streams aktuell (nur relative Importe, auch für die Client-App). */
import { useCallback, useEffect, useRef, useState } from "react";
import { type StreamLiveResult, type StreamRef, isLiveSource } from "@docmost/editor-ext";
import { probeDirect } from "./direct-video";

/** Meldet ein laufender Stream "offline", wird nach dieser Zeit nochmal gefragt. */
const CONFIRM_MS = 15_000;
const MAX_FAILS = 3;

const now = () => new Date().toISOString();

export function useStream(
  ref: StreamRef | null,
  refreshSec: number,
  lookup: (() => Promise<StreamLiveResult>) | null,
  native: boolean,
) {
  const [result, setResult] = useState<StreamLiveResult | null>(null);
  const [checking, setChecking] = useState(false);
  const key = ref ? `${ref.platform}|${ref.id}` : "";
  const direct = ref?.platform === "direct" ? ref.id : null;
  const usable = isLiveSource(ref);

  const run = useRef(0);
  const shown = useRef<StreamLiveResult | null>(null);
  const confirm = useRef(0);
  const misses = useRef(0);
  const stale = useRef<string | undefined>(undefined);
  const fails = useRef(0);
  const ask = useRef(lookup);
  ask.current = lookup;

  const check = useCallback(async () => {
    if (!usable) return;
    const id = ++run.current;
    window.clearTimeout(confirm.current);
    setChecking(true);
    let next: StreamLiveResult;
    try {
      if (direct) {
        const p = await probeDirect(direct, native);
        const live = p.live && fails.current < MAX_FAILS && (!p.fingerprint || p.fingerprint !== stale.current);
        next = { status: live ? "live" : "offline", checkedAt: now() };
      } else if (ask.current) next = await ask.current();
      else next = { status: "unknown", checkedAt: now() };
    } catch {
      next = { status: "unknown", error: "unavailable", checkedAt: now() };
    }
    if (id !== run.current) return;
    setChecking(false);
    const before = shown.current?.status;
    if (next.status === "unknown" && before && before !== "unknown") return;
    // Ein einzelner Aussetzer soll niemandem den laufenden Stream wegnehmen
    if (next.status === "offline" && before === "live" && ++misses.current < 2) {
      confirm.current = window.setTimeout(() => void check(), CONFIRM_MS);
      return;
    }
    misses.current = 0;
    shown.current = next;
    setResult(next);
  }, [key, usable, native]);

  useEffect(() => {
    shown.current = null;
    misses.current = 0;
    fails.current = 0;
    stale.current = undefined;
    setResult(null);
    void check();
    return () => {
      run.current++;
      window.clearTimeout(confirm.current);
    };
  }, [check]);

  useEffect(() => {
    if (!usable || refreshSec <= 0) return;
    let last = Date.now();
    const tick = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < refreshSec * 900) return;
      last = Date.now();
      void check();
    };
    const timer = window.setInterval(tick, refreshSec * 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [check, refreshSec, usable]);

  /** Der direkte Stream ist abgebrochen oder steht: bis sich etwas ändert, gilt er als offline. */
  const failed = useCallback(async () => {
    fails.current++;
    run.current++;
    const offline: StreamLiveResult = { status: "offline", checkedAt: now() };
    shown.current = offline;
    setChecking(false);
    setResult(offline);
    if (direct) stale.current = (await probeDirect(direct, native)).fingerprint;
  }, [direct, native]);

  const steady = useCallback(() => {
    fails.current = 0;
  }, []);

  /** Von Hand prüfen, auch nach mehreren Fehlschlägen */
  const recheck = useCallback(() => {
    fails.current = 0;
    void check();
  }, [check]);

  return { result, checking, recheck, failed, steady };
}
