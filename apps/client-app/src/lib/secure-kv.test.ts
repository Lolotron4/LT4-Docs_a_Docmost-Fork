// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { describe, expect, it } from "vitest";
import { flushSecureKv, forgetSecureKv, loadSecureKv, secureKv, setKvBackend } from "./secure-kv";

class MemStorage implements Storage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  clear() {
    this.m.clear();
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

describe("secure-kv", () => {
  it("übernimmt alte localStorage-Einträge in den Tresor und löscht sie dort", async () => {
    const vault = new Map<string, string>();
    setKvBackend({
      read: async (n) => vault.get(n) ?? null,
      write: async (n, c) => void vault.set(n, c),
    });
    const ls = new MemStorage();
    ls.setItem("lt4-app-attendance:1", '{"x":1}');
    ls.setItem("mantine-color-scheme", "dark");
    await loadSecureKv(ls);
    expect(secureKv.getItem("lt4-app-attendance:1")).toBe('{"x":1}');
    expect(ls.getItem("lt4-app-attendance:1")).toBeNull();
    expect(ls.getItem("mantine-color-scheme")).toBe("dark");
    expect(JSON.parse(vault.get("kv")!)).toEqual({ "lt4-app-attendance:1": '{"x":1}' });

    secureKv.setItem("lt4-app-quiz:2", "[1]");
    secureKv.removeItem("lt4-app-attendance:1");
    await flushSecureKv();
    expect(JSON.parse(vault.get("kv")!)).toEqual({ "lt4-app-quiz:2": "[1]" });

    // Gesperrt: nichts mehr im Arbeitsspeicher, Schreiben wird ignoriert.
    forgetSecureKv();
    expect(secureKv.getItem("lt4-app-quiz:2")).toBeNull();
    secureKv.setItem("lt4-app-quiz:3", "x");
    await loadSecureKv(new MemStorage());
    expect(secureKv.getItem("lt4-app-quiz:2")).toBe("[1]");
    expect(secureKv.getItem("lt4-app-quiz:3")).toBeNull();
  });
});
