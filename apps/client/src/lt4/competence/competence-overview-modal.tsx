// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Auswertung für alle, die die Seite bearbeiten dürfen: Klassenübersicht
 * (Personen × Kompetenzen), Verteilung pro Kompetenz und Einschätzung
 * einzelner Personen mit Rückmeldung.
 */
import { useMemo, useState } from "react";
import {
  ActionIcon,
  Box,
  Button,
  Group,
  Loader,
  Modal,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  TextInput,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import {
  IconArrowLeft,
  IconBell,
  IconChevronLeft,
  IconChevronRight,
  IconDownload,
  IconRefresh,
  IconSearch,
  IconTrash,
} from "@tabler/icons-react";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import clsx from "clsx";
import {
  type CompetenceAttributes,
  type CompetenceRating,
  type CompetenceRatingKind,
  competenceCsv,
  competenceLevelColor,
  competenceRatedCount,
  competenceStats,
  getCompetenceRating,
  latestCompetenceRatings,
  localDateString,
} from "@docmost/editor-ext";
import { CustomAvatar } from "@/components/ui/custom-avatar";
import CompetenceGrid, { LevelDot } from "./competence-grid";
import {
  type CompetenceOverview,
  type CompetencePerson,
  type CompetenceRef,
  competenceOverviewKey,
  getCompetenceOverview,
  notifyCompetence,
  rateCompetence,
  resetCompetence,
} from "./competence-service";
import { useCompetenceDraft } from "./use-competence-draft";
import classes from "./competence.module.css";

type Props = {
  opened: boolean;
  onClose: () => void;
  refIds: CompetenceRef;
  attrs: CompetenceAttributes;
};

export default function CompetenceOverviewModal({ opened, onClose, refIds, attrs }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: competenceOverviewKey(refIds),
    queryFn: () => getCompetenceOverview(refIds),
    enabled: opened,
  });
  const data = query.data;
  const [view, setView] = useState("people");
  const [search, setSearch] = useState("");
  const [onlyRated, setOnlyRated] = useState(false);
  const [personId, setPersonId] = useState<string | null>(null);

  const latest = useMemo(() => latestCompetenceRatings(data?.ratings ?? []), [data]);
  const people = useMemo(() => {
    const q = search.trim().toLowerCase();
    const withEntries = new Set((data?.ratings ?? []).filter((r) => r.levelId).map((r) => r.userId));
    return (data?.people ?? []).filter(
      (p) => (!q || p.name.toLowerCase().includes(q)) && (!onlyRated || withEntries.has(p.id)),
    );
  }, [data, search, onlyRated]);
  const index = people.findIndex((p) => p.id === personId);
  const person = data?.people.find((p) => p.id === personId) ?? null;

  const setRatings = (userId: string, ratings: CompetenceRating[]) =>
    queryClient.setQueryData(competenceOverviewKey(refIds), (old?: CompetenceOverview) =>
      old ? { ...old, ratings: [...old.ratings.filter((r) => r.userId !== userId), ...ratings] } : old,
    );

  function exportCsv() {
    const csv = competenceCsv(attrs, data?.ratings ?? [], people, [
      t("Name"),
      t("Area"),
      t("Competence"),
      t("Self-assessment"),
      t("Date"),
      t("Comment"),
      t("Teacher"),
      t("Date"),
      t("Feedback"),
    ]);
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    const safe = (attrs.title || "Kompetenzraster").replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60);
    a.download = `${safe}-${localDateString()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const confirmReset = (p?: CompetencePerson) =>
    modals.openConfirmModal({
      title: t("Delete assessments"),
      children: (
        <Text size="sm">
          {p
            ? t("Delete all assessments of {{name}} including history and feedback? This cannot be undone.", {
                name: p.name,
              })
            : t("Delete the assessments of all people including history and feedback? This cannot be undone.")}
        </Text>
      ),
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await resetCompetence(refIds, p?.id);
          await query.refetch();
        } catch {
          notifications.show({ color: "red", message: t("Could not delete the assessments") });
        }
      },
    });

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size="80rem"
      title={
        <Group gap="xs">
          <Text fw={600}>{t("Evaluation")}</Text>
          {attrs.title && <Text c="dimmed">· {attrs.title}</Text>}
        </Group>
      }
    >
      {query.isLoading && <Loader size="sm" />}
      {query.isError && !data && <Text c="red">{t("Could not load results.")}</Text>}
      {data && person && (
        <PersonDetail
          key={person.id}
          person={person}
          attrs={attrs}
          refIds={refIds}
          ratings={data.ratings}
          onSaved={(r) => setRatings(person.id, r)}
          onBack={() => setPersonId(null)}
          onPrev={index > 0 ? () => setPersonId(people[index - 1].id) : undefined}
          onNext={index >= 0 && index < people.length - 1 ? () => setPersonId(people[index + 1].id) : undefined}
          onReset={() => confirmReset(person)}
        />
      )}
      {data && !person && (
        <Stack gap="sm">
          <Group justify="space-between">
            <Group gap="sm">
              <SegmentedControl
                size="xs"
                value={view}
                onChange={(v) => setView(String(v))}
                data={[
                  { value: "people", label: t("People") },
                  { value: "competences", label: t("Competences") },
                ]}
              />
              <TextInput
                size="xs"
                leftSection={<IconSearch size={14} />}
                placeholder={t("Search")}
                aria-label={t("Search")}
                value={search}
                onChange={(e) => setSearch(e.currentTarget.value)}
              />
              <Switch
                size="xs"
                label={t("Only with entries")}
                checked={onlyRated}
                onChange={(e) => setOnlyRated(e.currentTarget.checked)}
              />
            </Group>
            <Group gap={4}>
              <Button
                size="compact-sm"
                variant="subtle"
                leftSection={<IconDownload size={14} />}
                onClick={exportCsv}
              >
                CSV
              </Button>
              <Tooltip label={t("Refresh")} withArrow>
                <ActionIcon variant="subtle" color="gray" aria-label={t("Refresh")} onClick={() => query.refetch()}>
                  <IconRefresh size={16} />
                </ActionIcon>
              </Tooltip>
              <Tooltip label={t("Delete assessments")} withArrow>
                <ActionIcon
                  variant="subtle"
                  color="red"
                  aria-label={t("Delete assessments")}
                  disabled={!data.ratings.length}
                  onClick={() => confirmReset()}
                >
                  <IconTrash size={16} />
                </ActionIcon>
              </Tooltip>
            </Group>
          </Group>

          <Group gap="md">
            {attrs.levels.map((l, i) => (
              <Group key={l.id} gap={5} wrap="nowrap">
                <LevelDot level={i} count={attrs.levels.length} />
                <Text size="xs">{l.name}</Text>
              </Group>
            ))}
            {view === "people" && (
              <Text size="xs" c="dimmed">
                {t("Circle: self-assessment · square: teacher · highlighted: they differ")}
              </Text>
            )}
          </Group>

          {people.length === 0 ? (
            <Text size="sm" c="dimmed">
              {t("No people found.")}
            </Text>
          ) : view === "people" ? (
            <Matrix attrs={attrs} people={people} latest={latest} onSelect={setPersonId} />
          ) : (
            <Distribution attrs={attrs} people={people} latest={latest} />
          )}
        </Stack>
      )}
    </Modal>
  );
}

type Latest = ReturnType<typeof latestCompetenceRatings>;

function Matrix(props: {
  attrs: CompetenceAttributes;
  people: CompetencePerson[];
  latest: Latest;
  onSelect: (id: string) => void;
}) {
  const { attrs, people, latest, onSelect } = props;
  const { t } = useTranslation();
  const n = attrs.levels.length;
  const levelOf = (userId: string, kind: CompetenceRatingKind, rowId: string) => {
    const id = getCompetenceRating(latest, userId, kind, rowId)?.levelId;
    return id ? attrs.levels.findIndex((l) => l.id === id) : -1;
  };
  return (
    <div className={classes.matrixWrap}>
      <table className={classes.matrix}>
        <thead>
          <tr>
            <th className={classes.matrixName}>{t("Person")}</th>
            {attrs.rows.map((r, i) => (
              <Tooltip key={r.id} label={r.area ? `${r.area}: ${r.text}` : r.text} multiline maw={320} withArrow>
                <th>
                  <span className={classes.matrixHead}>
                    {i + 1}. {r.text}
                  </span>
                </th>
              </Tooltip>
            ))}
            <th>{t("Assessed")}</th>
          </tr>
        </thead>
        <tbody>
          {people.map((p) => (
            <tr key={p.id}>
              <td className={classes.matrixName}>
                <UnstyledButton className={classes.personButton} onClick={() => onSelect(p.id)}>
                  <CustomAvatar avatarUrl={p.avatarUrl} name={p.name} size={22} />
                  <Text size="sm" truncate="end">
                    {p.name}
                  </Text>
                </UnstyledButton>
              </td>
              {attrs.rows.map((r) => {
                const self = levelOf(p.id, "self", r.id);
                const teacher = levelOf(p.id, "teacher", r.id);
                const differs = self >= 0 && teacher >= 0 && self !== teacher;
                return (
                  <td key={r.id} className={clsx(differs && classes.differs)}>
                    <Group gap={3} wrap="nowrap" justify="center">
                      {self >= 0 && (
                        <LevelDot
                          level={self}
                          count={n}
                          label={`${t("Self-assessment")}: ${attrs.levels[self].name}`}
                        />
                      )}
                      {teacher >= 0 && (
                        <LevelDot
                          level={teacher}
                          count={n}
                          outline
                          label={`${t("Teacher")}: ${attrs.levels[teacher].name}`}
                        />
                      )}
                      {self < 0 && teacher < 0 && (
                        <Text span size="xs" c="dimmed">
                          –
                        </Text>
                      )}
                    </Group>
                  </td>
                );
              })}
              <td>
                <Text size="xs" ta="center">
                  {competenceRatedCount(attrs, latest, p.id, "self")}/{attrs.rows.length}
                </Text>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Distribution(props: { attrs: CompetenceAttributes; people: CompetencePerson[]; latest: Latest }) {
  const { attrs, people, latest } = props;
  const { t, i18n } = useTranslation();
  const [kind, setKind] = useState<CompetenceRatingKind>("self");
  const stats = useMemo(
    () => competenceStats(attrs, latest, people.map((p) => p.id), kind),
    [attrs, latest, people, kind],
  );
  const n = attrs.levels.length;
  return (
    <Stack gap="xs">
      <Group>
        <SegmentedControl
          size="xs"
          value={kind}
          onChange={(v) => setKind(v as CompetenceRatingKind)}
          data={[
            { value: "self", label: t("Self-assessment") },
            { value: "teacher", label: t("Teacher") },
          ]}
        />
      </Group>
      {attrs.rows.map((r, i) => {
        const s = stats[i];
        return (
          <Box key={r.id} className={classes.distRow}>
            <Box>
              {r.area && (
                <Text size="xs" c="dimmed">
                  {r.area}
                </Text>
              )}
              <Text size="sm">{r.text}</Text>
            </Box>
            <div className={classes.bar}>
              {s.counts.map((c, li) =>
                c > 0 ? (
                  <Tooltip key={li} label={`${attrs.levels[li].name}: ${c}`} withArrow>
                    <span
                      className={classes.barPart}
                      style={{
                        flexGrow: c,
                        ["--lt4-level" as any]: `var(--mantine-color-${competenceLevelColor(li, n)}-5)`,
                      }}
                    >
                      {c}
                    </span>
                  </Tooltip>
                ) : null,
              )}
            </div>
            <Text size="xs" c="dimmed" ta="right">
              {s.average === null
                ? t("No entries")
                : t("Ø {{average}} · {{count}} people", {
                    average: s.average.toLocaleString(i18n.resolvedLanguage || "de-DE", {
                      maximumFractionDigits: 1,
                    }),
                    count: s.rated,
                  })}
            </Text>
          </Box>
        );
      })}
    </Stack>
  );
}

function PersonDetail(props: {
  person: CompetencePerson;
  attrs: CompetenceAttributes;
  refIds: CompetenceRef;
  ratings: CompetenceRating[];
  onSaved: (ratings: CompetenceRating[]) => void;
  onBack: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onReset: () => void;
}) {
  const { person, attrs, refIds, onSaved, onBack, onPrev, onNext, onReset } = props;
  const { t } = useTranslation();
  const [notified, setNotified] = useState(false);
  const own = useMemo(() => props.ratings.filter((r) => r.userId === person.id), [props.ratings, person.id]);
  const draft = useCompetenceDraft({
    ratings: own,
    userId: person.id,
    kind: "teacher",
    save: async (entries) => {
      onSaved((await rateCompetence(refIds, person.id, entries)).ratings);
      setNotified(false);
    },
    onError: () => notifications.show({ color: "red", message: t("Could not save") }),
  });
  const hasFeedback = draft.ratings.some((r) => r.kind === "teacher");

  async function notify() {
    try {
      await notifyCompetence(refIds, person.id);
      setNotified(true);
      notifications.show({ message: t("{{name}} was notified", { name: person.name }) });
    } catch {
      notifications.show({ color: "red", message: t("Could not send the notification") });
    }
  }

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Group gap="xs">
          <Button size="compact-sm" variant="subtle" leftSection={<IconArrowLeft size={14} />} onClick={onBack}>
            {t("All people")}
          </Button>
          <CustomAvatar avatarUrl={person.avatarUrl} name={person.name} size={26} />
          <Text fw={600}>{person.name}</Text>
          <ActionIcon variant="subtle" color="gray" disabled={!onPrev} onClick={onPrev} aria-label={t("Previous person")}>
            <IconChevronLeft size={16} />
          </ActionIcon>
          <ActionIcon variant="subtle" color="gray" disabled={!onNext} onClick={onNext} aria-label={t("Next person")}>
            <IconChevronRight size={16} />
          </ActionIcon>
        </Group>
        <Group gap={4}>
          {attrs.teacherVisibility !== "never" && (
            <Button
              size="compact-sm"
              variant="light"
              leftSection={<IconBell size={14} />}
              disabled={!hasFeedback || draft.saving || notified}
              onClick={notify}
            >
              {notified ? t("Notified") : t("Notify person")}
            </Button>
          )}
          <Tooltip label={t("Delete assessments")} withArrow>
            <ActionIcon
              variant="subtle"
              color="red"
              disabled={!own.length}
              aria-label={t("Delete assessments")}
              onClick={onReset}
            >
              <IconTrash size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Group>
      <Text size="xs" c="dimmed">
        {attrs.teacherVisibility === "never"
          ? t("Click a level to add your assessment. Learners do not see it.")
          : attrs.teacherVisibility === "always"
            ? t("Click a level to add your assessment. Learners see it immediately.")
            : t("Click a level to add your assessment. Learners see it for each competence as soon as they have assessed themselves.")}
      </Text>
      <CompetenceGrid
        attrs={attrs}
        ratings={draft.ratings}
        userId={person.id}
        editKind="teacher"
        teacherView
        allowComment
        onChange={draft.change}
      />
    </Stack>
  );
}
