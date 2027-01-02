// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { generateHTML, generateJSON } from "@tiptap/core";
import { Document } from "@tiptap/extension-document";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Text } from "@tiptap/extension-text";
import {
  createFactCard,
  createFactRow,
  FactSheet,
  factHref,
  factSectionRows,
  factSheetToPlainText,
  insertFactSection,
  moveFactSection,
  readFactContent,
  removeFactSection,
  viewFactSections,
  writeFactContent,
  type FactSection,
  htmlToMarkdown,
  moveFactCard,
  moveFactRow,
  normalizeFactCards,
  setFactBaselineValue,
  viewFactCards,
  type FactCard,
} from "@docmost/editor-ext";
import { FACT_ICONS } from "./fact-icons";
import { factTemplates } from "./fact-templates";

const row = (id: string, label: string, value: string, rest = {}) => createFactRow({ id, label, value, ...rest });
const cards = (): FactCard[] => [
  createFactCard({
    id: "pc",
    title: "PC",
    rows: [
      row("cpu", "CPU", "Ryzen 7 5700G"),
      row("gpu", "GPU", "RTX 3070"),
      row("h", "Speicher", "", { kind: "heading" }),
      row("ssd", "SSD", "SanDisk 2 TB"),
    ],
  }),
  createFactCard({ id: "mon", title: "Monitore", rows: [row("m1", "Links", "LG")] }),
];
const changes = (now: FactCard[], old: FactCard[]) =>
  viewFactCards(now, { asOf: "", cards: old }).flatMap((c) => c.rows.map((r) => [c.card.id, r.row.id, r.change]));

describe("Steckbrief", () => {
  it("zeigt leere Zeilen, Überschriften ohne Inhalt und leere Karten nicht", () => {
    const list = cards();
    list[0].rows[3].value = " ";
    list[1].rows[0].value = "";
    expect(viewFactCards(list).map((c) => c.rows.map((r) => r.row.id))).toEqual([["cpu", "gpu"]]);
  });

  it("vergleicht alt und neu: geändert, neu, entfernt, verschoben", () => {
    let now = cards();
    now[0].rows[1].value = "RTX 5070";
    now[0].rows = now[0].rows.filter((r) => r.id !== "ssd");
    now[0].rows.push(row("nvme", "NVMe", "4 TB"));
    now = moveFactRow(now, "cpu", "mon", 0);
    expect(changes(now, cards())).toEqual([
      ["pc", "gpu", "changed"],
      ["pc", "h", "same"],
      ["pc", "ssd", "removed"],
      ["pc", "nvme", "new"],
      ["mon", "cpu", "same"],
      ["mon", "m1", "same"],
    ]);
  });

  it("zeigt gelöschte Karten und geleerte Werte als entfernt", () => {
    const now = cards().slice(0, 1);
    now[0].rows[0].value = "";
    const view = viewFactCards(now, { asOf: "", cards: cards() });
    expect(view[0].rows[0]).toMatchObject({ change: "removed", row: { value: "Ryzen 7 5700G" } });
    expect(view[1]).toMatchObject({ change: "removed", card: { id: "mon" } });
  });

  it("setzt alte Werte von Hand", () => {
    const now = cards();
    let base = { asOf: "", cards: [] as FactCard[] };
    base = setFactBaselineValue(base, now, "gpu", "GTX 970");
    expect(viewFactCards(now, base)[0].rows[1]).toMatchObject({ change: "changed", oldValue: "GTX 970" });
    base = setFactBaselineValue(base, now, "gpu", "");
    expect(viewFactCards(now, base)[0].rows[1].change).toBe("new");
  });

  it("verschiebt Karten und Zeilen", () => {
    expect(moveFactCard(cards(), "pc", 1).map((c) => c.id)).toEqual(["mon", "pc"]);
    expect(moveFactRow(cards(), "cpu", "pc", 2)[0].rows.map((r) => r.id)).toEqual(["gpu", "h", "cpu", "ssd"]);
    expect(moveFactRow(cards(), "cpu", "weg", 0)).toEqual(cards());
  });

  it("lässt nur harmlose Links zu", () => {
    expect(factHref("example.org/a")).toBe("https://example.org/a");
    expect(factHref("/s/x/p/y")).toBe("/s/x/p/y");
    expect(factHref("mailto:a@b.de")).toBe("mailto:a@b.de");
    for (const bad of ["javascript:alert(1)", "//evil.example", "/\\evil.example", "data:text/html,x", "https://", "a b.de", ""]) {
      expect(factHref(bad)).toBeNull();
    }
  });

  it("macht ids eindeutig und verträgt kaputte Daten", () => {
    const out = normalizeFactCards([null, { id: "a", rows: [{ id: "a", value: 5 }, "x"] }, { id: "a", icon: "<b>" }]);
    expect(out.map((c) => [c.id, c.icon, c.rows.length])).toEqual([["a", "", 1], ["a__", "", 0]]);
    expect(out[0].rows[0]).toMatchObject({ id: "a_", value: "5" });
    expect(normalizeFactCards("x")).toEqual([]);
  });

  it("übersteht HTML und bleibt in Markdown und Text lesbar", () => {
    const ext = [Document, Paragraph, Text, FactSheet.configure({ view: () => null })];
    const now = cards();
    now[1].rows[0].link = "https://example.org/lg";
    const attrs = { blockId: "b", title: "Mein Setup", asOf: "07/2026", columns: 3, cards: now, baseline: { asOf: "", cards: cards() }, sections: [] as FactSection[] };
    const doc = { type: "doc", content: [{ type: "factSheet", attrs }] };
    const html = generateHTML(doc, ext);
    expect(generateJSON(html, ext)).toEqual(doc);
    const md = htmlToMarkdown(html);
    expect(md).toContain("**CPU:** Ryzen 7 5700G");
    expect(md).toContain("[LG](https://example.org/lg)");
    expect(factSheetToPlainText(readFactContent(attrs))).toBe(
      "Mein Setup – Stand 07/2026\n\nPC\nCPU: Ryzen 7 5700G\nGPU: RTX 3070\n\nSpeicher\nSSD: SanDisk 2 TB\n\nMonitore\nLinks: LG (https://example.org/lg)",
    );
  });

  describe("Abschnitte", () => {
    const sec = (id: string, beside = false): FactSection => ({ id, title: id, asOf: "", columns: 0, beside });
    const layout = (l: FactSection[]) => factSectionRows(l).map((r) => r.map((x) => x.id).join("")).join("/");

    it("liest alte Blöcke als einen Abschnitt und speichert sie unverändert", () => {
      const old = { title: "Setup", asOf: "07/2026", columns: 2, cards: cards(), baseline: null };
      const content = readFactContent(old);
      expect(content.sections).toEqual([{ id: "main", title: "Setup", asOf: "07/2026", columns: 2, beside: false }]);
      expect(content.cards.every((c) => c.section === "main")).toBe(true);
      expect(writeFactContent({ sections: content.sections })).toEqual({ title: "Setup", asOf: "07/2026", columns: 2, sections: [] });
    });

    it("fügt ein, tauscht und löscht, höchstens drei nebeneinander", () => {
      let l = [sec("a")];
      l = insertFactSection(l, "a", sec("b"), true);
      l = insertFactSection(l, "a", sec("c"), false);
      expect(layout(l)).toBe("ab/c");
      l = insertFactSection(l, "a", sec("d"), true);
      expect(layout(l)).toBe("adb/c");
      expect(insertFactSection(l, "a", sec("e"), true)).toBe(l);
      expect(layout(moveFactSection(l, "c", -1))).toBe("adc/b");
      expect(layout(removeFactSection(l, "a"))).toBe("db/c");
      expect(layout(removeFactSection(l, "c"))).toBe("adb");
      expect(removeFactSection([sec("a")], "a")).toHaveLength(1);
      const four = readFactContent({ sections: ["a", "b", "c", "d"].map((x) => sec(x, true)) }).sections;
      expect(layout(four)).toBe("abc/d");
      expect(four.map((x) => x.beside)).toEqual([false, true, true, false]);
    });

    it("zeigt Karten im richtigen Abschnitt, auch gelöschte und verwaiste", () => {
      const list = cards();
      list[1].section = "b";
      const attrs = { sections: [sec("a"), sec("b", true), sec("leer")], cards: list, baseline: { asOf: "", cards: list } };
      const ids = (a: any) =>
        viewFactSections(readFactContent(a)).map((r) => r.map((x) => [x.section.id, ...x.cards.map((c) => c.card.id)]));
      expect(ids(attrs)).toEqual([[["a", "pc"], ["b", "mon"]]]);
      expect(ids({ ...attrs, cards: list.slice(0, 1) })).toEqual([[["a", "pc"], ["b", "mon"]]]);
      expect(ids({ ...attrs, sections: [sec("a")] })).toEqual([[["a", "pc", "mon"]]]);
      const moved = moveFactCard(readFactContent(attrs).cards, "pc", 0, "b");
      expect(ids({ ...attrs, cards: moved })).toEqual([[["b", "pc", "mon"]]]);
    });
  });

  it("Vorlagen nutzen vorhandene Symbole, Schlüssel sind eindeutig", () => {
    const keys = FACT_ICONS.map(([k]) => k);
    expect(new Set(keys).size).toBe(keys.length);
    for (const tpl of factTemplates((k) => k)) {
      const made = tpl.cards();
      expect(normalizeFactCards(made)).toEqual(made);
      for (const k of [tpl.icon, ...made.map((c) => c.icon)]) expect(k === "" || keys.includes(k)).toBe(true);
    }
  });
});
