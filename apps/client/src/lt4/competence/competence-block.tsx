// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Kompetenzraster-Block (Web-App und Client-App): Kopfzeile, Raster mit der
 * eigenen Einschätzung und Bearbeiten-Dialog. Die Auswertung für Lehrkräfte
 * gibt es nur in der Web-App (renderOverview).
 */
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActionIcon, Button, Group, Progress, Text, Tooltip } from "@mantine/core";
import { IconChartBar, IconPencil, IconTargetArrow } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import {
  type CompetenceAttributes,
  competenceRatedCount,
  latestCompetenceRatings,
} from "@docmost/editor-ext";
import clozeClasses from "../cloze/cloze.module.css";
import type { CompetenceBackend, CompetenceState } from "./competence-types";
import CompetenceGrid from "./competence-grid";
import CompetenceEditModal from "./competence-edit-modal";
import { useCompetenceDraft } from "./use-competence-draft";
import classes from "./competence.module.css";

type Props = {
  attrs: CompetenceAttributes;
  updateAttributes: (attrs: Partial<CompetenceAttributes>) => void;
  /** Raster ändern */
  canEdit: boolean;
  backend: CompetenceBackend;
  autoOpen?: boolean;
  renderOverview?: (props: { opened: boolean; onClose: () => void }) => ReactNode;
};

const EMPTY: CompetenceState = { canManage: false, saved: true, ratings: [] };

export default function CompetenceBlock(props: Props) {
  const { attrs, updateAttributes, canEdit, backend, autoOpen, renderOverview } = props;
  const { t } = useTranslation();
  const [state, setState] = useState<CompetenceState>(EMPTY);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [editOpen, setEditOpen] = useState(!!autoOpen);
  const [overviewOpen, setOverviewOpen] = useState(false);
  // Antworten eines alten Ladevorgangs nicht über neuere Einträge legen
  const version = useRef(0);

  const reload = useCallback(() => {
    const v = ++version.current;
    backend
      .load()
      .then((s) => {
        if (version.current !== v) return;
        setState(s);
        setStatus("ready");
      })
      .catch(() => {
        if (version.current === v) setStatus((cur) => (cur === "ready" ? cur : "error"));
      });
  }, [backend]);

  useEffect(() => {
    setState(EMPTY);
    setStatus("loading");
    reload();
    return () => {
      version.current += 1;
    };
  }, [reload]);

  // Rückmeldungen der Lehrkraft beim Zurückkehren in den Tab zeigen
  useEffect(() => {
    if (backend.local) return;
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [backend.local, reload]);

  const draft = useCompetenceDraft({
    ratings: state.ratings,
    userId: backend.userId,
    kind: "self",
    save: async (entries) => {
      const res = await backend.save(entries);
      version.current += 1;
      setState((s) => ({ ...s, ...res }));
    },
    onError: (err) =>
      notifications.show({
        color: "red",
        message:
          err?.response?.status === 404
            ? t("The grid was only just changed and is still being saved. Please try again in a few seconds.")
            : t("Could not save"),
      }),
  });

  const rated = useMemo(
    () => competenceRatedCount(attrs, latestCompetenceRatings(draft.ratings), backend.userId, "self"),
    [attrs, draft.ratings, backend.userId],
  );
  const total = attrs.rows.length;
  const canRate = status === "ready";

  return (
    <>
      <Group justify="space-between" wrap="nowrap" className={clozeClasses.header}>
        <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
          <IconTargetArrow size={18} className={clozeClasses.headerIcon} />
          <Text fw={600}>{attrs.title || t("Competence grid")}</Text>
        </Group>
        <Group gap={6} wrap="nowrap" className={classes.noPrint} data-competence-interactive>
          {state.canManage && renderOverview && total > 0 && (
            <Button
              size="compact-sm"
              variant="light"
              leftSection={<IconChartBar size={15} />}
              onClick={() => setOverviewOpen(true)}
            >
              {t("Evaluation")}
            </Button>
          )}
          {canEdit && (
            <Tooltip label={t("Edit")} withArrow>
              <ActionIcon variant="subtle" color="gray" onClick={() => setEditOpen(true)} aria-label={t("Edit")}>
                <IconPencil size={18} />
              </ActionIcon>
            </Tooltip>
          )}
        </Group>
      </Group>

      {attrs.description.trim() && (
        <Text size="sm" mb="sm" className={clozeClasses.preWrap}>
          {attrs.description}
        </Text>
      )}

      {total === 0 ? (
        <Group gap="sm">
          <Text size="sm" c="dimmed">
            {t("No competences yet.")}
          </Text>
          {canEdit && (
            <Button size="xs" variant="light" onClick={() => setEditOpen(true)}>
              {t("Add competences")}
            </Button>
          )}
        </Group>
      ) : (
        <>
          <CompetenceGrid
            attrs={attrs}
            ratings={draft.ratings}
            userId={backend.userId}
            editKind={canRate ? "self" : null}
            allowComment={attrs.allowComment}
            onChange={draft.change}
          />
          <Group gap="sm" mt="sm" className={classes.noPrint}>
            <Progress
              value={(rated / total) * 100}
              w={120}
              size="sm"
              aria-label={t("{{count}} of {{total}} assessed", { count: rated, total })}
            />
            <Text size="xs" c="dimmed">
              {t("{{count}} of {{total}} assessed", { count: rated, total })}
            </Text>
            <Text size="xs" c={status === "error" ? "red" : "dimmed"}>
              {status === "error"
                ? t("Your assessments could not be loaded.")
                : backend.local
                  ? t("Saved only on this device.")
                  : t("Visible to you and everyone who can edit this page.")}
            </Text>
            {status === "error" && (
              <Button size="compact-xs" variant="subtle" onClick={reload}>
                {t("Try again")}
              </Button>
            )}
          </Group>
        </>
      )}

      {editOpen && (
        <CompetenceEditModal
          attrs={attrs}
          onClose={() => setEditOpen(false)}
          onSave={(a) => {
            updateAttributes(a);
            setEditOpen(false);
          }}
        />
      )}
      {renderOverview?.({
        opened: overviewOpen,
        onClose: () => {
          setOverviewOpen(false);
          reload();
        },
      })}
    </>
  );
}
