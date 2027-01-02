// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Videodateien und direkte Streams (HLS per hls.js). Nur relative Importe, auch für die Client-App. */
import { useEffect, useRef } from "react";
import { isHlsUrl } from "@docmost/editor-ext";

const PROBE_TIMEOUT_MS = 10_000;
/** Steht das Bild so lange, gilt der Stream als beendet */
const STALL_MS = 30_000;

export interface DirectProbe {
  live: boolean;
  /** Inhalt der Wiedergabeliste: ändert er sich nicht mehr, läuft der Stream nicht mehr */
  fingerprint?: string;
}

async function fetchText(url: string, signal: AbortSignal) {
  const res = await fetch(url, { signal, cache: "no-store", credentials: "omit" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return { text: await res.text(), url: res.url || url };
}

async function probeHls(url: string): Promise<DirectProbe> {
  const signal = AbortSignal.timeout(PROBE_TIMEOUT_MS);
  let list = await fetchText(url, signal);
  if (!/^\s*#EXTM3U/.test(list.text)) return { live: false };
  if (list.text.includes("#EXT-X-STREAM-INF")) {
    const lines = list.text.split(/\r?\n/);
    const at = lines.findIndex((l) => l.startsWith("#EXT-X-STREAM-INF"));
    const variant = lines.slice(at + 1).find((l) => l.trim() && !l.startsWith("#"));
    if (!variant) return { live: false };
    list = await fetchText(new URL(variant.trim(), list.url).href, signal);
  }
  return { live: list.text.includes("#EXTINF") && !list.text.includes("#EXT-X-ENDLIST"), fingerprint: list.text };
}

/** Andere Formate: Der Browser lädt an, ob etwas kommt. */
function probeMedia(url: string): Promise<DirectProbe> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const done = (live: boolean) => {
      window.clearTimeout(timer);
      v.onloadedmetadata = v.onerror = null;
      v.removeAttribute("src");
      v.load();
      resolve({ live });
    };
    const timer = window.setTimeout(() => done(false), PROBE_TIMEOUT_MS);
    v.onloadedmetadata = () => done(true);
    v.onerror = () => done(false);
    v.preload = "metadata";
    v.muted = true;
    v.src = url;
  });
}

/** `native`: Client-App, dort darf nur das Video-Element selbst fremde Adressen laden (CSP). */
export async function probeDirect(url: string, native = false): Promise<DirectProbe> {
  if (native || !isHlsUrl(url)) return probeMedia(url);
  try {
    return await probeHls(url);
  } catch {
    return { live: false };
  }
}

type Props = {
  url: string;
  title: string;
  live?: boolean;
  native?: boolean;
  autoplay: boolean;
  muted: boolean;
  loop?: boolean;
  /** Lässt sich nicht abspielen; bei Streams auch: ist zu Ende oder steht */
  onFail: () => void;
  onEnded?: () => void;
  /** Läuft seit einer Weile ohne Fehler */
  onSteady?: () => void;
};

export function DirectVideo({ url, title, live, native, autoplay, muted, loop, onFail, onEnded, onSteady }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const on = useRef({ onFail, onEnded, onSteady });
  on.current = { onFail, onEnded, onSteady };

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    let hls: any = null;
    let gone = false;
    let failed = false;
    const fail = () => {
      if (gone || failed) return;
      failed = true;
      on.current.onFail();
    };
    const attach = async () => {
      if (native || !isHlsUrl(url)) {
        v.src = url;
        return;
      }
      const { default: Hls } = await import("hls.js");
      if (gone) return;
      if (!Hls.isSupported()) {
        // Safari, iPad und iPhone spielen HLS selbst
        v.src = url;
        return;
      }
      hls = new Hls({ enableWorker: true });
      let recovered = false;
      hls.on(Hls.Events.ERROR, (_e: unknown, data: any) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
          recovered = true;
          hls.recoverMediaError();
        } else fail();
      });
      hls.loadSource(url);
      hls.attachMedia(v);
    };
    v.addEventListener("error", fail);
    attach().catch(fail);

    let at = -1;
    let since = Date.now();
    let steady = 0;
    const watch = window.setInterval(() => {
      if (v.paused || document.visibilityState !== "visible") since = Date.now();
      else if (v.currentTime !== at) {
        at = v.currentTime;
        since = Date.now();
        if (++steady === 6) on.current.onSteady?.();
      } else if (live && Date.now() - since > STALL_MS) fail();
    }, 5_000);

    return () => {
      gone = true;
      window.clearInterval(watch);
      v.removeEventListener("error", fail);
      hls?.destroy();
      v.removeAttribute("src");
      v.load();
    };
  }, [url, live, native]);

  return (
    <video
      ref={ref}
      title={title}
      controls
      playsInline
      autoPlay={autoplay}
      muted={muted}
      loop={loop && !live}
      onEnded={() => (live ? on.current.onFail() : on.current.onEnded?.())}
    />
  );
}
