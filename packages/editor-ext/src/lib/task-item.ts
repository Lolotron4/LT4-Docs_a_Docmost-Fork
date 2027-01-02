// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Checkliste mit drei Zuständen: offen, erledigt, teilweise erledigt.
// "partial" steht neben "checked" (bleibt dabei false), damit alles, was nur
// "checked" kennt, einen teilweise erledigten Eintrag weiter als offen behandelt.
import { mergeAttributes, wrappingInputRule } from "@tiptap/core";
import {
  TaskItem as TiptapTaskItem,
  type TaskItemOptions as TiptapTaskItemOptions,
} from "@tiptap/extension-list";
import type { Node as PMNode } from "@tiptap/pm/model";
import { innermostItemShortcuts } from "./list-item";

export type TaskState = "open" | "done" | "partial";

export interface TaskItemOptions extends TiptapTaskItemOptions {
  /** Hinweis beim Überfahren der Checkbox (nur wenn die Seite bearbeitbar ist) */
  stateHint?: (state: TaskState) => string;
}

export function taskState(
  attrs: { checked?: unknown; partial?: unknown } | null | undefined,
): TaskState {
  if (attrs?.checked) return "done";
  return attrs?.partial ? "partial" : "open";
}

export function taskStateAttrs(state: TaskState) {
  return { checked: state === "done", partial: state === "partial" };
}

/** Reihenfolge beim Anklicken: Abhaken bleibt ein einziger Klick. */
export function nextTaskState(state: TaskState): TaskState {
  if (state === "open") return "done";
  return state === "done" ? "partial" : "open";
}

const PARTIAL_INPUT_REGEX = /^\s*(\[[/~]\])\s$/;

export const TaskItem = TiptapTaskItem.extend<TaskItemOptions>({
  addAttributes() {
    return {
      ...this.parent?.(),
      partial: {
        default: false,
        keepOnSplit: false,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute("data-partial") === "true" &&
          element.getAttribute("data-checked") !== "true",
        renderHTML: (attributes: Record<string, unknown>) =>
          taskState(attributes) === "partial" ? { "data-partial": "true" } : {},
      },
    };
  },

  renderHTML({ node, HTMLAttributes }) {
    const state = taskState(node.attrs);
    return [
      "li",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        "data-type": this.name,
      }),
      [
        "label",
        [
          "input",
          { type: "checkbox", checked: state === "done" ? "checked" : null },
        ],
        // Reines HTML kann eine Checkbox nicht halb ankreuzen, darum dort ein Zeichen
        state === "partial" ? ["span", "◐"] : ["span"],
      ],
      ["div", 0],
    ];
  },

  addNodeView() {
    const parent = this.parent?.();
    if (!parent) return null;
    return (props) => {
      const view = parent(props) as any;
      const { editor, getPos } = props;
      const dom = view.dom as HTMLElement;
      const label = dom.querySelector(":scope > label") as HTMLElement;
      const checkbox = label.querySelector("input") as HTMLInputElement;
      let current: PMNode = props.node;

      const sync = () => {
        const state = taskState(current.attrs);
        checkbox.checked = state === "done";
        checkbox.indeterminate = state === "partial";
        const hint = editor.isEditable && this.options.stateHint?.(state);
        if (hint) checkbox.title = hint;
        else checkbox.removeAttribute("title");
      };

      const setState = (state: TaskState) => {
        editor
          .chain()
          .focus(undefined, { scrollIntoView: false })
          .command(({ tr }) => {
            const pos = typeof getPos === "function" ? getPos() : undefined;
            const node = typeof pos === "number" ? tr.doc.nodeAt(pos) : null;
            if (!node || node.type.name !== this.name) return false;
            tr.setNodeMarkup(pos as number, undefined, {
              ...node.attrs,
              ...taskStateAttrs(state),
            });
            return true;
          })
          .run();
      };

      // Vor dem Handler von TipTap, der nur an/aus kennt
      label.addEventListener(
        "change",
        (event) => {
          if (!editor.isEditable && this.options.onReadOnlyChecked) return;
          event.stopPropagation();
          if (editor.isEditable) setState(nextTaskState(taskState(current.attrs)));
          // Der Browser hat die Checkbox schon umgeschaltet: Anzeige an den Inhalt angleichen
          sync();
        },
        true,
      );
      // Rechtsklick oder langes Tippen: direkt teilweise erledigt (und wieder zurück)
      label.addEventListener("contextmenu", (event) => {
        if (!editor.isEditable) return;
        event.preventDefault();
        event.stopPropagation();
        setState(taskState(current.attrs) === "partial" ? "open" : "partial");
      });
      label.addEventListener("mouseenter", sync);
      sync();

      return {
        ...view,
        // Änderungen an der Checkbox selbst sind kein Inhalt, sonst zeichnet der Editor
        // den Eintrag beim Überfahren ständig neu
        ignoreMutation: (mutation: { type: string; target: globalThis.Node }) =>
          mutation.type !== "selection" && label.contains(mutation.target),
        update: (node: PMNode, ...rest: any[]) => {
          if (!view.update(node, ...rest)) return false;
          current = node;
          sync();
          return true;
        },
      };
    };
  },

  addInputRules() {
    return [
      ...(this.parent?.() ?? []),
      wrappingInputRule({
        find: PARTIAL_INPUT_REGEX,
        type: this.type,
        getAttributes: () => taskStateAttrs("partial"),
      }),
    ];
  },

  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      ...innermostItemShortcuts(this.editor, this.name, this.options.nested),
    };
  },
});
