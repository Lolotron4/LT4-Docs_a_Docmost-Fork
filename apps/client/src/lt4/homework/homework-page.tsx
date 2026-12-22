// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Hausaufgaben-Kalender: Monat, Woche und Liste. Zeigt auf Wunsch auch Fristen aus
// "Abgaben" und "Meine Aufgaben", damit alles Fällige an einer Stelle steht.
import { DragEvent, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ActionIcon,
  Button,
  Checkbox,
  Container,
  Group,
  Loader,
  Popover,
  SegmentedControl,
  Select,
  Stack,
  Text,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { useDatesContext } from "@mantine/dates";
import { useLocalStorage, useMediaQuery } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import { IconAdjustments, IconBook2, IconChevronLeft, IconChevronRight, IconPlus } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { buildPageUrl } from "@/features/page/page.utils.ts";
import { useAssignmentTodo } from "@/lt4/assignment/assignment-ui";
import { useTasks } from "@/lt4/tasks/task-service";
import { HomeworkDetail } from "./homework-detail";
import { HomeworkForm } from "./homework-form";
import { ItemChip, ItemRow, itemColors } from "./homework-items";
import { IHomework, useHomework, useHomeworkOptions, useMoveHomework } from "./homework-service";
import { HomeworkSettings } from "./homework-settings";
import {
  byDay,
  CalendarItem,
  dayOf,
  isDay,
  monthDays,
  shiftDays,
  shiftMonth,
  toDate,
  weekDays,
} from "./homework-utils";
import classes from "./homework.module.css";

type View = "month" | "week" | "list";
type Filters = { tasks: boolean; assignments: boolean; hideDone: boolean; allGroups: boolean };

const MAX_PER_DAY = 4;
/** Liste: so weit zurück werden offene Hausaufgaben als überfällig gezeigt */
const OVERDUE_DAYS = 30;
const LIST_DAYS = 180;
const DEFAULT_FILTERS: Filters = { tasks: true, assignments: true, hideDone: false, allGroups: false };

const targetKey = (h: IHomework) => (h.groupId ? `g:${h.groupId}` : h.spaceId ? `s:${h.spaceId}` : "me");

export default function HomeworkPage() {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const narrow = useMediaQuery("(max-width: 48em)", undefined, { getInitialValueInEffect: false }) ?? false;
  const firstDayOfWeek = useDatesContext().getFirstDayOfWeek();
  const today = dayOf(new Date());

  const [storedView, setView] = useLocalStorage<View | "">({ key: "lt4-homework-view", defaultValue: "" });
  const [filters, setFilters] = useLocalStorage<Filters>({
    key: "lt4-homework-filters",
    defaultValue: DEFAULT_FILTERS,
    getInitialValueInEffect: false,
  });
  const [target, setTarget] = useState<string | null>(null);
  const [form, setForm] = useState<{ entry: IHomework | null; day: string } | null>(null);

  // Aus einer Benachrichtigung: ?date=...&id=...
  const dateParam = params.get("date");
  const day = isDay(dateParam) ? dateParam : today;
  const openId = params.get("id");
  const view: View = storedView || (narrow ? "list" : "month");
  // Sieben Spalten passen nicht auf ein Handy
  const effectiveView: View = narrow && view === "week" ? "list" : view;

  const setDay = (value: string) => setParams({ date: value }, { replace: true });
  const openEntry = (item: CalendarItem) => setParams({ date: item.day, id: item.homework!.id }, { replace: true });
  const closeEntry = () => setDay(day);

  const days = effectiveView === "week" ? weekDays(day, firstDayOfWeek) : monthDays(day, firstDayOfWeek);
  // Liste ab heute; ein Tag aus einer Benachrichtigung zählt mit, solange der Zeitraum erlaubt bleibt
  const listFrom = shiftDays(today, -OVERDUE_DAYS);
  const from = effectiveView !== "list" ? days[0] : day < listFrom && day > shiftDays(today, -200) ? day : listFrom;
  const to = effectiveView === "list" ? shiftDays(today, LIST_DAYS) : days[days.length - 1];

  const { data: options } = useHomeworkOptions();
  const showAllGroups = filters.allGroups && !!options?.canManageAll;
  const { data, isLoading } = useHomework(from, to, showAllGroups);
  const { data: tasks } = useTasks("mine", "open");
  const { data: assignments } = useAssignmentTodo();
  const move = useMoveHomework();

  const homework = useMemo(() => data?.items ?? [], [data]);

  const targets = useMemo(() => {
    const names = new Map<string, string>([["me", t("Just me")]]);
    for (const s of options?.spaces ?? []) names.set(`s:${s.id}`, s.name);
    for (const h of homework) if (h.targetName) names.set(targetKey(h), h.targetName);
    if (target && !names.has(target)) names.set(target, "…");
    return [...names].map(([value, label]) => ({ value, label }));
  }, [homework, options, target, t]);

  const items = useMemo(() => {
    const list: CalendarItem[] = homework
      .filter((h) => !target || targetKey(h) === target)
      .map((h) => ({
        key: h.id,
        kind: h.kind,
        day: h.dueDate,
        time: h.dueTime,
        title: h.title,
        subject: h.subject,
        context: h.targetName,
        color: h.color,
        done: h.done,
        homework: h,
      }));
    // Fristen gehören zu keiner Gruppe aus der Auswahl
    if (filters.tasks && !target) {
      for (const task of tasks?.items ?? []) {
        if (!task.dueDate) continue;
        list.push({
          key: `t:${task.id}`,
          kind: "task",
          day: task.dueDate,
          time: null,
          title: task.text || t("Untitled task"),
          subject: null,
          context: task.pageTitle,
          color: "gray",
          done: false,
          href: buildPageUrl(task.spaceSlug, task.pageSlugId, task.pageTitle ?? undefined),
        });
      }
    }
    if (filters.assignments && !target) {
      for (const a of assignments?.items ?? []) {
        const due = new Date(a.dueAt);
        list.push({
          key: `a:${a.id}`,
          kind: "assignment",
          day: dayOf(due),
          time: `${String(due.getHours()).padStart(2, "0")}:${String(due.getMinutes()).padStart(2, "0")}`,
          title: a.title,
          subject: null,
          context: a.groupName ?? a.spaceName,
          color: "gray",
          done: a.state === "submitted" || a.state === "locked",
          href: buildPageUrl(a.spaceSlug, a.pageSlugId, a.pageTitle ?? undefined),
        });
      }
    }
    return list.filter((i) => i.day >= from && i.day <= to && !(filters.hideDone && i.done));
  }, [homework, tasks, assignments, filters, target, from, to, t]);

  const grouped = useMemo(() => byDay(items), [items]);
  const opened = openId ? homework.find((h) => h.id === openId) : undefined;

  const dropOn = (id: string, dueDate: string) => {
    const entry = homework.find((h) => h.id === id);
    if (!entry || entry.dueDate === dueDate) return;
    if (!entry.groupId && !entry.spaceId) {
      move.mutate({ id, dueDate });
      return;
    }
    modals.openConfirmModal({
      title: t("Move entry?"),
      children: (
        <Text size="sm">
          {t("“{{title}}” moves to {{date}} for everyone. They are notified.", {
            title: entry.title,
            date: toDate(dueDate).toLocaleDateString(i18n.language, { weekday: "long", day: "numeric", month: "long" }),
            interpolation: { escapeValue: false },
          })}
        </Text>
      ),
      labels: { confirm: t("Move"), cancel: t("Cancel") },
      onConfirm: () => move.mutate({ id, dueDate }),
    });
  };

  const step = (n: number) => setDay(effectiveView === "week" ? shiftDays(day, 7 * n) : shiftMonth(day, n));
  const heading =
    effectiveView === "week"
      ? new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "short", year: "numeric" }).formatRange(
          toDate(days[0]),
          toDate(days[6]),
        )
      : toDate(day).toLocaleDateString(i18n.language, { month: "long", year: "numeric" });

  const filterBox = (key: keyof Filters, label: string) => (
    <Checkbox
      label={label}
      checked={filters[key]}
      onChange={(e) => setFilters({ ...filters, [key]: e.currentTarget.checked })}
    />
  );

  return (
    <Container size={1200} py="lg">
      <DocumentTitle title={t("Homework calendar")} />
      <Group justify="space-between" mb="md" gap="sm">
        <Title order={3}>{t("Homework calendar")}</Title>
        <Group gap="xs">
          {options && <HomeworkSettings settings={options.settings} />}
          <Button
            leftSection={<IconPlus size={16} />}
            disabled={!options}
            onClick={() => setForm({ entry: null, day: day > today ? day : shiftDays(today, 1) })}
          >
            {t("New entry")}
          </Button>
        </Group>
      </Group>

      <Group justify="space-between" mb="md" gap="sm">
        {effectiveView === "list" ? (
          <span />
        ) : (
          <Group gap={4}>
            <ActionIcon variant="subtle" color="gray" onClick={() => step(-1)} aria-label={t("Previous")}>
              <IconChevronLeft size={18} />
            </ActionIcon>
            <Button size="compact-sm" variant="default" onClick={() => setDay(today)}>
              {t("Today")}
            </Button>
            <ActionIcon variant="subtle" color="gray" onClick={() => step(1)} aria-label={t("Next")}>
              <IconChevronRight size={18} />
            </ActionIcon>
            <Text fw={600} size="lg" ml="xs">
              {heading}
            </Text>
          </Group>
        )}
        <Group gap="xs">
          <Select
            size="sm"
            w={230}
            clearable
            placeholder={t("All groups and spaces")}
            aria-label={t("Visible to")}
            data={targets}
            value={target}
            onChange={(v) => setTarget(v)}
          />
          <Popover position="bottom-end" withinPortal>
            <Popover.Target>
              <ActionIcon variant="default" size={36} aria-label={t("Display")}>
                <IconAdjustments size={18} />
              </ActionIcon>
            </Popover.Target>
            <Popover.Dropdown>
              <Stack gap="xs">
                {filterBox("assignments", t("Show assignment deadlines"))}
                {filterBox("tasks", t("Show my tasks with a due date"))}
                {filterBox("hideDone", t("Hide completed"))}
                {options?.canManageAll && filterBox("allGroups", t("Also groups I am not in"))}
              </Stack>
            </Popover.Dropdown>
          </Popover>
          <SegmentedControl
            value={effectiveView}
            onChange={(v) => setView(v as View)}
            data={[
              { value: "month", label: t("Month") },
              ...(narrow ? [] : [{ value: "week", label: t("Week") }]),
              { value: "list", label: t("List") },
            ]}
          />
        </Group>
      </Group>

      {data?.truncated && (
        <Text size="sm" c="orange" mb="sm">
          {t("Too many entries, not all are shown.")}
        </Text>
      )}
      {isLoading ? (
        <Group justify="center" p="xl">
          <Loader size="sm" />
        </Group>
      ) : effectiveView === "list" ? (
        <ListView grouped={grouped} today={today} onOpen={openEntry} />
      ) : (
        <Grid
          days={days}
          week={effectiveView === "week"}
          month={day.slice(0, 7)}
          today={today}
          selected={narrow ? day : null}
          grouped={grouped}
          onOpen={openEntry}
          onAdd={(d) => options && setForm({ entry: null, day: d })}
          onSelect={narrow ? setDay : undefined}
          onDrop={dropOn}
        />
      )}
      {narrow && effectiveView === "month" && (
        <Stack gap={6} mt="md">
          <Text size="sm" fw={600}>
            {toDate(day).toLocaleDateString(i18n.language, { weekday: "long", day: "numeric", month: "long" })}
          </Text>
          {(grouped.get(day) ?? []).map((i) => (
            <ItemRow key={i.key} item={i} onOpen={openEntry} />
          ))}
          {!grouped.has(day) && (
            <Text size="sm" c="dimmed">
              {t("Nothing on this day")}
            </Text>
          )}
        </Stack>
      )}

      {opened && !form && (
        <HomeworkDetail
          key={opened.id}
          entry={opened}
          onClose={closeEntry}
          onEdit={() => setForm({ entry: opened, day: opened.dueDate })}
        />
      )}
      {form && options && (
        <HomeworkForm
          entry={form.entry}
          day={form.day}
          options={options}
          onClose={() => {
            setForm(null);
            closeEntry();
          }}
        />
      )}
    </Container>
  );
}

function Grid({
  days,
  week,
  month,
  today,
  selected,
  grouped,
  onOpen,
  onAdd,
  onSelect,
  onDrop,
}: {
  days: string[];
  week: boolean;
  /** YYYY-MM, Tage außerhalb sind grau */
  month: string;
  today: string;
  selected: string | null;
  grouped: Map<string, CalendarItem[]>;
  onOpen: (item: CalendarItem) => void;
  onAdd: (day: string) => void;
  /** Handy: Tag antippen statt Einträge in der Zelle */
  onSelect?: (day: string) => void;
  onDrop: (id: string, day: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropDay, setDropDay] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const startDrag = (item: CalendarItem, e: DragEvent) => {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("application/x-lt4-homework", item.key);
    setDragId(item.key);
  };
  const endDrag = () => {
    setDragId(null);
    setDropDay(null);
  };

  return (
    <div className={`${classes.grid} ${week ? classes.week : ""}`}>
      {days.slice(0, 7).map((d) => (
        <div key={d} className={classes.head}>
          {toDate(d).toLocaleDateString(i18n.language, { weekday: "short" })}
        </div>
      ))}
      {days.map((d) => {
        const items = grouped.get(d) ?? [];
        const all = week || expanded === d || items.length <= MAX_PER_DAY;
        const visible = all ? items : items.slice(0, MAX_PER_DAY - 1);
        const longDate = toDate(d).toLocaleDateString(i18n.language, { weekday: "long", day: "numeric", month: "long" });
        return (
          <div
            key={d}
            className={classes.day}
            data-day={d}
            data-outside={(!week && !d.startsWith(month)) || undefined}
            data-drop={dropDay === d || undefined}
            data-selected={selected === d || undefined}
            onClick={onSelect && (() => onSelect(d))}
            onDragOver={(e) => {
              if (!dragId) return;
              e.preventDefault();
              if (dropDay !== d) setDropDay(d);
            }}
            onDrop={(e) => {
              if (!dragId) return;
              e.preventDefault();
              onDrop(dragId, d);
              endDrag();
            }}
          >
            <span className={classes.number} data-today={d === today || undefined}>
              {toDate(d).getDate()}
            </span>
            {onSelect ? (
              <div className={classes.dots}>
                {items.slice(0, 6).map((i) => (
                  <span
                    key={i.key}
                    className={classes.dot}
                    style={itemColors(i.color)}
                    data-kind={i.kind}
                    data-done={i.done || undefined}
                  />
                ))}
              </div>
            ) : (
              <>
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  className={classes.add}
                  aria-label={t("New entry on {{date}}", { date: longDate })}
                  onClick={() => onAdd(d)}
                >
                  <IconPlus size={14} />
                </ActionIcon>
                {visible.map((i) => (
                  <ItemChip key={i.key} item={i} onOpen={onOpen} onDragStart={startDrag} onDragEnd={endDrag} />
                ))}
                {!all && (
                  <UnstyledButton onClick={() => setExpanded(d)}>
                    <Text size="xs" c="dimmed" px={4}>
                      {t("{{count}} more", { count: items.length - visible.length })}
                    </Text>
                  </UnstyledButton>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ListView({
  grouped,
  today,
  onOpen,
}: {
  grouped: Map<string, CalendarItem[]>;
  today: string;
  onOpen: (item: CalendarItem) => void;
}) {
  const { t, i18n } = useTranslation();
  const days = [...grouped.keys()].sort();
  const dateLabel = (d: string) =>
    toDate(d).toLocaleDateString(i18n.language, { weekday: "short", day: "numeric", month: "short" });
  // Vorbei sind Klassenarbeiten und Termine von allein; offen bleiben nur Aufgaben
  const overdue = days
    .filter((d) => d < today)
    .flatMap((d) => grouped.get(d)!)
    .filter((i) => !i.done && i.kind !== "exam" && i.kind !== "event");
  const week = shiftDays(today, 7);
  const inRange = (from: string, to: string) => days.filter((d) => d >= from && d <= to).flatMap((d) => grouped.get(d)!);
  const sections = [
    { label: "Overdue", items: overdue, color: "red", dated: true },
    { label: "Today", items: inRange(today, today), dated: false },
    { label: "Tomorrow", items: inRange(shiftDays(today, 1), shiftDays(today, 1)), dated: false },
    { label: "Next 7 days", items: inRange(shiftDays(today, 2), week), dated: true },
    { label: "Later", items: inRange(shiftDays(week, 1), "9999-12-31"), dated: true },
  ].filter((s) => s.items.length > 0);

  if (!sections.length) {
    return (
      <Stack align="center" py="xl" gap="xs">
        <IconBook2 size={40} stroke={1.2} color="var(--mantine-color-dimmed)" />
        <Text c="dimmed">{t("Nothing due. Enjoy your free time!")}</Text>
      </Stack>
    );
  }
  return (
    <Stack gap="lg" maw={800} mx="auto">
      {sections.map((s) => (
        <div key={s.label}>
          <Text size="sm" fw={600} mb={6} c={s.color}>
            {t(s.label)}
          </Text>
          <Stack gap={6}>
            {s.items.map((i) => (
              <ItemRow key={i.key} item={i} onOpen={onOpen} dateLabel={s.dated ? dateLabel(i.day) : undefined} />
            ))}
          </Stack>
        </div>
      ))}
    </Stack>
  );
}
