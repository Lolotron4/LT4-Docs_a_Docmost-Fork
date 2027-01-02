// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { useQuery } from "@tanstack/react-query";
import api from "@/lib/api-client";
import { post } from "@/lt4/common/request";

export interface ISticker {
  id: string;
  name: string;
  width: number;
  height: number;
  hidden: boolean;
  /** null = keine Gruppe */
  groupId: string | null;
  creatorName?: string | null;
}

export interface IStickerGroup {
  id: string;
  name: string;
}

export interface IStickerList {
  groups: IStickerGroup[];
  items: ISticker[];
}

export const STICKERS_KEY = ["lt4-stickers"];
export const MAX_STICKER_NAME = 40;

export function useStickers() {
  return useQuery({
    queryKey: STICKERS_KEY,
    queryFn: () => post<IStickerList>("/lt4-stickers/list"),
    staleTime: 30_000,
  });
}

export const stickerUrl = (id: string) => `/api/lt4-stickers/image/${id}`;

export async function createSticker(name: string, image: Blob, groupId: string | null) {
  const fd = new FormData();
  fd.append("name", name);
  if (groupId) fd.append("groupId", groupId);
  fd.append("file", image, "sticker");
  const res = await api.post<ISticker>("/lt4-stickers/create", fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
}
export const updateSticker = (id: string, data: { name?: string; hidden?: boolean; groupId?: string | null }) =>
  post<void>("/lt4-stickers/update", { id, ...data });
export const deleteSticker = (id: string) => post<void>("/lt4-stickers/delete", { id });

export const createStickerGroup = (name: string) =>
  post<IStickerGroup>("/lt4-stickers/groups/create", { name });
export const renameStickerGroup = (id: string, name: string) =>
  post<void>("/lt4-stickers/groups/rename", { id, name });
export const orderStickerGroups = (ids: string[]) => post<void>("/lt4-stickers/groups/order", { ids });
export const deleteStickerGroup = (id: string) => post<void>("/lt4-stickers/groups/delete", { id });

/** Sticker je Gruppe in deren Reihenfolge, zuletzt die ohne Gruppe (group = null). */
export function groupStickers(groups: IStickerGroup[], items: ISticker[]) {
  return [...groups, null].map((group) => ({
    group,
    items: items.filter((s) => s.groupId === (group?.id ?? null)),
  }));
}

// ------------------------------------------------------- Zuletzt benutzt

const RECENT_KEY = "lt4-stickers-recent";
const MAX_RECENT = 6;

/** Ids auf diesem Gerät, neueste zuerst */
export function recentStickers(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function rememberSticker(id: string) {
  try {
    const ids = [id, ...recentStickers().filter((x) => x !== id)].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(ids));
  } catch {
    // Speicher gesperrt: dann eben ohne
  }
}
