// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Rotes Telefon": USA gegen UdSSR, 1949 bis 1989. Beide planen verdeckt, dann wird gleichzeitig ausgeführt.
// Karte, Preise und Chancen stehen in packages/editor-ext/src/lib/arcade/redphone.ts.
//
// Ist die Spannung zu hoch, kommt eine Krise: nachgeben, hart bleiben oder eskalieren. Gibt niemand nach, droht der
// Atomkrieg, und den gewinnt niemand (oder, je nach Einstellung, wird er in vier Wellen ausgespielt).
// Im Stand sind alle Paare nach Seiten sortiert (0 = USA, 1 = UdSSR); side sagt, welcher Platz welche Seite spielt.
import {
  PHONE_CRISIS, PHONE_KINDS, PHONE_ORDERS, PHONE_REGIONS, PHONE_MAX_ORDERS, PHONE_SHIELD_HIT, PHONE_SHIELDS, PHONE_SITES, PHONE_SPACE, PHONE_SPARE, PHONE_STAGES,
  PHONE_STANCES, PHONE_WAVES, phoneAlly, phoneBases, phoneBorders, phoneCost, phoneCoupChance, phoneDrift, phoneIncome, phoneLaunches, phoneLean, PhoneOrder, phoneOrderProblem,
  phonePlanProblem, phoneRegion, phoneScore, phoneSpaceStep, phoneStake, PhoneStance, phoneStrike, phoneTension, phoneWarChance, phoneWarRisk, PhoneWorld,
} from '@docmost/editor-ext';
import { fail, GameEngine, GameResult, log, LogEntry, pick, range, Rng, shuffle } from '../types';

type Pair<T> = [T, T];
interface Event {
  id: string;
  from: number;
  to: number;
  /** Regionen, die sich verschieben: Kurs + n */
  shift?: Record<string, number>;
  /** Regionen, die blockfrei werden (ein Schritt Richtung 0 …) */
  calm?: string[];
  hot?: string;
  ten?: number;
  money?: number;
}
/** Schlagzeilen, jede höchstens einmal je Partie. Die Texte stehen im Client (redphone-texts.ts). */
export const PHONE_EVENTS: Event[] = [
  { id: 'airlift', from: 1949, to: 1952, hot: 'frg', ten: 6 },
  { id: 'korea', from: 1949, to: 1954, hot: 'kor', ten: 8 },
  { id: 'marshall', from: 1949, to: 1955, shift: { ita: 1, fra: 1 } },
  { id: 'pact', from: 1949, to: 1956, shift: { bal: -1, pol: -1 } },
  { id: 'tehran', from: 1951, to: 1957, hot: 'irn', calm: ['irn'] },
  { id: 'budapest', from: 1953, to: 1960, shift: { bal: 1 }, hot: 'bal', ten: 4 },
  { id: 'suez', from: 1954, to: 1961, shift: { egy: -1 }, hot: 'egy', ten: 4 },
  { id: 'bandung', from: 1954, to: 1966, calm: ['ind', 'yug', 'ino'] },
  { id: 'race', from: 1955, to: 1970 },
  { id: 'havana', from: 1957, to: 1964, shift: { cuba: -2 }, hot: 'cuba', ten: 5 },
  { id: 'wall', from: 1959, to: 1966, hot: 'gdr', ten: 8 },
  { id: 'katanga', from: 1959, to: 1967, hot: 'con', calm: ['con'] },
  { id: 'split', from: 1960, to: 1974, shift: { chn: 1 } },
  { id: 'delta', from: 1961, to: 1975, hot: 'vie', ten: 5 },
  { id: 'prague', from: 1965, to: 1974, shift: { pol: 1 }, hot: 'pol' },
  { id: 'santiago', from: 1968, to: 1977, hot: 'chi', calm: ['chi'] },
  { id: 'detente', from: 1968, to: 1979, ten: -16 },
  { id: 'oil', from: 1971, to: 1983 },
  { id: 'luanda', from: 1973, to: 1981, hot: 'ang', ten: 3 },
  { id: 'treaty', from: 1973, to: 1987, ten: -10 },
  { id: 'ayatollah', from: 1977, to: 1985, calm: ['irn'], hot: 'irn' },
  { id: 'kabul', from: 1977, to: 1987, hot: 'afg', ten: 6 },
  { id: 'boycott', from: 1978, to: 1987, ten: 5 },
  { id: 'gdansk', from: 1979, to: 1988, shift: { pol: 1 } },
  { id: 'peace', from: 1979, to: 1989, ten: -6 },
  { id: 'alarm', from: 1981, to: 1987, ten: 10 },
  { id: 'debt', from: 1981, to: 1989, money: -2 },
  { id: 'glasnost', from: 1984, to: 1989, shift: { gdr: 1, bal: 1 }, ten: -8 },
];
const START_YEAR = 1949;
const YEARS = 40;
/** Vorsprung an Ansehen, mit dem die andere Seite vorzeitig aufgibt */
const COLLAPSE = 130;

/** Was in der letzten Runde geschah, in der Reihenfolge der Ausführung */
export interface PhoneReport {
  a: number | null;
  k: PhoneOrderEvent;
  r?: number;
  ok?: boolean;
  /** Kurs danach */
  to?: number;
  n?: number;
}
type PhoneOrderEvent = PhoneOrder['t'] | 'space2' | 'exposed' | 'blocked' | 'phones';
interface Crisis {
  r: number;
  stage: number;
  picks: Pair<PhoneStance | null>;
}
export interface PhoneStrike {
  hit: number[];
  def: number[];
  peace: boolean;
}
interface War {
  wave: number;
  pop: Pair<number[]>;
  silo: Pair<boolean[]>;
  extra: Pair<number>;
  plan: Pair<PhoneStrike | null>;
  /** letzte Welle: Einschläge und Abschüsse je Ziel der Seite */
  last: { hit: Pair<number[]>; shot: Pair<number[]>; lost: Pair<number> } | null;
  peace: Pair<boolean>;
}
export interface PhoneState extends PhoneWorld {
  side: Pair<number>;
  mode: 'cold' | 'hot';
  ending: 'none' | 'fight';
  level: string;
  rounds: number;
  round: number;
  year: number;
  pres: Pair<number>;
  used: string[];
  plans: Pair<PhoneOrder[] | null>;
  /** Diese Seite plant als zweite und sieht zwei Befehle des Gegners */
  intel: Pair<boolean>;
  /** Welche Befehle verraten werden */
  leak: PhoneOrder[];
  phase: 'plan' | 'crisis' | 'war' | 'end';
  crisis: Crisis | null;
  lastCrisis: { r: number; stage: number; picks: Pair<PhoneStance>; out: 'calm' | 'usa' | 'sov' | 'stage' | 'step' | 'war' } | null;
  war: War | null;
  report: PhoneReport[];
  gain: Pair<number>;
  over: GameResult | null;
  log: LogEntry[];
}

const both = <T,>(f: (side: number) => T): Pair<T> => [f(0), f(1)];
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const seatOf = (s: PhoneState, side: number) => s.side.indexOf(side);
const chance = (rng: Rng, p: number) => rng.int(100) < p;
const yearOf = (s: PhoneState) => START_YEAR + Math.round((s.round * YEARS) / (s.rounds - 1));

function shift(s: PhoneState, i: number, side: number, n: number) {
  s.c[i] = clamp(s.c[i] + (side === 0 ? n : -n), -3, 3);
  // Wer die Region verliert, muss abziehen
  for (const a of [0, 1]) if (phoneLean(s, i, a) < 0) s.b[i][a] = 0;
}

function newRound(s: PhoneState, rng: Rng) {
  s.year = yearOf(s);
  s.plans = [null, null];
  s.leak = [];
  const fits = PHONE_EVENTS.filter((e) => s.year >= e.from && s.year <= e.to && !s.used.includes(e.id));
  const e = fits.length ? pick(fits, rng) : null;
  s.ev = e?.id ?? null;
  s.hot = [];
  if (e) {
    s.used.push(e.id);
    for (const [id, n] of Object.entries(e.shift ?? {})) shift(s, phoneRegion(id), 0, n);
    for (const id of e.calm ?? []) {
      const i = phoneRegion(id);
      shift(s, i, 0, -Math.sign(s.c[i]));
    }
    s.ten = clamp(s.ten + (e.ten ?? 0), 0, 100);
    if (e.hot) s.hot.push(phoneRegion(e.hot));
  }
  for (const i of shuffle(range(PHONE_REGIONS.length), rng)) if (s.hot.length < 2 && !s.hot.includes(i)) s.hot.push(i);
  s.money = both((a) => Math.min(PHONE_SPARE, s.money[a]) + Math.max(4, phoneIncome(s, a).total + (e?.money ?? 0)));
  s.phase = 'plan';
}

function resolve(s: PhoneState, rng: Rng) {
  const plans = s.plans as Pair<PhoneOrder[]>;
  const rep: PhoneReport[] = [];
  s.lastCrisis = null;
  s.intel = [false, false];
  const heat = new Map<number, number>();
  const every = (kinds: string[], fn: (a: number, o: PhoneOrder) => void) => {
    // Bei gleicher Art wechselt, wer zuerst an der Reihe ist
    for (const k of kinds) for (const a of [s.round % 2, 1 - (s.round % 2)]) for (const o of plans[a]) if (o.t === k) fn(a, o);
  };
  const has = (a: number, k: string) => plans[a].some((o) => o.t === k);
  for (const a of [0, 1]) {
    s.money[a] -= plans[a].reduce((n, o) => n + phoneCost(s, o), 0);
    for (const o of plans[a]) {
      const t = phoneTension(o, a);
      s.ten += t;
      if (o.r !== undefined && t) heat.set(o.r, (heat.get(o.r) ?? 0) + t);
    }
  }
  const spies = both((a) => has(a, 'spy'));
  for (const a of [0, 1]) if (spies[a]) rep.push({ a, k: 'spy', ok: !spies[1 - a] });
  if (has(0, 'phone') && has(1, 'phone')) {
    s.ten -= 12;
    s.pres = both((a) => s.pres[a] + 4);
    s.ars = both((a) => Math.max(0, s.ars[a] - 1));
    rep.push({ a: null, k: 'phones', n: 4 });
  } else every(['phone'], (a) => rep.push({ a, k: 'phone' }));
  every(['base'], (a, o) => {
    s.b[o.r!][a]++;
    rep.push({ a, k: 'base', r: o.r, n: s.b[o.r!][a] });
  });
  // Verhandlungen und Hilfe beider Seiten wirken gleichzeitig und heben sich auf
  const push = new Map<number, number>();
  const calls: PhoneReport[] = [];
  every(['talk', 'aid'], (a, o) => {
    if (s.b[o.r!][1 - a] > 0) {
      rep.push({ a, k: 'blocked', r: o.r });
      return;
    }
    push.set(o.r!, (push.get(o.r!) ?? 0) + (o.t === 'aid' ? 2 : 1) * (a === 0 ? 1 : -1));
    calls.push({ a, k: o.t, r: o.r });
  });
  for (const [i, n] of push) if (n) shift(s, i, n > 0 ? 0 : 1, Math.abs(n));
  for (const x of calls) rep.push({ ...x, to: s.c[x.r!], ok: (push.get(x.r!) ?? 0) * (x.a === 0 ? 1 : -1) > 0 });
  every(['coup'], (a, o) => {
    const ok = chance(rng, phoneCoupChance(s, o.r!, a) - (spies[1 - a] ? 40 : 0));
    if (ok) shift(s, o.r!, a, 2);
    else s.pres[a] -= 3;
    rep.push({ a, k: ok ? 'coup' : 'exposed', r: o.r, ok, to: s.c[o.r!], ...(ok ? {} : { n: -3 }) });
  });
  every(['war'], (a, o) => {
    const ok = chance(rng, phoneWarChance(s, o.r!, a));
    if (ok) {
      shift(s, o.r!, a, 3);
      s.b[o.r!][1 - a] = 0;
    } else {
      // Der Rückschlag kostet einen Stützpunkt, zuerst in der Region selbst
      const from = [o.r!, ...range(PHONE_REGIONS.length).filter((i) => PHONE_REGIONS[i].near.includes(PHONE_REGIONS[o.r!].id))].find((i) => s.b[i][a] > 0);
      if (from !== undefined) s.b[from][a]--;
    }
    rep.push({ a, k: 'war', r: o.r, ok, to: s.c[o.r!] });
  });
  every(['arms'], (a) => {
    s.ars[a]++;
    rep.push({ a, k: 'arms', n: s.ars[a] });
  });
  const before = [...s.space];
  every(['space'], (a) => void s.space[a]++);
  const steps = both((a) => phoneSpaceStep(before[a]));
  for (const a of [0, 1]) {
    if (s.space[a] === before[a]) continue;
    const now = phoneSpaceStep(s.space[a]);
    if (now === steps[a]) {
      rep.push({ a, k: 'space', ok: false });
      continue;
    }
    const m = PHONE_SPACE[now - 1];
    // Erreichen es beide in derselben Runde, zählt es für beide als Erste
    const n = steps[1 - a] >= now ? m.second : m.first;
    s.pres[a] += n;
    rep.push({ a, k: steps[1 - a] >= now ? 'space2' : 'space', ok: true, n, to: now - 1 });
    log(s, seatOf(s, a), 'reaches the next step in space');
  }
  s.intel = both((a) => spies[a] && !spies[1 - a]);
  s.ten = clamp(s.ten, 0, 100);
  s.report = rep;
  const gain = both((a) => phoneScore(s, a).total);
  s.gain = gain;
  s.pres = both((a) => s.pres[a] + gain[a]);
  for (const a of [0, 1]) log(s, seatOf(s, a), '{{year}}: {{n}} prestige (total {{sum}})', { year: s.year, n: gain[a], sum: s.pres[a] });
  if (s.ten >= PHONE_CRISIS) {
    const hottest = [...heat].sort((x, y) => y[1] - x[1])[0]?.[0] ?? s.hot[0];
    s.crisis = { r: hottest, stage: 1, picks: [null, null] };
    s.phase = 'crisis';
    log(s, null, 'The world is on the brink of nuclear war');
    return;
  }
  s.ten = Math.min(PHONE_CRISIS - 1, s.ten + phoneDrift(s.rounds));
  endRound(s, rng);
}

function endRound(s: PhoneState, rng: Rng) {
  s.crisis = null;
  const lead = s.pres[0] - s.pres[1];
  if (s.round + 1 >= s.rounds || Math.abs(lead) >= COLLAPSE) {
    s.phase = 'end';
    const early = s.round + 1 < s.rounds;
    s.over = {
      winners: lead === 0 ? [] : [seatOf(s, lead > 0 ? 0 : 1)],
      scores: s.side.map((a) => s.pres[a]),
      reason: early ? 'The other bloc has collapsed' : 'The Cold War is over',
    };
    return;
  }
  s.round++;
  newRound(s, rng);
}

function resolveCrisis(s: PhoneState, rng: Rng) {
  const { r, stage, picks } = s.crisis!;
  const [u, v] = picks as Pair<PhoneStance>;
  const done = (out: NonNullable<PhoneState['lastCrisis']>['out']) => {
    s.lastCrisis = { r, stage, picks: [u, v], out };
  };
  const yields = [u, v].filter((x) => x === 'yield').length;
  if (yields === 2) {
    done('calm');
    s.ten = 40;
    log(s, null, 'Both sides back down');
  } else if (yields === 1) {
    const w = u === 'yield' ? 1 : 0;
    const push = [u, v][w] === 'push';
    const stake = phoneStake(stage, push);
    done(w === 0 ? 'usa' : 'sov');
    s.pres[w] += stake.win + (phoneStrike(s, w) >= phoneStrike(s, 1 - w) + 3 ? 4 : 0);
    s.pres[1 - w] -= stake.lose;
    shift(s, r, w, push ? 3 : 2);
    s.ten = push ? 55 : 48;
    log(s, seatOf(s, 1 - w), 'backs down in the crisis');
  } else {
    const pushes = [u, v].filter((x) => x === 'push').length;
    if (chance(rng, phoneWarRisk(stage, pushes))) {
      done('war');
      log(s, null, 'Nuclear war breaks out');
      s.ten = 100;
      if (s.ending === 'fight') startWar(s);
      else {
        s.phase = 'end';
        s.over = { winners: [], scores: s.side.map((a) => s.pres[a]), reason: 'Nuclear war. Nobody wins.' };
      }
      return;
    }
    if (stage < PHONE_STAGES) {
      done('stage');
      s.crisis = { r, stage: stage + 1, picks: [null, null] };
      return;
    }
    // Drei Stufen durchgehalten: Beide ziehen sich heimlich zurück
    done('step');
    s.ten = 55;
    log(s, null, 'Both sides back down');
  }
  endRound(s, rng);
}

// ---------------------------------------------------------------- Ernstfall

function startWar(s: PhoneState) {
  const strike = both((a) => phoneStrike(s, a));
  s.phase = 'war';
  s.war = {
    wave: 1,
    pop: both((a) => PHONE_SITES[a].filter((x) => x.pop).map((x) => x.pop)),
    silo: [Array(4).fill(true), Array(4).fill(true)],
    extra: both((a) => clamp(Math.floor((strike[a] - strike[1 - a]) / 2), 0, 3)),
    plan: [null, null],
    last: null,
    peace: [false, false],
  };
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const launches = (w: War, a: number) => phoneLaunches(w.silo[a], w.extra[a]);
const alive = (w: War, a: number) => [...w.pop[a].map((p) => p > 0), ...w.silo[a]];

function resolveWave(s: PhoneState, rng: Rng) {
  const w = s.war!;
  const plan = w.plan as Pair<PhoneStrike>;
  const total = both((a) => sum(PHONE_SITES[a].map((x) => x.pop)));
  const finish = (winners: number[], reason: string) => {
    s.phase = 'end';
    // Einwohner in Millionen
    s.over = { winners, scores: s.side.map((a) => Math.round(sum(w.pop[a]) * 10) / 10), reason };
  };
  if (plan[0].peace && plan[1].peace) {
    w.last = null;
    finish([0, 1], 'Both sides picked up the red telephone. Peace wins.');
    return;
  }
  const old = both((a) => sum(w.pop[a]));
  const hit: Pair<number[]> = [[], []];
  const shot: Pair<number[]> = [[], []];
  for (const a of [0, 1]) {
    for (const i of range(PHONE_SITES[a].length)) {
      const inc = plan[1 - a].hit[i];
      let stopped = 0;
      for (let k = 0; k < Math.min(inc, plan[a].def[i]); k++) if (chance(rng, PHONE_SHIELD_HIT)) stopped++;
      shot[a].push(stopped);
      hit[a].push(inc - stopped);
    }
  }
  for (const a of [0, 1]) {
    hit[a].forEach((n, i) => {
      if (!n) return;
      if (i >= 8) w.silo[a][i - 8] = false;
      else {
        const left = Math.round(w.pop[a][i] * 0.5 ** n * 10) / 10;
        w.pop[a][i] = left < 0.5 ? 0 : left;
      }
    });
  }
  w.last = { hit, shot, lost: both((a) => Math.round((old[a] - sum(w.pop[a])) * 10) / 10) };
  w.peace = both((a) => plan[a].peace);
  for (const a of [0, 1]) log(s, seatOf(s, a), 'loses {{n}} million people in wave {{m}}', { n: w.last.lost[a], m: w.wave });
  w.plan = [null, null];
  w.wave++;
  const left = both((a) => sum(w.pop[a]));
  if (w.wave > PHONE_WAVES || !left[0] || !left[1]) {
    if (left[0] < total[0] * 0.25 && left[1] < total[1] * 0.25) finish([], 'Hardly anyone is left. Nobody wins.');
    else if (left[0] === left[1]) finish([], 'Nuclear war. Nobody wins.');
    else finish([seatOf(s, left[0] > left[1] ? 0 : 1)], 'More people survived on this side');
  }
}

function strikeOf(w: War, a: number, m: any): PhoneStrike {
  const counts = (raw: unknown, side: number, most: number): number[] => {
    const ok = alive(w, side);
    if (!Array.isArray(raw) || raw.length !== ok.length || raw.some((n, i) => !Number.isInteger(n) || n < 0 || (n > 0 && !ok[i]))) fail();
    if (sum(raw as number[]) > most) fail('Too many missiles');
    return [...(raw as number[])];
  };
  return { hit: counts(m.hit, 1 - a, launches(w, a)), def: counts(m.def, a, PHONE_SHIELDS), peace: m.peace === true };
}

// ---------------------------------------------------------------- Computer

/** Wert des Kurses aus eigener Sicht: Der Sprung zum Verbündeten zählt am meisten */
const worth = (lean: number) => [-1.25, -1.05, -0.4, 0, 0.4, 1.05, 1.25][clamp(lean, -3, 3) + 3];
function botPlan(s: PhoneState, a: number, rng: Rng): PhoneOrder[] {
  const left = Math.min(5, s.rounds - s.round);
  const w: PhoneState = JSON.parse(JSON.stringify({ ...s, undoLog: undefined }));
  const price = 0.06 + 1.0 * (s.ten / 75) ** 4;
  const noise = s.level === 'easy' ? 0.95 : s.level === 'hard' ? 0.1 : 0.4;
  const luck = () => 1 - noise + (rng.int(1000) / 1000) * noise * 2;
  const lead = s.pres[a] - s.pres[1 - a];
  const options: { o: PhoneOrder; x: number }[] = [];
  PHONE_REGIONS.forEach((reg, i) => {
    const hot = s.hot.includes(i) ? reg.v * 2 : 0;
    const area = PHONE_REGIONS.filter((x) => x.area === reg.area).length;
    const val = (reg.v + (reg.res ? 1.3 : 0) + 6 / area) * left + hot;
    const lean = phoneLean(s, i, a);
    const plus = (n: number) => (worth(lean + n) - worth(lean)) * val;
    for (const t of PHONE_KINDS) {
      const o: PhoneOrder = { t, r: i };
      if (!PHONE_ORDERS[t].r || phoneOrderProblem(s, a, o)) continue;
      let x = 0;
      if (t === 'talk') x = plus(1);
      if (t === 'aid') x = plus(2) * 0.95;
      if (t === 'coup') {
        const p = phoneCoupChance(s, i, a) / 100;
        x = p * plus(2) - (1 - p) * 3;
      }
      if (t === 'war') x = (phoneWarChance(s, i, a) / 100) * plus(3) - 2;
      if (t === 'base') {
        x = s.b[i][a] ? 0.5 : lean >= 2 ? val * 0.28 : val * 0.15;
        if (phoneBorders(i, 1 - a)) x += 3;
      }
      options.push({ o, x: (x - phoneTension(o, a) * price) * luck() });
    }
  });
  const gap = phoneStrike(s, 1 - a) - phoneStrike(s, a);
  options.push({ o: { t: 'arms' }, x: ((gap > 1 ? 7 : gap > -2 ? 4 : 1) - 3 * price) * luck() });
  if (!phoneOrderProblem(s, a, { t: 'space' })) {
    const step = PHONE_SPACE[phoneSpaceStep(s.space[a])];
    const need = step.need - s.space[a];
    if (need < s.rounds - s.round + 1) options.push({ o: { t: 'space' }, x: ((phoneSpaceStep(s.space[1 - a]) > phoneSpaceStep(s.space[a]) ? step.second : step.first) / need) * 0.9 * luck() });
  }
  options.push({ o: { t: 'spy' }, x: (3 + (lead < 0 ? 1 : 0)) * luck() });
  options.push({ o: { t: 'phone' }, x: (s.ten > 62 ? 5 : s.ten > 50 ? 2 : 0.4) * (lead > 0 ? 1.3 : 0.9) * luck() });
  options.sort((p, q) => q.x / phoneCost(s, q.o) ** 0.6 - p.x / phoneCost(s, p.o) ** 0.6);
  const out: PhoneOrder[] = [];
  const taken = new Set<number>();
  for (const { o, x } of options) {
    if (out.length >= PHONE_MAX_ORDERS || x <= 0.7) break;
    if (o.r !== undefined && taken.has(o.r)) continue;
    if (phonePlanProblem(w, a, [...out, o])) continue;
    out.push(o);
    if (o.r !== undefined) taken.add(o.r);
  }
  return out;
}
function botStance(s: PhoneState, a: number, rng: Rng): PhoneStance {
  const { stage } = s.crisis!;
  const lead = s.pres[a] - s.pres[1 - a];
  // Wer führt, hat mehr zu verlieren; mit jeder Stufe wächst die Vorsicht
  const give = clamp(28 + stage * 12 + (lead > 25 ? 15 : lead < -25 ? -12 : 0) - (phoneStrike(s, a) - phoneStrike(s, 1 - a)) * 3, 15, 85);
  const x = rng.int(100);
  return x < give ? 'yield' : x < give + (s.level === 'hard' ? 10 : 6) && stage === 1 ? 'push' : 'firm';
}
/** Verteilt n Raketen; weight = wie wichtig ein Ziel ist, wird mit jeder Rakete kleiner */
function spread(n: number, weight: number[], fade: number, rng: Rng): number[] {
  const out = weight.map(() => 0);
  const w = weight.map((x) => x * (0.6 + rng.int(80) / 100));
  for (let k = 0; k < n; k++) {
    const i = w.indexOf(Math.max(...w));
    if (w[i] <= 0) break;
    out[i]++;
    w[i] *= fade;
  }
  return out;
}
function botStrike(s: PhoneState, a: number, rng: Rng): PhoneStrike {
  const w = s.war!;
  const last = w.wave >= PHONE_WAVES;
  const silo = last ? 0 : 7 - w.wave * 1.2;
  const goals = (side: number) => [...w.pop[side], ...w.silo[side].map((on) => (on ? silo : 0))];
  const own = sum(w.pop[a]);
  const other = sum(w.pop[1 - a]);
  // Zum Frieden ist der Computer bereit, wenn die andere Seite ihn schon angeboten hat oder es schlecht steht
  const peace = chance(rng, (w.peace[1 - a] ? 45 : 5) + (own < other ? 20 : 0));
  return { hit: spread(launches(w, a), goals(1 - a), 0.45, rng), def: spread(PHONE_SHIELDS, goals(a), 0.4, rng), peace };
}

export const redphone: GameEngine<PhoneState> = {
  id: 'redphone',
  min: 2,
  max: 2,
  bots: true,
  options: {
    mode: ['cold', 'hot'], rounds: [10, 6, 16], side: ['random', 'usa', 'sov'], ending: ['none', 'fight'], level: ['medium', 'easy', 'hard'],
  },
  setup(_n, o, rng) {
    const first = o.side === 'usa' ? 0 : o.side === 'sov' ? 1 : rng.int(2);
    const s: PhoneState = {
      side: [first, 1 - first], mode: o.mode as PhoneState['mode'], ending: o.ending as PhoneState['ending'], level: String(o.level),
      rounds: Number(o.rounds), round: 0, year: START_YEAR,
      c: PHONE_REGIONS.map((r) => r.c), b: PHONE_REGIONS.map(() => [0, 0]), money: [0, 3], ars: [2, 2], space: [0, 0], ten: 35, hot: [], ev: null,
      pres: [0, 0], used: [], plans: [null, null], intel: [false, false], leak: [], phase: 'plan', crisis: null, lastCrisis: null, war: null,
      report: [], gain: [0, 0], over: null, log: [],
    };
    if (s.mode === 'hot') startWar(s);
    else newRound(s, rng);
    return s;
  },
  active(s) {
    if (s.over) return [];
    const open = (list: unknown[]) => [0, 1].filter((seat) => !list[s.side[seat]]);
    if (s.phase === 'war') return open(s.war!.plan);
    if (s.phase === 'crisis') return open(s.crisis!.picks);
    // Wer Einblick hat, plant erst, wenn der Gegner fertig ist
    return open(s.plans).filter((seat) => !s.intel[s.side[seat]] || s.plans[1 - s.side[seat]]);
  },
  move(s, seat, m, rng) {
    const a = s.side[seat];
    if (s.phase === 'plan') {
      if (m?.t !== 'plan') fail();
      const plan: PhoneOrder[] = (Array.isArray(m.orders) ? m.orders : fail()).slice(0, 20).map((o: any) => ({ t: o?.t, ...(o?.r === undefined || o?.r === null ? {} : { r: o.r }) }));
      const bad = phonePlanProblem(s, a, plan);
      if (bad) fail(bad);
      s.plans[a] = plan;
      if (s.intel[1 - a] && !s.plans[1 - a]) s.leak = shuffle(plan, rng).slice(0, 2);
      if (s.plans.every(Boolean)) resolve(s, rng);
      return;
    }
    if (s.phase === 'crisis') {
      if (m?.t !== 'stance' || !PHONE_STANCES.includes(m.x)) fail();
      s.crisis!.picks[a] = m.x;
      if (s.crisis!.picks.every(Boolean)) resolveCrisis(s, rng);
      return;
    }
    if (s.phase !== 'war' || m?.t !== 'strike') fail();
    s.war!.plan[a] = strikeOf(s.war!, a, m);
    if (s.war!.plan.every(Boolean)) resolveWave(s, rng);
  },
  view(s, seat) {
    const a = seat === null ? null : s.side[seat];
    const { side, mode, ending, rounds, round, year, c, b, money, ars, space, ten, hot, ev, pres, phase, lastCrisis, report, gain } = s;
    const mine = <T,>(list: Pair<T>): T | null => (a === null ? null : list[a]);
    const ready = (list: unknown[]) => both((x) => !!list[x]);
    return {
      side, mode, ending, rounds, round, year, c, b, money, ars, space, ten, hot, ev, pres, phase, lastCrisis, report, gain, log: s.log,
      me: a,
      intel: s.intel,
      ready: ready(phase === 'war' ? s.war!.plan : phase === 'crisis' ? s.crisis!.picks : s.plans),
      plan: mine(s.plans),
      // Nur wer Einblick hat und noch plant, sieht die verratenen Befehle
      leak: a !== null && phase === 'plan' && s.intel[a] ? s.leak : [],
      crisis: s.crisis && { r: s.crisis.r, stage: s.crisis.stage, pick: mine(s.crisis.picks) },
      war: s.war && {
        wave: s.war.wave, pop: s.war.pop, silo: s.war.silo, last: s.war.last, peace: s.war.peace,
        launches: both((x) => launches(s.war!, x)), plan: mine(s.war.plan),
      },
    };
  },
  result: (s) => s.over,
  botDelay: (s) => (s.phase === 'crisis' ? 1800 : 900),
  auto(s, seat, rng) {
    const a = s.side[seat];
    if (s.phase === 'plan') return { t: 'plan', orders: botPlan(s, a, rng) };
    if (s.phase === 'crisis') return { t: 'stance', x: botStance(s, a, rng) };
    return { t: 'strike', ...botStrike(s, a, rng) };
  },
};
