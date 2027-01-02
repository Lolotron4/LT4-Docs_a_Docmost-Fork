import { afterEach, expect, it } from "vitest";
import { Editor } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import { TaskList } from "@tiptap/extension-list";
import { htmlToMarkdown, markdownToHtml, TaskItem, taskState } from "@docmost/editor-ext";

let editor: Editor;
const create = (md: string) => {
  const element = document.body.appendChild(document.createElement("div"));
  editor = new Editor({
    element,
    extensions: [StarterKit, TaskList, TaskItem.configure({ nested: true })],
    content: markdownToHtml(md) as string,
  });
};
afterEach(() => editor?.destroy());

const states = () => {
  const out: string[] = [];
  editor.state.doc.descendants((n) => {
    if (n.type.name === "taskItem") out.push(taskState(n.attrs));
  });
  return out;
};
const box = (i = 0) => editor.view.dom.querySelectorAll("input")[i];

it("reads and writes the partial state in markdown", () => {
  const md = "- [ ] a\n- [x] b\n- [/] c **d**\n- [~] e";
  create(md);
  expect(states()).toEqual(["open", "done", "partial", "partial"]);
  expect(editor.state.doc.textContent).toBe("abc de");
  const html = editor.getHTML();
  expect(htmlToMarkdown(html)).toBe("- [ ] a\n- [x] b\n- [/] c d\n- [/] e");
  editor.commands.setContent(html);
  expect(states()).toEqual(["open", "done", "partial", "partial"]);
  expect(editor.state.doc.textContent).toBe("abc de");
});

it("leaves similar text alone", () => {
  create("- [/]x\n- foo [/] bar");
  expect(states()).toEqual([]);
});

it("cycles open, done, partial on click", () => {
  create("- [ ] a");
  const seen = [0, 1, 2].map(() => {
    box().click();
    return [states()[0], box().checked, box().indeterminate];
  });
  expect(seen).toEqual([
    ["done", true, false],
    ["partial", false, true],
    ["open", false, false],
  ]);
});

it("toggles partial on right click and can be undone", () => {
  create("- [x] a");
  const menu = () =>
    box().dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  menu();
  expect(states()).toEqual(["partial"]);
  editor.commands.undo();
  expect(states()).toEqual(["done"]);
  expect([box().checked, box().indeterminate]).toEqual([true, false]);
});

it("does not change in read mode", () => {
  create("- [/] a");
  editor.setEditable(false);
  box().click();
  expect(states()).toEqual(["partial"]);
  expect([box().checked, box().indeterminate]).toEqual([false, true]);
});

it("starts new items open after Enter", () => {
  create("- [/] abc");
  editor.chain().setTextSelection(6).splitListItem("taskItem").run();
  expect(states()).toEqual(["partial", "open"]);
});

it("keeps the checkbox element while hovering", async () => {
  create("- [ ] a");
  const before = box();
  before.parentElement!.dispatchEvent(new MouseEvent("mouseenter"));
  before.title = "x";
  await new Promise((r) => setTimeout(r, 50));
  expect(box()).toBe(before);
});
