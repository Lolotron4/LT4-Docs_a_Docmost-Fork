// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Alle App-Daten als .lt4app exportieren und einlesen: Notizbuch, Bilder, Datenbanken, Antworten in Blöcken, Spielstände
// und Ansichts-Einstellungen. Das Ver- und Entschlüsseln macht src-tauri/src/transfer.rs.
import { open } from "@tauri-apps/plugin-dialog";
import { holdWrites, isMobileApp, saveFile, transfer } from "./native";
import { SECURE_PREFIX } from "./secure-kv";
import type { NotebookState, TransferInfo } from "./types";

export const MIN_PASSWORD = 8;

/** Was die Oberfläche in die Datei dazulegt */
export interface TransferMeta {
  spaces: number;
  pages: number;
  attachments: number;
  /** localStorage: Farbschema, Spieleliste, Lautstärke … */
  prefs: Record<string, string>;
}

export function buildMeta(state: NotebookState, store: Storage): TransferMeta {
  const prefs: Record<string, string> = {};
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i)!;
    // Antworten liegen im Tresor und sind darüber schon dabei
    if (!key.startsWith(SECURE_PREFIX)) prefs[key] = store.getItem(key) ?? "";
  }
  return { spaces: state.spaces.length, pages: state.pages.length, attachments: state.attachments.length, prefs };
}

export function parseMeta(raw: string | null): TransferMeta | null {
  if (!raw) return null;
  try {
    const m = JSON.parse(raw);
    const num = (v: unknown) => (typeof v === "number" ? v : 0);
    const prefs = Object.entries(m?.prefs ?? {}).filter((e): e is [string, string] => typeof e[1] === "string");
    return { spaces: num(m?.spaces), pages: num(m?.pages), attachments: num(m?.attachments), prefs: Object.fromEntries(prefs) };
  } catch {
    return null;
  }
}

export function applyPrefs(prefs: Record<string, string>, store: Storage) {
  store.clear();
  for (const [k, v] of Object.entries(prefs)) store.setItem(k, v);
}

/** Kommt die Datei aus einer neueren App? Die letzte Stelle zählt nicht, sie ist bei Test-Versionen die Laufnummer. */
export function isNewerApp(file: string, installed: string): boolean {
  const [a, b] = [file, installed].map((v) => v.split(".").map((n) => parseInt(n, 10) || 0));
  return a[0] !== b[0] ? a[0] > b[0] : (a[1] ?? 0) > (b[1] ?? 0);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** null, wenn der Speicherdialog abgebrochen wurde. Offene Änderungen vorher speichern. */
export async function exportAppData(state: NotebookState, password: string | null) {
  const d = new Date();
  const saved = await saveFile(
    {
      title: "App-Daten speichern",
      defaultPath: `LT4-Docs-App-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.lt4app`,
      filters: [{ name: "LT4-Docs App-Daten", extensions: ["lt4app"] }],
    },
    (path) => transfer.export(path, password, JSON.stringify(buildMeta(state, localStorage))),
  );
  return saved && { path: saved.path, ...saved.result };
}

/** Gewählte Datei; info.meta fehlt, solange das Passwort fehlt. */
export interface PickedFile {
  path: string;
  password: string | null;
  info: TransferInfo;
}

export async function pickAppData(): Promise<PickedFile | null> {
  const path = await open({
    title: "App-Daten einlesen",
    multiple: false,
    // Android und iOS kennen die Endung nicht und würden die Datei sonst ausgrauen
    filters: isMobileApp() ? undefined : [{ name: "LT4-Docs App-Daten", extensions: ["lt4app"] }],
  });
  if (!path || Array.isArray(path)) return null;
  return { path, password: null, info: await transfer.inspect(path, null) };
}

/** Passwort prüfen, ohne etwas zu ändern */
export async function unlockAppData(file: PickedFile, password: string): Promise<PickedFile> {
  return { ...file, password, info: await transfer.inspect(file.path, password) };
}

/** Ersetzt alles im (entsperrten) Tresor und lädt die Oberfläche neu. Bei einem Fehler bleibt der alte Stand. */
export async function importAppData(file: PickedFile) {
  const release = holdWrites();
  try {
    await transfer.import(file.path, file.password);
  } catch (e) {
    release();
    throw e;
  }
  const meta = parseMeta(file.info.meta);
  if (meta) applyPrefs(meta.prefs, localStorage);
  // Ohne release(): Alles, was noch im Speicher wartet, gehört zum alten Stand und verfällt mit dem Neuladen.
  window.location.reload();
}
