// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Baut aus der offenen Seite ein eigenes Druckdokument in einem iframe:
// unabhängig vom Farbschema der Oberfläche, mit Papierformat, Kopf-/Fußzeile
// und Seitenvorschau. Vorschau = CSS-Spalten (eine Spalte pro Blatt), Druck =
// normaler Seitenfluss mit @page.
import { printPageSize, type PrintConfig, type PrintLine } from "@docmost/editor-ext";

const PX_PER_MM = 96 / 25.4;
const IMAGE_TIMEOUT = 6000;

export interface PrintContext {
  title: string;
  space: string;
  author: string;
  user: string;
  /** Stand der Seite, fertig formatiert */
  updated: string;
  /** Heutiges Datum, fertig formatiert */
  date: string;
  labels: { name: string; class: string; date: string };
}

const COLORS = {
  light: { bg: "#ffffff", text: "#1a1b1e", muted: "#6b7280" },
  dark: { bg: "#1a1b1e", text: "#f1f3f5", muted: "#a6a7ab" },
} as const;

const PLACEHOLDER = /\{(title|space|author|user|date|updated|page|pages)\}/g;

/** Text einer Kopf-/Fußzeile als CSS-Wert für `content` (Seitenzahlen als Zähler). */
export function toCssContent(text: string, ctx: PrintContext): string {
  const quote = (s: string) =>
    `"${s.replace(/[\\"]/g, "\\$&").replace(/[\n\r\f]+/g, " ")}"`;
  const parts: string[] = [];
  let last = 0;
  for (const m of text.matchAll(PLACEHOLDER)) {
    if (m.index > last) parts.push(quote(text.slice(last, m.index)));
    const key = m[1];
    if (key === "page" || key === "pages") parts.push(`counter(${key})`);
    else parts.push(quote(ctx[key as "title"]));
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(quote(text.slice(last)));
  return parts.length ? parts.join(" ") : "none";
}

/** Text einer Kopf-/Fußzeile für die Vorschau. */
export function fillPlaceholders(
  text: string,
  ctx: PrintContext,
  page: number,
  pages: number,
): string {
  return text.replace(PLACEHOLDER, (_, key: string) =>
    key === "page" ? String(page) : key === "pages" ? String(pages) : ctx[key as "title"],
  );
}

/** CSS für eine Druckvorlage (Vorschau unter "screen", Ausgabe unter "print"). */
export function buildPrintCss(cfg: PrintConfig, ctx: PrintContext): string {
  const { width, height } = printPageSize(cfg);
  const m = cfg.margins;
  const c = COLORS[cfg.scheme];
  const box = (pos: string, text: string) =>
    text.trim() ? `@${pos} { content: ${toCssContent(text, ctx)}; ${boxStyle} }` : "";
  const boxStyle = `font: 9pt system-ui, sans-serif; color: ${c.muted};`;
  const breakBefore = (value: string) => `
    .ProseMirror .page-break { break-before: ${value} !important; }
    ${cfg.headingBreak ? `.ProseMirror > h1:not(:first-child) { break-before: ${value}; margin-top: 0; }` : ""}`;

  return `
@page {
  size: ${width}mm ${height}mm;
  margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm;
  background: ${c.bg};
  ${box("top-left", cfg.header.left)}
  ${box("top-center", cfg.header.center)}
  ${box("top-right", cfg.header.right)}
  ${box("bottom-left", cfg.footer.left)}
  ${box("bottom-center", cfg.footer.center)}
  ${box("bottom-right", cfg.footer.right)}
}
* { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
html { --mantine-color-body: ${c.bg}; color-scheme: ${cfg.scheme}; }
html, body { margin: 0; padding: 0; min-height: 0; background: ${c.bg} !important; color: ${c.text}; }
#lt4-zoom { zoom: ${cfg.scale / 100}; }
#lt4-zoom > .ProseMirror {
  padding: 0; margin: 0; min-height: 0; background: transparent; color: ${c.text};
}
.lt4-title { font-size: 2.1rem; line-height: 1.2; font-weight: 700; margin: 0 0 0.6rem; overflow-wrap: anywhere; }
.lt4-info { font-size: 0.8rem; color: ${c.muted}; margin: 0 0 1rem; }
.lt4-name { display: flex; gap: 1.2rem; margin: 0 0 1.4rem; font-size: 0.95rem; }
.lt4-name > span { display: flex; gap: 0.4rem; flex: 1; align-items: flex-end; }
.lt4-name > span:first-child { flex: 2; }
.lt4-name i { flex: 1; border-bottom: 1px solid ${c.text}; height: 1.5em; }

/* Bedienelemente der Blöcke haben auf Papier nichts zu suchen */
.ProseMirror .mantine-Button-root, .ProseMirror .mantine-ActionIcon-root,
.ProseMirror .mantine-FileButton-root, .ProseMirror [role="toolbar"],
.ProseMirror [data-type="detailsButton"], .ProseMirror .ProseMirror-widget.drag-handle {
  display: none !important;
}
.ProseMirror .page-break { visibility: hidden; border: 0; margin: 0; height: 0; }
.ProseMirror .page-break::after { content: none; }
${
  cfg.openDetails
    ? `.ProseMirror [data-type="details"] > [data-type="detailsContainer"] > [data-type="detailsContent"] { display: block !important; }`
    : ""
}
.ProseMirror pre, .ProseMirror pre code { white-space: pre-wrap; overflow-wrap: anywhere; }
.ProseMirror .tableWrapper { overflow: visible !important; }
.ProseMirror :is(h1, h2, h3, h4, h5, h6) { break-after: avoid; break-inside: avoid; }
.ProseMirror :is(tr, img, svg, canvas, .katex-display) { break-inside: avoid; }
/* Aufgabenblöcke möglichst nicht über zwei Blätter verteilen */
.ProseMirror > .react-renderer { break-inside: avoid; }
.ProseMirror p { orphans: 2; widows: 2; }
.lt4-embed { border: 1px solid ${c.muted}; border-radius: 6px; padding: 0.6rem 0.8rem; overflow-wrap: anywhere; font-size: 0.85rem; }

@media screen {
  html, body { width: ${width}mm; height: ${height}mm; overflow: hidden; }
  body { position: relative; }
  .lt4-line {
    position: absolute; left: ${m.left}mm; right: ${m.right}mm;
    display: grid; grid-template-columns: 1fr auto 1fr; gap: 1em; align-items: center;
    font: 9pt system-ui, sans-serif; color: ${c.muted}; z-index: 1; white-space: nowrap;
  }
  .lt4-line > * { overflow: hidden; text-overflow: ellipsis; }
  .lt4-line > :last-child { text-align: right; }
  #lt4-head { top: 0; height: ${m.top}mm; }
  #lt4-foot { bottom: 0; height: ${m.bottom}mm; }
  #lt4-clip { position: absolute; top: ${m.top}mm; left: 0; right: 0; height: ${height - m.top - m.bottom}mm; overflow: hidden; }
  #lt4-flow {
    position: absolute; top: 0; left: ${m.left}mm;
    width: ${width - m.left - m.right}mm; height: 100%;
    column-width: ${width - m.left - m.right}mm; column-gap: ${m.left + m.right}mm; column-fill: auto;
  }
  #lt4-flow.lt4-measure { columns: auto; height: auto; }
  ${breakBefore("column")}
}
@media print {
  .lt4-line { display: none; }
  #lt4-flow { transform: none !important; }
  ${breakBefore("page")}
}`;
}

/** "@media print"-Regeln der App auch in der Vorschau gelten lassen. */
function applyPrintRules(rules: CSSRuleList) {
  for (const rule of Array.from(rules)) {
    if ("media" in rule && "cssRules" in rule) {
      const media = (rule as CSSMediaRule).media;
      if (media.mediaText === "print") media.mediaText = "all";
    }
    const nested = (rule as CSSMediaRule).cssRules;
    if (nested?.length) applyPrintRules(nested);
  }
}

const timeout = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const settled = (el: HTMLElement) =>
  new Promise<void>((resolve) => {
    el.addEventListener("load", () => resolve(), { once: true });
    el.addEventListener("error", () => resolve(), { once: true });
  });

/** Kopie des Editors ohne Bedienung, mit Zeichenflächen und Eingaben. */
function cloneContent(source: HTMLElement, doc: Document): HTMLElement {
  const clone = doc.importNode(source, true);
  clone.setAttribute("contenteditable", "false");
  clone.removeAttribute("id");

  const pairs = <T extends HTMLElement>(selector: string) => {
    const copies = clone.querySelectorAll<T>(selector);
    return Array.from(source.querySelectorAll<T>(selector), (el, i) => [el, copies[i]] as const);
  };
  // cloneNode übernimmt weder Canvas-Inhalt noch eingegebene Werte
  for (const [from, to] of pairs<HTMLCanvasElement>("canvas")) {
    if (from.width && from.height) to.getContext("2d")?.drawImage(from, 0, 0);
  }
  for (const [from, to] of pairs<HTMLInputElement>("input")) {
    if (from.type === "file") continue;
    to.value = from.value;
    to.checked = from.checked;
  }
  for (const [from, to] of pairs<HTMLTextAreaElement>("textarea")) to.value = from.value;
  for (const [from, to] of pairs<HTMLSelectElement>("select")) to.selectedIndex = from.selectedIndex;
  for (const [from, to] of pairs<HTMLVideoElement>("video")) {
    if (from.readyState < 2 || !from.videoWidth) continue;
    const still = doc.createElement("canvas");
    still.width = from.videoWidth;
    still.height = from.videoHeight;
    still.getContext("2d")?.drawImage(from, 0, 0);
    still.style.maxWidth = "100%";
    to.replaceWith(still);
  }
  // Eingebettetes lässt sich nicht drucken: Adresse statt leerer Fläche
  clone.querySelectorAll("iframe").forEach((frame) => {
    const box = doc.createElement("div");
    box.className = "lt4-embed";
    box.textContent = frame.src;
    frame.replaceWith(box);
  });

  clone
    .querySelectorAll(
      "script, .drag-handle, .ProseMirror-gapcursor, .collaboration-cursor__caret, .collaboration-carets__caret",
    )
    .forEach((el) => el.remove());
  clone.querySelectorAll(".comment-mark").forEach((el) => el.classList.remove("comment-mark"));
  clone
    .querySelectorAll(".ProseMirror-selectednode")
    .forEach((el) => el.classList.remove("ProseMirror-selectednode"));
  clone.querySelectorAll('[hidden="until-found"]').forEach((el) => el.removeAttribute("hidden"));
  clone.querySelectorAll("img").forEach((img) => (img.loading = "eager"));
  return clone;
}

export class PrintDocument {
  private pageWidth = 0;
  private config: PrintConfig | null = null;
  private pages = 1;

  private constructor(
    private readonly frame: HTMLIFrameElement,
    private readonly doc: Document,
    private readonly ctx: PrintContext,
    private readonly style: HTMLStyleElement,
  ) {}

  /** Füllt das (leere) iframe mit einer Kopie des Editors. */
  static async create(
    frame: HTMLIFrameElement,
    source: HTMLElement,
    ctx: PrintContext,
  ): Promise<PrintDocument> {
    const doc = frame.contentDocument!;
    const root = document.documentElement;
    doc.open();
    doc.write("<!doctype html><html><head></head><body></body></html>");
    doc.close();
    doc.documentElement.lang = root.lang;
    doc.documentElement.dir = root.dir;
    doc.title = ctx.title;

    const base = doc.createElement("base");
    base.href = document.baseURI;
    doc.head.append(base);
    const loading: Promise<void>[] = [];
    document
      .querySelectorAll<HTMLElement>('style, link[rel="stylesheet"]')
      .forEach((el) => {
        const copy = doc.importNode(el, true);
        if (copy.tagName === "LINK") loading.push(settled(copy));
        doc.head.append(copy);
      });
    await Promise.race([Promise.all(loading), timeout(IMAGE_TIMEOUT)]);
    for (const sheet of Array.from(doc.styleSheets)) {
      try {
        applyPrintRules(sheet.cssRules);
      } catch {
        // fremdes Stylesheet: nicht lesbar, bleibt wie es ist
      }
    }

    const style = doc.createElement("style");
    doc.head.append(style);

    const el = (tag: string, props: { id?: string; className?: string }, ...children: (Node | string)[]) => {
      const node = Object.assign(doc.createElement(tag), props);
      node.append(...children);
      return node;
    };
    const blank = (label: string) => el("span", {}, `${label}:`, el("i", {}));
    const flow = el(
      "div",
      { id: "lt4-flow" },
      el(
        "div",
        { id: "lt4-zoom" },
        el(
          "div",
          { className: "lt4-name" },
          blank(ctx.labels.name),
          blank(ctx.labels.class),
          blank(ctx.labels.date),
        ),
        el("h1", { className: "lt4-title" }, ctx.title),
        el("p", { className: "lt4-info" }, [ctx.author, ctx.updated].filter(Boolean).join(" · ")),
        cloneContent(source, doc),
      ),
      el("span", { id: "lt4-end" }),
    );
    doc.body.replaceChildren(
      el("div", { id: "lt4-head", className: "lt4-line" }),
      el("div", { id: "lt4-clip" }, flow),
      el("div", { id: "lt4-foot", className: "lt4-line" }),
    );

    const images = Array.from(doc.images)
      .filter((img) => !img.complete)
      .map(settled);
    await Promise.race([
      Promise.all([...images, doc.fonts?.ready]),
      timeout(IMAGE_TIMEOUT),
    ]);
    return new PrintDocument(frame, doc, ctx, style);
  }

  /** Wendet eine Vorlage an und gibt Blattgröße (px) und Seitenzahl zurück. */
  apply(cfg: PrintConfig): { width: number; height: number; pages: number } {
    const size = printPageSize(cfg);
    const width = size.width * PX_PER_MM;
    const height = size.height * PX_PER_MM;
    this.config = cfg;
    this.pageWidth = width;
    this.frame.style.width = `${width}px`;
    this.frame.style.height = `${height}px`;
    this.doc.documentElement.dataset.mantineColorScheme = cfg.scheme;
    this.style.textContent = buildPrintCss(cfg, this.ctx);

    const show = (selector: string, visible: boolean) => {
      this.doc.querySelector<HTMLElement>(selector)!.style.display = visible ? "" : "none";
    };
    show(".lt4-title", cfg.showTitle && !!this.ctx.title);
    show(".lt4-info", cfg.showInfo);
    show(".lt4-name", cfg.nameLine);

    this.fitTables();
    const flow = this.doc.getElementById("lt4-flow")!;
    flow.style.transform = "none";
    const offset =
      this.doc.getElementById("lt4-end")!.getBoundingClientRect().left -
      flow.getBoundingClientRect().left;
    this.pages = Math.max(1, Math.floor(offset / width + 0.01) + 1);
    return { width, height, pages: this.pages };
  }

  /** Zu breite Tabellen verkleinern, statt sie am Blattrand abzuschneiden. */
  private fitTables() {
    const flow = this.doc.getElementById("lt4-flow")!;
    const tables = Array.from(
      flow.querySelectorAll<HTMLTableElement>(".tableWrapper > table, .tableWrapper > div > table"),
    );
    tables.forEach((table) => table.style.removeProperty("zoom"));
    // ohne Spalten messen: über mehrere Blätter verteilte Tabellen wirken sonst breiter
    flow.classList.add("lt4-measure");
    const factors = tables.map((table) => {
      const space = table.closest(".tableWrapper")!.getBoundingClientRect().width;
      const needed = table.getBoundingClientRect().width;
      return needed > space + 1 && space > 0 ? space / needed : 1;
    });
    flow.classList.remove("lt4-measure");
    tables.forEach((table, i) => {
      if (factors[i] < 1) table.style.setProperty("zoom", String(factors[i]));
    });
  }

  /** Blatt in der Vorschau zeigen (ab 1). */
  showPage(page: number) {
    if (!this.config) return;
    this.doc.getElementById("lt4-flow")!.style.transform =
      `translateX(${-(page - 1) * this.pageWidth}px)`;
    const fill = (id: string, line: PrintLine) =>
      this.doc.getElementById(id)!.replaceChildren(
        ...[line.left, line.center, line.right].map((text) => {
          const span = this.doc.createElement("span");
          span.textContent = fillPlaceholders(text, this.ctx, page, this.pages);
          return span;
        }),
      );
    fill("lt4-head", this.config.header);
    fill("lt4-foot", this.config.footer);
  }

  print() {
    const win = this.frame.contentWindow!;
    win.focus();
    win.print();
  }
}
