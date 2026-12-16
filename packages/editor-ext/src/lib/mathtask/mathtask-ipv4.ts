// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * IPv4-Rechnen für die Rechenaufgaben (Lernfeld 4/5 der IT-Berufe):
 * Netz- und Broadcastadresse, Subnetzmaske, Präfix, Wildcard, erster/letzter
 * Host, Hostanzahl, Binärdarstellung, Netzklasse und Subnetting (gleich große
 * Subnetze oder nach Hostbedarf/VLSM).
 *
 * Eine IPv4-Aufgabe ist eine Zeile einer Netzdokumentation: Die Lehrkraft
 * gibt nur die Adresse an ("192.168.{a}.{b}/{p}" oder "10.0.0.0/16" plus
 * Aufteilung), alle übrigen Werte rechnet der Block selbst aus
 * (Autovervollständigung). Welche Spalten vorgegeben und welche gefragt
 * sind, stellt die Lehrkraft pro Zeile ein. Alles ganzzahlig mit >>> 0.
 */

import { ipToString, prefixToMask } from '../network/network-model';



/** Spalten einer Netzdokumentation */
export const IPV4_FIELDS = [
  'base',
  'need',
  'ip',
  'class',
  'network',
  'prefix',
  'mask',
  'wildcard',
  'first',
  'last',
  'broadcast',
  'hosts',
  'addresses',
  'subnets',
  'ipBin',
  'maskBin',
] as const;
export type Ipv4Field = (typeof IPV4_FIELDS)[number];

/** Nur vorgebbar, nicht fragbar (Ausgangsnetz, Bedarf) */
export const IPV4_GIVEN_ONLY: Ipv4Field[] = ['base', 'need'];

/** Deutsche Spaltennamen (Übersetzung im Client über die englischen Schlüssel) */
export const IPV4_FIELD_LABELS: Record<Ipv4Field, { de: string; en: string }> = {
  base: { de: 'Ausgangsnetz', en: 'Base network' },
  need: { de: 'Bedarf', en: 'Requirement' },
  ip: { de: 'IP-Adresse', en: 'IP address' },
  class: { de: 'Netzklasse', en: 'Network class' },
  network: { de: 'Netzadresse', en: 'Network address' },
  prefix: { de: 'Präfix', en: 'Prefix' },
  mask: { de: 'Subnetzmaske', en: 'Subnet mask' },
  wildcard: { de: 'Wildcard-Maske', en: 'Wildcard mask' },
  first: { de: 'Erster Host', en: 'First host' },
  last: { de: 'Letzter Host', en: 'Last host' },
  broadcast: { de: 'Broadcastadresse', en: 'Broadcast address' },
  hosts: { de: 'Nutzbare Hosts', en: 'Usable hosts' },
  addresses: { de: 'Adressen', en: 'Addresses' },
  subnets: { de: 'Anzahl Subnetze', en: 'Number of subnets' },
  ipBin: { de: 'IP-Adresse binär', en: 'IP address in binary' },
  maskBin: { de: 'Subnetzmaske binär', en: 'Subnet mask in binary' },
};

export type Ipv4Split = 'none' | 'subnets' | 'hosts';

export const IPV4_DEFAULT_GIVEN: Ipv4Field[] = ['ip', 'prefix'];
export const IPV4_DEFAULT_ASK: Ipv4Field[] = ['network', 'first', 'last', 'broadcast', 'hosts'];

export function normalizeIpv4Fields(raw: unknown, allowGivenOnly: boolean, def: Ipv4Field[]): Ipv4Field[] {
  if (!Array.isArray(raw)) return [...def];
  const set = new Set(raw.filter((f) => (IPV4_FIELDS as readonly string[]).includes(f)) as Ipv4Field[]);
  return IPV4_FIELDS.filter((f) => set.has(f) && (allowGivenOnly || !IPV4_GIVEN_ONLY.includes(f)));
}

export function normalizeIpv4Split(raw: unknown): Ipv4Split {
  return raw === 'subnets' || raw === 'hosts' ? raw : 'none';
}

// ---------------------------------------------------------------------------
// Adressen lesen und schreiben


/** Präfix einer Maske, -1 wenn die Einsen nicht zusammenhängen */
export function maskToPrefix(mask: number): number {
  const m = mask >>> 0;
  const inv = ~m >>> 0;
  // Gültig, wenn ~m + 1 eine Zweierpotenz ist (bzw. 0 bei /0)
  if (((inv + 1) & inv) >>> 0 !== 0 && inv !== 0xffffffff) return -1;
  let p = 0;
  for (let i = 31; i >= 0; i--) {
    if ((m >>> i) & 1) p++;
    else break;
  }
  return p;
}

/** "192.168.1.10" (Leerzeichen um Punkte erlaubt). null bei Fehler. */
export function parseIpv4(src: string): number | null {
  const s = String(src ?? '').trim().replace(/\s*\.\s*/g, '.');
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  if (parts.some((p) => p > 255)) return null;
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

/** 32 Bit binär, Punkte/Leerzeichen erlaubt; mit Punkten je Oktett 1–8 Bit. */
export function parseIpv4Binary(src: string): number | null {
  const s = String(src ?? '').trim();
  if (!s) return null;
  if (/[^01.\s]/.test(s)) return null;
  const dotted = s.split(/\s*\.\s*/);
  if (dotted.length === 4 && dotted.every((d) => /^[01]{1,8}$/.test(d.replace(/\s/g, '')))) {
    return dotted.reduce((acc, d) => ((acc << 8) | parseInt(d.replace(/\s/g, ''), 2)) >>> 0, 0);
  }
  const bits = s.replace(/[.\s]/g, '');
  if (bits.length !== 32) return null;
  return parseInt(bits, 2) >>> 0;
}

/** "11000000.10101000.00000001.00001010", mit `cut` ein | an der Netz/Host-Grenze */
export function ipToBinary(n: number, cut?: number): string {
  const bits = (n >>> 0).toString(2).padStart(32, '0');
  let out = '';
  for (let i = 0; i < 32; i++) {
    if (i > 0 && i % 8 === 0) out += '.';
    if (cut !== undefined && cut > 0 && cut < 32 && i === cut) out += '|';
    out += bits[i];
  }
  return out;
}

export function ipv4Class(ip: number): string {
  const a = ip >>> 24;
  if (a < 128) return 'A';
  if (a < 192) return 'B';
  if (a < 224) return 'C';
  if (a < 240) return 'D';
  return 'E';
}

export type Ipv4Source = { ip: number; prefix: number | null; error: string | null };

/**
 * Adresse aus dem Aufgabenfeld (Platzhalter schon eingesetzt):
 * "192.168.1.10/24", "192.168.1.10 /24", "192.168.1.10 255.255.255.0",
 * "192.168.1.10/255.255.255.0", nur "192.168.1.10" (ohne Präfix).
 */
export function parseIpv4Source(src: string): Ipv4Source {
  const s = String(src ?? '').trim();
  if (!s) return { ip: 0, prefix: null, error: 'Leer' };
  const m = /^(\d{1,3}(?:\s*\.\s*\d{1,3}){3})\s*(?:(?:\/|\s)\s*(.+))?$/.exec(s);
  if (!m) return { ip: 0, prefix: null, error: 'Keine IPv4-Adresse (z. B. 192.168.1.10/24)' };
  const ip = parseIpv4(m[1]);
  if (ip === null) return { ip: 0, prefix: null, error: 'Jede Zahl der Adresse muss zwischen 0 und 255 liegen' };
  const rest = (m[2] ?? '').trim().replace(/^\//, '').trim();
  if (!rest) return { ip, prefix: null, error: null };
  if (/^\d{1,2}$/.test(rest)) {
    const p = Number(rest);
    if (p > 32) return { ip, prefix: null, error: 'Das Präfix muss zwischen 0 und 32 liegen' };
    return { ip, prefix: p, error: null };
  }
  const mask = parseIpv4(rest);
  if (mask === null) return { ip, prefix: null, error: 'Präfix (/24) oder Subnetzmaske (255.255.255.0) nicht erkannt' };
  const p = maskToPrefix(mask);
  if (p < 0) return { ip, prefix: null, error: 'Ungültige Subnetzmaske (Einsen müssen zusammenhängen)' };
  return { ip, prefix: p, error: null };
}

// ---------------------------------------------------------------------------
// Rechnen

export type Ipv4Info = {
  error: string | null;
  /** Adresse aus der Aufgabe (bei Aufteilung: Netzadresse des Subnetzes) */
  ip: number;
  prefix: number;
  mask: number;
  network: number;
  broadcast: number;
  first: number;
  last: number;
  hosts: number;
  addresses: number;
  /** Aufteilung: Ausgangsnetz, sein Präfix, Anzahl Subnetze dieser Größe, Bedarf */
  baseNetwork: number;
  basePrefix: number;
  subnets: number;
  split: Ipv4Split;
  /** Subnetz-Nummer (1 = erstes) bzw. Hostbedarf dieser Zeile */
  index: number;
  needHosts: number;
  /** Verlangte Anzahl Subnetze (Aufteilung nach Anzahl) */
  needSubnets: number;
  /** Alle Hostbedarfe (VLSM) und die Reihenfolge der Vergabe */
  vlsm: { hosts: number; prefix: number; network: number }[] | null;
  /** Präfix wurde in der Aufgabe weggelassen */
  noPrefix: boolean;
};

export type Ipv4Spec = {
  /** Adresse mit eingesetzten Zahlen */
  source: string;
  split: Ipv4Split;
  /** Anzahl Subnetze bzw. Hostbedarf (Liste mit ; = VLSM) */
  splitValues: number[];
  /** 1-basiert */
  index: number;
};

function hostsFor(prefix: number): number {
  if (prefix >= 32) return 1;
  if (prefix === 31) return 2; // RFC 3021 (Punkt-zu-Punkt)
  return 2 ** (32 - prefix) - 2;
}

/** Kleinstes Netz (größtes Präfix) für so viele Hosts */
export function prefixForHosts(hosts: number): number {
  for (let p = 30; p >= 0; p--) if (2 ** (32 - p) - 2 >= hosts) return p;
  return 0;
}

function emptyInfo(error: string): Ipv4Info {
  return {
    error,
    ip: 0,
    prefix: 0,
    mask: 0,
    network: 0,
    broadcast: 0,
    first: 0,
    last: 0,
    hosts: 0,
    addresses: 0,
    baseNetwork: 0,
    basePrefix: 0,
    subnets: 0,
    split: 'none',
    index: 1,
    needHosts: 0,
    needSubnets: 0,
    vlsm: null,
    noPrefix: false,
  };
}

function netInfo(ip: number, prefix: number): Pick<Ipv4Info, 'mask' | 'network' | 'broadcast' | 'first' | 'last' | 'hosts' | 'addresses'> {
  const mask = prefixToMask(prefix);
  const network = (ip & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const small = prefix >= 31;
  return {
    mask,
    network,
    broadcast,
    first: small ? network : (network + 1) >>> 0,
    last: small ? broadcast : (broadcast - 1) >>> 0,
    hosts: hostsFor(prefix),
    addresses: 2 ** (32 - prefix),
  };
}

export function ipv4Compute(spec: Ipv4Spec): Ipv4Info {
  const src = parseIpv4Source(spec.source);
  if (src.error) return emptyInfo(src.error);
  if (src.prefix === null) {
    if (spec.split !== 'none') return emptyInfo('Zum Aufteilen braucht das Ausgangsnetz ein Präfix (z. B. /24)');
    // Ohne Präfix: nur Adresse, Klasse und Binärdarstellung
    return { ...emptyInfo(''), error: null, ip: src.ip, noPrefix: true, baseNetwork: src.ip };
  }
  const basePrefix = src.prefix;
  const base = netInfo(src.ip, basePrefix);
  if (spec.split === 'none') {
    return {
      ...base,
      error: null,
      ip: src.ip,
      prefix: basePrefix,
      baseNetwork: base.network,
      basePrefix,
      subnets: 1,
      split: 'none',
      index: 1,
      needHosts: 0,
      needSubnets: 0,
      vlsm: null,
      noPrefix: false,
    };
  }
  const values = spec.splitValues.filter((v) => Number.isFinite(v)).map((v) => Math.round(v));
  if (!values.length || values.some((v) => v < 1)) return emptyInfo('Aufteilung: Zahl ab 1 eingeben');
  let prefix: number;
  let network: number;
  let index = Math.max(1, Math.round(spec.index) || 1);
  let needHosts = 0;
  let needSubnets = 0;
  let vlsm: Ipv4Info['vlsm'] = null;
  if (spec.split === 'subnets') {
    const n = values[0];
    needSubnets = n;
    const bits = Math.ceil(Math.log2(n) - 1e-9);
    prefix = basePrefix + bits;
    if (prefix > 30) return emptyInfo(`${n} Subnetze passen nicht in /${basePrefix}`);
    if (index > 2 ** bits) return emptyInfo(`Es gibt nur ${2 ** bits} Subnetze`);
    network = (base.network + (index - 1) * 2 ** (32 - prefix)) >>> 0;
  } else if (values.length === 1) {
    needHosts = values[0];
    prefix = prefixForHosts(needHosts);
    if (prefix < basePrefix) return emptyInfo(`${needHosts} Hosts passen nicht in /${basePrefix}`);
    const count = 2 ** (prefix - basePrefix);
    if (index > count) return emptyInfo(`Es gibt nur ${count} Subnetze dieser Größe`);
    network = (base.network + (index - 1) * 2 ** (32 - prefix)) >>> 0;
  } else {
    // VLSM: größter Bedarf zuerst, lückenlos hintereinander
    if (index > values.length) return emptyInfo(`Nur ${values.length} Hostbedarfe angegeben`);
    const order = values.map((h, i) => ({ h, i })).sort((a, b) => b.h - a.h || a.i - b.i);
    const alloc: { hosts: number; prefix: number; network: number }[] = new Array(values.length);
    let next = base.network;
    const end = base.broadcast;
    for (const { h, i } of order) {
      const p = prefixForHosts(h);
      if (p < basePrefix) return emptyInfo(`${h} Hosts passen nicht in /${basePrefix}`);
      const size = 2 ** (32 - p);
      // Ausrichten (bei absteigender Größe ohnehin ausgerichtet)
      const aligned = Math.ceil(next / size) * size;
      if (aligned + size - 1 > end) return emptyInfo(`Die Hostbedarfe passen nicht zusammen in /${basePrefix}`);
      alloc[i] = { hosts: h, prefix: p, network: aligned >>> 0 };
      next = aligned + size;
    }
    vlsm = alloc;
    needHosts = values[index - 1];
    prefix = alloc[index - 1].prefix;
    network = alloc[index - 1].network;
  }
  const sub = netInfo(network, prefix);
  return {
    ...sub,
    error: null,
    ip: network,
    prefix,
    baseNetwork: base.network,
    basePrefix,
    subnets: vlsm ? vlsm.length : 2 ** (prefix - basePrefix),
    split: spec.split,
    index,
    needHosts,
    needSubnets,
    vlsm,
    noPrefix: false,
  };
}

/** Braucht diese Spalte ein Präfix? */
export function ipv4FieldNeedsPrefix(f: Ipv4Field): boolean {
  return !['ip', 'class', 'ipBin', 'base'].includes(f);
}

/** Wert einer Spalte als Text (Lösung bzw. Vorgabe) */
export function ipv4FieldText(info: Ipv4Info, f: Ipv4Field): string {
  if (info.error) return '?';
  if (info.noPrefix && ipv4FieldNeedsPrefix(f)) return '?';
  switch (f) {
    case 'base':
      return info.noPrefix ? ipToString(info.ip) : `${ipToString(info.baseNetwork)}/${info.basePrefix}`;
    case 'need':
      if (info.split === 'subnets') return `Subnetz ${info.index} von ${info.needSubnets}`;
      if (info.split === 'hosts') return `${info.needHosts} Hosts`;
      return '–';
    case 'ip':
      return ipToString(info.ip);
    case 'class':
      return ipv4Class(info.ip);
    case 'network':
      return ipToString(info.network);
    case 'prefix':
      return `/${info.prefix}`;
    case 'mask':
      return ipToString(info.mask);
    case 'wildcard':
      return ipToString(~info.mask >>> 0);
    case 'first':
      return ipToString(info.first);
    case 'last':
      return ipToString(info.last);
    case 'broadcast':
      return ipToString(info.broadcast);
    case 'hosts':
      return String(info.hosts);
    case 'addresses':
      return String(info.addresses);
    case 'subnets':
      return String(info.subnets);
    case 'ipBin':
      return ipToBinary(info.ip);
    case 'maskBin':
      return ipToBinary(info.mask);
  }
}

export type Ipv4Check = { ok: boolean; error: string | null; empty: boolean };

/** Eingabe einer Spalte prüfen */
export function checkIpv4Field(info: Ipv4Info, f: Ipv4Field, src: string): Ipv4Check {
  const s = String(src ?? '').trim();
  if (!s) return { ok: false, error: null, empty: true };
  if (info.error || (info.noPrefix && ipv4FieldNeedsPrefix(f))) return { ok: false, error: null, empty: false };
  const addr = (want: number): Ipv4Check => {
    const v = parseIpv4(s);
    if (v === null) {
      // Binär eingegeben? Gilt auch.
      const b = /^[01.\s]+$/.test(s) && s.replace(/[.\s]/g, '').length > 8 ? parseIpv4Binary(s) : null;
      if (b === null) return { ok: false, error: 'Adresse wie 192.168.1.0 eingeben', empty: false };
      return { ok: b === want, error: null, empty: false };
    }
    return { ok: v === want, error: null, empty: false };
  };
  const count = (want: number): Ipv4Check => {
    const t = s.replace(/[.\s]/g, '');
    if (!/^\d+$/.test(t)) {
      // 2^6 - 2 o. Ä. gilt auch
      const m = /^2\s*\^\s*(\d+)\s*(?:([-−])\s*(\d+))?$/.exec(s);
      if (m) {
        const v = 2 ** Number(m[1]) - (m[3] ? Number(m[3]) : 0);
        return { ok: v === want, error: null, empty: false };
      }
      return { ok: false, error: 'Bitte eine ganze Zahl eingeben', empty: false };
    }
    return { ok: Number(t) === want, error: null, empty: false };
  };
  switch (f) {
    case 'ip':
      return addr(info.ip);
    case 'network':
      return addr(info.network);
    case 'first':
      return addr(info.first);
    case 'last':
      return addr(info.last);
    case 'broadcast':
      return addr(info.broadcast);
    case 'wildcard':
      return addr(~info.mask >>> 0);
    case 'mask': {
      const p = /^\/\s*(\d{1,2})$/.exec(s);
      if (p) return { ok: false, error: 'Bitte die Maske ausschreiben (z. B. 255.255.255.0)', empty: false };
      return addr(info.mask);
    }
    case 'prefix': {
      const m = /^\/?\s*(\d{1,2})$/.exec(s);
      if (m) return { ok: Number(m[1]) === info.prefix, error: null, empty: false };
      const mask = parseIpv4(s);
      if (mask !== null) return { ok: false, error: 'Bitte das Präfix eingeben (z. B. /24)', empty: false };
      return { ok: false, error: 'Präfix wie /24 eingeben', empty: false };
    }
    case 'hosts':
      return count(info.hosts);
    case 'addresses':
      return count(info.addresses);
    case 'subnets':
      return count(info.subnets);
    case 'class': {
      const m = /^(?:klasse|class)?\s*([a-e])(?:\s*-?\s*(?:netz|klasse|class))?$/i.exec(s);
      if (!m) return { ok: false, error: 'Buchstabe A bis E eingeben', empty: false };
      return { ok: m[1].toUpperCase() === ipv4Class(info.ip), error: null, empty: false };
    }
    case 'ipBin':
    case 'maskBin': {
      const v = parseIpv4Binary(s);
      if (v === null) return { ok: false, error: '32 Bit eingeben (z. B. 11000000.10101000.00000001.00001010)', empty: false };
      return { ok: v === (f === 'ipBin' ? info.ip : info.mask), error: null, empty: false };
    }
    default:
      return { ok: false, error: null, empty: false };
  }
}

/** Platzhalter-Breite für Eingabefelder (in Zeichen) */
export function ipv4FieldWidth(f: Ipv4Field): number {
  if (f === 'ipBin' || f === 'maskBin') return 34;
  if (f === 'prefix' || f === 'class') return 4;
  if (f === 'hosts' || f === 'addresses' || f === 'subnets') return 8;
  if (f === 'need') return 14;
  if (f === 'base') return 18;
  return 15;
}

/** Sieht eine Zeile wie eine IPv4-Adresse aus? (für "Mehrere Aufgaben einfügen") */
export function looksLikeIpv4Source(src: string): boolean {
  const s = parseIpv4Source(src.trim());
  return !s.error;
}
