// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hardware Defence": jede Person verteidigt ihren eigenen Server gegen dieselben Wellen. Eine Welle
// läuft im Browser, danach spielt der Server sie mit denselben Eingaben nach (lib/arcade/defense).
import { DEFENSE_MAPS, DefenseAct, DefenseRun, newDefenseRun, playDefenseWave } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

export interface DefenseState {
  seats: { run: DefenseRun; done: boolean }[];
  log: LogEntry[];
}
const end = (s: DefenseState, seat: number) => {
  const me = s.seats[seat];
  me.done = true;
  if (me.run.waves && me.run.wave >= me.run.waves) log(s, seat, 'survives all waves with {{n}} points', { n: me.run.score });
  else log(s, seat, 'finishes with {{n}} points', { n: me.run.score });
};
export const defense: GameEngine<DefenseState> = {
  id: 'defense',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { map: Object.keys(DEFENSE_MAPS), level: ['medium', 'easy', 'hard'], waves: [15, 10, 25, 0] },
  setup: (n, o) => ({ log: [], seats: range(n).map(() => ({ run: newDefenseRun(String(o.map), String(o.level), Number(o.waves)), done: false })) }),
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m) {
    const me = s.seats[seat];
    if (m?.t === 'giveup') return end(s, seat);
    if (m?.t !== 'wave' || m.wave !== me.run.wave || (m.falls ?? 0) !== (me.run.falls ?? 0) || !Array.isArray(m.acts) || m.acts.length > 400) fail();
    const ok = (m.acts as unknown[]).every((a, i, all: any[]) => Array.isArray(a) && Number.isInteger(a[0]) && a[0] >= -1 && Number.isInteger(a[2]) && ['b', 'u', 's'].includes(a[1]) && (!i || a[0] >= all[i - 1][0]));
    if (!ok || !playDefenseWave(me.run, m.acts as DefenseAct[])) fail();
    if (me.run.over) end(s, seat);
    else if ((me.run.falls ?? 0) > (m.falls ?? 0)) log(s, seat, 'loses the server in wave {{n}}', { n: me.run.wave + 1 });
    else if (me.run.wave % 5 === 0) log(s, seat, 'survives wave {{n}}', { n: me.run.wave });
  },
  view: (s) => ({ seats: s.seats, log: s.log }),
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((x) => x.run.score);
    return { winners: scores.length > 1 ? best(scores) : [], scores, reason: scores.length > 1 ? 'Most points win' : 'Game finished' };
  },
  auto: () => ({ t: 'giveup' }),
};
