import { describe, expect, it } from "vitest";
import {
  baseName,
  layoutImagePage,
  pageFileName,
  parsePageRange,
  possibleTargets,
  sourceKind,
} from "./convert-types";
import { buildBlocks, buildParagraphs, PdfTextItem } from "./pdf-layout";

describe("Dateien umwandeln – Dateiarten", () => {
  it("erkennt Dateiarten an Endung und MIME-Typ", () => {
    expect(sourceKind("Blatt.PDF")).toBe("pdf");
    expect(sourceKind("x", "application/pdf")).toBe("pdf");
    expect(sourceKind("Brief.docx")).toBe("word");
    expect(sourceKind("foto.jpg")).toBe("image");
    expect(sourceKind("scan", "image/webp")).toBe("image");
    expect(sourceKind("alt.doc")).toBe("office");
    expect(sourceKind("folien.pptx")).toBe("office");
    expect(sourceKind("archiv.zip")).toBe("other");
  });

  it("bietet nur passende Ziele an", () => {
    expect(possibleTargets(["pdf"], false)).toEqual(["pdf-to-word", "pdf-to-images"]);
    expect(possibleTargets(["image", "image"], false)).toEqual(["images-to-pdf"]);
    expect(possibleTargets(["word"], false)).toEqual(["word-to-pdf"]);
    expect(possibleTargets(["office"], false)).toEqual([]);
    expect(possibleTargets(["office", "word"], true)).toEqual(["word-to-pdf"]);
    expect(possibleTargets(["pdf", "image"], true)).toEqual([]);
  });

  it("liest Seitenbereiche", () => {
    expect(parsePageRange("", 3)).toEqual([1, 2, 3]);
    expect(parsePageRange("1-3, 5", 10)).toEqual([1, 2, 3, 5]);
    expect(parsePageRange("8-", 10)).toEqual([8, 9, 10]);
    expect(parsePageRange("-2;4 99 x", 5)).toEqual([1, 2, 4]);
  });

  it("baut Dateinamen", () => {
    expect(baseName("/api/files/1/Mein%20Blatt.pdf")).toBe("Mein Blatt");
    expect(pageFileName("blatt", 3, 12, "png")).toBe("blatt-seite-03.png");
    expect(pageFileName("blatt", 7, 120, "jpg")).toBe("blatt-seite-007.jpg");
  });

  it("passt Bilder ohne Verzerren auf die Seite", () => {
    const l = layoutImagePage(2000, 1000, "a4", "auto", "none");
    // Querformat automatisch
    expect(l.pageW).toBeGreaterThan(l.pageH);
    expect(l.w / l.h).toBeCloseTo(2, 5);
    expect(l.w).toBeCloseTo(l.pageW, 3);
    const p = layoutImagePage(1000, 2000, "a4", "auto", "normal");
    expect(p.pageH).toBeGreaterThan(p.pageW);
    expect(p.y).toBeCloseTo(36, 3);
    const own = layoutImagePage(960, 480, "image", "auto", "none");
    expect(own).toMatchObject({ pageW: 720, pageH: 360 });
  });
});

function item(str: string, x: number, y: number, fontSize = 11, fontName = "Arial"): PdfTextItem {
  return { str, x, y, width: str.length * fontSize * 0.5, height: fontSize, fontSize, fontName };
}

describe("Dateien umwandeln – PDF-Text zu Absätzen", () => {
  it("fügt Zeilen zu Absätzen zusammen und erkennt Überschriften", () => {
    const items = [
      item("Arbeitsblatt Ohmsches Gesetz", 72, 80, 20, "Arial-BoldMT"),
      item("Der Widerstand eines Leiters gibt an, wie stark er den elektrischen", 72, 120),
      item("Strom hemmt. Er wird in Ohm gemessen und mit R abgekürzt. Das Bei-", 72, 133),
      item("spiel zeigt die Rechnung.", 72, 146),
      item("• Spannung U in Volt", 72, 175),
      item("• Stromstärke I in Ampere", 72, 188),
    ];
    const paras = buildParagraphs(items, 595);
    expect(paras[0].heading).toBe(1);
    expect(paras[0].runs[0].bold).toBe(true);
    expect(paras[1].runs.map((r) => r.text).join("")).toBe(
      "Der Widerstand eines Leiters gibt an, wie stark er den elektrischen Strom hemmt. Er wird in Ohm gemessen und mit R abgekürzt. Das Beispiel zeigt die Rechnung.",
    );
    expect(paras[2].bullet).toBe(true);
    expect(paras[2].runs[0].text).toBe("Spannung U in Volt");
    expect(paras[3].bullet).toBe(true);
    expect(paras).toHaveLength(4);
  });

  it("setzt Wörter einer Zeile mit Leerzeichen zusammen", () => {
    const paras = buildParagraphs([item("Hallo", 72, 100), item("Welt", 110, 100)], 595);
    expect(paras[0].runs.map((r) => r.text).join("")).toBe("Hallo Welt");
  });

  it("erkennt Tabellen an untereinander liegenden Spalten", () => {
    const items = [
      item("Messwerte:", 72, 100),
      item("Spannung", 72, 130, 11, "Arial-BoldMT"),
      item("Strom", 220, 130, 11, "Arial-BoldMT"),
      item("Widerstand", 360, 130, 11, "Arial-BoldMT"),
      item("12 V", 72, 145),
      item("0,5 A", 220, 145),
      item("24 Ohm", 360, 145),
      item("230 V", 72, 160),
      item("2 A", 220, 160),
      item("115 Ohm", 360, 160),
      item("Damit ist die Aufgabe gelöst.", 72, 190),
    ];
    const blocks = buildBlocks(items, 595);
    expect(blocks.map((b) => b.kind)).toEqual(["p", "table", "p"]);
    const table = blocks[1] as Extract<(typeof blocks)[number], { kind: "table" }>;
    expect(table.header).toBe(true);
    expect(table.rows).toHaveLength(3);
    expect(table.rows[2].map((c) => c.map((r) => r.text).join(""))).toEqual(["230 V", "2 A", "115 Ohm"]);
  });

  it("macht aus normalem Fließtext keine Tabelle", () => {
    const blocks = buildBlocks(
      [item("Erste Zeile mit Text", 72, 100), item("zweite Zeile mit Text", 72, 113), item("dritte Zeile.", 72, 126)],
      595,
    );
    expect(blocks.every((b) => b.kind === "p")).toBe(true);
  });
});
