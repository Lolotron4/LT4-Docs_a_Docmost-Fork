// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Wohin gehen die Anfragen der Mini-Games?
 * - mit Konto: an den Server (/lt4-games/…); die Client-App beantwortet sie im Gerät (ihr api-client)
 * - Gast, eigenes Spiel: bleibt im Browser (guest/index.ts), der Server erfährt nichts davon
 * - Gast, gemeinsames Spiel einer geteilten Seite: an den Server, mit der Seite als Ausweis
 */
import api from "@/lib/api-client";
import { guestPlace } from "./place";

const send = async <T>(url: string, body: object): Promise<T> => (await api.post<T>(url, body)).data;

/** Spiel-ID -> Seite, zu deren Block es gehört */
const pages = new Map<string, string>();
export const pageOf = (id: string) => pages.get(id);

export async function gamePost<T>(path: string, body: Record<string, any> = {}): Promise<T> {
  if (!guestPlace()) return send<T>(`/lt4-games/${path}`, body);
  const pageId = pages.get(body.id);
  if (!pageId) return (await import("./guest")).guestPost<T>(path, body);
  if (path.startsWith("saves/")) throw new Error("This game cannot be saved");
  return send<T>(`/lt4-page-games/guest/${path}`, { ...body, pageId });
}

/** Gemeinsames Spiel eines Blocks: state, watch, open */
export async function pagePost<T extends { game: { id: string } | null }>(path: "state" | "watch" | "open", body: { pageId: string; blockId: string; [key: string]: unknown }): Promise<T> {
  const res = await send<T>(guestPlace() ? `/lt4-page-games/guest/${path}` : `/lt4-games/page/${path}`, body);
  if (res.game) pages.set(res.game.id, body.pageId);
  return res;
}

export const guestSettings = () => send<{ gamesEnabled: boolean; disabledGames: string[] }>("/lt4-page-games/guest/settings", {});
