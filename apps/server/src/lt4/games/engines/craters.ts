// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Kraterschlacht": reihum fahren und schießen. Den Schuss rechnet lib/arcade/craters; der letzte Schuss
// steht samt Gelände davor im Stand, damit alle ihn ansehen können.
import { copyCraters, CRATER_FUEL, CRATER_KEYS, CRATER_W, CRATER_WEAPONS, craterShot, craterShotMs, CraterShot, CraterWeapon, CraterWorld, driveCrater, groundAt, newCraterWorld } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, newPause, Pause, pauseReady, range, Rng, waiting } from '../types';

const WIN = 100;
/** Ab dieser Umrundung richten Treffer mehr an, nach MAX_LAPS ist die Runde vorbei */
const BOOST_LAP = 8;
const MAX_LAPS = 25;
export interface CratersState {
  land: string;
  windy: string;
  rounds: number;
  round: number;
  first: number;
  turn: number;
  /** Züge in dieser Runde */
  n: number;
  world: CraterWorld;
  fuel: number;
  ammo: number[][];
  score: number[];
  last: { id: number; before: CraterWorld; shot: CraterShot } | null;
  /** Dauer des letzten Schusses */
  wait: number;
  /** wer die Runde gewonnen hat */
  won: number[] | null;
  pause: Pause | null;
  over: boolean;
  log: LogEntry[];
}
function wind(s: CratersState, rng: Rng) {
  const top = s.windy === 'none' ? 0 : s.windy === 'strong' ? 45 : 22;
  s.world.wind = top ? rng.int(top * 2 + 1) - top : 0;
}
function begin(s: CratersState, rng: Rng) {
  s.pause = null;
  s.won = null;
  s.last = null;
  s.wait = 0;
  s.n = 0;
  s.world = newCraterWorld(rng.int(1_000_000_000), s.score.length, s.land);
  s.ammo = s.score.map(() => CRATER_KEYS.map((k) => CRATER_WEAPONS[k].ammo));
  s.turn = (s.first + s.round) % s.score.length;
  s.fuel = CRATER_FUEL;
  wind(s, rng);
}
const boost = (s: CratersState) => 100 + Math.max(0, Math.floor(s.n / s.score.length) - BOOST_LAP) * 15;

export const craters: GameEngine<CratersState> = {
  id: 'craters',
  min: 2,
  max: 6,
  bots: true,
  options: { land: ['hills', 'mountains', 'flat'], wind: ['normal', 'none', 'strong'], rounds: [1, 3, 5] },
  setup(n, o, rng) {
    const s: CratersState = {
      land: String(o.land), windy: String(o.wind), rounds: Number(o.rounds), round: 0, first: rng.int(n), turn: 0, n: 0, world: null as any, fuel: 0, ammo: [],
      score: Array(n).fill(0), last: null, wait: 0, won: null, pause: null, over: false, log: [],
    };
    begin(s, rng);
    log(s, s.turn, 'begins');
    return s;
  },
  active: (s) => (s.over ? [] : s.pause ? waiting(s.pause) : [s.turn]),
  move(s, seat, m, rng, now) {
    if (s.pause) {
      if (pauseReady(s.pause, seat, m)) begin(s, rng);
      return;
    }
    const me = s.world.tanks[seat];
    if (m?.t === 'drive') {
      if (!Number.isInteger(m.by) || !m.by || Math.abs(m.by) > s.fuel) fail();
      const x = driveCrater(s.world, seat, m.by);
      if (x === me.x) fail('There is no way through here');
      s.fuel -= Math.abs(x - me.x);
      me.x = x;
      me.y = Math.round(groundAt(s.world.ground, x));
      return;
    }
    const w = CRATER_KEYS.indexOf(m?.w);
    const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
    if (m?.t !== 'shot' || w < 0 || !s.ammo[seat][w] || !int(m.dx, -1000, 1000) || !int(m.dy, -1000, 1000) || (!m.dx && !m.dy) || !int(m.p, 1, 100)) fail();
    if (s.ammo[seat][w] > 0) s.ammo[seat][w]--;
    const shot: CraterShot = { s: seat, dx: m.dx, dy: m.dy, p: m.p, w: m.w as CraterWeapon, boost: boost(s) };
    s.last = { id: s.round * 1000 + s.n, before: copyCraters(s.world), shot };
    const r = craterShot(s.world, shot);
    s.wait = Math.round(craterShotMs(r));
    r.hurt.forEach((h, i) => {
      if (!h) return;
      if (i !== seat) s.score[seat] += h;
      log(s, i, s.world.tanks[i].hp > 0 ? 'loses {{n}} life points' : 'is out', { n: h });
    });
    s.n++;
    const alive = range(s.score.length).filter((i) => s.world.tanks[i].hp > 0);
    if (alive.length < 2 || s.n >= MAX_LAPS * s.score.length) {
      const top = best(s.world.tanks.map((t) => t.hp));
      s.won = alive.length ? top : [];
      s.won.forEach((i) => {
        s.score[i] += Math.floor(WIN / s.won!.length);
        log(s, i, 'wins the round');
      });
      s.round++;
      if (s.round >= s.rounds) s.over = true;
      else s.pause = { ...newPause(s.score.map(() => false), now + s.wait) };
      return;
    }
    do s.turn = (s.turn + 1) % s.score.length;
    while (s.world.tanks[s.turn].hp <= 0);
    s.fuel = CRATER_FUEL;
    wind(s, rng);
  },
  deadline: (s) => s.pause?.until ?? null,
  tick(s, _now, rng) {
    if (!s.pause) return false;
    begin(s, rng);
    return true;
  },
  botDelay: (s) => s.wait + 900,
  view: (s, seat) => ({
    rounds: s.rounds, round: s.round, turn: s.pause || s.over ? null : s.turn, world: s.world, fuel: s.fuel, ammo: seat === null ? null : s.ammo[seat],
    score: s.score, last: s.last, won: s.won, boost: boost(s), pause: s.pause, log: s.log,
  }),
  result: (s) => (s.over ? { winners: best(s.score), scores: s.score, reason: 'Most points win' } : null),
  auto(s, seat, rng) {
    if (s.pause) return { t: 'next' };
    const me = s.world.tanks[seat];
    const foes = range(s.score.length).filter((i) => i !== seat && s.world.tanks[i].hp > 0);
    const foe = s.world.tanks[foes.reduce((a, i) => (Math.abs(s.world.tanks[i].x - me.x) < Math.abs(s.world.tanks[a].x - me.x) ? i : a))];
    const side = Math.sign(foe.x - me.x) || 1;
    let top = { value: -Infinity, m: { t: 'shot', w: 'shell', dx: side * 700, dy: -700, p: 60 } as any };
    // Einige Schüsse ausprobieren und den besten ein wenig verwackeln
    for (let k = 0; k < 26; k++) {
      const dy = -(250 + rng.int(700));
      const dx = side * Math.round(Math.sqrt(1_000_000 - dy * dy));
      const choice = range(CRATER_KEYS.length).filter((i) => s.ammo[seat][i] && CRATER_KEYS[i] !== 'dirt');
      const w = CRATER_KEYS[k % 3 ? 0 : choice[rng.int(choice.length)]];
      const p = 25 + rng.int(76);
      const r = craterShot(copyCraters(s.world), { s: seat, dx, dy, p, w, boost: 100 });
      const near = Math.min(CRATER_W, ...r.blasts.map((b) => Math.abs(b.x - foe.x) + Math.abs(b.y - foe.y) / 2));
      const value = r.hurt.reduce((a, h, i) => a + (i === seat ? -h * 1.5 : h), 0) * 3 - near / 8;
      if (value > top.value) top = { value, m: { t: 'shot', w, dx, dy, p } };
    }
    const shake = () => rng.int(61) - 30;
    return { ...top.m, dx: Math.max(-1000, Math.min(1000, top.m.dx + shake())), dy: Math.max(-1000, Math.min(1000, top.m.dy + shake())), p: Math.max(1, Math.min(100, top.m.p + rng.int(5) - 2)) };
  },
};
