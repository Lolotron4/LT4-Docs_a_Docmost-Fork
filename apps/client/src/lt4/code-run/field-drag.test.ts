// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { describe, expect, it, vi } from "vitest";
import { lt4FieldDragStop, stopFieldDragStart } from "@docmost/editor-ext";

function ev(type: string, target: EventTarget) {
  return { type, target } as unknown as Event;
}

describe("Text in Block-Feldern ziehen", () => {
  const block = document.createElement("div");
  const textarea = document.createElement("textarea");
  const header = document.createElement("div");
  block.append(textarea, header);
  document.body.append(block);

  it("Ziehen aus dem Textfeld bleibt beim Browser, nicht bei ProseMirror", () => {
    expect(lt4FieldDragStop(ev("dragstart", textarea))).toBe(true);
    expect(lt4FieldDragStop(ev("dragover", textarea))).toBe(true);
    expect(lt4FieldDragStop(ev("drop", textarea))).toBe(true);
    // Ablegen außerhalb des Feldes: normale Regeln des Blocks
    expect(lt4FieldDragStop(ev("drop", header))).toBeNull();
    expect(lt4FieldDragStop(ev("dragend", textarea))).toBe(true);
  });

  it("Block verschieben (Ziehen außerhalb von Feldern) bleibt unverändert", () => {
    expect(lt4FieldDragStop(ev("dragstart", header))).toBeNull();
    expect(lt4FieldDragStop(ev("drop", textarea))).toBeNull();
    expect(lt4FieldDragStop(ev("mousedown", textarea))).toBeNull();
  });

  it("Block ist nicht ziehbar, solange die Maus im Textfeld gedrückt ist", () => {
    const pm = document.createElement("div");
    pm.className = "ProseMirror";
    const nodeView = document.createElement("div");
    nodeView.draggable = true;
    const field = document.createElement("textarea");
    nodeView.append(field);
    pm.append(nodeView);
    document.body.append(pm);
    expect(lt4FieldDragStop(ev("mousedown", field))).toBeNull();
    expect(nodeView.draggable).toBe(false);
    document.dispatchEvent(new MouseEvent("mouseup"));
    expect(nodeView.draggable).toBe(true);
  });

  it("Tiptap-Zieh-Bild nur ohne Textfeld", () => {
    const stop = vi.fn();
    stopFieldDragStart({ target: textarea, stopPropagation: stop });
    stopFieldDragStart({ target: header, stopPropagation: stop });
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
