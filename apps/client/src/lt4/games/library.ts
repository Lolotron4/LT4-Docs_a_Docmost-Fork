// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einordnung der Spiele für Ansichten und Filter der Spielauswahl, dazu Favoriten und zuletzt gespielte Spiele.
import { useAtom, useAtomValue } from "jotai";
import { atomWithStorage, createJSONStorage } from "jotai/utils";
import { userAtom } from "@/features/user/atoms/current-user-atom";
import { GameInfo, GAMES } from "./catalog";

export const KINDS = [
  { id: "board", icon: "♟️", label: "Board and dice games" },
  { id: "cards", icon: "🃏", label: "Card games" },
  { id: "puzzle", icon: "🧠", label: "Brain teasers" },
  { id: "words", icon: "💬", label: "Words and quizzes" },
  { id: "action", icon: "🎯", label: "Skill and action" },
  { id: "strategy", icon: "🛡️", label: "Strategy and defense" },
  { id: "build", icon: "🏗️", label: "Building and economy" },
  { id: "it", icon: "🌐", label: "IT and networks" },
] as const;
export type Kind = (typeof KINDS)[number]["id"];

/** Ungefähre Dauer einer Partie mit den Standard-Einstellungen */
export const LENGTHS = [
  { id: "short", label: "Up to 10 min" },
  { id: "medium", label: "10 to 30 min" },
  { id: "long", label: "Over 30 min" },
  { id: "open", label: "Open-ended" },
] as const;
export type Length = (typeof LENGTHS)[number]["id"];

/** turns: nacheinander, live: alle zur selben Zeit, own: jede Person für sich, wann sie möchte */
export const PACES = [
  { id: "turns", label: "Turn by turn" },
  { id: "live", label: "Everyone at the same time" },
  { id: "own", label: "Everyone whenever they like" },
] as const;
export type Pace = (typeof PACES)[number]["id"];

export interface Shelf {
  /** Die erste Art ist die Überschrift, unter der das Spiel steht; weitere zählen nur beim Filtern */
  kinds: [Kind, ...Kind[]];
  length: Length;
  pace: Pace;
  /** Version, mit der das Spiel dazukam: So lange gilt es als neu */
  since?: string;
  /** Computer-Gegner, die das Spiel selbst mitbringt (nicht als Plätze beim Einladen) */
  computer?: boolean;
}
const s = (kinds: Shelf["kinds"], length: Length, pace: Pace, more: Partial<Shelf> = {}): Shelf => ({ kinds, length, pace, ...more });
const V1_40_1 = { since: "1.40.1" };
const V1_40_2 = { since: "1.40.2" };
const V1_41_0 = { since: "1.41.0" };

export const SHELF: Record<string, Shelf> = {
  chess: s(["board", "strategy"], "medium", "turns"),
  checkers: s(["board"], "medium", "turns"),
  mill: s(["board"], "medium", "turns"),
  backgammon: s(["board"], "medium", "turns"),
  barricade: s(["board"], "medium", "turns"),
  conquest: s(["board", "strategy"], "long", "turns"),
  pool: s(["action"], "medium", "turns"),
  connect4: s(["board"], "short", "turns"),
  ludo: s(["board"], "long", "turns"),
  battleship: s(["board"], "medium", "turns"),
  pairs: s(["cards", "puzzle"], "short", "turns"),
  poker: s(["cards"], "medium", "turns"),
  colors: s(["cards"], "medium", "turns"),
  stacks: s(["cards"], "medium", "turns"),
  stages: s(["cards"], "medium", "turns"),
  solitaire: s(["cards", "puzzle"], "short", "own"),
  elevens: s(["cards"], "medium", "turns"),
  categories: s(["words"], "medium", "live"),
  hangman: s(["words"], "short", "turns"),
  sudoku: s(["puzzle"], "medium", "own"),
  tictactoe: s(["board"], "short", "turns"),
  estate: s(["board", "build"], "long", "turns"),
  mines: s(["puzzle"], "short", "own"),
  pinball: s(["action"], "short", "own"),
  blocks: s(["action", "puzzle"], "short", "own"),
  drawing: s(["words"], "medium", "live"),
  snake: s(["action"], "short", "live", { computer: true }),
  bricks: s(["action"], "short", "own"),
  quizduel: s(["words"], "short", "live"),
  cables: s(["puzzle", "it"], "short", "own"),
  merge: s(["puzzle"], "short", "own"),
  crates: s(["puzzle"], "short", "own"),
  codebreaker: s(["puzzle"], "short", "own"),
  fivedice: s(["board"], "medium", "turns"),
  reversi: s(["board"], "medium", "turns"),
  dots: s(["board"], "short", "turns"),
  golf: s(["action"], "medium", "own"),
  subnets: s(["it"], "short", "own"),
  ports: s(["it"], "short", "own"),
  typing: s(["words"], "short", "live"),
  blackjack: s(["cards"], "short", "turns"),
  craters: s(["action", "strategy"], "medium", "turns"),
  gaps: s(["puzzle"], "short", "own"),
  water: s(["puzzle"], "short", "own"),
  land: s(["action"], "short", "live", { computer: true }),
  defense: s(["strategy"], "medium", "own"),
  bubbles: s(["action"], "short", "own"),
  cipher: s(["puzzle", "words"], "short", "own"),
  planets: s(["strategy"], "short", "live", { computer: true }),
  clicker: s(["build"], "open", "own", V1_40_1),
  dataworks: s(["build", "it"], "open", "own", V1_41_0),
  scratch: s(["build"], "open", "own", V1_41_0),
  tycoon: s(["build", "strategy"], "long", "turns", { computer: true, ...V1_40_2 }),
  redphone: s(["strategy"], "medium", "turns", V1_40_2),
  bitbattle: s(["it"], "short", "own"),
  outbreak: s(["strategy"], "short", "live", V1_40_2),
  sweep: s(["action"], "open", "own", V1_40_1),
  dash: s(["action"], "short", "own", V1_40_1),
  march: s(["strategy"], "medium", "live", { computer: true, ...V1_40_1 }),
  runes: s(["action", "strategy"], "medium", "live", V1_41_0),
  scrap: s(["build", "action"], "long", "own", V1_40_2),
  patterns: s(["build", "puzzle"], "open", "own", V1_41_0),
  heap: s(["puzzle", "it"], "open", "own", V1_41_0),
  vault: s(["build"], "open", "own", V1_40_2),
  coldaisle: s(["build", "it"], "open", "own", V1_40_2),
  firewall: s(["it", "strategy"], "medium", "turns", V1_40_2),
  post: s(["it", "action"], "short", "own", V1_40_2),
  starwatch: s(["action", "strategy"], "medium", "live", V1_40_1),
  duel: s(["cards", "strategy"], "medium", "turns", V1_40_2),
  feud: s(["strategy"], "medium", "live", { computer: true, ...V1_40_2 }),
};

/** Ihr „Endlos“ endet von allein, wenn man verliert */
const SELF_ENDING = ["runes", "post", "starwatch"];
export const hasComputer = (g: GameInfo) => g.bots || !!SHELF[g.id]?.computer;
/** Alle können an einem Strang ziehen (Spielart „zusammen“ in den Einstellungen) */
export const hasCoop = (g: GameInfo) => !!g.options?.some((o) => o.key === "mode" && o.values?.some((v) => v.value === "coop"));
/** Lässt sich so einstellen, dass kein Ende feststeht („Endlos…“ oder „Nie…“) */
export const hasEndless = (g: GameInfo) => !!g.options?.some((o) => o.values?.some((v) => /^(Endless|Never)\b/.test(v.label)));
/** Endlos-Partie, die die Person selbst beendet: Aufhören ist hier kein Aufgeben, der Stand zählt */
export function endsByHand(g: GameInfo | undefined, options: Record<string, unknown>) {
  return !!g && !SELF_ENDING.includes(g.id) && !!g.options?.some((o) => o.values?.some((v) => v.value === 0 && v.value === options[o.key] && v.label.startsWith("Endless")));
}
export const isNew = (g: GameInfo, version: string) => SHELF[g.id]?.since === version;

export const VIEWS = ["tiles", "list", "icons"] as const;
export type View = (typeof VIEWS)[number];
export const SORTS = [
  { id: "kind", label: "By type" },
  { id: "name", label: "A to Z" },
  { id: "recent", label: "Recently played" },
  { id: "length", label: "Shortest first" },
] as const;
export type Sort = (typeof SORTS)[number]["id"];

export interface GameFilter {
  query: string;
  kind: Kind | null;
  /** So viele Menschen spielen mit; fehlende Plätze darf der Computer füllen */
  people: number | null;
  length: Length | null;
  pace: Pace | null;
  computer: boolean;
  /** zu mehreren an einem Gerät */
  device: boolean;
  coop: boolean;
  endless: boolean;
  fresh: boolean;
  favorite: boolean;
}
export const NO_FILTER: GameFilter = { query: "", kind: null, people: null, length: null, pace: null, computer: false, device: false, coop: false, endless: false, fresh: false, favorite: false };

/** Zahl der gesetzten Filter ohne Suche und Art */
export const filterCount = (f: GameFilter) => [f.people, f.length, f.pace, f.computer, f.device, f.coop, f.endless, f.fresh, f.favorite].filter(Boolean).length;

export function filterGames(games: GameInfo[], f: GameFilter, ctx: { t: (key: string) => string; favorites: string[]; version: string }) {
  // Jedes Wort muss vorkommen, egal in welcher Reihenfolge
  const words = f.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return games.filter((g) => {
    const shelf = SHELF[g.id];
    const [min, max] = g.players;
    if (f.kind && !shelf?.kinds.includes(f.kind)) return false;
    if (f.people && (f.people > max || (f.people < min && !g.bots))) return false;
    if (f.length && shelf?.length !== f.length) return false;
    if (f.pace && shelf?.pace !== f.pace) return false;
    if (f.computer && !hasComputer(g)) return false;
    if (f.device && !g.local) return false;
    if (f.coop && !hasCoop(g)) return false;
    if (f.endless && !hasEndless(g)) return false;
    if (f.fresh && !isNew(g, ctx.version)) return false;
    if (f.favorite && !ctx.favorites.includes(g.id)) return false;
    if (!words.length) return true;
    const text = `${ctx.t(g.name)} ${g.name} ${g.search}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

export function sortGames(games: GameInfo[], sort: Sort, ctx: { t: (key: string) => string; recent: string[] }) {
  const byName = (a: GameInfo, b: GameInfo) => ctx.t(a.name).localeCompare(ctx.t(b.name));
  const place = (g: GameInfo) => {
    if (sort === "recent") return ctx.recent.includes(g.id) ? ctx.recent.indexOf(g.id) : ctx.recent.length;
    if (sort === "length") return LENGTHS.findIndex((l) => l.id === SHELF[g.id]?.length);
    return 0;
  };
  return sort === "kind" ? games : [...games].sort((a, b) => place(a) - place(b) || byName(a, b));
}

export interface GameShelfPrefs {
  view: View;
  sort: Sort;
  favorites: string[];
  /** zuletzt gespielte zuerst */
  recent: string[];
}
const RECENT_MAX = 12;
// Pro Person getrennt, weil sich in der Schule mehrere einen Browser teilen
const prefsAtom = atomWithStorage<Record<string, Partial<GameShelfPrefs>>>("lt4GameShelf", {}, createJSONStorage<Record<string, Partial<GameShelfPrefs>>>(() => localStorage), { getOnInit: true });

const ids = (x: unknown) => (Array.isArray(x) ? x.filter((id): id is string => typeof id === "string") : []);
/** Unlesbares oder Veraltetes aus dem Speicher gilt als nicht eingestellt */
export function readPrefs(x: Partial<GameShelfPrefs> | null | undefined): GameShelfPrefs {
  return {
    view: VIEWS.includes(x?.view as View) ? (x!.view as View) : "tiles",
    sort: SORTS.some((o) => o.id === x?.sort) ? (x!.sort as Sort) : "kind",
    favorites: ids(x?.favorites),
    recent: ids(x?.recent),
  };
}
export const addRecent = (recent: string[], id: string) => [id, ...recent.filter((x) => x !== id)].slice(0, RECENT_MAX);

export function useGameShelf() {
  const me = useAtomValue(userAtom)?.id ?? "";
  const [all, setAll] = useAtom(prefsAtom);
  const prefs = readPrefs(all?.[me]);
  const change = (fn: (p: GameShelfPrefs) => Partial<GameShelfPrefs>) =>
    setAll((old) => {
      const mine = readPrefs(old?.[me]);
      return { ...old, [me]: { ...mine, ...fn(mine) } };
    });
  return {
    ...prefs,
    change,
    toggleFavorite: (id: string) => change((p) => ({ favorites: p.favorites.includes(id) ? p.favorites.filter((x) => x !== id) : [...p.favorites, id] })),
    played: (id: string) => change((p) => ({ recent: addRecent(p.recent, id) })),
  };
}

export const gamesById = (list: string[], disabled: string[]) =>
  list.flatMap((id) => (disabled.includes(id) ? [] : (GAMES.find((g) => g.id === id) ?? [])));
