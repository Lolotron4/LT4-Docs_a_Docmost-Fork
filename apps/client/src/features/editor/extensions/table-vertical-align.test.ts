import {
  CustomTable,
  getCellVerticalAlign,
  pageNodeToDocxBuffer,
  setCellVerticalAlign,
  TableCell,
  TableHeader,
  TableRow,
} from "@docmost/editor-ext";
import { Editor, type JSONContent } from "@tiptap/core";
import { CellSelection } from "@tiptap/pm/tables";
import { StarterKit } from "@tiptap/starter-kit";
import JSZip from "jszip";
import { afterEach, expect, it } from "vitest";

const cell = (type: string, text: string): JSONContent => ({
  type,
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const doc: JSONContent = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "above" }] },
    {
      type: "table",
      content: [
        { type: "tableRow", content: [cell("tableHeader", "a"), cell("tableHeader", "b")] },
        { type: "tableRow", content: [cell("tableCell", "c"), cell("tableCell", "d")] },
      ],
    },
  ],
};

let editor: Editor;
const create = (content: JSONContent | string = doc) =>
  (editor = new Editor({
    extensions: [
      StarterKit,
      CustomTable,
      TableRow,
      TableCell.extend({ content: "paragraph+" }),
      TableHeader.extend({ content: "paragraph+" }),
    ],
    content,
  }));
afterEach(() => editor?.destroy());

// position before the cell that holds the text
const cellPos = (text: string) => {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (/^table(Cell|Header)$/.test(node.type.name) && node.textContent === text) found = pos;
  });
  return found;
};
const aligns = () => {
  const out: Record<string, string | null> = {};
  editor.state.doc.descendants((node) => {
    if (/^table(Cell|Header)$/.test(node.type.name)) out[node.textContent] = node.attrs.verticalAlign;
  });
  return out;
};

it("aligns only the cell with the cursor and resets to top", () => {
  create();
  editor.commands.setTextSelection(1);
  expect(getCellVerticalAlign(editor)).toBeNull();
  editor.commands.setTextSelection(cellPos("c") + 2);
  expect(getCellVerticalAlign(editor)).toBe("top");
  setCellVerticalAlign(editor, "middle");
  expect(getCellVerticalAlign(editor)).toBe("middle");
  expect(aligns()).toEqual({ a: null, b: null, c: "middle", d: null });
  setCellVerticalAlign(editor, "top");
  expect(aligns().c).toBeNull();
});

it("aligns selected header and body cells together", () => {
  create();
  editor.view.dispatch(
    editor.state.tr.setSelection(CellSelection.create(editor.state.doc, cellPos("b"), cellPos("d"))),
  );
  setCellVerticalAlign(editor, "bottom");
  expect(aligns()).toEqual({ a: null, b: "bottom", c: null, d: "bottom" });
});

it("survives HTML together with a background color, ignores foreign styles", () => {
  create(
    '<table><tr><td data-vertical-align="middle" style="background-color: red"><p>x</p></td><td style="vertical-align: bottom"><p>y</p></td><td data-vertical-align="1px; color: red"><p>z</p></td></tr></table>',
  );
  expect(aligns()).toEqual({ x: "middle", y: null, z: null });
  const html = editor.getHTML();
  expect(html).toMatch(/vertical-align: middle; background-color: red/);
  create(html);
  expect(aligns().x).toBe("middle");
});

it("is written to Word files", async () => {
  create();
  editor.commands.setTextSelection(cellPos("c") + 2);
  setCellVerticalAlign(editor, "middle");
  const buffer = await pageNodeToDocxBuffer(editor.state.doc as any, async () => new Uint8Array());
  const xml = await (await JSZip.loadAsync(buffer)).file("word/document.xml")!.async("string");
  expect(xml.match(/<w:vAlign w:val="center"\/>/g)).toHaveLength(1);
});
