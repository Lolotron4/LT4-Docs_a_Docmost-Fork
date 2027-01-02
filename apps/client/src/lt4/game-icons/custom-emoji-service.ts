// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { post } from "@/lt4/common/request";
import { type CustomEmoji, setCustomEmojis } from "./custom-emojis";

const KEY = ["lt4-emojis"];

export function useCustomEmojis() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await post<{ items: CustomEmoji[] }>("/lt4-emojis/list")).items,
    // Neue Emojis anderer sollen ohne Neuladen der Seite erscheinen
    refetchOnWindowFocus: true,
    refetchInterval: 5 * 60_000,
    staleTime: 30_000,
  });
}

/** Lädt die eigenen Emojis einmal für die ganze App. */
export function CustomEmojiLoader() {
  const { data } = useCustomEmojis();
  useEffect(() => {
    if (data) setCustomEmojis(data);
  }, [data]);
  return null;
}

export const createCustomEmoji = (name: string, image: string) =>
  post<CustomEmoji>("/lt4-emojis/create", { name, image });
export const updateCustomEmoji = (id: string, data: { name?: string; hidden?: boolean }) =>
  post<void>("/lt4-emojis/update", { id, ...data });
export const deleteCustomEmoji = (id: string) => post<void>("/lt4-emojis/delete", { id });

export const CUSTOM_EMOJI_KEY = KEY;
export const EMOJI_SIZE = 128;
export const EMOJI_NAME = /^[\p{L}\p{N}_-]{2,32}$/u;

/** Dateiname -> erlaubter Name, notfalls mit Nummer */
export function emojiNameFrom(fileName: string, taken: Iterable<string>): string {
  const used = new Set(Array.from(taken, (n) => n.toLowerCase()));
  const base =
    fileName
      .replace(/\.[^.]+$/, "")
      .normalize("NFC")
      .replace(/[^\p{L}\p{N}_-]+/gu, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 28)
      .padEnd(2, "_") || "emoji";
  const start = base === "__" ? "emoji" : base;
  let name = start;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${start}_${n}`;
  return name;
}

/** Bild auf 128 x 128 verkleinern (mit Rand statt Verzerrung), als PNG in base64. */
export async function toEmojiPng(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // SVG ohne feste Größe meldet 0
    const w = img.naturalWidth || EMOJI_SIZE;
    const h = img.naturalHeight || EMOJI_SIZE;
    const k = EMOJI_SIZE / Math.max(w, h);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = EMOJI_SIZE;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (EMOJI_SIZE - w * k) / 2, (EMOJI_SIZE - h * k) / 2, w * k, h * k);
    return canvas.toDataURL("image/png").split(",")[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}
