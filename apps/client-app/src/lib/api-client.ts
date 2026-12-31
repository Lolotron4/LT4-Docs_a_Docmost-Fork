// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Code aus apps/client importiert "@/lib/api-client". Im Client gibt es keinen Server-Zugriff: Die Mini-Games
// beantwortet src/games auf dem Gerät, die Datenbank nutzt src/base/base-service.ts (Umleitung in vite.config.ts).
const GAMES = "/lt4-games/";
const api = {
  post: async <T>(url: string, body?: unknown, _config?: unknown): Promise<{ data: T }> => {
    if (url.startsWith(GAMES)) {
      const { localGames } = await import("../games");
      return { data: await (await localGames()).handle(url.slice(GAMES.length), body) };
    }
    throw new Error("Kein Server im Offline-Client");
  },
};
export default api;
