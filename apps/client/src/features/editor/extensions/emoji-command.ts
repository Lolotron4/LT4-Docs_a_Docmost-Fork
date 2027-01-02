import { Extension } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion, { SuggestionOptions } from "@tiptap/suggestion";
import renderEmojiItems from "../components/emoji-menu/render-emoji-items";
export const emojiMenuPluginKey = new PluginKey("emoji-command");

const Command = Extension.create({
  name: "emoji-command",

  addOptions() {
    return {
      suggestion: {
        char: ":",
        allow: ({ state, range }) => {
          const $from = state.doc.resolve(range.from);
          // Disable emoji menu inside code blocks
          if ($from.parent.type.name === "codeBlock") {
            return false;
          }
          return true;
        },
      } as Partial<SuggestionOptions>,
    };
  },

  addProseMirrorPlugins() {
    return [
      Suggestion({
        pluginKey: emojiMenuPluginKey,
        ...this.options.suggestion,
        editor: this.editor,
      }),
    ];
  },
});

const EmojiCommand = Command.configure({
  suggestion: {
    render: renderEmojiItems(emojiMenuPluginKey),
  },
});

export default EmojiCommand;
