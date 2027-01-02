// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error reines ESM-Skript ohne Typen
import { buildSource } from "./altstore.mjs";
// @ts-expect-error reines ESM-Skript ohne Typen
import { buildConfig, channelInfo } from "./build-config.mjs";
// @ts-expect-error reines ESM-Skript ohne Typen
import { buildLatest } from "./latest-json.mjs";

describe("build-config", () => {
  it("wählt den Kanal nach Ereignis", () => {
    expect(channelInfo({ GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/heads/main" }).tag).toBe("client-latest");
    expect(channelInfo({ GITHUB_EVENT_NAME: "pull_request", GITHUB_REF: "refs/pull/87/merge" }).tag).toBe("client-pr-87");
    expect(channelInfo({ GITHUB_EVENT_NAME: "workflow_dispatch", GITHUB_REF: "refs/heads/claude/x" }).tag).toBe("client-test");
    expect(channelInfo({ GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/tags/client-v0.22.0" }).channel).toBe("tag");
  });

  it("main behält die Version, Test-Kanäle zählen hoch und zeigen auf ihr Release", () => {
    const main = buildConfig({ GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/heads/main", TAURI_SIGNING_PRIVATE_KEY: "k", GITHUB_REPOSITORY: "o/r" }, "0.22.0");
    expect(main.version).toBe("0.22.0");
    expect(main.extra.version).toBeUndefined();
    expect(main.extra.bundle.createUpdaterArtifacts).toBe(true);
    expect(main.extra.plugins.updater.endpoints[0]).toBe("https://github.com/o/r/releases/download/client-latest/latest.json");

    const pr = buildConfig({ GITHUB_EVENT_NAME: "pull_request", GITHUB_REF: "refs/pull/9/merge", GITHUB_RUN_NUMBER: "412", GITHUB_REPOSITORY: "o/r" }, "0.22.0");
    expect(pr.version).toBe("0.22.412");
    expect(pr.extra.version).toBe("0.22.412");
    expect(pr.extra.bundle.createUpdaterArtifacts).toBe(false);
    expect(pr.extra.plugins.updater.endpoints[0]).toContain("/client-pr-9/latest.json");
  });
});

describe("latest-json", () => {
  it("ordnet signierte Dateien den Plattformen zu", () => {
    const dir = mkdtempSync(join(tmpdir(), "lt4-latest-"));
    mkdirSync(join(dir, "w"));
    const f = (name: string, content = "x") => {
      const p = join(dir, "w", name);
      writeFileSync(p, content);
      return p;
    };
    const files = [
      f("LT4-Docs_0.22.0_x64-setup.exe"),
      f("LT4-Docs_0.22.0_x64-setup.exe.sig", "SIG-NSIS"),
      f("LT4-Docs_0.22.0_x64_de-DE.msi"),
      f("LT4-Docs_0.22.0_x64_de-DE.msi.sig", "SIG-MSI"),
      f("LT4-Docs.app.tar.gz"),
      f("LT4-Docs.app.tar.gz.sig", "SIG-MAC"),
      f("LT4-Docs_0.22.0_amd64.AppImage"),
      f("LT4-Docs_0.22.0_amd64.AppImage.sig", "SIG-APPIMAGE"),
      f("LT4-Docs_0.22.0_amd64.deb"),
      f("LT4-Docs_0.22.0.apk"),
    ];
    const j = buildLatest(files, { version: "0.22.0", tag: "client-latest", repo: "o/r", channel: "latest", notes: "n", date: "d" });
    expect(j.platforms["windows-x86_64"].signature).toBe("SIG-NSIS");
    expect(j.platforms["windows-x86_64-msi"].signature).toBe("SIG-MSI");
    expect(j.platforms["darwin-aarch64"].url).toBe("https://github.com/o/r/releases/download/client-latest/LT4-Docs.app.tar.gz");
    expect(j.platforms["darwin-x86_64"].signature).toBe("SIG-MAC");
    expect(j.platforms["linux-x86_64"].signature).toBe("SIG-APPIMAGE");
    expect(j.platforms["linux-x86_64-deb"]).toBeUndefined();
    expect(j.lt4.android).toBe("https://github.com/o/r/releases/download/client-latest/LT4-Docs_0.22.0.apk");
    expect(j.lt4.linuxDeb).toContain(".deb");
  });

  it("ohne Signaturen keine Plattformen", () => {
    const j = buildLatest(["/x/a-setup.exe"], { version: "1", tag: "t", repo: "o/r", channel: "c", notes: "", date: "" });
    expect(j.platforms).toEqual({});
  });
});

describe("altstore", () => {
  it("übernimmt Version und Berechtigungen aus der Info.plist", () => {
    const plist = {
      CFBundleIdentifier: "de.lolotron4.lt4docs",
      CFBundleShortVersionString: "0.27.0",
      CFBundleVersion: "0.27.0",
      MinimumOSVersion: "16.4",
      NSFaceIDUsageDescription: "Entsperren",
      NSAppTransportSecurity: {},
    };
    const o = { file: "/x/LT4-Docs_0.27.0.ipa", size: 42, tag: "client-latest", repo: "o/r", date: "d" };
    const j = buildSource(plist, { ...o, channel: "latest" });
    const [app] = j.apps;
    expect(j.name).toBe("LT4-Docs");
    expect(app.appPermissions).toEqual({ entitlements: [], privacy: { NSFaceIDUsageDescription: "Entsperren" } });
    expect(app.versions[0]).toMatchObject({
      version: "0.27.0",
      size: 42,
      downloadURL: "https://github.com/o/r/releases/download/client-latest/LT4-Docs_0.27.0.ipa",
    });
    expect(buildSource(plist, { ...o, channel: "pr-9" }).name).toContain("pr-9");
  });
});
