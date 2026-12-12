// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Vorlesen auf geteilten Seiten: nur wenn beim Teilen "Vorlesen erlauben" an ist.
// Der Knopf sitzt neben "Seite kopieren"; ist Text markiert, wird nur dieser gelesen.
import { useEffect } from "react";
import { Button } from "@mantine/core";
import { IconPlayerStopFilled, IconVolume } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { atom, useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { readOnlyEditorAtom } from "@/features/editor/atoms/editor-atoms.ts";
import styles from "@/features/public-space/components/docs/docs.module.css";
import { ReadAloudHost } from "./read-aloud-controls";
import { readAloudEditor } from "./read-aloud";
import { readAloud, ttsSupported, useReadAloud } from "./speech";

/** Darf auf der gerade angezeigten geteilten Seite vorgelesen werden? */
export const shareReadAloudAtom = atom<{ allowed: boolean; title?: string | null }>({
  allowed: false,
});

/** Von der geteilten Seite eingebunden: schaltet Knopf + Leiste frei. */
export function ShareReadAloudHost({ allowed, title }: { allowed: boolean; title?: string | null }) {
  const setState = useSetAtom(shareReadAloudAtom);
  const editor = useAtomValue(readOnlyEditorAtom);
  useEffect(() => {
    setState({ allowed, title });
    return () => setState({ allowed: false });
  }, [allowed, title, setState]);
  // Freigabe abgeschaltet oder andere Seite: laufendes Vorlesen beenden
  useEffect(() => {
    if (!allowed) readAloud.stop();
  }, [allowed]);
  if (!allowed || !ttsSupported()) return null;
  return <ReadAloudHost editor={editor} />;
}

/** Knopf in der Aktionsleiste der geteilten Seite. */
export function ShareReadAloudButton() {
  const { t, i18n } = useTranslation();
  const { allowed, title } = useAtomValue(shareReadAloudAtom);
  const editor = useAtomValue(readOnlyEditorAtom);
  const s = useReadAloud();
  if (!allowed || !editor || !ttsSupported()) return null;

  const reading = s.status !== "idle";
  const start = () => {
    const sel = editor.isDestroyed ? null : editor.state.selection;
    const result = readAloudEditor(editor, {
      title,
      selectionOnly: !!sel && !sel.empty,
      uiLang: i18n.resolvedLanguage,
    });
    if (result === "unsupported") {
      notifications.show({
        color: "orange",
        message: t("This browser cannot read text aloud. Try a current Chrome, Edge, Firefox or Safari."),
      });
    } else if (result === "empty") {
      notifications.show({ message: t("There is no text to read aloud.") });
    }
  };

  return (
    <Button
      variant="default"
      size="compact-sm"
      className={styles.copyPageButton}
      // Markierung im Text beim Klick nicht verlieren
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => (reading ? readAloud.stop() : start())}
      leftSection={
        reading ? <IconPlayerStopFilled size={14} /> : <IconVolume size={14} stroke={1.8} />
      }
      title={reading ? undefined : t("Reads the selected text, or the whole page if nothing is selected")}
    >
      {reading ? t("Stop reading") : t("Read aloud")}
    </Button>
  );
}
