// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Farbcode knacken": geheime Farbfolge mit möglichst wenigen Versuchen finden. Alle haben dieselben
// Codes und spielen im eigenen Tempo.
import { best, fail, GameEngine, log, LogEntry, range, Rng, shuffle } from '../types';
import { withEndless } from '../endless';

export const CODE_TRIES = 10;
interface Guess {
  c: number[];
  /** richtige Farbe am richtigen Platz */
  hit: number;
  /** richtige Farbe am falschen Platz */
  near: number;
}
interface Seat {
  round: number;
  /** Versuche je Runde */
  tries: Guess[][];
  score: number;
  out: boolean;
}
export interface CodeState {
  codes: number[][];
  length: number;
  colors: number;
  repeat: boolean;
  seats: Seat[];
  log: LogEntry[];
}
export function compareCode(code: number[], c: number[]): { hit: number; near: number } {
  const hit = code.filter((v, i) => v === c[i]).length;
  const both = [...new Set(code)].reduce((a, v) => a + Math.min(code.filter((x) => x === v).length, c.filter((x) => x === v).length), 0);
  return { hit, near: both - hit };
}
const makeCode = (length: number, colors: number, repeat: boolean, rng: Rng) => (repeat ? range(length).map(() => rng.int(colors)) : shuffle(range(colors), rng).slice(0, length));
const over = (s: CodeState, p: Seat) => p.out || p.round >= s.codes.length;

const plain: GameEngine<CodeState> = {
  id: 'codebreaker',
  min: 1,
  max: 8,
  bots: false,
  // Zurücknehmen verriete die Antwort auf einen Versuch umsonst
  undo: false,
  options: { length: [4, 5, 3], colors: [6, 8], repeat: [true, false], rounds: [1, 3, 5] },
  setup(n, o, rng) {
    const [length, colors, repeat] = [Number(o.length), Number(o.colors), o.repeat === true];
    return {
      length, colors, repeat, codes: range(Number(o.rounds)).map(() => makeCode(length, colors, repeat, rng)), log: [],
      seats: range(n).map(() => ({ round: 0, tries: [[]], score: 0, out: false })),
    };
  },
  active: (s) => range(s.seats.length).filter((i) => !over(s, s.seats[i])),
  move(s, seat, m) {
    const me = s.seats[seat];
    if (m?.t === 'giveup') {
      me.out = true;
      log(s, seat, 'gives up');
      return;
    }
    const c = m?.c;
    if (!Array.isArray(c) || c.length !== s.length || c.some((v) => !Number.isInteger(v) || v < 0 || v >= s.colors)) fail('Fill all places first');
    const code = s.codes[me.round];
    const r = compareCode(code, c);
    const tries = me.tries[me.round];
    tries.push({ c: [...c], ...r });
    const solved = r.hit === s.length;
    if (!solved && tries.length < CODE_TRIES) return;
    if (solved) {
      me.score += CODE_TRIES + 1 - tries.length;
      log(s, seat, 'cracks code {{n}} in {{m}} tries', { n: me.round + 1, m: tries.length });
    } else log(s, seat, 'does not crack code {{n}}', { n: me.round + 1 });
    me.round++;
    if (me.round < s.codes.length) me.tries.push([]);
  },
  view(s, seat) {
    const end = s.seats.every((p) => over(s, p));
    const me = seat === null ? null : s.seats[seat];
    return {
      length: s.length, colors: s.colors, repeat: s.repeat, rounds: s.codes.length, max: CODE_TRIES, log: s.log,
      // Codes nur zu Runden, die die Person hinter sich hat
      codes: s.codes.map((c, i) => (end || (me && (over(s, me) || i < me.round)) ? c : null)),
      seats: s.seats.map((p) => ({ round: p.round, score: p.score, out: p.out, tries: p.tries.map((t) => t.map(({ hit, near }) => ({ hit, near }))) })),
      mine: me?.tries ?? (end ? s.seats[0].tries : []),
    };
  },
  result(s) {
    if (s.seats.some((p) => !over(s, p))) return null;
    const scores = s.seats.map((p) => p.score);
    const none = scores.length < 2 || Math.max(...scores) === Math.min(...scores);
    return { winners: none ? [] : best(scores), scores, reason: 'Fewer tries give more points' };
  },
  auto: () => ({ t: 'giveup' }),
};
export const codebreaker = withEndless(plain, {
  key: 'rounds',
  solved: (s) => s.seats[0].tries[0].some((g) => g.hit === s.length),
  points: (s) => s.seats[0].score,
});
