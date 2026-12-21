// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Links in Chat-Nachrichten erkennen (ohne React, damit testbar).
import { find } from "linkifyjs";
import { extractPageSlugId } from "@/lib/utils.tsx";

export type ChatTextPart =
  | { kind: "text"; text: string }
  | { kind: "page"; text: string; pageId: string; hash: string }
  | { kind: "internal"; text: string; path: string }
  | { kind: "external"; text: string; url: string };

/** Seiten-ID aus /s/<Bereich>/p/<Seite> oder /p/<Seite>, sonst null. */
export function pageIdFromPath(pathname: string): string | null {
  const m = pathname.match(/^\/(?:s\/[^/]+\/)?p\/([^/]+)\/?$/);
  if (!m) return null;
  let slug: string;
  try {
    slug = decodeURIComponent(m[1]);
  } catch {
    return null;
  }
  const id = extractPageSlugId(slug);
  return id && /^[A-Za-z0-9-]{1,40}$/.test(id) ? id : null;
}

/**
 * Nur Adressen mit http(s)://, www. oder einem Pfad gelten als Link. Sonst
 * würden Dateinamen wie "main.py" oder "readme.md" zu Links (.py/.md sind
 * echte Länder-Endungen).
 */
function looksLikeLink(value: string) {
  return /^(https?:\/\/|www\.)/i.test(value) || /^[^/\s]+\.[a-z]{2,}\/\S+/i.test(value);
}

export function splitChatText(text: string, origin: string): ChatTextPart[] {
  const parts: ChatTextPart[] = [];
  const pushText = (s: string) => {
    if (s) parts.push({ kind: "text", text: s });
  };
  let pos = 0;
  for (const link of find(text, "url", { defaultProtocol: "https" })) {
    if (!looksLikeLink(link.value)) continue;
    let url: URL;
    try {
      url = new URL(link.href);
    } catch {
      continue;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;
    pushText(text.slice(pos, link.start));
    pos = link.end;
    if (url.origin === origin) {
      const pageId = pageIdFromPath(url.pathname);
      if (pageId) {
        parts.push({ kind: "page", text: link.value, pageId, hash: url.hash });
      } else {
        parts.push({
          kind: "internal",
          text: link.value,
          path: url.pathname + url.search + url.hash,
        });
      }
    } else {
      parts.push({ kind: "external", text: link.value, url: url.href });
    }
  }
  pushText(text.slice(pos));
  return parts;
}

/** Video-ID und Startzeit aus einer YouTube-Adresse (watch, youtu.be, shorts, live, embed). */
export function parseYoutube(href: string): { id: string; start: number } | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  let id: string | null | undefined = null;
  if (host === "youtu.be") {
    id = url.pathname.split("/")[1];
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else id = url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1];
  }
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  const raw = url.searchParams.get("t") ?? url.searchParams.get("start") ?? "";
  const m = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  const start = m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
  return { id, start };
}
