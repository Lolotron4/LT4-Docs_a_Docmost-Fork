// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Kabelsalat": Kabelstücke drehen, bis alle Geräte mit dem Router verbunden sind. Anschlüsse eines
// Feldes als Bits: 1 oben, 2 rechts, 4 unten, 8 links.
const DIRS = [[0, -1, 1, 4], [1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2]] as const;

export const cableTurn = (mask: number, back = false): number => (back ? (mask >> 1) | ((mask & 1) << 3) : ((mask << 1) | (mask >> 3)) & 15);
export const cableEnds = (mask: number): number => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + (mask >> 3);

/** Felder, die mit dem Router verbunden sind (beide Seiten müssen passen). */
export function cableLit(field: number[], w: number, router: number): boolean[] {
  const h = field.length / w;
  const lit = field.map(() => false);
  const todo = [router];
  lit[router] = true;
  while (todo.length) {
    const i = todo.pop()!;
    const x = i % w;
    const y = Math.floor(i / w);
    for (const [dx, dy, out, back] of DIRS) {
      const j = (y + dy) * w + x + dx;
      if (!(field[i] & out) || x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h || lit[j] || !(field[j] & back)) continue;
      lit[j] = true;
      todo.push(j);
    }
  }
  return lit;
}

/** Fehlende Geräte (Felder mit nur einem Anschluss); 0 = geschafft */
export function cablesMissing(field: number[], w: number, router: number): number {
  const lit = cableLit(field, w, router);
  return field.filter((m, i) => !lit[i] && cableEnds(m) === 1).length;
}

/** Verlegt ein Netz ohne Kreise über alle Felder und verdreht es. rnd(n) liefert 0 … n-1. */
export function newCables(w: number, h: number, rnd: (n: number) => number): { router: number; solved: number[]; field: number[] } {
  const router = Math.floor(h / 2) * w + Math.floor(w / 2);
  for (;;) {
    const solved: number[] = Array(w * h).fill(0);
    const open = [router];
    let left = w * h - 1;
    while (open.length && left) {
      // Meist am zuletzt gelegten Stück weiter, das gibt längere Kabel
      const at = rnd(3) ? open.length - 1 : rnd(open.length);
      const i = open[at];
      const x = i % w;
      const y = Math.floor(i / w);
      const ways = DIRS.filter(([dx, dy]) => x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && !solved[(y + dy) * w + x + dx]);
      if (!ways.length || cableEnds(solved[i]) >= 3) {
        open.splice(at, 1);
        continue;
      }
      const [dx, dy, out, back] = ways[rnd(ways.length)];
      const j = (y + dy) * w + x + dx;
      solved[i] |= out;
      solved[j] |= back;
      open.push(j);
      left--;
    }
    // Durch die Grenze von drei Anschlüssen kann selten ein Feld übrig bleiben
    if (left) continue;
    const field = solved.map((m) => {
      let v = m;
      for (let k = rnd(4); k > 0; k--) v = cableTurn(v);
      return v;
    });
    if (!cablesMissing(field, w, router)) continue;
    return { router, solved, field };
  }
}
