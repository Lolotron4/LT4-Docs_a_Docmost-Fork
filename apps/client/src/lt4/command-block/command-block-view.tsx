// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Befehlsblock-Editor im Seiten-Editor. Prüfung und Vorschläge laufen ganz im
 * Browser, darum nutzen Web und LT4-Docs-App dieselbe Ansicht (nur relative
 * Importe).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { ActionIcon, Badge, Button, Group, Menu, Popover, Select, Text, TextInput, Tooltip } from "@mantine/core";
import {
  IconClipboardText,
  IconDownload,
  IconFileExport,
  IconRowInsertBottom,
  IconTerminal2,
  IconTool,
  IconTrash,
  IconWall,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  createMcEntry,
  createMcEntryId,
  MC_COMMAND_VERSIONS,
  MC_MAX_ENTRIES,
  normalizeMcEntries,
  normalizeMcVersion,
  stopFieldDragStart,
  type CommandBlockAttributes,
  type McCommandEntry,
  type McCommandVersion,
} from "@docmost/editor-ext";
import { useEditable } from "../code-run/use-editable";
import CommandEntry, { useCopy } from "./command-entry";
import type { CommandInputHandle } from "./command-input";
import { ImportModal, PlaceModal, ToolsPanel } from "./command-tools";
import { loadMcData, type McData } from "./mc-data";
import { importCommands, toMcFunction } from "./mc-tools";
import classes from "./command-block.module.css";

const clsx = (...c: unknown[]) => c.filter(Boolean).join(" ");

export default function CommandBlockView({ node, editor, getPos, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const { t } = useTranslation();
  const canEdit = useEditable(editor);
  const attrs = node.attrs as CommandBlockAttributes;
  const version = normalizeMcVersion(attrs.version);
  const entries = useMemo(() => normalizeMcEntries(attrs.entries), [attrs.entries]);

  const [data, setData] = useState<McData | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => {
    let live = true;
    setFailed(false);
    loadMcData(version).then(
      (d) => live && setData(d),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  };
  useEffect(load, [version]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = data?.version === version ? data : null;

  /**
   * Immer auf dem neuesten Stand des Dokuments ändern, damit gleichzeitiges
   * Arbeiten an verschiedenen Befehlen nichts überschreibt.
   */
  const mutate = (fn: (list: McCommandEntry[]) => McCommandEntry[]) => {
    try {
      const pos = getPos();
      const cur = typeof pos === "number" ? editor.state.doc.nodeAt(pos) : null;
      if (!cur || cur.type.name !== "commandBlock" || cur.attrs.blockId !== attrs.blockId) return;
      updateAttributes({ entries: fn(normalizeMcEntries(cur.attrs.entries)).slice(0, MC_MAX_ENTRIES) });
    } catch {
      /* Block wurde gerade gelöscht */
    }
  };

  const [autoFocus, setAutoFocus] = useState<string | null>(() => {
    const storage = (editor.storage as any)?.commandBlock;
    if (canEdit && storage?.autoFocusId && storage.autoFocusId === attrs.blockId) {
      storage.autoFocusId = null;
      return entries[0]?.id ?? null;
    }
    return null;
  });
  const addAfter = (id: string | null) => {
    const fresh = createMcEntry({ kind: id ? "chain" : "impulse" });
    setAutoFocus(fresh.id);
    mutate((l) => {
      const i = l.findIndex((e) => e.id === id);
      return i < 0 ? [...l, fresh] : [...l.slice(0, i + 1), fresh, ...l.slice(i + 1)];
    });
  };

  const [title, setTitle] = useState(attrs.title);
  useEffect(() => setTitle(attrs.title), [attrs.title]);
  const [placeOpen, setPlaceOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [copied, copy] = useCopy();
  const lastField = useRef<CommandInputHandle | null>(null);

  const download = () => {
    const url = URL.createObjectURL(new Blob([toMcFunction(attrs.title, entries)], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    const file = attrs.title.toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
    a.download = `${file || "commands"}.mcfunction`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <NodeViewWrapper
      className={clsx(classes.wrapper, selected && canEdit && classes.selected)}
      data-drag-handle
      onDragStartCapture={stopFieldDragStart}
      contentEditable={false}
    >
      <Group justify="space-between" wrap="nowrap" gap="xs" className={classes.header}>
        <Group gap={8} wrap="nowrap" className={classes.titleBox}>
          <IconTerminal2 size={20} className={classes.headerIcon} />
          {canEdit ? (
            <TextInput
              variant="unstyled"
              className={classes.titleInput}
              placeholder={t("Command blocks")}
              aria-label={t("Title")}
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.currentTarget.value)}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              onBlur={() => title !== attrs.title && updateAttributes({ title })}
            />
          ) : (
            <Text fw={600} truncate>
              {attrs.title || t("Command blocks")}
            </Text>
          )}
        </Group>
        <Group gap={4} wrap="nowrap" data-mc-interactive>
          {canEdit ? (
            <Select
              size="xs"
              w={120}
              value={version}
              data={MC_COMMAND_VERSIONS.map((v) => ({ value: v, label: `Java ${v}` }))}
              onChange={(v) => v && updateAttributes({ version: v as McCommandVersion })}
              allowDeselect={false}
              comboboxProps={{ withinPortal: true }}
              aria-label={t("Minecraft version")}
            />
          ) : (
            <Badge variant="light" color="gray">{`Java ${version}`}</Badge>
          )}
          {canEdit && (
            <Popover width={340} position="bottom-end" shadow="md" withinPortal>
              <Popover.Target>
                <Tooltip label={t("Tools: area, color, rotation")} withinPortal>
                  <ActionIcon variant="subtle" color="gray" aria-label={t("Tools: area, color, rotation")}>
                    <IconTool size={18} />
                  </ActionIcon>
                </Tooltip>
              </Popover.Target>
              <Popover.Dropdown>
                <ToolsPanel onInsert={(v) => lastField.current?.insert(v)} />
              </Popover.Dropdown>
            </Popover>
          )}
          <Menu withinPortal position="bottom-end" shadow="md">
            <Menu.Target>
              <Tooltip label={copied !== null ? t("Copied") : t("Import and export")} withinPortal>
                <ActionIcon variant="subtle" color={copied !== null ? "teal" : "gray"} aria-label={t("Import and export")}>
                  <IconFileExport size={18} />
                </ActionIcon>
              </Tooltip>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<IconClipboardText size={16} />} onClick={() => copy(toMcFunction("", entries))}>
                {t("Copy all commands")}
              </Menu.Item>
              <Menu.Item leftSection={<IconDownload size={16} />} onClick={download}>
                {t("Download as .mcfunction")}
              </Menu.Item>
              <Menu.Item leftSection={<IconWall size={16} />} onClick={() => setPlaceOpen(true)}>
                {t("Place chain with /setblock")}
              </Menu.Item>
              {canEdit && (
                <>
                  <Menu.Divider />
                  <Menu.Item leftSection={<IconRowInsertBottom size={16} />} onClick={() => setImportOpen(true)}>
                    {t("Paste commands")}
                  </Menu.Item>
                </>
              )}
            </Menu.Dropdown>
          </Menu>
          {canEdit && (
            <Tooltip label={t("Delete")} withinPortal>
              <ActionIcon variant="subtle" color="red" onClick={() => deleteNode()} aria-label={t("Delete")}>
                <IconTrash size={18} />
              </ActionIcon>
            </Tooltip>
          )}
        </Group>
      </Group>

      {failed && (
        <Group gap="xs" className={classes.loadError}>
          <Text size="sm">{t("The command list could not be loaded. Checking and suggestions are off.")}</Text>
          <Button size="compact-xs" variant="light" onClick={load}>
            {t("Try again")}
          </Button>
        </Group>
      )}

      {entries.map((e, i) => (
        <CommandEntry
          key={e.id}
          entry={e}
          index={i}
          count={entries.length}
          data={ready}
          canEdit={canEdit}
          autoFocus={autoFocus === e.id}
          onPatch={(p) => mutate((l) => l.map((x) => (x.id === e.id ? { ...x, ...p } : x)))}
          onMove={(by) =>
            mutate((l) => {
              const from = l.findIndex((x) => x.id === e.id);
              const to = from + by;
              if (from < 0 || to < 0 || to >= l.length) return l;
              const out = [...l];
              out.splice(to, 0, ...out.splice(from, 1));
              return out;
            })
          }
          onAddBelow={() => addAfter(e.id)}
          onDuplicate={() =>
            mutate((l) => l.flatMap((x) => (x.id === e.id ? [x, { ...x, id: createMcEntryId() }] : [x])))
          }
          onRemove={() => mutate((l) => l.filter((x) => x.id !== e.id))}
          onFieldFocus={(h) => {
            lastField.current = h;
          }}
        />
      ))}
      {!entries.length &&
        (canEdit ? (
          <Button size="xs" variant="light" onClick={() => addAfter(null)}>
            {t("Add command block")}
          </Button>
        ) : (
          <Text size="sm" c="dimmed">
            {t("No commands yet.")}
          </Text>
        ))}

      <PlaceModal opened={placeOpen} onClose={() => setPlaceOpen(false)} entries={entries} />
      <ImportModal
        opened={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={(text) =>
          mutate((l) => {
            const used = l.filter((x) => x.command.trim());
            return [...used, ...importCommands(text, used.length > 0)];
          })
        }
      />
    </NodeViewWrapper>
  );
}
