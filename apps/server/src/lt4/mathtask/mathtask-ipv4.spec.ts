// LT4-Fork: Tests für IPv4-Rechnen / Netzdokumentation in den Rechenaufgaben.
import {
  checkIpv4Field,
  checkMathAnswer,
  defaultIpv4Question,
  formatItemSolution,
  ipToBinary,
  ipv4Compute,
  ipv4FieldText,
  ipv4QuestionError,
  mathSteps,
  mathTaskConfig,
  mathTaskItems,
  mathTaskPreset,
  mathTaskToPlainText,
  mathTaskTotal,
  normalizeMathQuestions,
  parseFixedTasks,
  parseIpv4Binary,
  parseIpv4Source,
  scoreMathTask,
} from '@docmost/editor-ext';

const info = (source: string, split: 'none' | 'subnets' | 'hosts' = 'none', splitValues: number[] = [], index = 1) =>
  ipv4Compute({ source, split, splitValues, index });

describe('IPv4 rechnen', () => {
  it('rechnet Netz, Broadcast, Hosts', () => {
    const i = info('192.168.10.77/26');
    expect(i.error).toBeNull();
    expect(ipv4FieldText(i, 'network')).toBe('192.168.10.64');
    expect(ipv4FieldText(i, 'broadcast')).toBe('192.168.10.127');
    expect(ipv4FieldText(i, 'first')).toBe('192.168.10.65');
    expect(ipv4FieldText(i, 'last')).toBe('192.168.10.126');
    expect(ipv4FieldText(i, 'mask')).toBe('255.255.255.192');
    expect(ipv4FieldText(i, 'wildcard')).toBe('0.0.0.63');
    expect(ipv4FieldText(i, 'hosts')).toBe('62');
    expect(ipv4FieldText(i, 'addresses')).toBe('64');
    expect(ipv4FieldText(i, 'class')).toBe('C');
    expect(ipv4FieldText(i, 'ipBin')).toBe('11000000.10101000.00001010.01001101');
  });

  it('liest Maske statt Präfix und erkennt ungültige Masken', () => {
    expect(parseIpv4Source('10.1.2.3 255.255.0.0').prefix).toBe(16);
    expect(parseIpv4Source('10.1.2.3/255.255.240.0').prefix).toBe(20);
    expect(parseIpv4Source('10.1.2.3 255.0.255.0').error).toBeTruthy();
    expect(parseIpv4Source('10.1.2.300/24').error).toBeTruthy();
    expect(parseIpv4Source('10.1.2.3').prefix).toBeNull();
  });

  it('/31 und /32', () => {
    expect(info('10.0.0.1/31').hosts).toBe(2);
    expect(info('10.0.0.1/32').hosts).toBe(1);
    expect(info('0.0.0.0/0').hosts).toBe(2 ** 32 - 2);
  });

  it('prüft Eingaben tolerant', () => {
    const i = info('172.16.5.200/20');
    expect(checkIpv4Field(i, 'network', '172.16.0.0').ok).toBe(true);
    expect(checkIpv4Field(i, 'network', ' 172 . 16 . 0 . 0 ').ok).toBe(true);
    expect(checkIpv4Field(i, 'network', '172.16.5.0').ok).toBe(false);
    expect(checkIpv4Field(i, 'network', '172.16.0').error).toBeTruthy();
    expect(checkIpv4Field(i, 'prefix', '/20').ok).toBe(true);
    expect(checkIpv4Field(i, 'prefix', '20').ok).toBe(true);
    expect(checkIpv4Field(i, 'prefix', '255.255.240.0').error).toBeTruthy();
    expect(checkIpv4Field(i, 'mask', '255.255.240.0').ok).toBe(true);
    expect(checkIpv4Field(i, 'mask', '11111111.11111111.11110000.00000000').ok).toBe(true);
    expect(checkIpv4Field(i, 'hosts', '4094').ok).toBe(true);
    expect(checkIpv4Field(i, 'hosts', '4.094').ok).toBe(true);
    expect(checkIpv4Field(i, 'hosts', '2^12 - 2').ok).toBe(true);
    expect(checkIpv4Field(i, 'hosts', '4096').ok).toBe(false);
    expect(checkIpv4Field(i, 'class', 'Klasse B').ok).toBe(true);
    expect(checkIpv4Field(i, 'class', 'b').ok).toBe(true);
    expect(checkIpv4Field(i, 'broadcast', '172.16.15.255').ok).toBe(true);
    expect(checkIpv4Field(i, 'maskBin', '11111111 11111111 11110000 00000000').ok).toBe(true);
    expect(parseIpv4Binary('11000000.10101000.1.0')).toBe(0xc0a80100);
  });

  it('teilt in gleich große Subnetze', () => {
    const i = info('10.20.0.0/16', 'subnets', [5], 3);
    expect(i.prefix).toBe(19);
    expect(ipv4FieldText(i, 'network')).toBe('10.20.64.0');
    expect(ipv4FieldText(i, 'broadcast')).toBe('10.20.95.255');
    expect(ipv4FieldText(i, 'subnets')).toBe('8');
    expect(ipv4FieldText(i, 'need')).toBe('Subnetz 3 von 5');
    expect(info('10.20.0.0/16', 'subnets', [4], 5).error).toBeTruthy();
    expect(info('10.20.0.0/29', 'subnets', [4], 1).error).toBeTruthy();
  });

  it('teilt nach Hostbedarf und mit VLSM', () => {
    const i = info('192.168.1.0/24', 'hosts', [50], 2);
    expect(i.prefix).toBe(26);
    expect(ipv4FieldText(i, 'network')).toBe('192.168.1.64');
    const order = [12, 50, 5, 25];
    const nets = order.map((_, k) => info('192.168.1.0/24', 'hosts', order, k + 1));
    expect(nets.map((n) => `${ipv4FieldText(n, 'network')}${ipv4FieldText(n, 'prefix')}`)).toEqual([
      '192.168.1.96/28',
      '192.168.1.0/26',
      '192.168.1.112/29',
      '192.168.1.64/27',
    ]);
    expect(info('192.168.1.0/24', 'hosts', [200, 100], 1).error).toBeTruthy();
  });

  it('Aufgaben im Block: eine Antwort pro gefragter Spalte, Zufall, Bewertung', () => {
    const attrs = { mathTaskId: 'ip1', ...mathTaskPreset('ipv4') } as any;
    const cfg = mathTaskConfig(attrs);
    const items = mathTaskItems(cfg, 'u:anna');
    expect(items.length).toBe(3 * 6);
    expect(mathTaskTotal(attrs)).toBe(18);
    expect(items[0].key).toMatch(/\.network#0$/);
    // Lösungen einsetzen -> alles richtig
    const values: Record<string, string> = {};
    for (const it of items) values[it.key] = formatItemSolution(it);
    const enc = Object.entries(values).map(([k, v]) => `${k}=${v}`);
    expect(scoreMathTask(attrs, enc, 'u:anna').correct).toBe(18);
    // Andere Person: andere Zahlen, also nicht alles richtig
    expect(scoreMathTask(attrs, enc, 'u:ben').correct).toBeLessThan(18);
    for (const it of items) expect(checkMathAnswer(it, formatItemSolution(it)).ok).toBe(true);
  });

  it('Vorlagen ohne Fehler, Rechenweg vorhanden', () => {
    for (const p of ['ipv4', 'ipv4Subnets', 'ipv4Doc'] as const) {
      for (let s = 0; s < 20; s++) {
        const cfg = mathTaskConfig({ mathTaskId: `x${s}`, ...mathTaskPreset(p) } as any);
        for (const it of mathTaskItems(cfg, `u:${s}`)) {
          expect(it.ipv4?.info.error).toBeNull();
          expect(ipv4QuestionError(it.question, it.values)).toBeNull();
          expect(mathSteps(it).length).toBeGreaterThan(0);
        }
      }
    }
    expect(mathTaskToPlainText({ mathTaskId: 'x', ...mathTaskPreset('ipv4') } as any)).toContain('Netzadresse');
  });

  it('Mehrere Aufgaben einfügen erkennt IPv4-Zeilen', () => {
    const { questions, errors } = parseFixedTasks('192.168.1.10/24\nVerwaltung | 10.0.0.0/26\nPC 2: 172.16.1.1 255.255.0.0\n12 · 7');
    expect(errors).toEqual([]);
    expect(questions.map((q) => q.kind)).toEqual(['ipv4', 'ipv4', 'ipv4', 'calc']);
    expect(questions[1].text).toBe('Verwaltung');
    expect(questions[2].answer).toBe('172.16.1.1 255.255.0.0');
  });

  it('normalisiert Spalten: gefragt gewinnt, base/need nicht fragbar', () => {
    const [q] = normalizeMathQuestions([
      { ...defaultIpv4Question('1.2.3.4/8'), ipGiven: ['ip', 'network', 'base'], ipAsk: ['network', 'base', 'quatsch'] },
    ]);
    expect(q.ipAsk).toEqual(['network']);
    expect(q.ipGiven).toEqual(['base', 'ip']);
  });

  it('Binärdarstellung mit Grenze', () => {
    expect(ipToBinary(0xffffffc0, 26)).toBe('11111111.11111111.11111111.11|000000');
  });
});
