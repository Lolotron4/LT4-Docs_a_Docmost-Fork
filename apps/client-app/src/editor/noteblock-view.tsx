// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Notenblock-Musik (Knoten "noteblock") wie in der Web-Version, komplett
// offline. Dateien (.nbs, .wav) landen über den Speichern-Dialog des Systems.
import type { NodeViewProps } from "@tiptap/react";
import { save } from "@tauri-apps/plugin-dialog";
import { notifications } from "@mantine/notifications";
import NoteblockBlock from "../../../client/src/lt4/noteblock/noteblock-block";
import { bytesToBase64, errorText, exportWrite } from "../lib/native";

async function saveFile(blob: Blob, fileName: string) {
  const ext = fileName.split(".").pop() || "nbs";
  try {
    const path = await save({
      title: "Musik speichern",
      defaultPath: fileName,
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
    });
    if (!path) return;
    await exportWrite(path, bytesToBase64(new Uint8Array(await blob.arrayBuffer())));
    notifications.show({ message: "Datei gespeichert." });
  } catch (err) {
    notifications.show({ color: "red", message: `Speichern fehlgeschlagen: ${errorText(err)}` });
  }
}

export default function NoteblockView(props: NodeViewProps) {
  return <NoteblockBlock {...props} onDownload={saveFile} />;
}
