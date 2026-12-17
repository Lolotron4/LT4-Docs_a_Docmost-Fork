// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Vite-Plugin für "Dateien umwandeln": legt die Zusatzdaten von pdf.js
 * (Zeichensatz-Tabellen, Standardschriften, WASM-Bilddecoder) unter
 * /lt4/pdfjs/<version>/ in den Build. Ohne sie zeigt pdf.js PDFs mit nicht
 * eingebetteten Schriften oder JPEG2000-Bildern falsch an. Alles bleibt auf dem
 * eigenen Server (kein CDN).
 */
import type { Plugin } from "vite";
import * as fs from "node:fs";
import * as path from "node:path";
import { createRequire } from "node:module";

const DIRS = ["cmaps", "standard_fonts", "wasm"];

function pdfjsDir(): string {
  const require = createRequire(import.meta.url);
  return path.dirname(require.resolve("pdfjs-dist/package.json"));
}

export function lt4Pdfjs(): Plugin {
  const dir = pdfjsDir();
  const version: string = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).version;
  const base = `/lt4/pdfjs/${version}/`;
  let outDir = "dist";
  return {
    name: "lt4-pdfjs",
    config() {
      return { define: { __LT4_PDFJS_ASSETS__: JSON.stringify(base) } };
    },
    configResolved(cfg) {
      outDir = path.resolve(cfg.root, cfg.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = decodeURIComponent((req.url || "").split("?")[0]);
        if (!url.startsWith(base)) return next();
        const rel = url.slice(base.length);
        const [sub, ...rest] = rel.split("/");
        if (!DIRS.includes(sub) || rest.some((p) => p === ".." || p === "")) return next();
        const file = path.join(dir, sub, ...rest);
        if (!fs.existsSync(file)) return next();
        fs.createReadStream(file).pipe(res);
      });
    },
    writeBundle() {
      for (const sub of DIRS) {
        const src = path.join(dir, sub);
        if (!fs.existsSync(src)) continue;
        fs.cpSync(src, path.join(outDir, "lt4", "pdfjs", version, sub), { recursive: true });
      }
    },
  };
}
