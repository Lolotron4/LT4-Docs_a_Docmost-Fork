// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Fünf Würfel": dreimal würfeln, dann eines von 13 Feldern eintragen.
import { DICE_OPTION, best, fail, GameEngine, index, log, LogEntry, range, rollDice } from '../types';

export const DICE_FIELDS = 13;
const BONUS_FROM = 63;
const BONUS = 35;
const TRIES = 16;
export interface FiveDiceState {
  /** eigene Würfel: Ergebnisse werden eingegeben */
  own?: boolean;
  sheets: (number | null)[][];
  turn: number;
  dice: number[] | null;
  /** Würfe in diesem Zug */
  rolls: number;
  kept: boolean[];
  log: LogEntry[];
}
/** Punkte für Feld f: 0–5 Einser bis Sechser, dann Dreier-, Viererpasch, Full House, kleine und große Straße, Fünferpasch, Chance */
export function diceScore(d: number[], f: number): number {
  const n = [0, 0, 0, 0, 0, 0, 0];
  for (const x of d) n[x]++;
  const sum = d.reduce((a, b) => a + b, 0);
  const run = (len: number) => range(7 - len).some((a) => range(len).every((k) => n[a + 1 + k] > 0));
  const most = Math.max(...n);
  if (f < 6) return n[f + 1] * (f + 1);
  if (f === 6) return most >= 3 ? sum : 0;
  if (f === 7) return most >= 4 ? sum : 0;
  if (f === 8) return (n.includes(3) && n.includes(2)) || most === 5 ? 25 : 0;
  if (f === 9) return run(4) ? 30 : 0;
  if (f === 10) return run(5) ? 40 : 0;
  if (f === 11) return most === 5 ? 50 : 0;
  return sum;
}
export function diceTotal(sheet: (number | null)[]): { upper: number; bonus: number; total: number } {
  const upper = sheet.slice(0, 6).reduce<number>((a, v) => a + (v ?? 0), 0);
  const bonus = upper >= BONUS_FROM ? BONUS : 0;
  return { upper, bonus, total: bonus + sheet.reduce<number>((a, v) => a + (v ?? 0), 0) };
}
/** Was ein Feld im Schnitt bringt; darüber lohnt sich das Eintragen */
const USUAL = [2, 5, 8, 12, 15, 18, 21, 13, 17, 20, 18, 10, 22];
const worth = (d: number[], sheet: (number | null)[]) => Math.max(...range(DICE_FIELDS).filter((f) => sheet[f] === null).map((f) => diceScore(d, f) - USUAL[f]));
const over = (s: FiveDiceState) => s.sheets.every((x) => x.every((v) => v !== null));

export const fivedice: GameEngine<FiveDiceState> = {
  id: 'fivedice',
  min: 1,
  max: 8,
  local: 'open',
  bots: true,
  options: { dice: DICE_OPTION },
  setup: (n, o) => ({ own: o.dice === 'own', sheets: range(n).map(() => Array(DICE_FIELDS).fill(null)), turn: 0, dice: null, rolls: 0, kept: Array(5).fill(false), log: [] }),
  active: (s) => (over(s) ? [] : [s.turn]),
  move(s, seat, m, rng) {
    if (m?.t === 'roll') {
      if (s.rolls >= 3) fail('Choose a field now');
      const keep = s.dice && Array.isArray(m.keep) ? range(5).map((i) => m.keep[i] === true) : Array(5).fill(false);
      if (keep.every(Boolean)) fail('Leave at least one die free');
      const fresh = rollDice(keep.filter((k) => !k).length, rng, s.own, m.dice);
      s.dice = range(5).map((i) => (keep[i] ? s.dice![i] : fresh.shift()!));
      s.kept = keep;
      s.rolls++;
      return;
    }
    if (m?.t !== 'score' || !s.dice) fail();
    const f = index(m.f, DICE_FIELDS);
    if (s.sheets[seat][f] !== null) fail('This field is already filled');
    const n = diceScore(s.dice!, f);
    s.sheets[seat][f] = n;
    log(s, seat, 'enters {{n}} points', { n });
    s.turn = (s.turn + 1) % s.sheets.length;
    s.dice = null;
    s.rolls = 0;
    s.kept = Array(5).fill(false);
  },
  view: (s) => ({
    sheets: s.sheets, totals: s.sheets.map(diceTotal), turn: s.turn, dice: s.dice, rolls: s.rolls, kept: s.kept, log: s.log,
    options: s.dice ? range(DICE_FIELDS).map((f) => diceScore(s.dice!, f)) : null,
  }),
  result(s) {
    if (!over(s)) return null;
    const scores = s.sheets.map((x) => diceTotal(x).total);
    return { winners: scores.length > 1 ? best(scores) : [], scores, reason: scores.length > 1 ? 'Most points win' : 'Game finished' };
  },
  botDelay: (s) => (s.dice ? 1300 : 800),
  auto(s, seat, rng) {
    const { dice } = s;
    const sheet = s.sheets[seat];
    if (!dice) return { t: 'roll' };
    if (s.rolls < 3) {
      // Für jede Auswahl behaltener Würfel ein paar Würfe durchspielen
      const tryKeep = (mask: number) =>
        range(TRIES).reduce((a) => a + worth(dice.map((v, i) => (mask & (1 << i) ? v : 1 + rng.int(6))), sheet), 0) / TRIES;
      let mask = 31;
      let top = worth(dice, sheet);
      const seen = new Set<string>();
      for (let k = 0; k < 31; k++) {
        // Gleiche Augen nur einmal ausprobieren
        const same = dice.filter((_, i) => k & (1 << i)).sort().join('');
        if (seen.has(same)) continue;
        seen.add(same);
        const v = tryKeep(k);
        if (v > top + 0.5) {
          top = v;
          mask = k;
        }
      }
      if (mask !== 31) return { t: 'roll', keep: range(5).map((i) => !!(mask & (1 << i))) };
    }
    const free = range(DICE_FIELDS).filter((f) => sheet[f] === null);
    const value = (f: number) => diceScore(dice, f) - USUAL[f];
    return { t: 'score', f: free.reduce((a, b) => (value(b) > value(a) ? b : a)) };
  },
};
