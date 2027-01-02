// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Emoji-Menü nach dem Doppelpunkt: derselbe Wähler wie im Freunde-Chat. Der Cursor
// bleibt im Text, das Getippte landet zusätzlich in der Suche des Wählers.
import { Suspense, useEffect, useRef } from "react";
import type { Editor, Range } from "@tiptap/core";
import { Loader, Paper } from "@mantine/core";
import { EmojiPanel } from "@/components/ui/emoji-picker";

type Props = {
  editor: Editor;
  range: Range;
  query?: string;
  close: () => void;
};

const MENU_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter"];

export default function EmojiList({ editor, range, query = "", close }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef({ range, query, close });
  latest.current = { range, query, close };
  const picked = useRef(false);

  const search = () =>
    box.current
      ?.querySelector("em-emoji-picker")
      ?.shadowRoot?.querySelector<HTMLInputElement>('input[type="search"]');

  // Getipptes in die Suche übernehmen, auch wenn der Wähler erst noch lädt
  useEffect(() => {
    let frame = 0;
    const apply = () => {
      const input = search();
      if (!input) {
        frame = requestAnimationFrame(apply);
        return;
      }
      if (input.value === query) return;
      input.value = query;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    apply();
    return () => cancelAnimationFrame(frame);
  }, [query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const target = e.target as Node;
      const inPicker = !!box.current?.contains(target);
      if (!inPicker && !editor.view.dom.contains(target)) return;

      if (inPicker) {
        // Ereignisse aus dem Shadow DOM melden nur das Element <em-emoji-picker>
        const field = e.composedPath()[0] === search();
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopImmediatePropagation();
          latest.current.close();
          editor.commands.focus();
        } else if (!field && (e.key.length === 1 || e.key === "Backspace") && !e.ctrlKey && !e.metaKey && e.key !== " ") {
          // Nach den Pfeiltasten weitertippen: Der Buchstabe gehört wieder in den Text
          editor.view.focus();
        }
        return;
      }

      if (!MENU_KEYS.includes(e.key) || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      const input = search();
      if (!input) return;
      const copy = new KeyboardEvent("keydown", { key: e.key, bubbles: true, cancelable: true });
      picked.current = false;
      input.dispatchEvent(copy);
      // Ohne Auswahl behält Enter seine normale Wirkung, ebenso Pfeile ohne Ziel
      if (e.key === "Enter" ? picked.current : copy.defaultPrevented) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [editor]);

  // Klick daneben schließt das Menü, der Doppelpunkt bleibt stehen
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) latest.current.close();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, []);

  return (
    <div ref={box} data-emoji-menu>
      <Suspense
        fallback={
          <Paper withBorder shadow="md" p="xs">
            <Loader size="xs" type="dots" />
          </Paper>
        }
      >
        <EmojiPanel
          onEmojiSelect={(emoji: { native: string }) => {
            picked.current = true;
            editor.chain().focus().deleteRange(latest.current.range).insertContent(emoji.native + " ").run();
          }}
        />
      </Suspense>
    </div>
  );
}
