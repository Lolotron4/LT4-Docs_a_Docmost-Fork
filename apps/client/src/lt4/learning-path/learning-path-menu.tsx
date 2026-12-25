// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Lernpfade: Menüeintrag und Schloss in der Seitenleiste (getrennt von den Dialogen,
// weil die Seitenleiste auf jeder Seite geladen wird).
import { Menu, Tooltip } from "@mantine/core";
import { IconCheck, IconLock, IconRoute } from "@tabler/icons-react";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { useLearningPathPageState, useLearningPathSpaceState } from "./learning-path-service";
import { learningPathModalAtom } from "./learning-path-ui";

/** Eintrag im Seitenmenü "…". */
export function LearningPathMenuItem({ pageId, readOnly }: { pageId?: string; readOnly: boolean }) {
  const { t } = useTranslation();
  const setModal = useSetAtom(learningPathModalAtom);
  const { data } = useLearningPathPageState(pageId);
  if (!pageId) return null;
  const path = data?.path;
  // Auf einem Schritt öffnet der Eintrag die Einstellungen der Startseite
  const target = path && data?.role !== "start" ? path.parent.id : pageId;
  const allowed = path ? !!data?.canManage : !readOnly;
  if (!allowed) return null;
  return (
    <Menu.Item leftSection={<IconRoute size={16} />} onClick={() => setModal({ kind: "settings", pageId: target })}>
      {path ? t("Learning path settings") : t("Create learning path")}
    </Menu.Item>
  );
}

/** Schloss / Haken hinter dem Seitentitel in der Seitenleiste. */
export function LearningPathTreeIcon({ pageId, spaceId }: { pageId: string; spaceId?: string }) {
  const { t } = useTranslation();
  const { data } = useLearningPathSpaceState(spaceId);
  if (!data) return null;
  if (data.locked.includes(pageId)) {
    return (
      <Tooltip label={t("Locked in the learning path")} withArrow>
        <IconLock size={13} style={{ flexShrink: 0, marginLeft: 4, opacity: 0.6 }} aria-label={t("Locked")} />
      </Tooltip>
    );
  }
  if (data.passed.includes(pageId)) {
    return <IconCheck size={13} color="var(--mantine-color-green-6)" style={{ flexShrink: 0, marginLeft: 4 }} aria-label={t("Completed")} />;
  }
  if (data.parents.includes(pageId)) {
    return (
      <Tooltip label={t("Learning path")} withArrow>
        <IconRoute size={13} style={{ flexShrink: 0, marginLeft: 4, opacity: 0.6 }} aria-label={t("Learning path")} />
      </Tooltip>
    );
  }
  return null;
}
