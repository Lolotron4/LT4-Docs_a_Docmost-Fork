// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hacker-Abwehr": Netz, Dienste, Regelprüfung, Aufträge, Angriffe und Ausbau. Server und Anzeige nutzen dieselben Daten;
// welche Verbindungen ein Tag bringt, würfelt nur der Server (apps/server/src/lt4/games/engines/firewall.ts).

/** Netze: Internet, Server von außen erreichbar (DMZ), interne Server, Büro, Gäste */
export const FW_ZONES = ["inet", "dmz", "srv", "lan", "guest"] as const;
export const FW_HOSTS = ["web", "mail", "vpn", "db", "files"] as const;
/** Was angegriffen werden kann und Zustand verliert */
export const FW_ASSETS = [...FW_HOSTS, "lan"] as const;
export type FwAsset = (typeof FW_ASSETS)[number];
/** Ort einer Verbindung: ein Server oder ein Netz ohne einzelne Server */
export type FwPlace = (typeof FW_HOSTS)[number] | "inet" | "lan" | "guest";
const ZONE_OF: Record<string, string> = { web: "dmz", mail: "dmz", vpn: "dmz", db: "srv", files: "srv" };
/** Adressen im eigenen Netz; Büro und Gäste bekommen eine Adresse aus ihrem Netz */
export const FW_ADDRESS: Record<string, string> = {
  dmz: "10.0.1.0/24", web: "10.0.1.10", mail: "10.0.1.20", vpn: "10.0.1.30", srv: "10.0.2.0/24", db: "10.0.2.10", files: "10.0.2.20", lan: "10.0.3.0/24", guest: "10.0.4.0/24",
};
export const FW_SERVICES: Record<string, { port: number; udp?: boolean }> = {
  https: { port: 443 }, dns: { port: 53, udp: true }, smtp: { port: 25 }, imaps: { port: 993 }, ssh: { port: 22 }, smb: { port: 445 }, pg: { port: 5432 },
  wg: { port: 51820, udp: true }, rdp: { port: 3389 }, telnet: { port: 23 }, irc: { port: 6667 },
};

export interface FwRule {
  /** 1 = erlauben, 0 = sperren */
  a: 0 | 1;
  /** Quelle und Ziel: any, ein Netz, ein Server oder eine Adresse mit Maske (203.0.113.0/26) */
  s: string;
  d: string;
  /** Dienst oder any */
  p: string;
}
export interface FwEnd {
  z: FwPlace;
  ip: number;
}
export interface FwNet {
  ip: number;
  bits: number;
}

export const fwIpText = (ip: number) => [24, 16, 8, 0].map((n) => Math.floor(ip / 2 ** n) % 256).join(".");
export const fwNetText = (n: FwNet) => `${fwIpText(n.ip)}/${n.bits}`;
/** "203.0.113.77/26" → Netz 203.0.113.64/26; ohne Maske ein einzelner Rechner. null = keine gültige Adresse */
export function fwParseNet(text: unknown): FwNet | null {
  if (typeof text !== "string") return null;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const parts = m.slice(1, 5).map(Number);
  const bits = m[5] === undefined ? 32 : Number(m[5]);
  if (parts.some((x) => x > 255) || bits > 32) return null;
  const size = 2 ** (32 - bits);
  return { ip: Math.floor(parts.reduce((n, x) => n * 256 + x, 0) / size) * size, bits };
}
export const fwInNet = (ip: number, n: FwNet) => ip >= n.ip && ip < n.ip + 2 ** (32 - n.bits);

const NAMES: string[] = ["any", ...FW_ZONES, ...FW_HOSTS];
export function fwMatch(sel: string, e: FwEnd): boolean {
  if (sel === "any" || sel === e.z || sel === ZONE_OF[e.z]) return true;
  if (NAMES.includes(sel)) return false;
  const net = fwParseNet(sel);
  return !!net && fwInNet(e.ip, net);
}
/** Nummer der ersten passenden Regel; -1 = keine passt, dann wird gesperrt */
export const fwDecide = (rules: FwRule[], src: FwEnd, dst: FwEnd, svc: string) =>
  rules.findIndex((r) => (r.p === "any" || r.p === svc) && fwMatch(r.s, src) && fwMatch(r.d, dst));
export const fwAllowed = (rules: FwRule[], i: number) => i >= 0 && rules[i].a === 1;

/** Prüft eine Regel und bringt Adressen in die übliche Form; null = ungültig */
export function fwCleanRule(raw: any): FwRule | null {
  if (!raw || (raw.a !== 0 && raw.a !== 1)) return null;
  const end = (x: unknown): string | null => {
    if (typeof x !== "string") return null;
    if (NAMES.includes(x)) return x;
    const net = fwParseNet(x);
    return net && fwNetText(net);
  };
  const s = end(raw.s);
  const d = end(raw.d);
  if (!s || !d || typeof raw.p !== "string" || (raw.p !== "any" && !Object.prototype.hasOwnProperty.call(FW_SERVICES, raw.p))) return null;
  return { a: raw.a, s, d, p: raw.p };
}

// ---------------------------------------------------------------- Aufträge

/** Verbindung, die funktionieren muss. s und d wie in einer Regel, bei agency, partner und backup eine Adresse mit Maske */
export interface FwNeed {
  id: string;
  s: string;
  d: string;
  p: string;
  /** Tausend Euro je durchgelassener Verbindung, zugleich Vertrauen, das eine gesperrte kostet */
  pay: number;
  from: number;
  /** letzter Tag, 0 = bleibt */
  to: number;
}
export const FW_NEEDS: { id: string; s: string; d: string; p: string; pay: number; from: number; days?: number }[] = [
  { id: "shop", s: "inet", d: "web", p: "https", pay: 3, from: 1 },
  { id: "surf", s: "lan", d: "inet", p: "https", pay: 2, from: 1 },
  { id: "dns", s: "lan", d: "inet", p: "dns", pay: 1, from: 1 },
  { id: "mail", s: "inet", d: "mail", p: "smtp", pay: 2, from: 2 },
  { id: "imap", s: "lan", d: "mail", p: "imaps", pay: 2, from: 2 },
  { id: "shopdb", s: "web", d: "db", p: "pg", pay: 3, from: 3 },
  { id: "files", s: "lan", d: "files", p: "smb", pay: 2, from: 4 },
  { id: "agency", s: "", d: "web", p: "ssh", pay: 3, from: 4, days: 2 },
  { id: "vpn", s: "inet", d: "vpn", p: "wg", pay: 2, from: 5 },
  { id: "guest", s: "guest", d: "inet", p: "https", pay: 1, from: 6 },
  { id: "mailout", s: "mail", d: "inet", p: "smtp", pay: 2, from: 6 },
  { id: "vpnfiles", s: "vpn", d: "files", p: "smb", pay: 2, from: 7 },
  { id: "partner", s: "", d: "db", p: "pg", pay: 3, from: 7, days: 2 },
  { id: "backup", s: "files", d: "", p: "https", pay: 2, from: 8 },
];
/** Kommt der Auftrag durch? part = nur ein Teil der Adressen */
export function fwNeedState(rules: FwRule[], need: { s: string; d: string; p: string }): "ok" | "part" | "no" {
  const ends = (sel: string): FwEnd[] => {
    if (sel === "inet") return [{ z: "inet", ip: fwParseNet("198.18.0.1")!.ip }];
    const net = fwParseNet(FW_ADDRESS[sel] ?? sel)!;
    const z = (FW_ADDRESS[sel] ? sel : "inet") as FwPlace;
    return net.bits === 32 ? [{ z, ip: net.ip }] : [{ z, ip: net.ip + 1 }, { z, ip: net.ip + 2 ** (32 - net.bits) - 2 }];
  };
  const all = ends(need.s).flatMap((s) => ends(need.d).map((d) => fwAllowed(rules, fwDecide(rules, s, d, need.p))));
  return all.every(Boolean) ? "ok" : all.some(Boolean) ? "part" : "no";
}

// ---------------------------------------------------------------- Angriffe

export interface FwAttack {
  id: string;
  /** ab diesem Tag (bei zehn Tagen) */
  from: number;
  /** net = aus einem Netz der Angreifer, das wiederkommt; old = abgelaufener Zugang */
  s: FwPlace | "net" | "old";
  d: FwPlace | "scan" | "old";
  p: string;
  /** Verbindungen */
  n: number;
  dmg: number;
  /** Wer den Schaden hat */
  hit: FwAsset;
  /** Ausbau, der dagegen hilft */
  by?: FwUpgradeId;
}
export const FW_ATTACKS: FwAttack[] = [
  { id: "scan", from: 1, s: "net", d: "scan", p: "", n: 4, dmg: 6, hit: "web", by: "honeypot" },
  { id: "worm", from: 1, s: "inet", d: "web", p: "telnet", n: 3, dmg: 9, hit: "web", by: "honeypot" },
  { id: "rdp", from: 1, s: "inet", d: "lan", p: "rdp", n: 2, dmg: 14, hit: "lan", by: "mfa" },
  { id: "dbsteal", from: 2, s: "inet", d: "db", p: "pg", n: 2, dmg: 22, hit: "db" },
  { id: "trojan", from: 2, s: "lan", d: "inet", p: "irc", n: 2, dmg: 14, hit: "lan", by: "train" },
  { id: "brute", from: 2, s: "net", d: "web", p: "ssh", n: 3, dmg: 13, hit: "web", by: "mfa" },
  { id: "ransom", from: 3, s: "inet", d: "files", p: "smb", n: 2, dmg: 26, hit: "files" },
  { id: "flood", from: 3, s: "net", d: "web", p: "https", n: 4, dmg: 11, hit: "web", by: "ddos" },
  { id: "sqli", from: 3, s: "inet", d: "web", p: "https", n: 2, dmg: 15, hit: "web", by: "waf" },
  { id: "spam", from: 3, s: "net", d: "mail", p: "smtp", n: 3, dmg: 11, hit: "mail", by: "spam" },
  { id: "phish", from: 4, s: "inet", d: "mail", p: "smtp", n: 2, dmg: 12, hit: "lan", by: "spam" },
  { id: "exfil", from: 4, s: "db", d: "inet", p: "https", n: 2, dmg: 20, hit: "db", by: "dlp" },
  { id: "snoop", from: 5, s: "guest", d: "files", p: "smb", n: 2, dmg: 16, hit: "files", by: "segment" },
  { id: "hop", from: 5, s: "web", d: "files", p: "smb", n: 2, dmg: 20, hit: "files", by: "segment" },
  { id: "hopdb", from: 5, s: "web", d: "db", p: "ssh", n: 2, dmg: 18, hit: "db", by: "segment" },
  { id: "vpnforce", from: 6, s: "net", d: "vpn", p: "wg", n: 3, dmg: 13, hit: "vpn", by: "mfa" },
  { id: "leak", from: 8, s: "files", d: "inet", p: "https", n: 2, dmg: 20, hit: "files", by: "dlp" },
  { id: "ghost", from: 5, s: "old", d: "old", p: "", n: 2, dmg: 24, hit: "web" },
];
export const fwAttack = (id: string) => FW_ATTACKS.find((a) => a.id === id);
/** Tag, ab dem etwas in einem kürzeren oder längeren Spiel vorkommt */
export const fwDay = (from: number, days: number) => (from <= 1 ? 1 : Math.max(2, Math.round((from * Math.min(days, 13)) / 10)));
/** Einem Mitspielenden zusätzlich schicken: Preis in Tausend Euro */
export const fwRaidPrice = (a: FwAttack) => Math.round((a.dmg * a.n) / 6) + 2;
export const fwRaids = (day: number, days: number) => (day < 2 ? [] : FW_ATTACKS.filter((a) => a.s !== "old" && a.s !== "net" && fwDay(a.from, days) <= day));

// ---------------------------------------------------------------- Ausbau

export type FwUpgradeId =
  | "slots" | "intel" | "ips" | "autoban" | "honeypot"
  | "waf" | "ddos" | "spam" | "mfa" | "train" | "segment" | "dlp"
  | "patch" | "backup" | "spare"
  | "crisis" | "insure" | "service" | "cert";
/** Preise in Tausend Euro je Stufe; stop = Chance in %, einen passenden Angriff trotz Freigabe aufzuhalten */
export const FW_UPGRADES: Record<FwUpgradeId, { icon: string; cost: number[]; stop?: number[] }> = {
  slots: { icon: "📋", cost: [10, 16, 24, 34, 46] },
  intel: { icon: "🔭", cost: [12, 22] },
  ips: { icon: "🛡️", cost: [30, 48, 70], stop: [20, 35, 50] },
  autoban: { icon: "🚫", cost: [18, 34] },
  honeypot: { icon: "🍯", cost: [12, 22, 34], stop: [60, 85, 98] },
  waf: { icon: "🧱", cost: [20, 34, 48], stop: [60, 90, 98] },
  ddos: { icon: "🌊", cost: [18, 32, 44], stop: [60, 90, 98] },
  spam: { icon: "📬", cost: [16, 28, 40], stop: [60, 90, 98] },
  mfa: { icon: "🔑", cost: [16, 28], stop: [60, 95] },
  train: { icon: "🎓", cost: [12, 22, 32], stop: [60, 90, 98] },
  segment: { icon: "🧩", cost: [16, 28, 40], stop: [60, 85, 98] },
  dlp: { icon: "🚰", cost: [16, 28, 40], stop: [60, 85, 98] },
  patch: { icon: "🩹", cost: [16, 28, 42] },
  backup: { icon: "💾", cost: [18, 32, 46] },
  spare: { icon: "🔁", cost: [20, 34] },
  crisis: { icon: "📣", cost: [18, 32] },
  insure: { icon: "🧾", cost: [12, 24] },
  service: { icon: "🤝", cost: [16, 30, 46] },
  cert: { icon: "📜", cost: [14, 28] },
};
/** Reihenfolge und Überschriften der Ausbau-Liste */
export const FW_UPGRADE_GROUPS: { id: string; list: FwUpgradeId[] }[] = [
  { id: "wall", list: ["slots", "intel", "ips", "autoban", "honeypot"] },
  { id: "guard", list: ["waf", "ddos", "spam", "mfa", "train", "segment", "dlp"] },
  { id: "devices", list: ["patch", "backup", "spare"] },
  { id: "office", list: ["crisis", "insure", "service", "cert"] },
];
export const FW_UPGRADE_IDS = Object.keys(FW_UPGRADES) as FwUpgradeId[];
/** Partien von früher kennen die neueren Ausbauten noch nicht, darum immer über fwLevel lesen */
export type FwLevels = Partial<Record<FwUpgradeId, number>>;
export const fwLevel = (up: FwLevels, id: FwUpgradeId) => up[id] ?? 0;
export const fwSlots = (up: FwLevels) => 5 + fwLevel(up, "slots") * 2;
export const fwUpgradePrice = (up: FwLevels, id: FwUpgradeId): number | null => FW_UPGRADES[id].cost[fwLevel(up, id)] ?? null;
/** Erholung aller Geräte pro Tag */
export const fwHeal = (up: FwLevels) => 8 + fwLevel(up, "backup") * 8;
/** Anteil des Schadens, der nach Updates und Sicherungen noch ankommt */
export const fwDamageShare = (up: FwLevels, target: FwAsset) =>
  [1, 0.85, 0.7, 0.55][fwLevel(up, "patch")] * (target === "db" || target === "files" ? [1, 0.7, 0.45, 0.3][fwLevel(up, "backup")] : 1);
export const fwStop = (up: FwLevels, id: FwUpgradeId | undefined) => (id ? FW_UPGRADES[id].stop?.[fwLevel(up, id) - 1] ?? 0 : 0);
/** So viele Verbindungen eines Angriffs kommen durch, bevor die automatische Sperre greift */
export const fwBanAfter = (up: FwLevels) => [Infinity, 2, 1][fwLevel(up, "autoban")];
/** Ersatzgeräte: Stufe 1 für die DMZ, Stufe 2 für alle */
export const fwSpare = (up: FwLevels, h: FwAsset) => fwLevel(up, "spare") > (ZONE_OF[h] === "dmz" ? 0 : 1);
export const FW_SPARE_HP = 40;
/** Anteil des Vertrauens, den durchgekommene Angriffe noch kosten */
export const fwTrustShare = (up: FwLevels) => [1, 0.75, 0.5][fwLevel(up, "crisis")];
/** Versicherung: Tausend Euro je durchgekommener Verbindung und Höchstbetrag am Tag */
export const fwInsurance = (up: FwLevels) => [[0, 0], [2, 8], [4, 16]][fwLevel(up, "insure")];
/** Feste Einnahme pro Tag */
export const fwService = (up: FwLevels) => [0, 3, 7, 12][fwLevel(up, "service")];
/** Zusätzliches Geld und Vertrauen an einem perfekten Tag */
export const fwCert = (up: FwLevels) => [[0, 0], [5, 1], [11, 2]][fwLevel(up, "cert")];

/** Zeile im Protokoll eines Tages */
export interface FwEntry {
  s: FwEnd;
  d: FwEnd;
  p: string;
  /** Auftrag oder Angriff */
  need: string | null;
  atk: string | null;
  /** Nummer der Regel, -1 = keine passte */
  r: number;
  /** ok = gewollt und durch, lost = gewollt, aber gesperrt, down = Gerät ausgefallen, stop = Angriff gesperrt, tech = vom Ausbau erkannt, hit = Angriff durch */
  o: "ok" | "lost" | "down" | "stop" | "tech" | "hit";
  by?: FwUpgradeId;
  dmg?: number;
  /** von einem Mitspielenden geschickt */
  raid?: number;
}
/** Wer den Schaden hat: beim Abklopfen und beim alten Zugang das Ziel selbst */
export const fwTarget = (atk: string, d: FwPlace): FwAsset => (atk === "scan" || atk === "ghost" ? (d as FwAsset) : fwAttack(atk)!.hit);
export const FW_SCORE = { attack: 4, clean: 20, raid: 12 };
