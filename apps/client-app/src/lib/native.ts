// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Dünne Hülle um die Rust-Befehle (src-tauri/src/lib.rs).
import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import type { GameIo, StreamHttp } from "@docmost/editor-ext";
import type { BioStatus, LockKind, TransferInfo, TransferResult, UpdateInfo, VaultStatus } from "./types";

export const vault = {
  status: () => invoke<VaultStatus>("vault_status"),
  create: (kind: LockKind, secret?: string) =>
    invoke<VaultStatus>("vault_create", { kind, secret: secret ?? null }),
  unlock: (secret?: string) =>
    invoke<VaultStatus>("vault_unlock", { secret: secret ?? null }),
  lock: () => invoke<VaultStatus>("vault_lock"),
  changeLock: (kind: LockKind, secret?: string) =>
    invoke<VaultStatus>("vault_change_lock", { kind, secret: secret ?? null }),
  reset: () => invoke<VaultStatus>("vault_reset"),
};

/** Fingerabdruck / Windows Hello / Touch ID (src-tauri/src/bio.rs). */
export const bio = {
  status: () => invoke<BioStatus>("bio_status"),
  enable: () => invoke<VaultStatus>("bio_enable"),
  disable: () => invoke<VaultStatus>("bio_disable"),
  unlock: () => invoke<VaultStatus>("bio_unlock"),
};

/** Name der Methode für Knöpfe und Texte. */
export function bioLabel(kind: BioStatus["kind"] | undefined): string {
  switch (kind) {
    case "windows-hello":
      return "Windows Hello";
    case "touch-id":
      return "Touch ID";
    case "face":
      return isIOS() ? "Face ID" : "Gesichtserkennung";
    default:
      return "Fingerabdruck";
  }
}

/** Updates über GitHub Releases (src-tauri/src/updates.rs). */
export const updates = {
  check: () => invoke<UpdateInfo>("update_check"),
  /** Lädt, prüft die Signatur, installiert und startet neu. */
  install: () => invoke<void>("update_install"),
};

/** https-Adresse im Browser des Systems öffnen. */
export const openExternal = (url: string) => invoke<void>("open_external", { url });

let writesHeld: Promise<void> | null = null;

/**
 * Hält alles Speichern an, bis die zurückgegebene Funktion aufgerufen wird. Beim Einlesen von App-Daten nötig, damit
 * die Oberfläche ihren alten Stand nicht über die neuen Daten schreibt.
 */
export function holdWrites(): () => void {
  let release = () => {};
  writesHeld = new Promise((r) => (release = r));
  return () => {
    writesHeld = null;
    release();
  };
}

/** Schreibender Befehl an den Tresor */
async function change(cmd: string, args: Record<string, unknown>) {
  if (writesHeld) await writesHeld;
  await invoke<void>(cmd, args);
}

export const data = {
  read: (name: string) => invoke<string | null>("data_read", { name }),
  write: (name: string, content: string) => change("data_write", { name, content }),
  remove: (name: string) => change("data_delete", { name }),
};

export const files = {
  write: (id: string, base64: string) => change("file_write", { id, base64 }),
  read: (id: string) => invoke<string | null>("file_read", { id }),
  remove: (id: string) => change("file_delete", { id }),
};

/** Alle App-Daten in eine Datei und zurück (src-tauri/src/transfer.rs). */
export const transfer = {
  export: (path: string, password: string | null, meta: string) =>
    invoke<TransferResult>("transfer_export", { path, password, meta }),
  inspect: (path: string, password: string | null) => invoke<TransferInfo>("transfer_inspect", { path, password }),
  import: (path: string, password: string | null) => invoke<void>("transfer_import", { path, password }),
};

export const exportWrite = (path: string, base64: string) =>
  invoke<void>("export_write", { path, base64 });

export const importRead = (path: string) => invoke<string>("import_read", { path });

export const openServerWindow = (url: string, title: string) =>
  invoke<void>("open_server_window", { url, title });

/** Läuft die App auf Android? */
export const isAndroid = () => /Android/i.test(navigator.userAgent);

/** Läuft die App auf iPad oder iPhone? Das iPad meldet sich als Mac, hat aber einen Touchscreen. */
export const isIOS = () =>
  /iPad|iPhone/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Kein Druckdialog, und der Server öffnet im Browser. */
export const isMobileApp = () => isAndroid() || isIOS();

/**
 * Fragt, wohin die Datei soll, und lässt write sie schreiben. null, wenn der Dialog abgebrochen wurde.
 * Auf iPad und iPhone andersherum: Der Dialog gibt dort nur eine fertige Datei weiter.
 */
export async function saveFile<T>(
  options: { title: string; defaultPath: string; filters?: { name: string; extensions: string[] }[] },
  write: (path: string) => Promise<T>,
): Promise<{ path: string; result: T } | null> {
  if (!isIOS()) {
    const path = await save(options);
    return path ? { path, result: await write(path) } : null;
  }
  const name = options.defaultPath;
  try {
    const result = await write(await invoke<string>("share_begin", { name }));
    const path = await save(options);
    return path ? { path, result } : null;
  } finally {
    await invoke<void>("share_end", { name }).catch(() => undefined);
  }
}

/** Druckdialog des Fensters öffnen (PDF über "Als PDF speichern"). */
export const printPage = () => invoke<void>("print_page");

export function errorText(err: unknown): string {
  if (typeof err === "string") return err;
  if (err && typeof err === "object" && "message" in err) {
    return String((err as any).message);
  }
  return "Unbekannter Fehler";
}

// ---- Base64-Helfer ----

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Minecraft-Server direkt abfragen (Status-Block); Antwort roh, Auswertung in TS. */
export const minecraft = {
  ping: (host: string, port: number, edition: "java" | "bedrock") =>
    invoke<{ text: string; latencyMs: number | null; port: number }>("minecraft_ping", {
      host,
      port,
      edition,
    }),
};

/** Sendeweg für andere Spiele (game-query.ts). Rust lässt nur diese Abfragen durch. */
export function gameIo(host: string): GameIo {
  return {
    tls: false,
    udp: async (port, payload, opts = {}) => {
      const r = await invoke<{ packets: number[][]; ms: number; localPort: number }>("game_udp", {
        host,
        port,
        payload: Array.from(payload),
        localPort: opts.localPort ?? 0,
        timeoutMs: opts.timeoutMs ?? null,
      });
      return { ...r, packets: r.packets.map((p) => Uint8Array.from(p)) };
    },
    tcp: async (port, payload, mode, opts = {}) => {
      const r = await invoke<{ data: number[]; ms: number }>("game_tcp", {
        host,
        port,
        payload: Array.from(payload),
        http: mode === "http",
        timeoutMs: opts.timeoutMs ?? null,
      });
      return { data: Uint8Array.from(r.data), ms: r.ms };
    },
  };
}

/** Stream-Player: Abfrage bei YouTube, Twitch oder Odysee (src-tauri/src/stream_http.rs). */
export const streamHttp: StreamHttp = ({ url, method = "GET", headers = {}, body }) =>
  invoke<{ status: number; text: string }>("stream_http", { url, method, headers, body: body ?? null });

/** Push: ein mit einem LT4-Server gekoppeltes Konto (Token bleibt in Rust). */
export interface PushServer {
  id: string;
  url: string;
  label: string;
  userName: string | null;
  workspaceName: string | null;
  enabled: boolean;
  lastError: string | null;
  lastOk: number;
}

export const push = {
  list: () => invoke<PushServer[]>("push_list"),
  pair: (url: string, code: string, label: string) =>
    invoke<PushServer>("push_pair", { url, code, label }),
  unpair: (id: string) => invoke<void>("push_unpair", { id }),
  setEnabled: (id: string, enabled: boolean) =>
    invoke<void>("push_set_enabled", { id, enabled }),
  pollNow: () => invoke<PushServer[]>("push_poll_now"),
};

/** Name dieses Geräts für die Geräteliste im Web. */
export function appDeviceLabel(): string {
  const ua = navigator.userAgent || "";
  const os = /Android/i.test(ua)
    ? "Android"
    : isIOS()
      ? "iPad/iPhone"
    : /Windows/i.test(ua)
      ? "Windows"
      : /Mac OS X|Macintosh/i.test(ua)
        ? "macOS"
        : "Linux";
  return `LT4-Docs App · ${os}`;
}
