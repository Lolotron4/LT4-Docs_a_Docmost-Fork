// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Gemeinsames Gerüst aller Mini-Games im Chat.
//
// Jedes Spiel ist eine reine Regel-Datei (engines/*.ts) ohne Datenbank und ohne
// Netz: Aufbau, wer ist dran, Zug prüfen/ausführen, Sicht pro Person, Ergebnis.
// Der Server ist die einzige Wahrheit; die Oberfläche bekommt nur view() und kann
// deshalb keine verdeckten Karten anderer verraten.
//
// Der Zustand liegt als JSON in der Datenbank: keine Map/Set/undefined/Date darin.

/** Zufall: im Betrieb kryptografisch, in Tests mit festem Startwert. */
export interface Rng {
  /** ganze Zahl 0 … n-1 */
  int(n: number): number;
}

export interface GameResult {
  /** Plätze der Gewinner; leer = unentschieden */
  winners: number[];
  scores?: number[];
  /** Kurzer Grund (Übersetzungsschlüssel) */
  reason?: string;
}

/** Eintrag im Spielverlauf: Schlüssel + Werte, übersetzt wird im Client. */
export interface LogEntry {
  /** Platz, um den es geht (null = allgemein) */
  s: number | null;
  k: string;
  v?: Record<string, string | number>;
}

export type OptionValue = string | number | boolean;
export type GameOptions = Record<string, OptionValue>;

export interface GameEngine<S = any> {
  id: string;
  min: number;
  max: number;
  /** Erlaubte Werte je Option, der erste ist der Standard. */
  options?: Record<string, OptionValue[]>;
  /** Freitext-Optionen: Name -> höchste Länge */
  textOptions?: Record<string, number>;
  /** Designs, die sich jede Person für die eigenen Figuren aussucht (nur Aussehen). Das erste ist der Standard. */
  looks?: string[];
  /**
   * Zu mehreren an einem Gerät spielbar (shared-seats.ts). 'hidden' = es gibt verdeckte Karten oder Schiffe, vor dem
   * Weitergeben wird das Feld abgedeckt. Auch in apps/client/src/lt4/games/catalog.ts eintragen.
   */
  local?: 'open' | 'hidden';
  /** Computer-Mitspieler möglich? */
  bots: boolean;
  /** extra = vorab geladene Daten (GameRow.state eines offenen Spiels), z. B. Fragen aus Seiten */
  setup(players: number, options: GameOptions, rng: Rng, now: number, extra?: any): S;
  /** Plätze, die gerade ziehen dürfen (leer = Spiel vorbei). */
  active(s: S): number[];
  /** Führt den Zug aus (verändert s) oder wirft GameError. */
  move(s: S, seat: number, m: any, rng: Rng, now: number): void;
  /** Was die Person auf diesem Platz sehen darf (null = nur zuschauen). */
  view(s: S, seat: number | null): any;
  result(s: S): GameResult | null;
  /** Zeitpunkt (ms), zu dem tick() laufen soll, z. B. Zeitlimit oder Pause zwischen Runden. */
  deadline?(s: S): number | null;
  tick?(s: S, now: number, rng: Rng): boolean;
  /** Pause vor dem nächsten Computer-Zug in ms (Standard 900), z. B. bis der Stoß abgespielt ist. */
  botDelay?(s: S): number;
  /** Zug ändert nur eigene Entwürfe: andere nicht benachrichtigen. 'own' = der neue Stand kommt trotzdem zurück */
  quiet?(m: any): boolean | 'own';
  /** false = Abwesende dürfen nicht für beendet erklärt werden, ihr Stand bleibt liegen */
  replaceable?(s: S): boolean;
  /** false = eigene Züge lassen sich nicht zurücknehmen (Echtzeit oder eigene Lösung) */
  undo?: boolean;
  /**
   * Aufgeben regelt das Spiel selbst (statt „die andere Seite gewinnt“), false = doch wie üblich.
   * rest = so viele Menschen spielen noch mit
   */
  leave?(s: S, seat: number, rest: number): void | boolean;
  /** Spielstände lassen sich speichern und in einem Chat wieder laden (game-saves.service.ts) */
  saves?: boolean;
  /** Ändert sich der Wert, legt der Server einen automatischen Spielstand an */
  checkpoint?(s: S): number;
  /** Kurzangaben für die Liste der Spielstände, seat = Platz der Person, der die Liste gehört */
  info?(s: S, seat: number): Record<string, unknown>;
  /** Geladenen Stand an die Plätze anpassen, die noch besetzt sind */
  reseat?(s: S, keep: boolean[]): void;
  /** Uhrzeiten im geladenen Stand um ms verschieben, damit die Zeit seit dem Speichern nicht zählt */
  shift?(s: S, ms: number): void;
  /** Zug des Computers (auch für Ausgestiegene). */
  auto(s: S, seat: number, rng: Rng): any;
}

export class GameError extends Error {}

export function fail(message = 'This move is not allowed'): never {
  throw new GameError(message);
}

export function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pick<T>(items: T[], rng: Rng): T {
  return items[rng.int(items.length)];
}

export const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/** Ganze Zahl im Bereich [0, max) oder Fehler. */
export function index(v: unknown, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= max) fail();
  return v as number;
}

/** Einstellung für Würfelspiele: Die App würfelt oder alle würfeln selbst und geben das Ergebnis ein. */
export const DICE_OPTION = ['app', 'own'];
/**
 * n Würfel. Mit eigenen Würfeln gilt das eingegebene Ergebnis; fehlt es (Computer, oder jemand hat gerade
 * keinen Würfel da), würfelt die App.
 */
export function rollDice(n: number, rng: Rng, own: boolean | undefined, given: unknown): number[] {
  if (!own || given === undefined) return range(n).map(() => rng.int(6) + 1);
  if (!Array.isArray(given) || given.length !== n || given.some((d) => !Number.isInteger(d) || d < 1 || d > 6)) fail('Enter a number from 1 to 6 for each die');
  return [...(given as number[])];
}

const LOG_SIZE = 40;
export function log(s: { log: LogEntry[] }, seat: number | null, k: string, v?: LogEntry['v']) {
  s.log.push(v ? { s: seat, k, v } : { s: seat, k });
  if (s.log.length > LOG_SIZE) s.log.splice(0, s.log.length - LOG_SIZE);
}

/** Plätze mit dem höchsten Wert. */
export function best(scores: number[]): number[] {
  const top = Math.max(...scores);
  return range(scores.length).filter((i) => scores[i] === top);
}

/** Pause zwischen zwei Runden: weiter, wenn alle „Weiter“ gedrückt haben oder die Zeit um ist. */
export interface Pause {
  ready: boolean[];
  until: number;
}
export const PAUSE_MS = 20_000;
export const newPause = (skip: boolean[], now: number): Pause => ({ ready: [...skip], until: now + PAUSE_MS });
/**
 * true = alle bereit. In einer Pause ohne Ende (siehe roundPause) setzt die erste Person, die weiterspielt, die Uhr
 * wieder in Gang; Computer (auto) zählen dafür nicht.
 */
export function pauseReady(p: Pause, seat: number, m: any, now = 0): boolean {
  if (m?.t !== 'next') fail('Wait for the next round');
  p.ready[seat] = true;
  if (!p.until && !m.auto) p.until = now + PAUSE_MS;
  return p.ready.every(Boolean);
}
/** Wann es von allein weitergeht, null = gar nicht */
export const pauseEnds = (p: Pause): number | null => p.until || null;
/**
 * Pause nach einer Runde. Im Endlos-Modus bleibt das Spiel stehen (until 0), wenn in der Runde niemand etwas gemacht
 * hat, sonst liefe eine verlassene Partie auf dem Server ewig weiter.
 */
export function roundPause(s: { rounds: number; busy?: boolean; gone: boolean[] }, now: number): Pause {
  const p = newPause(s.gone, now);
  if (!s.rounds && !s.busy) p.until = 0;
  return p;
}
/** rounds 0 = endlos: vorbei ist es erst, wenn alle aufgehört haben */
export const roundsOver = (s: { rounds: number; round: number; gone: boolean[] }) => (s.rounds > 0 && s.round >= s.rounds) || s.gone.every(Boolean);
export const waiting = (p: Pause) => range(p.ready.length).filter((i) => !p.ready[i]);
