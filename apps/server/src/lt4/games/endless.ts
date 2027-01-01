// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Endlos-Modus für Rätselspiele: Auf jede gelöste Stufe folgt eine neue, bis man selbst aufhört.
//
// Die Hülle legt je Person (gemeinsam: für alle) eine gewöhnliche Partie mit genau einer Stufe an und tauscht
// sie aus, sobald sie vorbei ist. Die Regeln der Spiele bleiben dabei unverändert. Gespeichert werden nur die
// Startwerte der Stufen, damit alle dieselben Aufgaben bekommen.
//
// Der Endlos-Modus ist immer der Wert 0 einer Einstellung, in der Oberfläche steht er in catalog.ts.
import { best, GameEngine, GameOptions, log, LogEntry, range, Rng } from './types';
import { seeded } from './undo-random';

interface EndlessConfig<S> {
  /** Einstellung, deren Wert 0 „endlos“ bedeutet */
  key: string;
  /** Stufe geschafft? */
  solved(s: S): boolean;
  /** Punkte der Stufe, auch wenn sie nicht geschafft ist; ohne Angabe zählen die geschafften Stufen */
  points?(s: S): number;
  /** Woran man dieselbe Aufgabe erkennt, und wie viele andere dazwischen liegen sollen */
  same?: { of(s: S): string; gap(o: GameOptions): number };
  /** Ab der zweiten Stufe läuft die Uhr ohne Startknopf */
  start?: boolean;
  /** Das Spiel hat einen eigenen Knopf zum Überspringen. 'show' = danach noch die Lösung zeigen */
  skip?: 'next' | 'show';
}
interface Board<S> {
  /** Nummer der laufenden Stufe ab 0 */
  at: number;
  solved: number;
  points: number;
  game: S;
  /** eben beendete Stufe, bis zum ersten Zug in der nächsten */
  last: { game: S; solved: boolean; points: number } | null;
}
export interface EndlessState<S = any> {
  endless: true;
  options: GameOptions;
  coop: boolean;
  seeds: number[];
  /** zuletzt vergebene Aufgaben */
  recent: string[];
  boards: Board<S>[];
  out: boolean[];
  log: LogEntry[];
}
const isEndless = (s: any): s is EndlessState => s?.endless === true;

export function withEndless<S>(e: GameEngine<S>, c: EndlessConfig<S>): GameEngine<any> {
  function make(s: EndlessState<S>, at: number, now: number): S {
    const seats = s.coop ? s.out.length : 1;
    const game = e.setup(seats, { ...s.options, [c.key]: 1 }, seeded(`endless:${s.seeds[at]}`), now, true);
    if (c.start && at) range(seats).forEach((i) => e.move(game, i, { t: 'start' }, seeded(''), now));
    // Wer gemeinsam gespielt und aufgehört hat, sitzt auch in der nächsten Stufe nicht mehr am Brett
    if (s.coop) s.out.forEach((x, i) => x && e.move(game, i, { t: 'giveup' }, seeded(''), now));
    return game;
  }
  function level(s: EndlessState<S>, at: number, rng: Rng, now: number): S {
    if (at < s.seeds.length) return make(s, at, now);
    for (let k = 0; ; k++) {
      s.seeds[at] = rng.int(1_000_000_000);
      const game = make(s, at, now);
      const name = c.same?.of(game);
      if (name === undefined) return game;
      const again = s.recent.includes(name);
      if (again && k < 40) continue;
      s.recent = [...s.recent, name].slice(-c.same!.gap(s.options));
      return game;
    }
  }
  function next(s: EndlessState<S>, b: Board<S>, seat: number, skipped: boolean, rng: Rng, now: number) {
    const solved = !skipped && c.solved(b.game);
    const points = skipped ? 0 : c.points ? c.points(b.game) : Number(solved);
    if (solved) b.solved++;
    b.points += points;
    b.last = skipped ? null : { game: b.game, solved, points };
    log(s, s.coop ? null : seat, solved ? 'Level {{n}} is solved' : skipped ? 'skips level {{n}}' : 'Level {{n}} is not solved', { n: b.at + 1 });
    b.at++;
    b.game = level(s, b.at, rng, now);
  }
  const boardOf = (s: EndlessState<S>, seat: number) => s.boards[s.coop ? 0 : seat];
  return {
    ...e,
    options: { ...e.options, [c.key]: [...(e.options?.[c.key] ?? [1]), 0] },
    setup(n, o, rng, now, extra) {
      if (o[c.key] !== 0) return e.setup(n, o, rng, now, extra);
      const coop = o.mode === 'coop';
      const s: EndlessState<S> = { endless: true, options: o, coop, seeds: [], recent: [], boards: [], out: Array(n).fill(false), log: [] };
      s.boards = range(coop ? 1 : n).map(() => ({ at: 0, solved: 0, points: 0, game: level(s, 0, rng, now), last: null }));
      return s;
    },
    active: (s) => (isEndless(s) ? range(s.out.length).filter((i) => !s.out[i]) : e.active(s)),
    move(s, seat, m, rng, now) {
      if (!isEndless(s)) return e.move(s, seat, m, rng, now);
      const b = boardOf(s, seat);
      const at = s.coop ? seat : 0;
      if (m?.t === 'giveup') {
        s.out[seat] = true;
        b.last = null;
        // Auch was in der angefangenen Stufe schon erreicht ist, zählt (gemeinsam erst, wenn alle aufhören)
        if (!s.coop || s.out.every(Boolean)) b.points += c.points?.(b.game) ?? 0;
        // Deckt je nach Spiel die Lösung der letzten Stufe auf
        e.move(b.game, at, m, rng, now);
        log(s, seat, 'ends the endless mode after {{n}} solved levels', { n: b.solved });
        return;
      }
      // Kam noch aus der vorigen Stufe
      if (m?.lv !== undefined && m.lv !== b.at) return;
      if (m?.t === 'pass' || (m?.t === 'skip' && c.skip === 'next')) return next(s, b, seat, true, rng, now);
      const { lv: _, ...own } = m ?? {};
      e.move(b.game, at, own, rng, now);
      if (e.result(b.game)) next(s, b, seat, false, rng, now);
      else b.last = null;
    },
    view(s, seat) {
      if (!isEndless(s)) return e.view(s, seat);
      const at = s.coop ? seat : 0;
      const b = seat === null ? (s.coop ? s.boards[0] : null) : boardOf(s, seat);
      return {
        log: s.log,
        endless: {
          at: b?.at ?? 0, coop: s.coop, scored: !!c.points, ownSkip: !!c.skip,
          last: b?.last ? { solved: b.last.solved, points: b.last.points, view: e.view(b.last.game, at) } : null,
          seats: s.out.map((out, i) => { const x = boardOf(s, i); return { out, at: x.at, solved: x.solved, points: x.points + (out ? 0 : (c.points?.(x.game) ?? 0)) }; }),
        },
        board: b ? e.view(b.game, at) : null,
      };
    },
    result(s) {
      if (!isEndless(s)) return e.result(s);
      if (s.out.some((x) => !x)) return null;
      const scores = s.out.map((_, i) => boardOf(s, i).points);
      const some = Math.max(...scores) > 0;
      return {
        winners: scores.length < 2 || !some ? [] : s.coop ? range(scores.length) : best(scores), scores,
        reason: scores.length < 2 || s.coop ? 'Endless mode ended' : c.points ? 'Most points win' : 'Most solved levels win',
      };
    },
  };
}
