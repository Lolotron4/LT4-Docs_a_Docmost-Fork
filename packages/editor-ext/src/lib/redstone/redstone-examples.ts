// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Beispielschaltungen, als Ebenen-Zeichnung (oben = Norden, erste Ebene = Boden). */
import { normalizeRsBlock, type RsBlock, type RsMap, type RsSize, rsKey } from './redstone-model';

export interface RsExample {
  id: string;
  title: string;
  prompt: string;
  size: RsSize;
  blocks: RsMap;
}

const LEGEND: Record<string, RsBlock> = {
  '#': { t: 'solid', c: 0 },
  W: { t: 'solid', c: 1 },
  g: { t: 'glass' },
  '+': { t: 'dust' },
  L: { t: 'lever', d: 0 },
  B: { t: 'button', d: 0 },
  O: { t: 'lamp' },
  Q: { t: 'bulb' },
  t: { t: 'torch', d: 0 },
  '^': { t: 'repeater', d: 2 },
  v: { t: 'repeater', d: 3 },
  '<': { t: 'repeater', d: 4 },
  '>': { t: 'repeater', d: 5 },
};

function draw(layers: string[][], extra: Record<string, RsBlock> = {}, offset = [1, 0, 1]): RsMap {
  const map: RsMap = new Map();
  layers.forEach((rows, y) =>
    rows.forEach((row, z) =>
      [...row].forEach((ch, x) => {
        const b = normalizeRsBlock(extra[ch] ?? LEGEND[ch]);
        if (b) map.set(rsKey(x + offset[0], y + offset[1], z + offset[2]), b);
      }),
    ),
  );
  return map;
}

const make: Record<string, () => Omit<RsExample, 'id'>> = {
  lamp: () => ({
    title: 'Lampe mit Hebel',
    prompt: 'Lege den Hebel um. Der Staub verliert mit jedem Block eine Stufe Signalstärke.',
    size: { w: 9, h: 4, l: 5 },
    blocks: draw([['', 'L+++++O']]),
  }),
  not: () => ({
    title: 'NICHT-Gatter',
    prompt: 'Die Fackel geht aus, wenn ihr Block Strom bekommt: Die Lampe leuchtet nur, wenn der Hebel aus ist.',
    size: { w: 11, h: 4, l: 5 },
    blocks: draw([['', 'L++#t+++O']], { t: { t: 'torch', d: 4 } }),
  }),
  or: () => ({
    title: 'ODER-Gatter',
    prompt: 'Die Lampe leuchtet, sobald mindestens ein Hebel an ist.',
    size: { w: 9, h: 4, l: 6 },
    blocks: draw([['L++', '  ++++O', 'L++']]),
  }),
  and: () => ({
    title: 'UND-Gatter',
    prompt: 'Die Lampe leuchtet nur, wenn beide Hebel an sind.',
    size: { w: 10, h: 4, l: 7 },
    blocks: draw([['', 'L++#', '   #r++O', 'L++#'], ['', '   t', '   +', '   t']], { r: { t: 'torch', d: 4 } }),
  }),
  latch: () => ({
    title: 'RS-Speicher (Flipflop)',
    prompt: 'Ein Knopf setzt, der andere löscht. Die Schaltung merkt sich, welcher zuletzt gedrückt wurde.',
    size: { w: 9, h: 4, l: 6 },
    blocks: draw([['', ' b#r++O', '  + +', 'O++l#k']], {
      b: { t: 'button', d: 5 },
      k: { t: 'button', d: 4 },
      r: { t: 'torch', d: 4 },
      l: { t: 'torch', d: 5 },
    }),
  }),
  toggle: () => ({
    title: 'Stromstoßschalter',
    prompt: 'Jeder Druck auf den Knopf schaltet um. Der Komparator liest den Zustand der Birne aus.',
    size: { w: 11, h: 4, l: 5 },
    blocks: draw([['', 'B++Qc+++O']], { c: { t: 'comparator', d: 5 } }),
  }),
  clock: () => ({
    title: 'Taktgeber',
    prompt: 'Die Fackel schaltet sich über den Verstärker selbst aus und wieder ein. Ändere die Verzögerung des Verstärkers.',
    size: { w: 9, h: 4, l: 6 },
    blocks: draw([['', 'Os+++O', ' #r+']], { s: { t: 'torch', d: 3 }, r: { t: 'repeater', d: 4, n: 4 } }),
  }),
  level: () => ({
    title: 'Füllstandsanzeige',
    prompt: 'Der Komparator misst, wie voll das Fass ist. Klicke mit der Hand auf das Fass, um den Füllstand zu ändern.',
    size: { w: 17, h: 5, l: 5 },
    blocks: draw([['', '##OgOgOgOgOgOgO'], ['', 'fc+++++++++++++']], {
      f: { t: 'barrel', n: 9 },
      c: { t: 'comparator', d: 5 },
    }),
  }),
  lock: () => ({
    title: 'Gesperrter Verstärker (Speicherzelle)',
    prompt: 'Solange der seitliche Verstärker an ist, merkt sich der andere seinen Zustand.',
    size: { w: 10, h: 4, l: 7 },
    blocks: draw([['', 'L++>++O', '   ^', '   +', '   L']]),
  }),
  piston: () => ({
    title: 'Klebriger Kolben',
    prompt: 'Der klebrige Kolben schiebt den Block weg und zieht ihn wieder zurück.',
    size: { w: 9, h: 4, l: 5 },
    blocks: draw([['', 'L++pW']], { p: { t: 'piston', d: 5, m: 1 } }),
  }),
  pistondoor: () => ({
    title: 'Kolbentür 2×2',
    prompt: 'Der Hebel öffnet und schließt die Tür.',
    size: { w: 12, h: 5, l: 8 },
    blocks: draw(
      [
        ['', '+#rW  Wl#+', '+        +', '+        +', '++++++++++', '    L'],
        ['', ' +rW  Wl+'],
      ],
      { r: { t: 'piston', d: 5, m: 1 }, l: { t: 'piston', d: 4, m: 1 } },
    ),
  }),
  observer: () => ({
    title: 'Beobachter',
    prompt: 'Der Beobachter gibt bei jeder Änderung vor seinem Gesicht einen kurzen Impuls ab.',
    size: { w: 9, h: 4, l: 5 },
    blocks: draw([['', 'L++oQ']], { o: { t: 'observer', d: 4 } }),
  }),
  flyer: () => ({
    title: 'Flugmaschine',
    prompt: 'Lege den Hebel um: Der Beobachter startet die Maschine, sie schiebt und zieht sich dann selbst nach Osten.',
    size: { w: 26, h: 4, l: 6 },
    blocks: draw([['', 'Losk', '  pse']], {
      o: { t: 'observer', d: 4 },
      e: { t: 'observer', d: 5 },
      s: { t: 'slime' },
      k: { t: 'piston', d: 4, m: 1 },
      p: { t: 'piston', d: 5, m: 0 },
    }),
  }),
  door: () => ({
    title: 'Eisentür mit Druckplatten',
    prompt: 'Klicke auf eine Druckplatte.',
    size: { w: 7, h: 5, l: 7 },
    blocks: draw(
      [
        ['', '  p', 'WWdWW', '  p'],
        ['', '', 'WWeWW'],
        ['', '', 'WWWWW'],
      ],
      { p: { t: 'plate' }, d: { t: 'door', d: 3, m: 0 }, e: { t: 'door', d: 3, m: 1 } },
    ),
  }),
};

export const RS_EXAMPLES = Object.keys(make);

export function redstoneExample(id: string): RsExample | null {
  const f = Object.prototype.hasOwnProperty.call(make, id) ? make[id] : null;
  return f ? { id, ...f() } : null;
}
