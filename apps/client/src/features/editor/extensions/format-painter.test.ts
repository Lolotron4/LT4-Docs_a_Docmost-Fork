import { Editor } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import { Table, TableRow } from "@tiptap/extension-table";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { CellSelection } from "@tiptap/pm/tables";
import {
  Color,
  FormatPainter,
  getFormatPainterMode,
  Highlight,
  TableCell,
  TableHeader,
} from "@docmost/editor-ext";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let editor: Editor;

function create(content: string) {
  const element = document.createElement("div");
  document.body.appendChild(element);
  editor = new Editor({
    element,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      Table,
      TableRow,
      TableCell.extend({ content: "(paragraph | heading)+" }),
      TableHeader.extend({ content: "(paragraph | heading)+" }),
      FormatPainter,
    ],
    content,
  });
}

/** Position des Texts im Dokument */
function at(text: string) {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found < 0 && node.isText && node.text!.includes(text))
      found = pos + node.text!.indexOf(text);
  });
  expect(found).toBeGreaterThan(-1);
  return found;
}
const select = (text: string) =>
  editor.commands.setTextSelection({ from: at(text), to: at(text) + text.length });
const caret = (text: string) => editor.commands.setTextSelection(at(text) + 1);
const paste = () => editor.commands.pasteFormat();

const cellPos = (text: string) => {
  const $pos = editor.state.doc.resolve(at(text));
  return $pos.before($pos.depth - 1);
};

beforeEach(() => {
  vi.useFakeTimers();
  // fehlt in jsdom, ProseMirror fragt es bei jedem Mausklick ab
  document.elementFromPoint = () => null;
});
afterEach(() => {
  vi.useRealTimers();
  editor.destroy();
});

describe("format painter", () => {
  it("copies text formatting and removes what the source lacks", () => {
    create(
      '<p><strong><span style="color: #ff0000">Quelle</span></strong> x</p><p>vor <em>Ziel</em> nach</p>',
    );
    select("Quelle");
    editor.commands.copyFormat();
    select("Ziel");
    paste();
    const marks = editor.state.doc.nodeAt(at("Ziel"))!.marks;
    expect(marks.map((m) => m.type.name).sort()).toEqual(["bold", "textStyle"]);
    expect(editor.state.doc.nodeAt(at("nach"))!.marks).toEqual([]);
  });

  it("keeps links and text", () => {
    create('<p><strong>Quelle</strong></p><p><a href="https://a.de">Ziel</a> x</p>');
    caret("Quelle");
    editor.commands.copyFormat();
    caret("Ziel");
    paste();
    const names = editor.state.doc.nodeAt(at("Ziel"))!.marks.map((m) => m.type.name);
    expect(names.sort()).toEqual(["bold", "link"]);
    expect(editor.getText()).toContain("Ziel x");
  });

  it("formats only the clicked word, and the heading only when fully selected", () => {
    create("<p><strong>Quelle</strong></p><h2>Eins zwei drei</h2>");
    caret("Quelle");
    editor.commands.copyFormat();
    caret("zwei");
    paste();
    expect(editor.getHTML()).toContain("<h2>Eins <strong>zwei</strong> drei</h2>");
    const heading = editor.state.doc.child(1);
    const start = editor.state.doc.child(0).nodeSize + 1;
    editor.commands.setTextSelection({ from: start, to: start + heading.content.size });
    paste();
    expect(editor.getHTML()).toContain("<p><strong>Eins zwei drei</strong></p>");
  });

  it("turns the clicked paragraph into the copied heading with alignment", () => {
    create('<h2 style="text-align: center">Titel</h2><p>Ein Absatz hier</p>');
    caret("Titel");
    editor.commands.copyFormat();
    caret("Absatz");
    paste();
    expect(editor.getHTML()).toContain(
      '<h2 style="text-align: center;">Ein Absatz hier</h2>',
    );
  });

  it("does not break list items", () => {
    create("<h2>Titel</h2><ul><li><p>Punkt</p></li></ul>");
    caret("Titel");
    editor.commands.copyFormat();
    caret("Punkt");
    paste();
    expect(editor.getHTML()).toContain("<li><p>Punkt</p></li>");
    editor.state.doc.check();
  });

  const table =
    '<table><tr><td data-background-color="#ffeeaa" style="background-color: #ffeeaa"><p style="text-align: right"><strong>A</strong></p></td><td><p>B b</p></td><td><p></p></td></tr></table><p>Text</p>';

  it("copies the cell format to a clicked cell and to selected cells", () => {
    create(table);
    caret("A");
    editor.commands.copyFormat();
    caret("B b");
    paste();
    let cell = editor.state.doc.nodeAt(cellPos("B b"))!;
    expect(cell.attrs.backgroundColor).toBe(
      editor.state.doc.nodeAt(cellPos("A"))!.attrs.backgroundColor,
    );
    expect(cell.firstChild!.attrs.textAlign).toBe("right");
    expect(cell.firstChild!.firstChild!.marks[0].type.name).toBe("bold");

    // Umgekehrt: von Text auf markierte Zellen bleibt die Zellfarbe
    caret("Text");
    editor.commands.copyFormat();
    const { tr, doc } = editor.state;
    editor.view.dispatch(
      tr.setSelection(CellSelection.create(doc, cellPos("A"), cellPos("B b"))),
    );
    paste();
    cell = editor.state.doc.nodeAt(cellPos("B b"))!;
    expect(cell.attrs.backgroundColor).toBeTruthy();
    expect(cell.firstChild!.firstChild!.marks).toEqual([]);
  });

  const click = (detail = 1) => {
    const target = editor.view.dom.querySelector("p")!;
    target.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, detail }));
    target.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, detail }));
    vi.advanceTimersByTime(500);
  };

  it("paints once, or until Escape when sticky", () => {
    create("<p><strong>Quelle</strong></p><p>eins zwei</p>");
    caret("Quelle");
    editor.commands.startFormatPainter();
    expect(getFormatPainterMode(editor)).toBe("once");
    caret("eins");
    click();
    expect(editor.getHTML()).toContain("<strong>eins</strong> zwei");
    expect(getFormatPainterMode(editor)).toBe("off");

    caret("Quelle");
    editor.commands.startFormatPainter({ sticky: true });
    caret("zwei");
    click();
    expect(editor.getHTML()).toContain("<strong>eins</strong> <strong>zwei</strong>");
    expect(getFormatPainterMode(editor)).toBe("sticky");
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(getFormatPainterMode(editor)).toBe("off");
  });

  it("does nothing once editing is locked", () => {
    create("<p><strong>Quelle</strong></p><p>eins zwei</p>");
    caret("Quelle");
    editor.commands.startFormatPainter();
    caret("eins");
    editor.setEditable(false);
    click();
    expect(editor.getHTML()).toContain("<p>eins zwei</p>");
  });
});
