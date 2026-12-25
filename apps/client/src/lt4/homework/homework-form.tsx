// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Dialog: Hausaufgabe, Klassenarbeit oder Termin eintragen und bearbeiten.
import { FormEvent, useState } from "react";
import {
  Autocomplete,
  Button,
  Checkbox,
  ColorSwatch,
  Group,
  Input,
  Modal,
  SegmentedControl,
  Select,
  Stack,
  Textarea,
  TextInput,
} from "@mantine/core";
import { DateInput, TimePicker } from "@mantine/dates";
import { useDebouncedValue } from "@mantine/hooks";
import { IconCheck } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { getPageTitle } from "@/features/page/page.utils";
import { useSearchSuggestionsQuery } from "@/features/search/queries/search-query.ts";
import { HomeworkKind, IHomework, IHomeworkOptions, useSaveHomework } from "./homework-service";
import { KIND_META } from "./homework-items";
import { HOMEWORK_COLORS, subjectColor } from "./homework-utils";

const LAST_TARGET = "lt4-homework-target";
const ONLY_ME = "me";

const targetOf = (h: IHomework) => (h.groupId ? `g:${h.groupId}` : h.spaceId ? `s:${h.spaceId}` : ONLY_ME);

type PageChoice = { id: string; title: string };

function PageSelect({ value, onChange }: { value: PageChoice | null; onChange: (page: PageChoice | null) => void }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState(value?.title ?? "");
  const [debounced] = useDebouncedValue(search.trim(), 250);
  const searching = debounced !== "" && debounced !== value?.title;
  const { data } = useSearchSuggestionsQuery({
    query: searching ? debounced : "",
    includePages: true,
    limit: 10,
  });
  const found = searching ? (data?.pages ?? []) : [];
  const titleOf = (p: (typeof found)[number]) => getPageTitle(p.title, undefined, t);
  const options = found.map((p) => ({ value: p.id, label: titleOf(p), space: p.space?.name }));
  if (value && !options.some((o) => o.value === value.id)) {
    options.unshift({ value: value.id, label: value.title, space: undefined });
  }
  return (
    <Select
      label={t("Linked page")}
      placeholder={t("Search pages...")}
      searchable
      clearable
      data={options}
      // Der Server sucht schon, hier nicht noch einmal filtern
      filter={({ options: all }) => all}
      nothingFoundMessage={searching ? t("No results found") : undefined}
      searchValue={search}
      onSearchChange={setSearch}
      value={value?.id ?? null}
      onChange={(id) => {
        const option = options.find((o) => o.value === id);
        onChange(option ? { id: option.value, title: option.label } : null);
      }}
      renderOption={({ option }) => {
        const space = options.find((o) => o.value === option.value)?.space;
        return space ? `${option.label} · ${space}` : option.label;
      }}
    />
  );
}

export function HomeworkForm({
  entry,
  day,
  options,
  onClose,
}: {
  /** null = neuer Eintrag */
  entry: IHomework | null;
  day: string;
  options: IHomeworkOptions;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const save = useSaveHomework();

  const targets = [
    { value: ONLY_ME, label: t("Just me") },
    ...options.spaces.map((s) => ({ value: `s:${s.id}`, label: s.name })),
    ...options.groups.map((g) => ({ value: `g:${g.id}`, label: g.isDefault ? t("Everyone") : g.name })),
  ];
  const [target, setTarget] = useState(() => {
    if (entry) return targetOf(entry);
    const last = localStorage.getItem(LAST_TARGET);
    return targets.some((o) => o.value === last) ? last! : ONLY_ME;
  });
  const [kind, setKind] = useState<HomeworkKind>(entry?.kind ?? "homework");
  const [title, setTitle] = useState(entry?.title ?? "");
  const [subject, setSubject] = useState(entry?.subject ?? "");
  const [color, setColor] = useState(entry?.color ?? HOMEWORK_COLORS[0]);
  const [colorPicked, setColorPicked] = useState(!!entry);
  const [description, setDescription] = useState(entry?.description ?? "");
  const [dueDate, setDueDate] = useState<string | null>(entry?.dueDate ?? day);
  const [dueTime, setDueTime] = useState(entry?.dueTime ?? "");
  const [page, setPage] = useState<PageChoice | null>(
    entry?.page ? { id: entry.page.id, title: getPageTitle(entry.page.title, undefined, t) } : null,
  );
  const [notify, setNotify] = useState(true);

  const shared = target !== ONLY_ME;
  // Bei kleinen Korrekturen gibt es nichts zu melden
  const announces = shared && (!entry || entry.dueDate !== dueDate || targetOf(entry) !== target);
  const valid = title.trim() !== "" && !!dueDate;

  const changeSubject = (value: string) => {
    setSubject(value);
    if (!colorPicked && value.trim()) setColor(subjectColor(value, options.subjects));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid || save.isPending) return;
    try {
      await save.mutateAsync({
        id: entry?.id,
        kind,
        title: title.trim(),
        subject: subject.trim() || null,
        color,
        description: description.trim() || null,
        dueDate: dueDate!,
        dueTime: dueTime || null,
        groupId: target.startsWith("g:") ? target.slice(2) : null,
        spaceId: target.startsWith("s:") ? target.slice(2) : null,
        // Eine für mich unsichtbare Seite nicht versehentlich lösen
        pageId: page ? page.id : entry?.hasHiddenPage ? undefined : null,
        notify: announces && notify,
      });
    } catch {
      return; // Meldung kommt aus useSaveHomework, Eingaben bleiben stehen
    }
    if (!entry) localStorage.setItem(LAST_TARGET, target);
    onClose();
  };

  return (
    <Modal opened onClose={onClose} title={entry ? t("Edit entry") : t("New entry")} size="lg">
      <form onSubmit={submit}>
        <Stack gap="sm">
          <SegmentedControl
            fullWidth
            value={kind}
            onChange={(v) => setKind(v as HomeworkKind)}
            data={(["homework", "exam", "event"] as const).map((k) => ({ value: k, label: t(KIND_META[k].label) }))}
          />
          <Group grow align="flex-start">
            <Autocomplete
              label={t("Subject")}
              placeholder={t("e.g. Maths")}
              maxLength={60}
              data={options.subjects.map((s) => s.name)}
              value={subject}
              onChange={changeSubject}
            />
            <Select
              label={t("Visible to")}
              data={[
                targets[0],
                { group: t("Spaces"), items: targets.filter((o) => o.value.startsWith("s:")) },
                { group: t("Groups"), items: targets.filter((o) => o.value.startsWith("g:")) },
              ]}
              searchable={targets.length > 8}
              allowDeselect={false}
              value={target}
              onChange={(v) => v && setTarget(v)}
            />
          </Group>
          <TextInput
            data-autofocus
            label={t("Title")}
            placeholder={kind === "homework" ? t("e.g. Book p. 42, no. 3 and 4") : undefined}
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.currentTarget.value)}
          />
          <Group grow align="flex-start">
            <DateInput
              label={kind === "homework" ? t("Due on") : t("Date")}
              required
              valueFormat="dd, DD.MM.YYYY"
              value={dueDate}
              onChange={setDueDate}
            />
            <TimePicker label={t("Time (optional)")} clearable value={dueTime} onChange={setDueTime} />
          </Group>
          <Textarea
            label={t("Description")}
            autosize
            minRows={2}
            maxRows={10}
            maxLength={5000}
            value={description}
            onChange={(e) => setDescription(e.currentTarget.value)}
          />
          <PageSelect value={page} onChange={setPage} />
          <Input.Wrapper label={t("Color")}>
            <Group gap={6} mt={4}>
              {HOMEWORK_COLORS.map((c) => (
                <ColorSwatch
                  key={c}
                  component="button"
                  type="button"
                  size={26}
                  color={`var(--mantine-color-${c}-filled)`}
                  aria-label={t(c.charAt(0).toUpperCase() + c.slice(1))}
                  aria-pressed={c === color}
                  style={{ cursor: "pointer", color: "white" }}
                  onClick={() => {
                    setColor(c);
                    setColorPicked(true);
                  }}
                >
                  {c === color && <IconCheck size={14} />}
                </ColorSwatch>
              ))}
            </Group>
          </Input.Wrapper>
          {announces && (
            <Checkbox
              label={entry ? t("Notify everyone about the change") : t("Notify everyone it is for")}
              checked={notify}
              onChange={(e) => setNotify(e.currentTarget.checked)}
            />
          )}
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={!valid} loading={save.isPending}>
              {t("Save")}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
