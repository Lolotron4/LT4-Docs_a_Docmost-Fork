// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Baut die latest.json für den Tauri-Updater aus den heruntergeladenen Dateien
// (Workflow "LT4 Client-App", Job publish).
// Aufruf: node latest-json.mjs <ordner> <version> <release-tag> <repo> <kanal> <notizen>
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

/** Ordnet Dateien den Plattform-Schlüsseln des Tauri-Updaters zu. */
export function buildLatest(files, { version, tag, repo, channel, notes, date }) {
  const url = (f) => `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(basename(f))}`;
  const sigOf = (f) => {
    const s = files.find((x) => x === `${f}.sig`);
    return s ? readFileSync(s, "utf8").trim() : null;
  };
  const platforms = {};
  const add = (keys, f) => {
    const signature = sigOf(f);
    if (!signature) return;
    for (const k of keys) platforms[k] = { signature, url: url(f) };
  };
  const find = (re) => files.find((f) => re.test(basename(f)));

  const nsis = find(/-setup\.exe$/i);
  const msi = find(/\.msi$/i);
  if (msi) add(["windows-x86_64-msi"], msi);
  if (nsis) add(["windows-x86_64", "windows-x86_64-nsis"], nsis);
  else if (msi) add(["windows-x86_64"], msi);

  const mac = find(/\.app\.tar\.gz$/i);
  if (mac) add(["darwin-aarch64", "darwin-x86_64", "darwin-aarch64-app", "darwin-x86_64-app"], mac);

  const appimage = find(/\.AppImage$/);
  if (appimage) add(["linux-x86_64", "linux-x86_64-appimage"], appimage);

  const apk = find(/\.apk$/i);
  const deb = find(/\.deb$/i);
  return {
    version,
    notes,
    pub_date: date,
    platforms,
    lt4: {
      channel,
      release: `https://github.com/${repo}/releases/tag/${tag}`,
      android: apk ? url(apk) : null,
      linuxDeb: deb ? url(deb) : null,
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir, version, tag, repo, channel, notes] = process.argv.slice(2);
  const files = walk(dir);
  const json = buildLatest(files, {
    version,
    tag,
    repo,
    channel,
    notes: notes || "",
    date: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
  });
  writeFileSync(join(dir, "latest.json"), JSON.stringify(json, null, 2));
  console.log(JSON.stringify(json, null, 2));
  if (!Object.keys(json.platforms).length) {
    console.log("::warning::latest.json ohne signierte Dateien: automatische Updates sind für diesen Stand aus.");
  }
}
