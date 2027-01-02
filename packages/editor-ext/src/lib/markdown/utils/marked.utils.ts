import { marked } from "marked";
import { calloutExtension } from "./callout.marked";
import { mathBlockExtension } from "./math-block.marked";
import { mathInlineExtension } from "./math-inline.marked";
import {
  footnoteDefExtension,
  footnoteRefExtension,
  renderFootnotesList,
  resetFootnotes,
} from "./footnotes.marked";

// LT4: "- [/] Text" (auch "[~]") = teilweise erledigt. marked kennt nur [ ] und [x].
const PARTIAL_TASK = /^\[[/~]\][ \t]+/;

function markPartialTask(item: any) {
  if (item.task || !PARTIAL_TASK.test(item.text)) return;
  const block = item.tokens?.[0];
  const inline = block?.tokens?.[0];
  if (inline?.type !== "text" || !PARTIAL_TASK.test(inline.text)) return;
  for (const token of [item, block, inline]) {
    token.text = token.text.replace(PARTIAL_TASK, "");
  }
  inline.raw = inline.raw.replace(PARTIAL_TASK, "");
  item.task = true;
  item.checked = false;
  item.partial = true;
}

marked.use({
  walkTokens(token) {
    if (token.type === "list" && !token.ordered) {
      token.items.forEach(markPartialTask);
    }
  },
  renderer: {
    list({ ordered, start, items }) {
      let body = "";
      for (const item of items) {
        body += this.listitem(item);
      }

      if (ordered) {
        const startAttr = start !== 1 ? ` start="${start}"` : "";
        return `<ol${startAttr}>\n${body}</ol>\n`;
      }

      const isTaskList = items.some((item) => item.task);
      const dataType = isTaskList ? ' data-type="taskList"' : "";
      return `<ul${dataType}>\n${body}</ul>\n`;
    },
    listitem(item) {
      const { tokens, task: isTask, checked: isChecked } = item;
      const text = this.parser.parse(tokens);
      if (!isTask) {
        return `<li>${text}</li>\n`;
      }
      const checkedAttr = isChecked
        ? 'data-checked="true"'
        : (item as any).partial
          ? 'data-checked="false" data-partial="true"'
          : 'data-checked="false"';
      return `<li data-type="taskItem" ${checkedAttr}>${text}</li>\n`;
    },
  },
});

marked.use({
  extensions: [
    calloutExtension,
    mathBlockExtension,
    mathInlineExtension,
    footnoteDefExtension,
    footnoteRefExtension,
  ],
});

marked.setOptions({ breaks: true });

export function markdownToHtml(
  markdownInput: string,
): string | Promise<string> {
  const YAML_FONT_MATTER_REGEX = /^\s*---[\s\S]*?---\s*/;

  const markdown = markdownInput
    .replace(YAML_FONT_MATTER_REGEX, "")
    .trimStart();

  resetFootnotes();
  // marked always closes fenced code with a newline that the editor keeps as
  // an empty trailing line inside the code block.
  const html = marked
    .parse(markdown)
    .toString()
    .replace(/\n<\/code><\/pre>/g, "</code></pre>");
  return html + renderFootnotesList();
}
