// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Server-Abfragen zu Webradio-Adressen (Musik-Block und Musik im Voice-Chat).
import api from "@/lib/api-client";
import i18n from "@/i18n.ts";
import type { MusicStreamInfo } from "./music-dialogs";

export async function inspectStream(url: string): Promise<MusicStreamInfo> {
  try {
    const res: any = await api.post("/music/inspect", { url });
    return res.data as MusicStreamInfo;
  } catch (e: any) {
    const raw = e?.response?.data?.message;
    const msg = typeof raw === "string" ? raw : "";
    const http = /HTTP (\d+)/.exec(msg);
    throw new Error(
      http
        ? i18n.t("The address answered with HTTP {{status}}.", { status: http[1] })
        : i18n.t(msg || "The address could not be checked."),
    );
  }
}

const nowPlayingCache = new Map<string, { at: number; title: string | null }>();

export async function streamNowPlaying(url: string): Promise<string | null> {
  const hit = nowPlayingCache.get(url);
  if (hit && Date.now() - hit.at < 15_000) return hit.title;
  try {
    const res: any = await api.post("/music/now-playing", { url });
    const title = (res.data?.title as string) || null;
    nowPlayingCache.set(url, { at: Date.now(), title });
    return title;
  } catch {
    return null;
  }
}
