// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Aus den Textstücken einer PDF-Seite (pdf.js getTextContent) Zeilen und Absätze
// bauen, damit PDF -> Word bearbeitbaren Fließtext ergibt statt einzelner Wörter.

export interface PdfTextItem {
  str: string;
  /** linke Kante in pt */
  x: number;
  /** Grundlinie, von oben gemessen in pt */
  y: number;
  width: number;
  height: number;
  fontSize: number;
  /** interner Schriftname + echter Name (z. B. "Arial-BoldMT") */
  fontName: string;
  hasEOL?: boolean;
  /** Hintergrundfarbe "#rrggbb" (Textmarker/Zellfarbe) */
  highlight?: string;
  underline?: boolean;
  /** Schriftfamilie für Word, z. B. "Arial" */
  font?: string;
}

export interface TextRunOut {
  text: string;
  bold: boolean;
  italic: boolean;
  fontSize: number;
  highlight?: string;
  underline?: boolean;
  /** Schriftfamilie für Word, z. B. "Arial" */
  font?: string;
}

export interface ParagraphOut {
  runs: TextRunOut[];
  heading: 0 | 1 | 2 | 3;
  align: "left" | "center" | "right";
  bullet: boolean;
  /** Einzug gegenüber dem linken Textrand in pt */
  indent: number;
  /** Abstand zum vorigen Absatz wie im PDF (pt, ohne Zeilenhöhe) */
  spaceBefore?: number;
  fontSize: number;
}

interface Cell {
  left: number;
  right: number;
  runs: TextRunOut[];
}

interface Line {
  y: number;
  left: number;
  right: number;
  fontSize: number;
  runs: TextRunOut[];
  /** Textblöcke der Zeile, getrennt durch große Lücken (für Tabellen) */
  cells: Cell[];
}

export type BlockOut =
  | ({ kind: "p" } & ParagraphOut)
  | { kind: "table"; rows: TextRunOut[][][]; header: boolean; columns: number[] };

/** Schriftfamilie aus dem PDF-Schriftnamen ("BCDEEE+Arial,Bold" -> "Arial") */
export function fontFamily(fontName: string): string | undefined {
  let n = (fontName.split(" ")[0] ?? "").replace(/^[A-Z]{6}\+/, "");
  if (!n || /^g_d\d|^f\d|^\d/.test(n)) return undefined;
  n = n.split(/[,-]/)[0].replace(/(PSMT|PS|MT)$/, "");
  const known: Record<string, string> = {
    Helvetica: "Arial",
    Times: "Times New Roman",
    TimesNewRoman: "Times New Roman",
    Courier: "Courier New",
    CourierNew: "Courier New",
    SegoeUI: "Segoe UI",
  };
  if (known[n]) return known[n];
  if (!/^[A-Za-z][A-Za-z0-9]{1,40}$/.test(n)) return undefined;
  // "OpenSans" -> "Open Sans"
  return n.replace(/([a-z])([A-Z])/g, "$1 $2");
}

const BOLD_RE = /bold|black|heavy|semibold|demi|\bbd\b|-bd/i;
const ITALIC_RE = /italic|oblique|\bit\b|-it\b/i;
const BULLET_RE = /^\s*([•▪▫◦●○■□►▸‣⁃∙·–\uF0A7\uF0B7\uF06C\uF0D8\uF0FC\uF076-])\s+/;

const BULLET_ONLY_RE = /^\s*([•▪▫◦●○■□►▸‣⁃∙·–\uF0A7\uF0B7\uF06C\uF0D8\uF0FC\uF076-]|\d{1,2}[.)]|[a-z][.)])\s*$/;

function isBulletOnly(runs: TextRunOut[]): boolean {
  return BULLET_ONLY_RE.test(runs.map((r) => r.text).join(""));
}

function pushRun(runs: TextRunOut[], run: TextRunOut) {
  const last = runs[runs.length - 1];
  if (last && last.bold === run.bold && last.italic === run.italic && last.highlight === run.highlight && last.font === run.font && !!last.underline === !!run.underline && Math.abs(last.fontSize - run.fontSize) < 0.6) {
    last.text += run.text;
  } else {
    runs.push({ ...run });
  }
}

function lineText(line: Line): string {
  return line.runs.map((r) => r.text).join("");
}

/** Häufigste Schriftgröße (nach Zeichenzahl gewichtet) = Fließtext. */
function bodySize(lines: Line[]): number {
  const counts = new Map<number, number>();
  for (const l of lines) {
    for (const r of l.runs) {
      const k = Math.round(r.fontSize * 2) / 2;
      counts.set(k, (counts.get(k) ?? 0) + r.text.trim().length);
    }
  }
  let best = 11;
  let max = -1;
  for (const [k, v] of counts) {
    if (v > max) {
      max = v;
      best = k;
    }
  }
  return best;
}

export function buildLines(items: PdfTextItem[]): Line[] {
  const usable = items.filter((i) => i.str.length > 0 && Number.isFinite(i.x) && Number.isFinite(i.y));
  usable.sort((a, b) => a.y - b.y || a.x - b.x);
  const groups: PdfTextItem[][] = [];
  for (const it of usable) {
    const g = groups[groups.length - 1];
    if (g) {
      const ref = g[0];
      const tol = Math.max(2, Math.min(ref.fontSize, it.fontSize) * 0.45);
      if (Math.abs(it.y - ref.y) <= tol) {
        g.push(it);
        continue;
      }
    }
    groups.push([it]);
  }

  const lines: Line[] = [];
  for (const g of groups) {
    g.sort((a, b) => a.x - b.x);
    const runs: TextRunOut[] = [];
    let prevEnd: number | null = null;
    let prevStr = "";
    let fontSize = 0;
    // Zellen: neue Zelle bei einer Lücke von mehr als ~1,2 Zeichenhöhen
    const cells: Cell[] = [];
    let cellEnd: number | null = null;
    let cellPrevStr = "";
    for (const it of g) {
      if (!it.str.trim()) continue;
      const bold = BOLD_RE.test(it.fontName);
      const italic = ITALIC_RE.test(it.fontName);
      const gap = cellEnd === null ? Infinity : it.x - cellEnd;
      // Aufzählungszeichen allein ist keine eigene Zelle
      const prevIsBullet = cells.length > 0 && isBulletOnly(cells[cells.length - 1].runs);
      if (!cells.length || (!prevIsBullet && gap > Math.max(it.fontSize * 0.8, 5))) {
        cells.push({ left: it.x, right: it.x + it.width, runs: [{ text: it.str.trim(), bold, italic, fontSize: it.fontSize, highlight: it.highlight, underline: it.underline, font: fontFamily(it.fontName) }] });
      } else {
        const c = cells[cells.length - 1];
        const sep = gap > it.fontSize * 0.18 || /\s$/.test(cellPrevStr) || /^\s/.test(it.str) ? " " : "";
        if (sep) pushRun(c.runs, { text: sep, bold, italic, fontSize: it.fontSize, highlight: it.highlight, font: fontFamily(it.fontName) });
        pushRun(c.runs, { text: it.str.trim(), bold, italic, fontSize: it.fontSize, highlight: it.highlight, underline: it.underline, font: fontFamily(it.fontName) });
        c.right = Math.max(c.right, it.x + it.width);
      }
      cellEnd = it.x + it.width;
      cellPrevStr = it.str;
    }
    for (const it of g) {
      if (!it.str.trim() && !it.str.length) continue;
      const bold = BOLD_RE.test(it.fontName);
      const italic = ITALIC_RE.test(it.fontName);
      let text = it.str;
      if (prevEnd !== null) {
        const gap = it.x - prevEnd;
        const needsSpace = gap > it.fontSize * 0.18 && !/\s$/.test(prevStr) && !/^\s/.test(text);
        if (needsSpace) text = " " + text;
      }
      const lead = text.match(/^\s+/)?.[0] ?? "";
      if (lead) pushRun(runs, { text: lead, bold, italic, fontSize: it.fontSize, highlight: it.highlight, font: fontFamily(it.fontName) });
      const rest = text.slice(lead.length);
      if (rest) pushRun(runs, { text: rest, bold, italic, fontSize: it.fontSize, highlight: it.highlight, underline: it.underline, font: fontFamily(it.fontName) });
      prevEnd = it.x + it.width;
      prevStr = it.str;
      if (it.str.trim()) fontSize = Math.max(fontSize, it.fontSize);
    }
    const textAll = runs.map((r) => r.text).join("");
    if (!textAll.trim()) continue;
    // Leerzeichen am Rand entfernen
    runs[0].text = runs[0].text.replace(/^\s+/, "");
    runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/\s+$/, "");
    const firstVisible = g.find((i) => i.str.trim()) ?? g[0];
    const last = g[g.length - 1];
    lines.push({
      y: g[0].y,
      left: firstVisible.x,
      right: last.x + last.width,
      fontSize: fontSize || g[0].fontSize,
      runs: runs.filter((r) => r.text.length > 0),
      cells,
    });
  }
  return lines;
}

interface PageCtx {
  body: number;
  textLeft: number;
  textRight: number;
  textWidth: number;
  pageWidth: number;
}

function pageCtx(lines: Line[], pageWidth: number): PageCtx {
  const textLeft = Math.min(...lines.map((l) => l.left));
  const textRight = Math.max(...lines.map((l) => l.right));
  return { body: bodySize(lines), textLeft, textRight, textWidth: Math.max(1, textRight - textLeft), pageWidth };
}

export function buildParagraphs(items: PdfTextItem[], pageWidth: number): ParagraphOut[] {
  const lines = buildLines(items);
  if (!lines.length) return [];
  return paragraphsFromLines(lines, pageCtx(lines, pageWidth));
}

/**
 * Absätze und Tabellen einer Seite in Lesereihenfolge.
 * Tabelle = mindestens zwei aufeinanderfolgende Zeilen mit mehreren Textblöcken,
 * deren Spalten untereinander liegen (mit oder ohne Rahmenlinien).
 */
export function buildBlocks(items: PdfTextItem[], pageWidth: number): BlockOut[] {
  const lines = buildLines(items);
  if (!lines.length) return [];
  const ctx = pageCtx(lines, pageWidth);
  const out: BlockOut[] = [];
  let pending: Line[] = [];
  // letzte Zeile der vorigen Tabelle (für den Abstand danach)
  let afterTable: Line | null = null;
  const flush = () => {
    if (pending.length) {
      const paras = paragraphsFromLines(pending, ctx);
      if (afterTable && paras.length) {
        paras[0].spaceBefore = Math.max(0, Math.min(60, pending[0].y - afterTable.y - pending[0].fontSize * 1.6));
      }
      out.push(...paras.map((p) => ({ kind: "p" as const, ...p })));
    }
    pending = [];
    afterTable = null;
  };
  let i = 0;
  while (i < lines.length) {
    const table = lines[i].cells.length >= 2 ? detectTable(lines, i) : null;
    if (table) {
      flush();
      out.push(table.block);
      i = table.end;
      afterTable = lines[table.end - 1];
    } else {
      pending.push(lines[i]);
      i++;
    }
  }
  flush();
  return out;
}

function detectTable(lines: Line[], start: number): { block: BlockOut; end: number } | null {
  // zusammenhängende Zeilen sammeln
  let end = start + 1;
  while (end < lines.length) {
    const prev = lines[end - 1];
    const cur = lines[end];
    const lh = Math.max(prev.fontSize, cur.fontSize) * 1.2;
    if (cur.y - prev.y > lh * 2.6) break;
    if (cur.cells.length >= 2) {
      end++;
      continue;
    }
    // einzelner Block: nur als Fortsetzung einer Zelle, wenn danach wieder Tabellenzeilen kommen
    // oder er nicht in der ersten Spalte beginnt
    // (eine Beschriftungszeile in der ersten Spalte zwischen zwei Tabellen trennt sie)
    const next = lines[end + 1];
    const firstLeft = lines[start].cells[0].left;
    const firstRight = Math.max(...lines.slice(start, end).filter((l) => l.cells.length >= 2).map((l) => l.cells[0].right));
    const wrapsFirstCell =
      next && next.cells.length >= 2 && cur.y - prev.y < lh * 1.4 && next.y - cur.y < lh * 1.4 && cur.right <= firstRight + cur.fontSize;
    if (cur.cells[0].left > firstLeft + cur.fontSize * 2 || wrapsFirstCell) {
      end++;
      continue;
    }
    break;
  }
  // einzelne Zeilen am Ende abschneiden
  while (end > start && lines[end - 1].cells.length < 2) end--;
  const multi = lines.slice(start, end).filter((l) => l.cells.length >= 2);
  if (multi.length < 2) return null;

  // Spalten = zusammengefasste Bereiche aller Zellen
  const spans = multi.flatMap((l) => l.cells.map((c) => [c.left, c.right] as [number, number])).sort((a, b) => a[0] - b[0]);
  const cols: [number, number][] = [];
  for (const [a, b] of spans) {
    const last = cols[cols.length - 1];
    if (last && a <= last[1] + 3) last[1] = Math.max(last[1], b);
    else cols.push([a, b]);
  }
  if (cols.length < 2 || cols.length > 12) return null;
  // Mehrheit der Tabellenzeilen muss mehrere Spalten füllen
  const colOf = (c: Cell) => {
    const mid = (c.left + c.right) / 2;
    let best = 0;
    let dist = Infinity;
    cols.forEach(([a, b], k) => {
      const d = mid < a ? a - mid : mid > b ? mid - b : 0;
      if (d < dist) {
        dist = d;
        best = k;
      }
    });
    return best;
  };

  const rows: TextRunOut[][][] = [];
  let prevLine: Line | null = null;
  for (const line of lines.slice(start, end)) {
    const row: TextRunOut[][] = cols.map(() => []);
    for (const c of line.cells) {
      const k = colOf(c);
      if (row[k].length) row[k].push({ ...c.runs[0], text: " " }, ...c.runs.map((r) => ({ ...r })));
      else row[k].push(...c.runs.map((r) => ({ ...r })));
    }
    const lh = line.fontSize * 1.2;
    const continuation =
      prevLine && rows.length && !row[0].length && line.y - prevLine.y < lh * 1.4 && row.filter((r) => r.length).length < cols.length;
    if (continuation) {
      const target = rows[rows.length - 1];
      row.forEach((runs, k) => {
        if (!runs.length) return;
        if (target[k].length) target[k].push({ ...runs[0], text: " " });
        target[k].push(...runs);
      });
    } else {
      rows.push(row);
    }
    prevLine = line;
  }
  if (rows.length < 2) return null;
  const header = rows[0].every((cell) => !cell.length || cell.every((r) => r.bold || !r.text.trim()));
  return {
    // echte Spaltenbreiten: Anfang bis Anfang der nächsten Spalte
    block: {
      kind: "table",
      rows,
      header,
      columns: cols.map(([a, b], k) => (k + 1 < cols.length ? cols[k + 1][0] - a : b - a + 6)),
    },
    end,
  };
}

function paragraphsFromLines(lines: Line[], ctx: PageCtx): ParagraphOut[] {
  const { body, textLeft, textRight, textWidth, pageWidth } = ctx;

  const paragraphs: { lines: Line[] }[] = [];
  let cur: Line[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const prev = cur[cur.length - 1];
    let breakHere = !prev;
    if (prev) {
      const gap = line.y - prev.y;
      const lineHeight = Math.max(prev.fontSize, line.fontSize) * 1.2;
      const sizeChange = Math.abs(line.fontSize - prev.fontSize) / Math.max(prev.fontSize, 1) > 0.15;
      const bigGap = gap > lineHeight * 1.45 || gap < 0;
      const bulletStart = BULLET_RE.test(lineText(line)) || /^\s*\d{1,2}[.)]\s/.test(lineText(line));
      // vorige Zeile endet deutlich vor dem rechten Rand -> Absatzende
      // oder sehr kurz ist (Notizen, Stichpunkte ohne Satzzeichen)
      const prevShort =
        (prev.right < textLeft + textWidth * 0.75 && /[.:!?)"“”]$/.test(lineText(prev).trim())) ||
        prev.right < textLeft + textWidth * 0.55;
      const indentJump = line.left - prev.left > body * 1.5 && !/[-‐]$/.test(lineText(prev));
      breakHere = bigGap || sizeChange || bulletStart || prevShort || indentJump;
    }
    if (breakHere && cur.length) {
      paragraphs.push({ lines: cur });
      cur = [];
    }
    cur.push(line);
  }
  if (cur.length) paragraphs.push({ lines: cur });

  return paragraphs.map(({ lines: pl }, pi) => {
    const prevLast = pi > 0 ? paragraphs[pi - 1].lines[paragraphs[pi - 1].lines.length - 1] : null;
    const spaceBefore = prevLast ? Math.max(0, Math.min(60, pl[0].y - prevLast.y - pl[0].fontSize * 1.25)) : 0;
    const runs: TextRunOut[] = [];
    pl.forEach((l, idx) => {
      l.runs.forEach((r, ri) => {
        let text = r.text;
        if (idx > 0 && ri === 0) {
          const prevRun = runs[runs.length - 1];
          // Silbentrennung am Zeilenende zusammenfügen ("Bei-\nspiel" -> "Beispiel")
          if (prevRun && /[A-Za-zÄÖÜäöüß]-$/.test(prevRun.text) && /^[a-zäöüß]/.test(text)) {
            prevRun.text = prevRun.text.slice(0, -1);
          } else if (prevRun && !/\s$/.test(prevRun.text)) {
            text = " " + text;
          }
        }
        pushRun(runs, { ...r, text });
      });
    });

    let bullet = false;
    if (runs.length && BULLET_RE.test(runs[0].text)) {
      runs[0].text = runs[0].text.replace(BULLET_RE, "");
      bullet = true;
    }
    const fontSize = Math.max(...pl.map((l) => l.fontSize));
    const plain = runs.map((r) => r.text).join("");
    const allBold = runs.every((r) => r.bold || !r.text.trim());
    let heading: 0 | 1 | 2 | 3 = 0;
    if (plain.length < 200) {
      if (fontSize >= body * 1.6) heading = 1;
      else if (fontSize >= body * 1.3) heading = 2;
      else if (fontSize >= body * 1.1 && allBold) heading = 3;
    }

    let align: "left" | "center" | "right" = "left";
    if (pl.length <= 3) {
      const first = pl[0];
      const center = (first.left + first.right) / 2;
      const width = first.right - first.left;
      const pageCenter = pageWidth / 2;
      if (first.left - textLeft > 30 && Math.abs(center - pageCenter) < pageWidth * 0.04 && width < textWidth * 0.8) {
        align = "center";
      } else if (first.left - textLeft > textWidth * 0.45 && Math.abs(first.right - textRight) < 8) {
        align = "right";
      }
    }
    const indent = align === "left" ? Math.max(0, Math.round(pl[0].left - textLeft)) : 0;

    return { runs, heading, align, bullet, indent: indent > body ? indent : 0, fontSize, spaceBefore };
  });
}
