import {
  CustomTable,
  isHeaderRowSelected,
  moveRow,
  pageNodeToDocxBuffer,
  setTableSize,
  TableCell,
  TableHeader,
  TableRow,
  toggleSelectedHeaderRows,
} from "@docmost/editor-ext";
import { Editor } from "@tiptap/core";
import { CellSelection } from "@tiptap/pm/tables";
import { StarterKit } from "@tiptap/starter-kit";
import JSZip from "jszip";
import { afterEach, beforeEach, expect, it } from "vitest";

let editor: Editor;
const create = (content: string) =>
  (editor = new Editor({
    extensions: [
      StarterKit,
      CustomTable.configure({ resizable: true }),
      TableRow,
      TableCell.extend({ content: "paragraph+" }),
      TableHeader.extend({ content: "paragraph+" }),
    ],
    content,
  }));
const row = (...cells: string[]) => `<tr>${cells.map((c) => `<td><p>${c}</p></td>`).join("")}</tr>`;
beforeEach(() => {
  create(`<table>${row("a", "b")}${row("c", "d")}${row("e", "f")}</table>`);
});
afterEach(() => editor.destroy());

const cellPos = (text: string) => {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (/^table(Cell|Header)$/.test(node.type.name) && node.textContent === text) found = pos;
  });
  return found;
};
const select = (from: string, to = from) =>
  editor.view.dispatch(
    editor.state.tr.setSelection(CellSelection.create(editor.state.doc, cellPos(from), cellPos(to))),
  );
const rows = () => editor.state.doc.firstChild!.content.content;
const heights = () => rows().map((r) => r.attrs.rowHeight);

it("sets the height of the selected rows and resets it", () => {
  select("a", "d");
  setTableSize(editor, "row", 80);
  expect(heights()).toEqual([80, 80, null]);
  select("a");
  setTableSize(editor, "row", 3);
  expect(heights()).toEqual([20, 80, null]);
  setTableSize(editor, "row", null);
  expect(heights()).toEqual([null, 80, null]);
});

it("sets the width of a column in every row", () => {
  select("d");
  setTableSize(editor, "column", 200);
  expect(rows().map((r) => r.content.content.map((c) => c.attrs.colwidth))).toEqual(
    Array(3).fill([null, [200]]),
  );
  setTableSize(editor, "column", null);
  expect(rows()[0].child(1).attrs.colwidth).toBeNull();
});

it("changes one column or row by index although a merged cell widens the selection", () => {
  editor.destroy();
  create(`<table><tr><td colspan="2"><p>title</p></td></tr>${row("a", "b")}</table>`);
  select("title", "a");
  setTableSize(editor, "column", 150, 0);
  setTableSize(editor, "row", 60, 1);
  toggleSelectedHeaderRows(editor, 0);
  expect(rows()[1].content.content.map((c) => c.attrs.colwidth)).toEqual([[150], null]);
  expect(rows()[0].firstChild!.attrs.colwidth).toEqual([150, 0]);
  expect(heights()).toEqual([null, 60]);
  expect(rows().map((r) => r.firstChild!.type.name)).toEqual(["tableHeader", "tableCell"]);
});

it("keeps row heights and the pin switch in HTML, ignores heights from Excel", () => {
  select("c");
  setTableSize(editor, "row", 90);
  editor.commands.updateAttributes("table", { pinHeader: false });
  const html = editor.getHTML();
  editor.destroy();
  create(html);
  expect(heights()).toEqual([null, 90, null]);
  expect(editor.state.doc.firstChild!.attrs.pinHeader).toBe(false);
  editor.destroy();
  create('<table><tr height="20" style="height: 15pt"><td>x</td></tr></table>');
  expect(heights()).toEqual([null]);
});

it("moves the height along with its row", () => {
  select("a");
  setTableSize(editor, "row", 90);
  const tr = editor.state.tr;
  moveRow({ tr, originIndex: 0, targetIndex: 2, select: false, pos: cellPos("a") + 1 });
  editor.view.dispatch(tr);
  expect(rows().map((r) => r.textContent)).toEqual(["cd", "ef", "ab"]);
  expect(heights()).toEqual([null, null, 90]);
});

it("turns any rows into header rows and back", () => {
  const types = () => rows().map((r) => r.firstChild!.type.name === "tableHeader");
  select("a", "c");
  toggleSelectedHeaderRows(editor);
  expect(types()).toEqual([true, true, false]);
  expect(isHeaderRowSelected(editor.state)).toBe(true);
  select("d");
  toggleSelectedHeaderRows(editor);
  expect(types()).toEqual([true, false, false]);
});

it("writes the row height to Word files", async () => {
  select("a");
  setTableSize(editor, "row", 100);
  const buffer = await pageNodeToDocxBuffer(editor.state.doc as any, async () => new Uint8Array());
  const xml = await (await JSZip.loadAsync(buffer)).file("word/document.xml")!.async("string");
  expect(xml.match(/<w:trHeight [^>]*>/g)).toEqual([expect.stringContaining('w:val="1500"')]);
});
