import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import * as path from "path";
import { lt4Pyodide } from "./lt4-pyodide-plugin";
import { lt4Compilers } from "./lt4-compilers-plugin";
import { lt4Pdfjs } from "./lt4-pdfjs-plugin";

// LT4: Gäste spielen Mini-Games im Browser (src/lt4/games/guest). Die Regeln sind die Dateien des Servers, nur der
// Zufall fürs Rückgängigmachen kommt dort aus Node.js: Dafür gibt es schon die Fassung der Client-App.
function lt4GuestGames(): Plugin {
  return {
    name: "lt4-guest-games",
    enforce: "pre",
    resolveId: (source, importer) =>
      importer?.replace(/\\/g, "/").includes("/apps/server/src/lt4/games/") && /(^|\/)undo-random$/.test(source)
        ? path.resolve(import.meta.dirname, "../client-app/src/games/undo-random.ts")
        : null,
  };
}

const envPath = path.resolve(process.cwd(), "..", "..");

export default defineConfig(({ mode }) => {
  const {
    APP_URL,
    FILE_UPLOAD_SIZE_LIMIT,
    FILE_IMPORT_SIZE_LIMIT,
    DRAWIO_URL,
    CLOUD,
    SUBDOMAIN_HOST,
    COLLAB_URL,
    BILLING_TRIAL_DAYS,
    POSTHOG_HOST,
    POSTHOG_KEY,
    AI_VECTOR_DRIVER,
    BETA_PUBLIC_SPACES,
    BETA_BASE_FORMS,
    UNSPLASH_ACCESS_KEY,
    DISABLE_LINK_PREVIEWS,
  } = loadEnv(mode, envPath, "");

  return {
    define: {
      "process.env": {
        APP_URL,
        FILE_UPLOAD_SIZE_LIMIT,
        FILE_IMPORT_SIZE_LIMIT,
        DRAWIO_URL,
        CLOUD,
        SUBDOMAIN_HOST,
        COLLAB_URL,
        BILLING_TRIAL_DAYS,
        POSTHOG_HOST,
        POSTHOG_KEY,
        AI_VECTOR_DRIVER,
        BETA_PUBLIC_SPACES,
        BETA_BASE_FORMS,
        UNSPLASH_ENABLED: UNSPLASH_ACCESS_KEY?.trim() ? "true" : undefined,
        DISABLE_LINK_PREVIEWS,
      },
      APP_VERSION: JSON.stringify(process.env.npm_package_version),
    },
    plugins: [lt4GuestGames(), react(), lt4Pyodide(), lt4Compilers(), lt4Pdfjs()],
    build: {
      rolldownOptions: {
        output: {
          advancedChunks: {
            groups: [
              {
                name: "vendor-mantine",
                test: /[\\/]node_modules[\\/]@mantine[\\/](?!schedule[\\/])/,
              },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        "@": "/src",
      },
    },
    // the dep scanner skips worker entries, so their deps would trigger a full reload on first use
    optimizeDeps: {
      include: ["papaparse"],
    },
    server: {
      proxy: {
        "/api": {
          target: APP_URL,
          changeOrigin: false,
        },
        "/socket.io": {
          target: APP_URL,
          ws: true,
          rewriteWsOrigin: true,
        },
        "/collab": {
          target: APP_URL,
          ws: true,
          rewriteWsOrigin: true,
        },
      },
    },
  };
});
