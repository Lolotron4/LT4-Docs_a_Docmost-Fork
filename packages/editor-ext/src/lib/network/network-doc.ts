// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Netzwerk-Simulator: Netzdokumentation (IP-Adressplan).
 *
 * Erzeugt aus dem simulierten Netz eine Tabelle Gerät × Schnittstelle mit
 * IP-Adresse, Maske, Gateway, DNS, MAC, Anschluss, VLAN … Die Werte kommen
 * aus der Simulation (auch per DHCP/SLAAC vergebene Adressen), daher
 * vervollständigen sich die Lösungen der Aufgabe „Netzdokumentation
 * vervollständigen“ automatisch, wenn die Lehrkraft das Netz ändert.
 */
import { type NetDevice, ip6ToString, ipToString, isNetL2, netMac, netPortName, parseIp, parseIp6, parseMask, subnetInfo } from './network-model';
import { type ResolvedNetwork, physPort } from './network-sim';

export type NetDocCol = 'iface' | 'mode' | 'ip' | 'mask' | 'prefix' | 'network' | 'broadcast' | 'first' | 'last' | 'gateway' | 'dns' | 'mac' | 'port' | 'vlan' | 'ip6';

export const NET_DOC_COLS: NetDocCol[] = ['iface', 'mode', 'ip', 'mask', 'prefix', 'network', 'broadcast', 'first', 'last', 'gateway', 'dns', 'mac', 'port', 'vlan', 'ip6'];
/** Nur mit erweiterten Funktionen */
export const NET_DOC_ADVANCED_COLS: NetDocCol[] = ['vlan', 'ip6'];
/** Voreinstellung für neue Aufgaben */
export const NET_DOC_DEFAULT_COLS: NetDocCol[] = ['ip', 'mask', 'gateway', 'dns'];

export const NET_DOC_COL_NAME: Record<NetDocCol, string> = {
  iface: 'Schnittstelle',
  mode: 'Adressvergabe',
  ip: 'IP-Adresse',
  mask: 'Subnetzmaske',
  prefix: 'Präfix',
  network: 'Netzadresse',
  broadcast: 'Broadcastadresse',
  first: 'Erster Host',
  last: 'Letzter Host',
  gateway: 'Standardgateway',
  dns: 'DNS-Server',
  mac: 'MAC-Adresse',
  port: 'Anschluss',
  vlan: 'VLAN',
  ip6: 'IPv6-Adresse',
};

/** höchstens so viele Lücken je Aufgabe (Antworten pro Block sind begrenzt) */
export const NET_DOC_MAX_BLANKS = 120;

export interface NetDocRow {
  /** "<Geräte-ID>.<Schnittstelle>" */
  key: string;
  dev: string;
  iface: number;
  label: string;
  type: NetDevice['type'];
  /** '' = nicht zutreffend (wird als „—“ gezeigt, nie als Lücke) */
  cells: Record<NetDocCol, string>;
}

const modeText = (src: string) => (src === 'dhcp' ? 'DHCP' : src === 'apipa' ? 'APIPA' : src === 'static' ? 'statisch' : '');

/** Gegenstelle einer physischen Schnittstelle: "SW1 P3" bzw. "AP1 WLAN" */
function peerOf(net: ResolvedNetwork, devId: string, port: number): string {
  for (const l of net.links) {
    let other: string | null = null;
    let op = 0;
    if (l.a === devId && l.ap === port) {
      other = l.b;
      op = l.bp;
    } else if (l.b === devId && l.bp === port) {
      other = l.a;
      op = l.ap;
    }
    if (other === null) continue;
    const o = net.all.get(other);
    if (!o) continue;
    return `${o.label} ${netPortName(o, op)}`;
  }
  return '';
}

function vlanOf(net: ResolvedNetwork, devId: string, port: number, sub?: number): string {
  if (!net.advanced) return '';
  if (sub) return String(sub);
  for (const l of net.links) {
    const mine = (l.a === devId && l.ap === port) || (l.b === devId && l.bp === port);
    if (!mine) continue;
    const other = l.a === devId ? l.b : l.a;
    const op = l.a === devId ? l.bp : l.ap;
    const o = net.all.get(other);
    if (!o || o.type !== 'switch') return '1';
    const v = o.vlanPorts?.[op] ?? 1;
    return v === 0 ? 'Trunk' : String(v);
  }
  return '';
}

/**
 * Zeilen der Netzdokumentation. `els` begrenzt auf bestimmte Geräte
 * (leer = alle Endgeräte und Router; „Internet“ nur, wenn ausgewählt).
 */
export function networkDocRows(net: ResolvedNetwork, devices: NetDevice[], els?: string[]): NetDocRow[] {
  const pick = els?.length ? new Set(els) : null;
  const rows: NetDocRow[] = [];
  for (const d of devices) {
    if (isNetL2(d.type)) continue;
    if (pick ? !pick.has(d.id) : d.type === 'cloud') continue;
    const e = net.devices.get(d.id);
    if (!e) continue;
    const host = d.type !== 'router' && d.type !== 'cloud';
    e.ifaces.forEach((f, i) => {
      // Router: unbenutzte Schnittstellen ohne Adresse weglassen
      if (!host && f.ip === null && f.ip6 === null && !f.linked) return;
      const port = physPort(net, d.id, i);
      const info = f.ip !== null ? subnetInfo(f.ip, f.prefix) : null;
      rows.push({
        key: `${d.id}.${i}`,
        dev: d.id,
        iface: i,
        label: d.label,
        type: d.type,
        cells: {
          iface: f.name,
          mode: f.ip !== null ? modeText(f.source) : '',
          ip: info ? info.ip : '',
          mask: info ? info.mask : '',
          prefix: info ? `/${info.prefix}` : '',
          network: info ? info.network : '',
          broadcast: info && info.prefix < 31 ? info.broadcast : '',
          first: info && info.prefix < 31 ? info.first : '',
          last: info && info.prefix < 31 ? info.last : '',
          gateway: host && e.gateway !== null ? ipToString(e.gateway) : '',
          dns: host && e.dns !== null ? ipToString(e.dns) : '',
          mac: port >= 0 ? netMac(d.id, port) : '',
          port: port >= 0 ? peerOf(net, d.id, port) : '',
          vlan: port >= 0 ? vlanOf(net, d.id, port, f.vlan) : '',
          ip6: f.ip6 !== null && net.advanced ? `${ip6ToString(f.ip6)}/${f.prefix6}` : '',
        },
      });
    });
  }
  return rows;
}

/** Spalten, die im Netz überhaupt Werte haben (für die Ansicht ohne Aufgabe) */
export function netDocUsedCols(rows: NetDocRow[], advanced: boolean): NetDocCol[] {
  return NET_DOC_COLS.filter((c) => (advanced || !NET_DOC_ADVANCED_COLS.includes(c)) && rows.some((r) => r.cells[c]));
}

const squash = (s: string) =>
  s
    .toLowerCase()
    .replace(/\bport\s*/g, 'p')
    .replace(/[\s:/_,.-]+/g, '');

/** Eingabe einer Zelle mit dem Sollwert vergleichen */
export function checkNetDocCell(col: NetDocCol, expected: string, text: string): { empty: boolean; ok: boolean; error: string | null } {
  const raw = String(text ?? '').trim();
  if (!raw) return { empty: true, ok: false, error: null };
  switch (col) {
    case 'ip':
    case 'gateway':
    case 'dns':
    case 'network':
    case 'broadcast':
    case 'first':
    case 'last': {
      // "192.168.1.10/24" bei der IP-Adresse ist auch in Ordnung
      const v = parseIp(raw.replace(/\s*\/\s*\d{1,2}$/, ''));
      return v === null ? { empty: false, ok: false, error: 'IPv4-Adresse wie 192.168.1.10' } : { empty: false, ok: ipToString(v) === expected, error: null };
    }
    case 'mask':
    case 'prefix': {
      const p = parseMask(raw);
      return p === null ? { empty: false, ok: false, error: 'z. B. 255.255.255.0 oder /24' } : { empty: false, ok: p === parseMask(expected), error: null };
    }
    case 'mac': {
      const n = raw.toUpperCase().replace(/[^0-9A-F]/g, '');
      return n.length !== 12 ? { empty: false, ok: false, error: 'z. B. 02-4C-1A-2B-3C-4D' } : { empty: false, ok: n === expected.replace(/-/g, ''), error: null };
    }
    case 'mode': {
      const t = raw.toLowerCase();
      const v = /^(statisch|static|manuell|manual|fest)$/.test(t) ? 'statisch' : /^dhcp/.test(t) ? 'DHCP' : /^apipa|^auto/.test(t) ? 'APIPA' : null;
      return v === null ? { empty: false, ok: false, error: 'statisch oder DHCP' } : { empty: false, ok: v === expected, error: null };
    }
    case 'vlan': {
      const t = raw.toLowerCase();
      const v = /^(t|trunk)$/.test(t) ? 'trunk' : /^(vlan\s*)?\d{1,4}$/.test(t) ? String(Number(t.replace(/\D/g, ''))) : null;
      return v === null ? { empty: false, ok: false, error: 'VLAN-Nummer oder Trunk' } : { empty: false, ok: v === expected.toLowerCase(), error: null };
    }
    case 'ip6': {
      const [a, p] = raw.split('/');
      const [ea, ep] = expected.split('/');
      const v = parseIp6(a.trim());
      if (v === null) return { empty: false, ok: false, error: 'IPv6-Adresse' };
      return { empty: false, ok: v === parseIp6(ea) && (!p || Number(p) === Number(ep)), error: null };
    }
    default:
      return { empty: false, ok: squash(raw) === squash(expected), error: null };
  }
}

/** Platzhalter für Eingabefelder */
export const NET_DOC_PLACEHOLDER: Record<NetDocCol, string> = {
  iface: 'eth0',
  mode: 'statisch/DHCP',
  ip: '192.168.1.10',
  mask: '255.255.255.0',
  prefix: '/24',
  network: '192.168.1.0',
  broadcast: '192.168.1.255',
  first: '192.168.1.1',
  last: '192.168.1.254',
  gateway: '192.168.1.1',
  dns: '192.168.1.1',
  mac: '02-4C-…',
  port: 'SW1 P3',
  vlan: '10',
  ip6: '2001:db8::10/64',
};
