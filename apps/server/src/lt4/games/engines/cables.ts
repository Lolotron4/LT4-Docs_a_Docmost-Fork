// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Kabelsalat": Kabelstücke drehen, bis alle Geräte am Router hängen. Allein, um die Wette oder gemeinsam.
import { cablesMissing, cableTurn, newCables } from '@docmost/editor-ext';
import { fail, GameEngine, index, log, LogEntry, range } from '../types';
import { withEndless } from '../endless';

const SIZES: Record<string, number> = { medium: 7, small: 5, large: 9, huge: 11 };
export interface CablesState {
  w: number;
  router: number;
  coop: boolean;
  /** Anschlüsse je Feld, gemeinsam gibt es nur ein Feld */
  fields: number[][];
  clicks: number[];
  /** so viele Drehungen genügen */
  par: number;
  started: number;
  /** Zeit in ms, -1 = aufgegeben, null = spielt noch */
  done: (number | null)[];
  log: LogEntry[];
}
/** Drehungen bis zur Lösung, links- oder rechtsherum */
export function turnsTo(from: number, to: number): number {
  let v = from;
  for (let k = 0; k < 4; k++, v = cableTurn(v)) if (v === to) return Math.min(k, 4 - k);
  return 0;
}
const plain: GameEngine<CablesState> = {
  id: 'cables',
  min: 1,
  max: 8,
  bots: false,
  options: { size: ['medium', 'small', 'large', 'huge'], mode: ['race', 'coop'] },
  setup(n, o, rng, now) {
    const w = SIZES[String(o.size)];
    const { router, solved, field } = newCables(w, w, (k) => rng.int(k));
    const coop = o.mode === 'coop';
    return {
      w, router, coop, fields: range(coop ? 1 : n).map(() => [...field]), clicks: Array(n).fill(0),
      par: field.reduce((a, v, i) => a + turnsTo(v, solved[i]), 0), started: now, done: Array(n).fill(null), log: [],
    };
  },
  active: (s) => range(s.done.length).filter((i) => s.done[i] === null),
  move(s, seat, m, _rng, now) {
    if (m?.t === 'giveup') {
      s.done[seat] = -1;
      log(s, seat, 'gives up');
      return;
    }
    if (m?.t !== 'turn') fail();
    const f = s.fields[s.coop ? 0 : seat];
    const i = index(m.i, f.length);
    f[i] = cableTurn(f[i], m.back === true);
    s.clicks[seat]++;
    if (cablesMissing(f, s.w, s.router)) return;
    const time = now - s.started;
    if (s.coop) s.done = s.done.map((d) => d ?? time);
    else s.done[seat] = time;
    log(s, s.coop ? null : seat, s.coop ? 'Solved together!' : 'has connected all devices');
  },
  view: (s, seat) => ({
    w: s.w, router: s.router, coop: s.coop, field: s.coop ? s.fields[0] : seat === null ? s.fields[0] : s.fields[seat], clicks: s.clicks, par: s.par,
    started: s.started, done: s.done, log: s.log, missing: s.done.map((_, i) => cablesMissing(s.fields[s.coop ? 0 : i], s.w, s.router)),
  }),
  result(s) {
    if (s.done.some((d) => d === null)) return null;
    const times = s.done.filter((d) => d! >= 0) as number[];
    if (!times.length) return { winners: [], reason: 'Nobody connected all devices' };
    const top = Math.min(...times);
    return { winners: range(s.done.length).filter((i) => s.done[i] === top), reason: 'All devices are connected' };
  },
  auto: () => ({ t: 'giveup' }),
};
export const cables = withEndless(plain, { key: 'series', solved: (s) => s.done.some((d) => d !== null && d >= 0) });
