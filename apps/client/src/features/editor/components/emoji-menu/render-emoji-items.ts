import { ReactRenderer, useEditor } from "@tiptap/react";
import type { PluginKey } from "@tiptap/pm/state";
import type { Range } from "@tiptap/core";
import { exitSuggestion } from "@tiptap/suggestion";
import EmojiList from "./emoji-list";
import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
} from "@floating-ui/dom";

const renderEmojiItems = (pluginKey: PluginKey) => () => {
  let component: ReactRenderer | null = null;
  let popup: HTMLDivElement | null = null;
  let cleanup: (() => void) | null = null;
  let getReferenceClientRect: (() => DOMRect) | null = null;

  const destroy = () => {
    if (cleanup) {
      cleanup();
      cleanup = null;
    }

    if (popup) {
      popup.remove();
      popup = null;
    }

    if (component) {
      component.destroy();
      component = null;
    }
  };

  return {
    onBeforeStart: (props: {
      editor: ReturnType<typeof useEditor>;
      range: Range;
      query: string;
      clientRect: () => DOMRect;
    }) => {
      component = new ReactRenderer(EmojiList, {
        props: {
          editor: props.editor,
          range: props.range,
          query: props.query,
          close: () => exitSuggestion(props.editor.view, pluginKey),
        },
        editor: props.editor,
      });

      if (!props.clientRect) {
        return;
      }

      getReferenceClientRect = props.clientRect;
      popup = document.createElement("div");
      popup.style.zIndex = "9999";
      popup.style.position = "absolute";
      popup.style.top = "0";
      popup.style.left = "0";
      popup.appendChild(component.element);
      document.body.appendChild(popup);

      const virtualElement = {
        getBoundingClientRect: () => {
          return getReferenceClientRect
            ? getReferenceClientRect()
            : new DOMRect(0, 0, 0, 0);
        },
      };

      cleanup = autoUpdate(virtualElement, popup, () => {
        if (!popup) return;

        computePosition(virtualElement, popup, {
          placement: "bottom-start",
          middleware: [offset(10), flip(), shift()],
        }).then(({ x, y }) => {
          if (!popup) return;

          Object.assign(popup.style, {
            transform: `translate(${x}px, ${y}px)`,
          });
        });
      });
    },
    onStart: (props: {
      editor: ReturnType<typeof useEditor>;
      range: Range;
      query: string;
      clientRect: () => DOMRect;
    }) => {
      component?.updateProps({ range: props.range, query: props.query });

      if (props.clientRect) {
        getReferenceClientRect = props.clientRect;
      }
    },
    onUpdate: (props: {
      editor: ReturnType<typeof useEditor>;
      range: Range;
      query: string;
      clientRect: () => DOMRect;
    }) => {
      component?.updateProps({ range: props.range, query: props.query });

      if (props.clientRect) {
        getReferenceClientRect = props.clientRect;
      }
    },
    onExit: () => {
      destroy();
    },
  };
};

export default renderEmojiItems;
