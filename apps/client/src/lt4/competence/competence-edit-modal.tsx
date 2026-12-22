// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Raster bearbeiten: Stufen, Kompetenzen, Beschreibungen, Einfügen als Text oder Tabelle. */
import { useState } from "react";
import {
  ActionIcon,
  Box,
  Button,
  Collapse,
  Group,
  Menu,
  Modal,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  TextInput,
  Textarea,
  Tooltip,
} from "@mantine/core";
import {
  IconArrowDown,
  IconArrowUp,
  IconClipboardText,
  IconPlus,
  IconTemplate,
  IconTrash,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  COMPETENCE_MAX_LEVELS,
  COMPETENCE_MAX_LEVEL_NAME,
  COMPETENCE_MAX_ROWS,
  COMPETENCE_MAX_TEXT,
  COMPETENCE_MIN_LEVELS,
  COMPETENCE_PRESETS,
  type CompetenceAttributes,
  type CompetencePresetId,
  type CompetenceRow,
  type CompetenceTeacherVisibility,
  applyCompetencePreset,
  cleanCompetenceLink,
  competenceHasCells,
  competenceRowsFromText,
  createCompetenceShortId,
} from "@docmost/editor-ext";
import { LevelDot } from "./competence-grid";
import classes from "./competence.module.css";

type Props = {
  attrs: CompetenceAttributes;
  onClose: () => void;
  onSave: (attrs: Partial<CompetenceAttributes>) => void;
};

const emptyRow = (area = ""): CompetenceRow => ({
  id: createCompetenceShortId(),
  area,
  text: "",
  cells: {},
  link: "",
});

export default function CompetenceEditModal({ attrs, onClose, onSave }: Props) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(attrs.title);
  const [description, setDescription] = useState(attrs.description);
  const [levels, setLevels] = useState(attrs.levels);
  const [rows, setRows] = useState<CompetenceRow[]>(attrs.rows.length ? attrs.rows : [emptyRow()]);
  const [allowComment, setAllowComment] = useState(attrs.allowComment);
  const [visibility, setVisibility] = useState<CompetenceTeacherVisibility>(attrs.teacherVisibility);
  // Neues Kompetenzraster: Beschreibungen zeigen; "Ich kann …"-Liste: ohne
  const [showCells, setShowCells] = useState(
    attrs.rows.length ? competenceHasCells(attrs) : attrs.levels.length === 3,
  );
  const [pasteOpen, setPasteOpen] = useState(false);
  const [paste, setPaste] = useState("");

  const patchRow = (id: string, patch: Partial<CompetenceRow>) =>
    setRows((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const move = <T,>(list: T[], i: number, d: number) => {
    const next = [...list];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    return next;
  };

  const badLink = (r: CompetenceRow) => !!r.link.trim() && !cleanCompetenceLink(r.link);
  const filled = rows.filter((r) => r.text.trim());
  const invalid = filled.some(badLink) || levels.some((l) => !l.name.trim());

  function addPasted() {
    const added = competenceRowsFromText(paste, levels);
    if (!added.length) return;
    setRows((list) =>
      [...list.filter((r) => r.text.trim()), ...added].slice(0, COMPETENCE_MAX_ROWS),
    );
    if (added.some((r) => Object.keys(r.cells).length)) setShowCells(true);
    setPaste("");
    setPasteOpen(false);
  }

  return (
    <Modal opened onClose={onClose} size="72rem" title={<Text fw={600}>{t("Edit competence grid")}</Text>}>
      <Stack gap="md">
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <TextInput
            label={t("Title")}
            value={title}
            maxLength={200}
            placeholder={t("e.g. Fractions – what can I already do?")}
            onChange={(e) => setTitle(e.currentTarget.value)}
          />
          <Textarea
            label={t("Description")}
            value={description}
            autosize
            minRows={1}
            maxRows={5}
            maxLength={2000}
            onChange={(e) => setDescription(e.currentTarget.value)}
          />
        </SimpleGrid>

        <Box>
          <Group justify="space-between" mb={6}>
            <Text fw={600} size="sm">
              {t("Levels")}
            </Text>
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <Button size="compact-sm" variant="subtle" leftSection={<IconTemplate size={14} />}>
                  {t("Choose preset")}
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                {(Object.keys(COMPETENCE_PRESETS) as CompetencePresetId[]).map((p) => (
                  <Menu.Item key={p} onClick={() => setLevels((l) => applyCompetencePreset(l, p))}>
                    {COMPETENCE_PRESETS[p].join(" · ")}
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>
          </Group>
          <Group gap="xs" align="center">
            {levels.map((l, i) => (
              <Group key={l.id} gap={4} wrap="nowrap">
                <LevelDot level={i} count={levels.length} />
                <TextInput
                  size="xs"
                  w={150}
                  value={l.name}
                  maxLength={COMPETENCE_MAX_LEVEL_NAME}
                  error={!l.name.trim()}
                  aria-label={t("Name of level {{number}}", { number: i + 1 })}
                  onChange={(e) => {
                    const name = e.currentTarget.value;
                    setLevels((list) => list.map((x) => (x.id === l.id ? { ...x, name } : x)));
                  }}
                />
                {levels.length > COMPETENCE_MIN_LEVELS && (
                  <Tooltip label={t("Remove level")} withArrow>
                    <ActionIcon
                      size="sm"
                      variant="subtle"
                      color="gray"
                      aria-label={t("Remove level")}
                      onClick={() => setLevels((list) => list.filter((x) => x.id !== l.id))}
                    >
                      <IconTrash size={14} />
                    </ActionIcon>
                  </Tooltip>
                )}
              </Group>
            ))}
            {levels.length < COMPETENCE_MAX_LEVELS && (
              <Button
                size="compact-sm"
                variant="light"
                leftSection={<IconPlus size={14} />}
                onClick={() =>
                  setLevels((list) => [
                    ...list,
                    { id: createCompetenceShortId(), name: t("Level {{number}}", { number: list.length + 1 }) },
                  ])
                }
              >
                {t("Add level")}
              </Button>
            )}
          </Group>
          <Text size="xs" c="dimmed" mt={4}>
            {t("From lowest to highest. Assessments for a removed level are no longer shown.")}
          </Text>
        </Box>

        <Group justify="space-between">
          <Text fw={600} size="sm">
            {t("Competences")} ({filled.length})
          </Text>
          <Group gap="md">
            <Switch
              size="sm"
              label={t("Describe each level")}
              checked={showCells}
              onChange={(e) => setShowCells(e.currentTarget.checked)}
            />
            <Button
              size="compact-sm"
              variant="subtle"
              leftSection={<IconClipboardText size={14} />}
              onClick={() => setPasteOpen((v) => !v)}
            >
              {t("Paste list or table")}
            </Button>
          </Group>
        </Group>

        <Collapse expanded={pasteOpen}>
          <Stack gap="xs">
            <Textarea
              value={paste}
              autosize
              minRows={4}
              maxRows={12}
              aria-label={t("Paste list or table")}
              placeholder={t("# Fractions\nI can shorten fractions\nI can add fractions")}
              onChange={(e) => setPaste(e.currentTarget.value)}
            />
            <Group justify="space-between">
              <Text size="xs" c="dimmed">
                {t("One competence per line, “# Name” starts an area. Tables from Excel or Word also bring the descriptions of the levels.")}
              </Text>
              <Button size="xs" disabled={!paste.trim()} onClick={addPasted}>
                {t("Add")}
              </Button>
            </Group>
          </Stack>
        </Collapse>

        <Stack gap="xs">
          {rows.map((r, i) => (
            <Box key={r.id} className={classes.editRow}>
              <Group gap="xs" align="flex-end" wrap="nowrap">
                <TextInput
                  size="xs"
                  w={170}
                  label={t("Area (optional)")}
                  value={r.area}
                  maxLength={120}
                  onChange={(e) => patchRow(r.id, { area: e.currentTarget.value })}
                />
                <Textarea
                  size="xs"
                  style={{ flex: 1 }}
                  label={t("Competence")}
                  placeholder={t("I can …")}
                  value={r.text}
                  autosize
                  minRows={1}
                  maxRows={4}
                  maxLength={COMPETENCE_MAX_TEXT}
                  onChange={(e) => patchRow(r.id, { text: e.currentTarget.value })}
                />
                <Group gap={2} wrap="nowrap">
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    disabled={i === 0}
                    aria-label={t("Move up")}
                    onClick={() => setRows((list) => move(list, i, -1))}
                  >
                    <IconArrowUp size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    disabled={i === rows.length - 1}
                    aria-label={t("Move down")}
                    onClick={() => setRows((list) => move(list, i, 1))}
                  >
                    <IconArrowDown size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    aria-label={t("Remove competence")}
                    onClick={() => setRows((list) => list.filter((x) => x.id !== r.id))}
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              </Group>
              {showCells && (
                <SimpleGrid cols={{ base: 1, sm: Math.min(3, levels.length), md: levels.length }} mt={6} spacing="xs">
                  {levels.map((l) => (
                    <Textarea
                      key={l.id}
                      size="xs"
                      label={l.name}
                      value={r.cells[l.id] ?? ""}
                      autosize
                      minRows={2}
                      maxRows={6}
                      maxLength={COMPETENCE_MAX_TEXT}
                      onChange={(e) => patchRow(r.id, { cells: { ...r.cells, [l.id]: e.currentTarget.value } })}
                    />
                  ))}
                </SimpleGrid>
              )}
              <TextInput
                size="xs"
                mt={6}
                label={t("Link to practice material (optional)")}
                placeholder="https://…"
                value={r.link}
                error={badLink(r) ? t("Please enter an address starting with https:// or /") : undefined}
                onChange={(e) => patchRow(r.id, { link: e.currentTarget.value })}
              />
            </Box>
          ))}
          <Group>
            <Button
              size="xs"
              variant="light"
              leftSection={<IconPlus size={14} />}
              disabled={rows.length >= COMPETENCE_MAX_ROWS}
              onClick={() => setRows((list) => [...list, emptyRow(list[list.length - 1]?.area)])}
            >
              {t("Add competence")}
            </Button>
          </Group>
        </Stack>

        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <Select
            label={t("Learners see the teacher's assessment")}
            allowDeselect={false}
            value={visibility}
            data={[
              { value: "afterSelf", label: t("After their own assessment (recommended)") },
              { value: "always", label: t("Immediately") },
              { value: "never", label: t("Never") },
            ]}
            onChange={(v) => v && setVisibility(v as CompetenceTeacherVisibility)}
          />
          <Switch
            mt={{ base: 0, sm: 30 }}
            label={t("Learners can write a comment for each competence")}
            checked={allowComment}
            onChange={(e) => setAllowComment(e.currentTarget.checked)}
          />
        </SimpleGrid>

        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            disabled={invalid}
            onClick={() =>
              onSave({
                title: title.trim(),
                description,
                levels: levels.map((l) => ({ ...l, name: l.name.trim() })),
                rows: filled.map((r) => ({
                  ...r,
                  text: r.text.trim(),
                  area: r.area.trim(),
                  link: cleanCompetenceLink(r.link),
                  cells: showCells ? r.cells : {},
                })),
                allowComment,
                teacherVisibility: visibility,
              })
            }
          >
            {t("Save")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
