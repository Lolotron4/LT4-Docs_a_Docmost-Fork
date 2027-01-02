// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Subnetz-Rennen": Netzadresse, Broadcast, Hosts und Teilnetze ausrechnen (Lernfeld 5). Alle haben
// dieselben Aufgaben; die Uhr läuft pro Person ab dem eigenen Start.
import { fail, GameEngine, log, LogEntry, pick, range, Rng } from '../types';
import { withEndless } from '../endless';

export const SUBNET_WRONG_MS = 10_000;
export const SUBNET_REVEAL_MS = 60_000;
type Field = 'network' | 'broadcast' | 'first' | 'last' | 'hosts' | 'mask' | 'prefix' | 'subnet';
export interface SubnetTask {
  /** info = Netz zu einer Adresse, split = in gleich große Netze teilen, fit = Netz für eine Zahl von Geräten */
  kind: 'info' | 'split' | 'fit';
  ip: string;
  prefix: number;
  /** split: Zahl der Teilnetze und das gefragte (ab 1); fit: Zahl der Geräte */
  n: number;
  k: number;
  ask: Field[];
}
export interface SubnetsState {
  tasks: SubnetTask[];
  seats: {
    start: number | null;
    /** Nummer der laufenden Aufgabe */
    at: number;
    penalty: number;
    /** beim letzten Prüfen falsche Felder */
    wrong: Field[];
    /** hat sich eine Lösung zeigen lassen */
    shown?: boolean;
    /** Zeit samt Strafen, -1 = aufgegeben */
    done: number | null;
  }[];
  log: LogEntry[];
}
const toIp = (n: number) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.');
const toNum = (ip: string) => ip.split('.').reduce((a, p) => a * 256 + Number(p), 0);
export function subnetSolution(t: SubnetTask): Partial<Record<Field, string>> {
  const prefix = t.kind === 'split' ? t.prefix + Math.log2(t.n) : t.prefix;
  const size = 2 ** (32 - prefix);
  const net = Math.floor(toNum(t.ip) / size) * size;
  const all: Record<Field, string> = {
    network: toIp(net), broadcast: toIp(net + size - 1), first: toIp(net + 1), last: toIp(net + size - 2), hosts: String(size - 2),
    mask: toIp(2 ** 32 - size), prefix: String(prefix), subnet: toIp(net + (t.k - 1) * size),
  };
  return Object.fromEntries(t.ask.map((f) => [f, all[f]]));
}
/** "/26", "26", " 192.168.1.0/26 " und führende Nullen sind erlaubt */
export function subnetSame(field: Field, given: unknown, right: string): boolean {
  if (typeof given !== 'string' || given.length > 40) return false;
  const text = given.replace(/\s/g, '');
  if (field === 'prefix') return text.replace(/^\//, '') === right;
  if (field === 'hosts') return text.replace(/\./g, '') === right;
  const parts = text.split('/')[0].split('.');
  return parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p)) && parts.map(Number).join('.') === right;
}
const PRIVATE = (rng: Rng) => pick([[192, 168, rng.int(256)], [172, 16 + rng.int(16), rng.int(256)], [10, rng.int(256), rng.int(256)]], rng);
function makeTask(level: string, i: number, rng: Rng): SubnetTask {
  const kind = level === 'hard' ? (['split', 'info', 'fit'] as const)[i % 3] : level === 'medium' && i % 3 === 2 ? 'fit' : 'info';
  const base = PRIVATE(rng).join('.');
  if (kind === 'split') {
    const prefix = 24 + rng.int(3) - (rng.int(3) ? 0 : 2);
    const n = 2 ** (1 + rng.int(Math.min(4, 29 - prefix)));
    const size = 2 ** (32 - prefix);
    return { kind, ip: toIp(Math.floor((toNum(`${base}.0`) + rng.int(256)) / size) * size), prefix, n, k: 2 + rng.int(n - 1), ask: ['prefix', 'subnet', 'hosts'] };
  }
  if (kind === 'fit') {
    // Kleinstes Netz, in das n Geräte passen
    const n = 5 + rng.int(level === 'hard' ? 900 : 120);
    return { kind, ip: `${base}.0`, prefix: 32 - Math.ceil(Math.log2(n + 2)), n, k: 0, ask: ['prefix', 'mask', 'hosts'] };
  }
  const prefix = level === 'easy' ? pick([24, 25, 26, 27, 28], rng) : level === 'medium' ? 25 + rng.int(6) : 17 + rng.int(7);
  const size = 2 ** (32 - prefix);
  const net = Math.floor((toNum(`${base}.0`) + rng.int(256)) / size) * size;
  const ask: Field[] = level === 'easy' ? ['network', 'broadcast', 'hosts'] : ['network', 'broadcast', 'first', 'last'];
  return { kind, ip: toIp(net + 1 + rng.int(size - 2)), prefix, n: 0, k: 0, ask };
}

const plain: GameEngine<SubnetsState> = {
  id: 'subnets',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { level: ['easy', 'medium', 'hard'], count: [5, 3, 10] },
  setup: (n, o, rng, _now, endless) => ({
    // Die Art wechselt der Reihe nach, im Endlos-Modus (immer nur eine Aufgabe) zufällig
    tasks: range(Number(o.count)).map((i) => makeTask(String(o.level), endless ? rng.int(3) : i, rng)), log: [],
    seats: range(n).map(() => ({ start: null, at: 0, penalty: 0, wrong: [], done: null })),
  }),
  active: (s) => range(s.seats.length).filter((i) => s.seats[i].done === null),
  move(s, seat, m, _rng, now) {
    const me = s.seats[seat];
    if (m?.t === 'giveup') {
      me.done = -1;
      log(s, seat, 'gives up');
      return;
    }
    if (m?.t === 'start') {
      if (me.start !== null) fail();
      me.start = now;
      return;
    }
    if (me.start === null || m?.at !== me.at) fail();
    const right = subnetSolution(s.tasks[me.at]);
    if (m.t === 'check') {
      me.wrong = s.tasks[me.at].ask.filter((f) => !subnetSame(f, m.a?.[f], right[f]!));
      if (me.wrong.length) {
        me.penalty += SUBNET_WRONG_MS;
        return;
      }
    } else if (m.t === 'reveal') {
      me.penalty += SUBNET_REVEAL_MS;
      me.shown = true;
    } else fail();
    me.wrong = [];
    me.at++;
    if (me.at < s.tasks.length) return;
    me.done = now - me.start! + me.penalty;
    log(s, seat, 'has solved all tasks');
  },
  view(s, seat) {
    const end = s.seats.every((p) => p.done !== null);
    const at = end ? s.tasks.length : seat === null ? -1 : s.seats[seat].start === null ? -1 : s.seats[seat].done !== null ? s.tasks.length : s.seats[seat].at;
    return {
      count: s.tasks.length, seats: s.seats, log: s.log, costs: { wrong: SUBNET_WRONG_MS / 1000, reveal: SUBNET_REVEAL_MS / 1000 },
      // Aufgaben erst, wenn die Uhr läuft, Lösungen erst danach
      tasks: s.tasks.slice(0, at + 1), solutions: s.tasks.slice(0, Math.max(0, at)).map(subnetSolution),
    };
  },
  result(s) {
    if (s.seats.some((p) => p.done === null)) return null;
    const times = s.seats.map((p) => p.done!).filter((d) => d >= 0);
    if (s.seats.length === 1) return { winners: [], reason: 'Game finished' };
    if (!times.length) return { winners: [], reason: 'Nobody solved all tasks' };
    const low = Math.min(...times);
    return { winners: range(s.seats.length).filter((i) => s.seats[i].done === low), reason: 'The fastest time wins' };
  },
  auto: () => ({ t: 'giveup' }),
};
export const subnets = withEndless(plain, {
  key: 'count',
  // Wer sich die Lösung zeigen lässt, hat die Aufgabe nicht gelöst
  solved: (s) => s.seats[0].done !== null && s.seats[0].done >= 0 && !s.seats[0].shown,
  start: true,
});
