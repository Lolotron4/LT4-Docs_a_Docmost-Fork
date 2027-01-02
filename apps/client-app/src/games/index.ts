// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Verbindet die Spiele ohne Server mit dem Tresor und dem Notizbuch. Die Datei bleibt klein, weil die App sie beim Start
// lädt; Regeln und Bretter kommen erst mit dem ersten Spiel.
import { data } from "../lib/native";
import type { LocalGames } from "./local-games";

let current: Promise<LocalGames> | null = null;
/** Spiele dieser Sitzung; nach dem Sperren entsteht beim nächsten Zugriff eine neue */
export function localGames(): Promise<LocalGames> {
  current ??= Promise.all([import("./local-games"), import("./questions"), import("../../../client/src/lt4/games/catalog")]).then(
    ([{ LocalGames }, { pageQuestions }, { isIdle }]) => new LocalGames({ backend: data, isIdle, questions: pageQuestions }),
  );
  current.catch(() => (current = null));
  return current;
}
/** Stände schreiben, das Spiel läuft weiter */
export async function flushLocalGames() {
  await (await current)?.flush();
}
/** Vor dem Sperren: Stände schreiben und aus dem Arbeitsspeicher entfernen */
export async function closeLocalGames() {
  const games = current;
  current = null;
  await (await games)?.shutdown();
}
/** Nach dem Zurücksetzen der App: nichts mehr schreiben */
export function forgetLocalGames() {
  const games = current;
  current = null;
  void games?.then((g) => g.forget()).catch(() => undefined);
}
