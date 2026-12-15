// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Erzeugt die Zusatz-Konfiguration für `tauri build --config <datei>` im Workflow
// "LT4 Client-App" und schreibt LT4_APP_VERSION / LT4_RELEASE_TAG nach $GITHUB_ENV.
//
// Kanäle:
//   latest   Push auf main     -> Release client-latest, Version aus tauri.conf.json
//   pr-<n>   Pull Request      -> Release client-pr-<n>, Version <major>.<minor>.<Laufnummer>
//   test     Manueller Start   -> Release client-test,  Version <major>.<minor>.<Laufnummer>
//   tag      Tag client-v*     -> Release-Entwurf, Version aus tauri.conf.json
// Test-Kanäle bekommen eine steigende Versionsnummer und suchen Updates in ihrem
// eigenen Release. So lässt sich das automatische Update vor dem Mergen testen.
//
// Ohne Secret TAURI_SIGNING_PRIVATE_KEY werden keine Update-Dateien signiert
// (createUpdaterArtifacts aus); die App bietet dann nur den Download-Link an.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const conf = JSON.parse(readFileSync(join(here, "../src-tauri/tauri.conf.json"), "utf8"));

export function channelInfo(env) {
  const event = env.GITHUB_EVENT_NAME || "";
  const ref = env.GITHUB_REF || "";
  if (ref.startsWith("refs/tags/client-v")) return { channel: "tag", tag: null };
  if (event === "pull_request") {
    const n = (env.LT4_PR_NUMBER || "").trim() || (ref.match(/refs\/pull\/(\d+)\//) || [])[1];
    return { channel: `pr-${n}`, tag: `client-pr-${n}` };
  }
  if (event === "push" && ref === "refs/heads/main") return { channel: "latest", tag: "client-latest" };
  return { channel: "test", tag: "client-test" };
}

export function buildConfig(env, baseVersion = conf.version) {
  const { channel, tag } = channelInfo(env);
  const repo = env.GITHUB_REPOSITORY || "Lolotron4/LT4-Docs_a_Docmost-Fork";
  const test = channel !== "latest" && channel !== "tag";
  const [major, minor] = baseVersion.split(".");
  const version = test ? `${major}.${minor}.${Number(env.GITHUB_RUN_NUMBER || 0) % 1000}` : baseVersion;
  const hasKey = !!(env.TAURI_SIGNING_PRIVATE_KEY || "").trim();
  const extra = { bundle: { createUpdaterArtifacts: hasKey } };
  if (test) extra.version = version;
  if (tag) {
    extra.plugins = {
      updater: {
        endpoints: [`https://github.com/${repo}/releases/download/${tag}/latest.json`],
      },
    };
  }
  return { channel, tag, version, hasKey, extra };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out) throw new Error("Aufruf: node build-config.mjs <ausgabe.json>");
  const r = buildConfig(process.env);
  writeFileSync(out, JSON.stringify(r.extra, null, 2));
  console.log(`Kanal ${r.channel}, Version ${r.version}, Release ${r.tag ?? "(Entwurf)"}, Update-Signatur ${r.hasKey ? "ja" : "nein"}`);
  if (!r.hasKey) {
    console.log("::warning::Kein Secret TAURI_SIGNING_PRIVATE_KEY: Updates werden nicht signiert, die App bietet nur einen Download-Link an. Siehe docs/lt4/client-app.md.");
  }
  if (process.env.GITHUB_ENV) {
    appendFileSync(process.env.GITHUB_ENV, `LT4_APP_VERSION=${r.version}\nLT4_RELEASE_TAG=${r.tag ?? ""}\nLT4_CHANNEL=${r.channel}\n`);
  }
}
