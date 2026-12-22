// LT4-Fork: Versionsnummer des LT4-Docs Clients (unabhängig vom Server).
export const APP_VERSION = "0.25.1";

/**
 * Tatsächlich installierte Version (aus der App selbst, bei Test-Builds z. B. 0.22.46).
 * Außerhalb von Tauri (Tests, Browser) bleibt es bei APP_VERSION.
 */
export async function installedVersion(): Promise<string> {
  try {
    const { getVersion } = await import("@tauri-apps/api/app");
    return (await getVersion()) || APP_VERSION;
  } catch {
    return APP_VERSION;
  }
}
