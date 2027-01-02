// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: string[] = [];
let chosen: string | null = null;
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args: { name?: string }) => {
    calls.push(cmd);
    return cmd === "share_begin" ? `/docs/${args.name}` : undefined;
  },
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({
  save: async () => {
    calls.push("dialog");
    return chosen;
  },
}));
const { isIOS, saveFile } = await import("./native");

const device = (userAgent: string, maxTouchPoints: number) => vi.stubGlobal("navigator", { userAgent, maxTouchPoints });
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const opts = { title: "t", defaultPath: "a.lt4docs" };
const write = async (path: string) => {
  calls.push(`write ${path}`);
  return 7;
};

beforeEach(() => {
  calls.length = 0;
  chosen = "/ziel/a.lt4docs";
});

describe("isIOS", () => {
  it("unterscheidet iPad und Mac am Touchscreen", () => {
    device(MAC, 5);
    expect(isIOS()).toBe(true);
    device(MAC, 0);
    expect(isIOS()).toBe(false);
    device("Mozilla/5.0 (Linux; Android 15)", 5);
    expect(isIOS()).toBe(false);
  });
});

describe("saveFile", () => {
  it("fragt am Computer zuerst und schreibt dann an den gewählten Ort", async () => {
    device(MAC, 0);
    expect(await saveFile(opts, write)).toEqual({ path: "/ziel/a.lt4docs", result: 7 });
    expect(calls).toEqual(["dialog", "write /ziel/a.lt4docs"]);
    chosen = null;
    calls.length = 0;
    expect(await saveFile(opts, write)).toBeNull();
    expect(calls).toEqual(["dialog"]);
  });

  it("schreibt auf dem iPad zuerst und räumt immer auf", async () => {
    device(MAC, 5);
    expect((await saveFile(opts, write))?.result).toBe(7);
    expect(calls).toEqual(["share_begin", "write /docs/a.lt4docs", "dialog", "share_end"]);
    chosen = null;
    expect(await saveFile(opts, write)).toBeNull();
    calls.length = 0;
    await expect(saveFile(opts, async () => Promise.reject(new Error("x")))).rejects.toThrow("x");
    expect(calls).toEqual(["share_begin", "share_end"]);
  });
});
