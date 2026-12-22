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
}

export interface TextRunOut {
  text: string;
  bold: boolean;
  italic: boolean;
  fontSize: number;
}

export interface ParagraphOut {
  runs: TextRunOut[];
  heading: 0 | 1 | 2 | 3;
  align: "left" | "center" | "right";
  bullet: boolean;
  /** Einzug gegenüber dem linken Textrand in pt */
  indent: number;
  fontSize: number;
}

interface Line {
  y: number;
  left: number;
  right: number;
  fontSize: number;
  runs: TextRunOut[];
}

const BOLD_RE = /bold|black|heavy|semibold|demi|\bbd\b|-bd/i;
const ITALIC_RE = /italic|oblique|\bit\b|-it\b/i;
const BULLET_RE = /^\s*([•▪▫◦●○■□►▸‣⁃∙·–-])\s+/;

function pushRun(runs: TextRunOut[], run: TextRunOut) {
  const last = runs[runs.length - 1];
  if (last && last.bold === run.bold && last.italic === run.italic && Math.abs(last.fontSize - run.fontSize) < 0.6) {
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
      pushRun(runs, { text, bold, italic, fontSize: it.fontSize });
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
    });
  }
  return lines;
}

export function buildParagraphs(items: PdfTextItem[], pageWidth: number): ParagraphOut[] {
  const lines = buildLines(items);
  if (!lines.length) return [];
  const body = bodySize(lines);
  const textLeft = Math.min(...lines.map((l) => l.left));
  const textRight = Math.max(...lines.map((l) => l.right));
  const textWidth = Math.max(1, textRight - textLeft);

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
      const prevShort = prev.right < textLeft + textWidth * 0.75 && /[.:!?)"“”]$/.test(lineText(prev).trim());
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

  return paragraphs.map(({ lines: pl }) => {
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

    return { runs, heading, align, bullet, indent: indent > body ? indent : 0, fontSize };
  });
}
