// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Port-Alarm": Pakete rücken auf den Server zu, zu jedem Dienst gehört der richtige Port. Wann welches
// Paket kommt, steht von Anfang an fest, dadurch zeigen Browser und Server immer dasselbe.
import { arcadeRandom } from "./blocks";

export type PortMode = "pick" | "type";
export type PortLevel = "easy" | "medium" | "hard";
const LISTS: Record<PortLevel, [string, number][]> = {
  easy: [["HTTP", 80], ["HTTPS", 443], ["SSH", 22], ["FTP", 21], ["DNS", 53], ["SMTP", 25], ["DHCP-Server", 67], ["RDP", 3389], ["POP3", 110], ["IMAP", 143], ["Telnet", 23]],
  medium: [["NTP", 123], ["SNMP", 161], ["LDAP", 389], ["SMB", 445], ["IMAPS", 993], ["POP3S", 995], ["SMTP Submission", 587], ["TFTP", 69], ["SFTP", 22], ["MySQL", 3306]],
  hard: [
    ["PostgreSQL", 5432], ["LDAPS", 636], ["Kerberos", 88], ["Syslog", 514], ["MQTT", 1883], ["Redis", 6379], ["SIP", 5060], ["OpenVPN", 1194],
    ["WireGuard", 51820], ["RADIUS", 1812], ["MS SQL Server", 1433], ["VNC", 5900], ["iSCSI", 3260], ["BGP", 179], ["Minecraft", 25565],
  ],
};
export const portList = (level: PortLevel): [string, number][] =>
  level === "easy" ? LISTS.easy : level === "medium" ? [...LISTS.easy, ...LISTS.medium] : [...LISTS.easy, ...LISTS.medium, ...LISTS.hard];

export interface PortTask {
  name: string;
  port: number;
  /** Auswahl für den Modus „pick“ */
  options: number[];
}
export function portTask(seed: number, n: number, level: PortLevel): PortTask {
  const list = portList(level);
  const rnd = arcadeRandom(seed + n * 15_485_863);
  // Nicht zweimal hintereinander dasselbe: innerhalb eines Durchgangs jeder Dienst einmal
  const bag = arcadeRandom(seed + Math.floor(n / list.length) * 32_452_843);
  const order = list.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = bag(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const [name, port] = list[order[n % list.length]];
  const options = [port];
  while (options.length < 4) {
    const p = list[rnd(list.length)][1];
    if (!options.includes(p)) options.push(p);
  }
  return { name, port, options: options.sort((a, b) => a - b) };
}

export const PORT_LIVES = 5;
export const PORT_MAX_MS = 10 * 60_000;
export interface PortRun {
  started: number;
  lives: number;
  score: number;
  solved: number;
  /** Nummer des ältesten Pakets, das noch zählt */
  base: number;
  /** davon schon erledigt (ab base) */
  gone: number[];
  end: number | null;
}
export const newPortRun = (now: number): PortRun => ({ started: now, lives: PORT_LIVES, score: 0, solved: 0, base: 0, gone: [], end: null });

const EVERY: Record<PortLevel, number> = { easy: 4200, medium: 3800, hard: 3500 };
/** Zeit in ms, nach der Paket n erscheint; die Abstände schrumpfen auf die Hälfte */
export function portSpawn(n: number, mode: PortMode, level: PortLevel): number {
  const every = EVERY[level] * (mode === "type" ? 1.15 : 1);
  // Summe über every * (1 - k / 120), höchstens 60 Schritte lang kürzer
  const k = Math.min(n, 60);
  return Math.round(every * (k - (k * (k - 1)) / 240) + every * 0.5 * (n - k));
}
/** So lange ist Paket n unterwegs */
export const portLife = (n: number, mode: PortMode): number => (mode === "type" ? 16_000 : 13_000) - Math.min(n, 60) * 100;
export const portExpiry = (r: PortRun, n: number, mode: PortMode, level: PortLevel): number => r.started + portSpawn(n, mode, level) + portLife(n, mode);

/** Pakete, die gerade unterwegs sind, das vorderste zuerst */
export function portsOpen(r: PortRun, now: number, mode: PortMode, level: PortLevel): number[] {
  const out: number[] = [];
  for (let n = r.base; r.started + portSpawn(n, mode, level) <= now; n++) if (!r.gone.includes(n)) out.push(n);
  return out;
}
export function advancePorts(r: PortRun, now: number, mode: PortMode, level: PortLevel): void {
  while (r.end === null) {
    const due = portExpiry(r, r.base, mode, level);
    const limit = r.started + PORT_MAX_MS;
    if (Math.min(due, limit) > now) return;
    if (limit <= due) {
      r.end = limit;
      return;
    }
    if (r.gone.includes(r.base)) r.gone = r.gone.filter((x) => x !== r.base);
    else if (--r.lives <= 0) r.end = due;
    r.base++;
  }
}
/** true = richtig. Eine falsche Auswahl lässt das Paket durch, falsches Tippen kostet nichts. */
export function answerPort(r: PortRun, n: number, port: number, now: number, seed: number, mode: PortMode, level: PortLevel): boolean {
  advancePorts(r, now, mode, level);
  if (r.end !== null || !portsOpen(r, now, mode, level).includes(n)) return false;
  const right = portTask(seed, n, level).port === port;
  if (!right && mode === "type") return false;
  r.gone.push(n);
  if (right) {
    r.solved++;
    // Früh abgefangen zählt mehr
    const left = (portExpiry(r, n, mode, level) - now) / portLife(n, mode);
    r.score += (mode === "type" ? 20 : 10) + Math.max(0, Math.round(left * 10));
  } else if (--r.lives <= 0) r.end = now;
  return right;
}
/** Ende, wenn nichts mehr beantwortet wird */
export function portsEnd(r: PortRun, mode: PortMode, level: PortLevel): number {
  const c = { ...r, gone: [...r.gone] };
  advancePorts(c, r.started + PORT_MAX_MS, mode, level);
  return c.end!;
}
