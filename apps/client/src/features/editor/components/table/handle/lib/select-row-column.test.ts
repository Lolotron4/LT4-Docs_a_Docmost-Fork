import { CustomTable, TableCell, TableHeader, TableRow } from "@docmost/editor-ext";
import { Editor } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import { afterEach, expect, it } from "vitest";
import { buildRowOrColumnSelection, type Orientation } from "./select-row-column";

let editor: Editor;
afterEach(() => editor.destroy());

const create = (html: string) => {
  editor = new Editor({
    extensions: [
      StarterKit,
      CustomTable,
      TableRow,
      TableCell.extend({ content: "paragraph+" }),
      TableHeader.extend({ content: "paragraph+" }),
    ],
    content: `<table>${html}</table>`,
  });
};
const row = (cells: string) =>
  `<tr>${cells.split("").map((c) => `<td>${c}</td>`).join("")}</tr>`;

const selected = (orientation: Orientation, index: number) => {
  const selection = buildRowOrColumnSelection(
    editor.state,
    editor.state.doc.firstChild!,
    0,
    orientation,
    index,
  )!;
  editor.view.dispatch(editor.state.tr.setSelection(selection));
  const texts: string[] = [];
  selection.forEachCell((node) => texts.push(node.textContent));
  return texts.sort().join("");
};

it("selects whole rows and columns of a plain table", () => {
  create(row("abc") + row("def"));
  expect(selected("col", 1)).toBe("be");
  expect(selected("row", 1)).toBe("def");
});

it("leaves out a title row over all columns, also when deleting", () => {
  create(`<tr><th colspan="3">T</th></tr>${row("abc")}${row("def")}`);
  expect(selected("col", 1)).toBe("be");
  expect(selected("row", 0)).toBe("T");
  selected("col", 1);
  editor.commands.deleteColumn();
  expect(editor.state.doc.textContent).toBe("Tacdf");
  expect(editor.state.doc.firstChild!.firstChild!.firstChild!.attrs.colspan).toBe(2);
});

it("leaves out a group cell in front of a row", () => {
  create(`<tr><td rowspan="2">G</td><td>a</td><td>b</td></tr>${row("cd")}${row("efg")}`);
  expect(selected("row", 1)).toBe("cd");
  expect(selected("row", 2)).toBe("efg");
});

it("keeps the full column when a single cell in it is divided", () => {
  create(
    `<tr><td colspan="2">a</td><td>b</td></tr>${row("cde")}<tr><td colspan="2">f</td><td>g</td></tr>`,
  );
  expect(selected("col", 0)).toBe("acdf");
  expect(selected("col", 2)).toBe("beg");
});

it("handles a table that only has merged rows", () => {
  create('<tr><td colspan="2">a</td></tr><tr><td colspan="2">b</td></tr>');
  expect(selected("col", 0)).toBe("ab");
});
