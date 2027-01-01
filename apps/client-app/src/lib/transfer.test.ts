// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

import { data } from "./native";
import { applyPrefs, buildMeta, importAppData, isNewerApp, parseMeta, type PickedFile } from "./transfer";
import { emptyState } from "./types";

class FakeStorage {
  m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key = (i: number) => [...this.m.keys()][i] ?? null;
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, v);
  removeItem = (k: string) => void this.m.delete(k);
  clear = () => this.m.clear();
}
const storage = (entries: Record<string, string> = {}) => {
  const s = new FakeStorage();
  Object.entries(entries).forEach(([k, v]) => s.setItem(k, v));
  return s as unknown as Storage & FakeStorage;
};

describe("App-Daten übertragen", () => {
  const reload = vi.fn();
  const file: PickedFile = {
    path: "/x.lt4app",
    password: "geheim123",
    info: { appVersion: "0.27.0", createdAt: 0, encrypted: true, meta: JSON.stringify({ prefs: { neu: "1" } }) },
  };
  beforeEach(() => {
    invoke.mockReset();
    reload.mockReset();
    vi.stubGlobal("window", { location: { reload } });
    vi.stubGlobal("localStorage", storage({ alt: "1" }));
  });

  it("nimmt Ansichts-Einstellungen mit, Antworten aus dem Tresor nicht doppelt", () => {
    const meta = buildMeta(emptyState(), storage({ "mantine-color-scheme-value": "dark", "lt4-app-quiz": "x" }));
    expect(meta.prefs).toEqual({ "mantine-color-scheme-value": "dark" });
    const target = storage({ alt: "1" });
    applyPrefs(parseMeta(JSON.stringify(meta))!.prefs, target);
    expect([...target.m]).toEqual([["mantine-color-scheme-value", "dark"]]);
  });

  it("kommt mit unbrauchbaren Angaben zurecht", () => {
    expect(parseMeta(null)).toBeNull();
    expect(parseMeta("{")).toBeNull();
    expect(parseMeta('{"pages":"x","prefs":{"a":1,"b":"2"}}')).toEqual({ spaces: 0, pages: 0, attachments: 0, prefs: { b: "2" } });
  });

  it("erkennt neuere Apps, Laufnummern von Test-Versionen zählen nicht", () => {
    expect(isNewerApp("0.28.0", "0.27.0")).toBe(true);
    expect(isNewerApp("1.0.0", "0.27.0")).toBe(true);
    expect(isNewerApp("0.27.512", "0.27.0")).toBe(false);
    expect(isNewerApp("0.26.9", "0.27.0")).toBe(false);
  });

  it("schreibt nach dem Einlesen nichts vom alten Stand mehr", async () => {
    invoke.mockResolvedValue(undefined);
    const importing = importAppData(file);
    void data.write("state", "alt");
    await importing;
    await new Promise((r) => setTimeout(r, 10));
    expect(invoke.mock.calls.map((c) => c[0])).toEqual(["transfer_import"]);
    expect(reload).toHaveBeenCalledOnce();
    expect(localStorage.getItem("neu")).toBe("1");
    expect(localStorage.getItem("alt")).toBeNull();
  });

  it("speichert nach einem Fehler normal weiter", async () => {
    invoke.mockRejectedValueOnce("Die Datei ist beschädigt").mockResolvedValue(undefined);
    const importing = importAppData(file);
    const write = data.write("state", "alt");
    await expect(importing).rejects.toBe("Die Datei ist beschädigt");
    await write;
    expect(invoke.mock.calls.map((c) => c[0])).toEqual(["transfer_import", "data_write"]);
    expect(reload).not.toHaveBeenCalled();
    expect(localStorage.getItem("alt")).toBe("1");
  });
});
