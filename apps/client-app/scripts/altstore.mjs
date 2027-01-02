// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Erzeugt die AltStore-Quelle (altstore.json) zur gebauten IPA (Workflow "LT4 Client-App", Job ios).
// AltStore vergleicht Version, Größe und Berechtigungen mit der IPA und lehnt Abweichungen ab. Darum kommt alles
// aus der Info.plist der fertigen App.
// Aufruf: node altstore.mjs <Info.plist als JSON> <ipa> <release-tag> <repo> <kanal> <ausgabe.json>
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";

export function buildSource(plist, { file, size, tag, repo, channel, date }) {
  const base = `https://github.com/${repo}/releases`;
  const icon = `https://raw.githubusercontent.com/${repo}/main/apps/client-app/public/icon.png`;
  const test = channel !== "latest";
  const privacy = Object.fromEntries(Object.entries(plist).filter(([k]) => /^NS.*UsageDescription$/.test(k)));
  return {
    name: test ? `LT4-Docs (Test ${channel})` : "LT4-Docs",
    subtitle: "Notizen und Wiki, auch offline",
    iconURL: icon,
    website: `https://github.com/${repo}`,
    apps: [
      {
        name: "LT4-Docs",
        bundleIdentifier: plist.CFBundleIdentifier,
        developerName: "LT4",
        subtitle: "Notizen und Wiki, auch offline",
        localizedDescription:
          "Lokales Notizbuch mit Aufgaben-Blöcken, Datenbanken und Mini-Games. Funktioniert ohne Internet und ohne Konto.",
        iconURL: icon,
        category: "utilities",
        versions: [
          {
            version: plist.CFBundleShortVersionString,
            buildVersion: plist.CFBundleVersion,
            date,
            localizedDescription: `Änderungen: ${base}/tag/${tag}`,
            downloadURL: `${base}/download/${tag}/${encodeURIComponent(basename(file))}`,
            size,
            minOSVersion: plist.MinimumOSVersion,
          },
        ],
        // Ohne Apple-Konto gebaut: Die IPA trägt keine Berechtigungen (Entitlements).
        appPermissions: { entitlements: [], privacy },
      },
    ],
    news: [],
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [plist, file, tag, repo, channel, out] = process.argv.slice(2);
  const json = buildSource(JSON.parse(readFileSync(plist, "utf8")), {
    file,
    size: statSync(file).size,
    tag,
    repo,
    channel,
    date: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
  });
  writeFileSync(out, JSON.stringify(json, null, 2));
  console.log(JSON.stringify(json, null, 2));
}
