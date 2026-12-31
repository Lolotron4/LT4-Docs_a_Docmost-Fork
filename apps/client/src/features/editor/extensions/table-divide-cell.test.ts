import {
  CustomTable,
  divideCellTransaction,
  type DivideSide,
  halveColumn,
  TableCell,
  TableHeader,
  TableRow,
} from "@docmost/editor-ext";
import { Editor, type JSONContent } from "@tiptap/core";
import { TableMap } from "@tiptap/pm/tables";
import { StarterKit } from "@tiptap/starter-kit";
import { afterEach, beforeEach, expect, it } from "vitest";

const cell = (text: string, attrs = {}): JSONContent => ({
  type: "tableCell",
  attrs,
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

let editor: Editor;
beforeEach(() => {
  editor = new Editor({
    extensions: [
      StarterKit,
      CustomTable,
      TableRow,
      TableCell.extend({ content: "paragraph+" }),
      TableHeader.extend({ content: "paragraph+" }),
    ],
    content: {
      type: "doc",
      content: [
        {
          type: "table",
          content: [
            { type: "tableRow", content: ["a", "b", "c"].map((t) => cell(t)) },
            {
              type: "tableRow",
              content: [cell("d"), cell("e", { backgroundColor: "red", verticalAlign: "middle" }), cell("f")],
            },
            { type: "tableRow", content: ["g", "h", "i"].map((t) => cell(t)) },
          ],
        },
      ],
    },
  });
});
afterEach(() => editor.destroy());

const divide = (text: string, side: DivideSide, measured?: number[]) => {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "tableCell" && node.textContent === text) found = pos;
  });
  editor.view.dispatch(divideCellTransaction(editor.state, found, side, measured)!);
  editor.state.doc.check();
};

// the table as a grid, a cell shows up in every slot it covers, "" is a new cell
const grid = () => {
  const table = editor.state.doc.firstChild!;
  const map = TableMap.get(table);
  expect(map.problems).toBeNull();
  return Array.from({ length: map.height }, (_, r) =>
    map.map
      .slice(r * map.width, (r + 1) * map.width)
      .map((pos) => table.nodeAt(pos)!.textContent || "_")
      .join(""),
  );
};

it("divides a plain cell side by side", () => {
  divide("e", "right");
  expect(grid()).toEqual(["abbc", "de_f", "ghhi"]);
  // look of the divided cell carries over
  expect(editor.state.doc.firstChild!.child(1).child(2).attrs).toMatchObject({
    backgroundColor: "red",
    verticalAlign: "middle",
  });
});

it("divides a plain cell one below the other", () => {
  divide("e", "down");
  expect(grid()).toEqual(["abc", "def", "d_f", "ghi"]);
});

it("divides cells that already span, without growing the table", () => {
  divide("e", "right");
  divide("b", "right");
  expect(grid()).toEqual(["ab_c", "de_f", "ghhi"]);
  divide("e", "down");
  divide("d", "down");
  divide("f", "down");
  expect(grid()).toEqual(["ab_c", "de_f", "___" + "_", "ghhi"]);
});

it("divides edge cells and a cell next to spans", () => {
  divide("i", "right");
  divide("i", "down");
  divide("a", "right");
  expect(grid()).toEqual(["a_bcc", "ddeff", "gghi_", "ggh__"]);
});

it("puts the new cell on the left or above and keeps the cursor in the text", () => {
  const cursorCell = () => editor.state.selection.$from.node(-1).textContent;
  const cursorIn = (text: string) => {
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === text) editor.commands.setTextSelection(pos + 1);
    });
  };
  cursorIn("e");
  divide("e", "left");
  expect(grid()).toEqual(["abbc", "d_ef", "ghhi"]);
  expect(cursorCell()).toBe("e");
  expect(editor.state.selection.$from.parentOffset).toBe(1);
  divide("e", "up");
  expect(grid()).toEqual(["abbc", "d__f", "d_ef", "ghhi"]);
  expect(cursorCell()).toBe("e");
  divide("a", "up");
  divide("c", "left");
  expect(grid()).toEqual(["_bb_c", "abb_c", "d__ff", "d_eff", "ghhii"]);
});

it("is undone in one step", () => {
  divide("e", "right", [300, 300, 300]);
  editor.commands.undo();
  expect(grid()).toEqual(["abc", "def", "ghi"]);
  expect(editor.state.doc.firstChild!.child(0).child(0).attrs.colwidth).toBeNull();
});

it("keeps the widths of the other columns", () => {
  expect(halveColumn([100, 201, 0], 1)).toEqual([100, 101, 100, 0]);
  expect(halveColumn([0, 0, 0], 1, [200, 300, 400])).toEqual([200, 150, 150, 0]);
  expect(halveColumn([100, 0], 1, [100, 500])).toEqual([100, 0, 0]);
  expect(halveColumn([0, 0], 0)).toEqual([0, 0, 0]);
  divide("e", "right", [200, 300, 400]);
  const widths = editor.state.doc.firstChild!.child(0).content.content.map((c) => c.attrs.colwidth);
  expect(widths).toEqual([[200], [150, 150], null]);
});
