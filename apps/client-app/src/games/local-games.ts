// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Mini-Games ohne Server: Gegenstück zu apps/server/src/lt4/games (games.service.ts, game-saves.service.ts) für eine
// Person auf einem Gerät. Die Regeln (engines/*) sind dieselben Dateien wie auf dem Server, die Bretter dieselben wie
// im Web; hier liegt nur, was sonst Datenbank und Timer machen.
//
// Unterschied zum Server: Die Spieluhr steht, solange ein Spiel nicht offen ist (Fenster zu, App im Hintergrund oder
// beendet). So geht unterwegs nichts verloren. Spiele, die von sich aus weiterlaufen sollen (idle in catalog.ts, z. B.
// der Hardware-Klicker), behalten die echte Uhrzeit.
import { cleanOptions, engineOf, hasEngine } from "../../../server/src/lt4/games/registry";
import { type GameEngine, GameError, type GameOptions, type GameResult, type Rng } from "../../../server/src/lt4/games/types";
import { alsoReady, isShared, moveSeat, ownSeats, sharedSeats, viewSeat } from "../../../server/src/lt4/games/shared-seats";
import { canUndo, forgetUndo, moveWithUndo, undoCount, undoMove, undoRng } from "../../../server/src/lt4/games/undo";
import { type Backend, Files } from "./files";

/** Kennung der einzigen Person in der App (auch in current-user-atom.ts) */
export const ME = "local";
const MY_NAME = "Du";
const INDEX = "games";
const MAX_GAMES = 50;
const MAX_SAVES = 20;
const MAX_AUTO = 5;
const MAX_CONCEPTS = 100;
const MAX_CONCEPT_SIZE = 4000;
const CONCEPT_GAMES = ["tycoon", "duel"];
const BOT_DELAY_MS = 900;
/** Zeit für letzte Eingaben: Manche Bretter schicken sie gesammelt erst kurz nach dem Ablauf */
const GRACE_MS = 1500;
const gameFile = (id: string) => `game-${id}`;
const saveFile = (id: string) => `gamesave-${id}`;

interface Seat {
  u: string | null;
  bot?: boolean;
  left?: boolean;
  look?: string;
  /** Platz am gemeinsamen Gerät: eingegebener Name (shared-seats.ts) */
  local?: string;
}
type Status = "open" | "running" | "finished" | "cancelled";
/** Alles außer dem Spielstand; davon lebt die Liste "Meine Spiele". */
interface Meta {
  id: string;
  game: string;
  options: GameOptions;
  status: Status;
  seats: Seat[];
  active: number[];
  seq: number;
  turnMinutes: number;
  turnAt: string;
  result: GameResult | null;
  /** So viele ms geht die Spieluhr nach, weil das Spiel so lange zu war */
  lag: number;
  /** Seit wann die Spieluhr steht (ms). Nach einem Absturz gilt der letzte gespeicherte Zug. */
  stopped: number | null;
  savedAt: number;
}
interface Game extends Meta {
  /** Spielstand als JSON: Ein abgelehnter Zug lässt ihn so unberührt, wie auf dem Server die Datenbank */
  state: string | null;
}
interface SaveMeta {
  id: string;
  game: string;
  kind: "save" | "auto" | "concept";
  name: string;
  info: Record<string, unknown>;
  updatedAt: string;
}
interface SaveData {
  options: GameOptions;
  seats: Seat[];
  turnMinutes: number;
  state: any;
  at: number;
}
interface Index {
  games: Meta[];
  saves: SaveMeta[];
}
export interface LocalGamesHost {
  backend: Backend;
  /** Läuft das Spiel auch bei geschlossenem Fenster weiter? */
  isIdle: (game: string) => boolean;
  /** Name der Person in der Spielerliste */
  myName?: string;
  /** Fragen fürs Quizduell aus Seiten des Notizbuchs (Einstellung "pages") */
  questions?: (pages: string) => Promise<unknown[]>;
}

const rng: Rng = {
  int: (n) => {
    // Werte oberhalb des größten Vielfachen von n verwerfen, sonst kämen kleine Zahlen öfter
    const top = Math.floor(2 ** 32 / n) * n;
    const x = new Uint32Array(1);
    do crypto.getRandomValues(x);
    while (x[0] >= top);
    return x[0] % n;
  },
};
const human = (s: Seat) => !s.bot && !s.left;
const auto = (s: Seat) => !human(s);
const lookOf = (e: GameEngine, look?: unknown): Pick<Seat, "look"> => (typeof look === "string" && e.looks?.includes(look) ? { look } : {});
const solo = (e: GameEngine) => e.min === 1 && !e.bots && !e.leave;
const clean = (name: unknown) => String(name ?? "").replace(/\p{Cc}/gu, "").trim().slice(0, 60);
const fail = (message: string): never => {
  throw new GameError(message);
};
const metaOf = ({ state: _, ...meta }: Game): Meta => meta;

export class LocalGames {
  private readonly files: Files;
  private index: Index | null = null;
  private loading: Promise<Index> | null = null;
  private games = new Map<string, Game>();
  /** offenes Spiel, für das die Uhr läuft */
  private open: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private listeners = new Set<(id: string) => void>();

  constructor(private readonly host: LocalGamesHost) {
    this.files = new Files(host.backend);
  }

  /** Der Computer hat gezogen oder eine Zeit ist abgelaufen */
  onChange(fn: (id: string) => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  // ------------------------------------------------------------ Ablage

  private load(): Promise<Index> {
    if (this.stopped) return Promise.reject(new GameError("Game not found"));
    this.loading ??= (async () => {
      const raw = await this.files.read(INDEX);
      let index: Index = { games: [], saves: [] };
      if (raw) {
        try {
          const v = JSON.parse(raw);
          index = { games: Array.isArray(v?.games) ? v.games : [], saves: Array.isArray(v?.saves) ? v.saves : [] };
        } catch (e) {
          console.error("Liste der Spiele ist beschädigt", e);
        }
      }
      // Beendete Spiele braucht niemand mehr. Spiele einer neueren App-Version bleiben liegen.
      const over = index.games.filter((g) => g.status !== "running");
      for (const g of over) this.files.write(gameFile(g.id), null);
      index.games = index.games.filter((g) => g.status === "running");
      this.index = index;
      if (over.length) this.storeIndex();
      return index;
    })();
    this.loading.catch(() => (this.loading = null));
    return this.loading;
  }
  private storeIndex() {
    this.files.write(INDEX, JSON.stringify(this.index));
  }
  private store(g: Game) {
    g.savedAt = Date.now();
    const index = this.index!;
    const at = index.games.findIndex((x) => x.id === g.id);
    if (at < 0) index.games.push(metaOf(g));
    else index.games[at] = metaOf(g);
    this.files.write(gameFile(g.id), JSON.stringify(g));
    this.storeIndex();
  }
  private async game(id: unknown): Promise<Game> {
    const index = await this.load();
    const known = this.games.get(String(id));
    if (known) return known;
    if (!index.games.some((g) => g.id === id)) fail("Game not found");
    const raw = await this.files.read(gameFile(String(id)));
    const again = this.games.get(String(id));
    if (again) return again;
    if (!raw) {
      index.games = index.games.filter((g) => g.id !== id);
      this.storeIndex();
      return fail("Game not found");
    }
    const g = JSON.parse(raw) as Game;
    if (!hasEngine(g.game)) fail("Unknown game");
    // App wurde beendet, ohne das Spiel zu schließen: ab dem letzten gespeicherten Zug stand die Uhr
    g.stopped ??= g.savedAt;
    this.games.set(g.id, g);
    return g;
  }
  private drop(id: string) {
    this.games.delete(id);
    this.index!.games = this.index!.games.filter((g) => g.id !== id);
    this.files.write(gameFile(id), null);
    this.storeIndex();
  }

  // ---------------------------------------------------------- Spieluhr

  private now(g: Game) {
    return this.host.isIdle(g.game) ? Date.now() : (g.stopped ?? Date.now()) - g.lag;
  }
  /** Läuft gerade eine Zeit ab, die beim Schließen stehen bleibt? Dann muss das Brett danach neu starten. */
  ticking(id: string) {
    const g = this.games.get(id);
    return !!g && g.status === "running" && !this.host.isIdle(g.game) && (engineOf(g.game).deadline?.(JSON.parse(g.state!)) ?? null) !== null;
  }
  /** Spielfenster ist zu sehen: Uhr und Computer laufen */
  async enter(id: string) {
    const g = await this.game(id);
    if (this.open && this.open !== id) this.leave(this.open);
    this.open = id;
    if (g.stopped !== null) {
      g.lag += Math.max(0, Date.now() - g.stopped);
      g.stopped = null;
      this.store(g);
    }
    this.schedule(g);
  }
  /** Spielfenster zu oder App im Hintergrund: Uhr anhalten */
  leave(id: string) {
    if (this.open === id) {
      this.open = null;
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
    }
    const g = this.games.get(id);
    if (!g || g.stopped !== null) return;
    g.stopped = Date.now();
    this.store(g);
  }
  /** Fenster endgültig geschlossen: beendetes Spiel wegräumen */
  close(id: string) {
    this.leave(id);
    const g = this.games.get(id);
    if (g && g.status !== "running") this.drop(id);
  }
  flush() {
    return this.files.flush();
  }
  /** Beim Sperren: alles schreiben und aus dem Arbeitsspeicher entfernen */
  async shutdown() {
    if (this.open) this.close(this.open);
    this.stopped = true;
    await this.files.flush();
    this.forget();
  }
  /** Ohne zu schreiben vergessen (App wurde zurückgesetzt) */
  forget() {
    this.stopped = true;
    this.open = null;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.files.forget();
    this.games.clear();
    this.index = null;
    this.listeners.clear();
  }

  // ------------------------------------------------------------ Ablauf

  /** Ändert ein Spiel. fn gibt false zurück, wenn nichts zu tun ist; wirft es, bleibt alles beim Alten. */
  private change(g: Game, fn: (x: { state: any; seats: Seat[]; status: Status; result: GameResult | null }, e: GameEngine) => boolean | void): boolean {
    const e = engineOf(g.game);
    const x = { state: g.state === null ? null : JSON.parse(g.state), seats: structuredClone(g.seats), status: g.status, result: g.result };
    const mark = x.status === "running" ? (e.checkpoint?.(x.state) ?? null) : null;
    if (fn(x, e) === false) return false;
    if (x.status === "running" && !x.result) {
      const result = e.result(x.state);
      if (result) Object.assign(x, { status: "finished", result });
    }
    Object.assign(g, {
      state: x.state === null ? null : JSON.stringify(x.state), seats: x.seats, status: x.status, result: x.result, seq: g.seq + 1,
      turnAt: new Date(this.now(g)).toISOString(), active: x.status === "running" ? e.active(x.state) : [],
    });
    this.store(g);
    if (mark !== null && g.status === "running" && e.checkpoint!(x.state) !== mark) this.autosave(g);
    if (this.open === g.id) this.schedule(g);
    return true;
  }

  private schedule(g: Game) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.open !== g.id || g.status !== "running") return;
    const e = engineOf(g.game);
    const state = JSON.parse(g.state!);
    const deadline = e.deadline?.(state) ?? null;
    const waits = [
      ...(e.active(state).some((i) => auto(g.seats[i])) ? [e.botDelay?.(state) ?? BOT_DELAY_MS] : []),
      ...(deadline !== null ? [Math.max(0, deadline + GRACE_MS - this.now(g))] : []),
    ];
    if (!waits.length) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.step(g);
    }, Math.min(2 ** 31 - 1, ...waits));
  }

  private step(g: Game) {
    if (this.open !== g.id || this.games.get(g.id) !== g) return;
    const changed = this.change(g, (x, e) => {
      if (x.status !== "running") return false;
      const now = this.now(g);
      const due = e.deadline?.(x.state);
      const chance = () => (canUndo(e, x.seats) ? undoRng(x.state) : rng);
      if (due && now >= due + GRACE_MS && e.tick?.(x.state, now, chance())) return;
      const seat = e.active(x.state).find((i) => auto(x.seats[i]));
      if (seat === undefined) return false;
      const r = chance();
      e.move(x.state, seat, e.auto(x.state, seat, r), r, now);
    });
    if (changed) for (const fn of this.listeners) fn(g.id);
    else this.retry(g);
  }
  /** tick() hatte noch nichts zu tun: kurz darauf noch einmal nachsehen, ohne den Rechner auszulasten */
  private retry(g: Game) {
    if (this.open !== g.id || g.status !== "running" || !engineOf(g.game).deadline?.(JSON.parse(g.state!))) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.schedule(g);
    }, 500);
  }

  private summary(g: Meta) {
    const e = engineOf(g.game);
    return {
      id: g.id, conversationId: ME, messageId: null, game: g.game, options: g.options, status: g.status, min: e.min, max: e.max,
      seats: g.seats.map((s) => ({
        userId: s.u, name: s.u && !isShared(g.seats) ? (this.host.myName ?? MY_NAME) : null, avatarUrl: null, bot: !!s.bot, left: !!s.left, away: false, look: s.look ?? null, local: s.local ?? null,
      })),
      active: g.active, seq: g.seq, turnAt: g.turnAt, turnMinutes: g.turnMinutes, result: g.result, createdBy: ME, round: true, invited: [],
    };
  }
  private view(g: Game) {
    const e = engineOf(g.game);
    const state = g.state === null ? null : JSON.parse(g.state);
    const seat = viewSeat(e, state, g.status === "running", g.seats, ME);
    // Einmal durch JSON wie bei der Antwort eines Servers
    return JSON.parse(JSON.stringify({
      game: this.summary(g), seat, now: this.now(g), view: state && g.status !== "open" ? e.view(state, seat) : null,
      undo: seat !== null && state && canUndo(e, g.seats) ? undoCount(state) : null,
    }));
  }

  private add(index: Index, e: GameEngine, part: Pick<Game, "options" | "seats" | "turnMinutes">, state: (now: number) => any): Game {
    if (index.games.length >= MAX_GAMES) fail("You have too many open games. Finish or give up one first.");
    const now = Date.now();
    const made = state(now);
    const g: Game = {
      ...part, id: crypto.randomUUID(), game: e.id, status: "running", active: e.active(made), seq: 1, turnAt: new Date(now).toISOString(), result: null,
      lag: 0, stopped: now, savedAt: now, state: JSON.stringify(made),
    };
    this.games.set(g.id, g);
    this.store(g);
    return g;
  }

  // ---------------------------------------------------------- Aktionen

  private async create(b: any) {
    const index = await this.load();
    const e = engineOf(b.game);
    const options = cleanOptions(e, b.options);
    const extra = e.id === "quizduel" && options.topic === "pages" ? await this.host.questions?.(String(options.pages)) : undefined;
    const people: Seat[] = b.local ? sharedSeats(e, ME, b.local) : [{ u: ME }];
    const bots = e.bots ? Math.min(Math.max(0, b.bots ?? 0), e.max - people.length) : 0;
    const seats: Seat[] = [...people.map((s, i) => ({ ...s, ...lookOf(e, i ? b.botLook : b.look) })), ...Array.from({ length: bots }, () => ({ u: null, bot: true, ...lookOf(e, b.botLook) }))];
    if (seats.length < e.min) fail("More players are needed");
    const g = this.add(index, e, { options, seats, turnMinutes: 1440 }, (now) => e.setup(seats.length, options, rng, now, extra));
    return { id: g.id, status: g.status };
  }

  private async move(b: any) {
    const g = await this.game(b.id);
    const quiet = engineOf(g.game).quiet?.(b.move) ?? false;
    this.change(g, (x, e) => {
      if (x.status !== "running") fail("The game is over");
      const m = JSON.parse(JSON.stringify(b.move));
      const seat = moveSeat(e, x.state, x.seats, ME);
      for (const i of [seat, ...alsoReady(e, x.state, x.seats, ME, seat, m)]) {
        if (canUndo(e, x.seats)) moveWithUndo(e, x.state, i, m, this.now(g));
        else e.move(x.state, i, m, rng, this.now(g));
      }
    });
    return quiet === true ? { ok: true } : this.view(g);
  }

  private async undo(b: any) {
    const g = await this.game(b.id);
    this.change(g, (x, e) => {
      const back = canUndo(e, x.seats) && ["running", "finished"].includes(x.status) ? undoMove(x.state) : null;
      if (!back) fail("Nothing to undo");
      Object.assign(x, { state: back, status: "running", result: null });
    });
    return this.view(g);
  }

  private async giveUp(b: any) {
    const g = await this.game(b.id);
    this.change(g, (x, e) => {
      const own = ownSeats(x.seats, ME);
      if (x.status !== "running" || !own.length) return false;
      // Am gemeinsamen Gerät gibt auf, wer gerade dran ist
      const seat = e.active(x.state).find((i) => own.includes(i)) ?? own[0];
      if (solo(e)) {
        if (!e.active(x.state).includes(seat)) return false;
        e.move(x.state, seat, e.auto(x.state, seat, rng), rng, this.now(g));
        return forgetUndo(x.state);
      }
      x.seats[seat].left = true;
      if (e.leave && e.leave(x.state, seat, x.seats.filter(human).length) !== false) {
        return forgetUndo(x.state);
      }
      if (x.seats.length === 2) Object.assign(x, { status: "finished", result: { winners: [1 - seat], reason: "The other side gave up" } });
      else {
        // Wie auf dem Server: Ohne Computer gewinnt, wer übrig bleibt, sonst spielt der Computer für die Person weiter
        const rest = x.seats.flatMap((s, i) => (human(s) ? [i] : []));
        if (!rest.length) x.status = "cancelled";
        else if (rest.length === 1 && !x.seats.some((s) => s.bot)) Object.assign(x, { status: "finished", result: { winners: rest, reason: "All others gave up" } });
      }
    });
    return { ok: true };
  }

  private async look(b: any) {
    const g = await this.game(b.id);
    if (g.status !== "running" || !g.seats[b.seat] || !engineOf(g.game).looks?.includes(b.look)) fail("This is not possible right now");
    g.seats[b.seat].look = b.look;
    g.seq++;
    this.store(g);
    return { ok: true };
  }

  private async mine() {
    const index = await this.load();
    const items = index.games
      .filter((g) => g.status === "running" && hasEngine(g.game))
      .sort((a, b) => b.savedAt - a.savedAt)
      .map((g) => ({ ...this.summary(g), myTurn: g.active.some((i) => g.seats[i].u === ME) }));
    return { items: structuredClone(items), invites: [] };
  }

  // -------------------------------------------- Spielstände und Konzepte

  private put(kind: SaveMeta["kind"], game: string, name: string, info: Record<string, unknown>, data: unknown) {
    const saves = this.index!.saves;
    const old = saves.find((s) => s.game === game && s.kind === kind && s.name === name);
    const entry: SaveMeta = { id: old?.id ?? crypto.randomUUID(), game, kind, name, info, updatedAt: new Date().toISOString() };
    if (old) Object.assign(old, entry);
    else saves.push(entry);
    this.files.write(saveFile(entry.id), JSON.stringify(data));
    this.storeIndex();
  }
  private removeSave(id: string) {
    this.index!.saves = this.index!.saves.filter((s) => s.id !== id);
    this.files.write(saveFile(id), null);
    this.storeIndex();
  }
  private assertRoom(game: string, kind: SaveMeta["kind"], name: string, max: number, message: string) {
    const rows = this.index!.saves.filter((s) => s.game === game && s.kind === kind);
    if (rows.length >= max && !rows.some((s) => s.name === name)) fail(message);
  }
  private snapshot(g: Game): [Record<string, unknown>, SaveData] {
    const { undoLog: _, ...state } = JSON.parse(g.state!);
    return [
      { ...engineOf(g.game).info?.(state, g.seats.findIndex((s) => s.u === ME)), players: g.seats.length },
      { options: g.options, seats: g.seats, turnMinutes: g.turnMinutes, state, at: this.now(g) },
    ];
  }
  private autosave(g: Game) {
    if (!engineOf(g.game).saves) return;
    this.put("auto", g.game, g.id, ...this.snapshot(g));
    const old = this.sorted(g.game).filter((s) => s.kind === "auto").slice(MAX_AUTO);
    for (const s of old) this.removeSave(s.id);
  }
  private sorted(game: string) {
    return this.index!.saves.filter((s) => s.game === game).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  private async listSaves(b: any) {
    await this.load();
    const rows = this.sorted(b.game);
    const concepts = await Promise.all(
      rows.filter((s) => s.kind === "concept").map(async (s) => ({ ...s, data: JSON.parse((await this.files.read(saveFile(s.id))) ?? "null") })),
    );
    return { saves: structuredClone(rows.filter((s) => s.kind !== "concept")), concepts: concepts.filter((c) => c.data) };
  }
  private async saveGame(b: any) {
    const g = await this.game(b.id);
    const name = clean(b.name);
    if (!name) fail("Please enter a name");
    if (g.status !== "running" || !engineOf(g.game).saves) fail("This game cannot be saved");
    this.assertRoom(g.game, "save", name, MAX_SAVES, "You can keep at most 20 saved games. Delete an old one first.");
    this.put("save", g.game, name, ...this.snapshot(g));
    return { ok: true };
  }
  private async loadSave(b: any) {
    const index = await this.load();
    const save = index.saves.find((s) => s.id === b.id && s.kind !== "concept");
    const raw = save && (await this.files.read(saveFile(save.id)));
    if (!raw) return fail("Saved game not found");
    const data = JSON.parse(raw) as SaveData;
    const e = engineOf(save.game);
    e.reseat?.(data.state, data.seats.map(human));
    const g = this.add(index, e, data, (now) => {
      e.shift?.(data.state, now - data.at);
      return data.state;
    });
    return { id: g.id };
  }
  private async concept(b: any) {
    await this.load();
    const name = clean(b.name);
    if (!name) fail("Please enter a name");
    if (!CONCEPT_GAMES.includes(b.game) || JSON.stringify(b.data).length > MAX_CONCEPT_SIZE) fail("This concept cannot be saved");
    this.assertRoom(b.game, "concept", name, MAX_CONCEPTS, "You can keep at most 100 concepts. Delete an old one first.");
    this.put("concept", b.game, name, {}, b.data);
    return { ok: true };
  }

  /** Dieselben Adressen wie /lt4-games/… auf dem Server (games.controller.ts) */
  async handle(path: string, body: any = {}): Promise<any> {
    switch (path) {
      case "create": return this.create(body);
      case "mine": return this.mine();
      case "get": return this.view(await this.game(body.id));
      case "move": return this.move(body);
      case "undo": return this.undo(body);
      case "leave": return this.giveUp(body);
      case "look": return this.look(body);
      // Nur in der App: angefangenes Spiel ohne Ergebnis wegwerfen. Gespeicherte Stände bleiben.
      case "remove":
        await this.load();
        this.leave(body.id);
        this.drop(body.id);
        return { ok: true };
      case "saves/list": return this.listSaves(body);
      case "saves/save": return this.saveGame(body);
      case "saves/load": return this.loadSave(body);
      case "saves/concept": return this.concept(body);
      case "saves/delete":
        await this.load();
        this.removeSave(body.id);
        return { ok: true };
      default: return fail("This is not possible right now");
    }
  }
}
