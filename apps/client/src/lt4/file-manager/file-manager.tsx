// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Datei-Manager: alle Dateien eines Bereichs oder aller Bereiche mit Suche,
// Größe, Verwendung, Herunterladen und Löschen ungenutzter Dateien.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ActionIcon,
  Anchor,
  Badge,
  Button,
  Card,
  Checkbox,
  Group,
  Loader,
  Menu,
  Modal,
  Pagination,
  Popover,
  Progress,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import {
  IconArchive,
  IconArrowDown,
  IconArrowUp,
  IconDots,
  IconDownload,
  IconExternalLink,
  IconEye,
  IconFile,
  IconFileText,
  IconFileTypePdf,
  IconFiles,
  IconMovie,
  IconMusic,
  IconPhoto,
  IconSearch,
  IconServer,
  IconCloud,
  IconCloudUpload,
  IconSparkles,
  IconTrash,
  IconTransform,
} from "@tabler/icons-react";
import { openConvert } from "../convert/convert-store";
import { sourceKind } from "../convert/convert-types";
import { AudioFilesModal } from "./audio-files-modal";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CustomAvatar } from "@/components/ui/custom-avatar";
import { buildPageUrl } from "@/features/page/page.utils.ts";
import { useGetSpacesQuery } from "@/features/space/queries/space-query.ts";
import { formatFullDateTime, timeAgo } from "@/lib/time.ts";
import {
  deleteFiles,
  deleteUnusedFiles,
  downloadFile,
  downloadFilesZip,
  FileKind,
  FileSort,
  FileStatus,
  formatSize,
  getFileStats,
  IFileStats,
  IManagedFile,
  listFiles,
} from "./file-manager-service";
import { MoveFileModal, MoveProgress, useFileMove } from "./move-file";
import "./file-manager.css";

const PAGE_SIZE = 50;
const THUMB_MAX_BYTES = 3 * 1024 * 1024;

const KIND_META: Record<FileKind, { label: string; color: string; icon: typeof IconFile }> = {
  image: { label: "Images", color: "teal", icon: IconPhoto },
  video: { label: "Videos", color: "grape", icon: IconMovie },
  audio: { label: "Audio", color: "orange", icon: IconMusic },
  pdf: { label: "PDF", color: "red", icon: IconFileTypePdf },
  document: { label: "Documents", color: "blue", icon: IconFileText },
  archive: { label: "Archives", color: "yellow", icon: IconArchive },
  other: { label: "Other", color: "gray", icon: IconFile },
};

/** Einzahl für die Zeile unter dem Dateinamen. */
const KIND_SINGLE: Record<FileKind, string> = {
  image: "Image",
  video: "Video",
  audio: "Audio file",
  pdf: "PDF",
  document: "Document",
  archive: "Archive file",
  other: "Other file",
};

const STATUS_META: Record<FileStatus, { label: string; color: string }> = {
  used: { label: "In use", color: "green" },
  unused: { label: "Unused", color: "orange" },
  trash: { label: "Only in trash", color: "gray" },
};

export interface FileManagerProps {
  /** Fester Bereich (Bereichsansicht). Ohne: alle Bereiche mit Auswahl. */
  spaceId?: string;
}

export default function FileManager({ spaceId: fixedSpaceId }: FileManagerProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [spaceFilter, setSpaceFilter] = useState<string | null>(null);
  const spaceId = fixedSpaceId ?? spaceFilter;
  const [search, setSearch] = useState("");
  const [query] = useDebouncedValue(search.trim(), 300);
  const [kind, setKind] = useState<FileKind | "all">("all");
  const [status, setStatus] = useState<FileStatus | "all">("all");
  const [mine, setMine] = useState(false);
  const [sort, setSort] = useState<FileSort>("date");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [audioFiles, setAudioFiles] = useState<IManagedFile[] | null>(null);
  const [preview, setPreview] = useState<IManagedFile | null>(null);
  const [moving, setMoving] = useState<IManagedFile | null>(null);
  const [zipping, setZipping] = useState(false);

  const { data: spaces } = useGetSpacesQuery({ limit: 100 });

  useEffect(() => {
    setPage(1);
    setSelected(new Set());
  }, [spaceId, query, kind, status, mine, sort, order]);

  const listKey = ["lt4-files", spaceId, query, kind, status, mine, sort, order, page];
  const { data, isLoading, isFetching } = useQuery({
    queryKey: listKey,
    queryFn: () =>
      listFiles({
        spaceId,
        query: query || undefined,
        kind,
        status,
        mine,
        sort,
        order,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      }),
    placeholderData: keepPreviousData,
  });
  const { data: stats } = useQuery({
    queryKey: ["lt4-files-stats", spaceId],
    queryFn: () => getFileStats(spaceId),
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["lt4-files"] });
    queryClient.invalidateQueries({ queryKey: ["lt4-files-stats"] });
    setSelected(new Set());
  };

  const fileMove = useFileMove(refresh);

  const selectedItems = items.filter((i) => selected.has(i.id));
  const audioSelected = selectedItems.filter((i) => i.kind === "audio" && !fileMove.pending.has(i.id));
  const deletableSelected = selectedItems.filter((i) => i.canDelete);
  const allOnPageSelected = items.length > 0 && items.every((i) => selected.has(i.id));

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const confirmDelete = (files: IManagedFile[]) => {
    const deletable = files.filter((f) => f.canDelete);
    if (deletable.length === 0) return;
    const used = deletable.filter((f) => f.status === "used");
    const size = deletable.reduce((s, f) => s + (f.fileSize ?? 0), 0);
    modals.openConfirmModal({
      title:
        deletable.length === 1
          ? t("Delete file?")
          : t("Delete {{count}} files?", { count: deletable.length }),
      centered: true,
      children: (
        <Stack gap="xs">
          <Text size="sm">
            {deletable.length === 1
              ? t("\"{{name}}\" ({{size}}) will be deleted permanently.", {
                  name: deletable[0].fileName,
                  size: formatSize(deletable[0].fileSize),
                })
              : t("{{count}} files ({{size}}) will be deleted permanently.", {
                  count: deletable.length,
                  size: formatSize(size),
                })}
          </Text>
          {used.length > 0 && (
            <Text size="sm" c="red">
              {t(
                "{{count}} of them are still used on pages. Images and links there will no longer work.",
                { count: used.length },
              )}
            </Text>
          )}
          {deletable.length < files.length && (
            <Text size="xs" c="dimmed">
              {t("{{count}} selected files cannot be deleted by you and are skipped.", {
                count: files.length - deletable.length,
              })}
            </Text>
          )}
        </Stack>
      ),
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          const res = await deleteFiles(deletable.map((f) => f.id));
          notifications.show({
            message: t("{{count}} files deleted ({{size}} freed)", {
              count: res.deleted,
              size: formatSize(res.freed),
            }),
          });
        } catch (err: any) {
          notifications.show({ color: "red", message: err?.response?.data?.message ?? err?.message });
        }
        refresh();
      },
    });
  };

  const downloadZip = async (files: IManagedFile[]) => {
    setZipping(true);
    try {
      await downloadFilesZip(files.map((f) => f.id));
    } catch (err: any) {
      notifications.show({ color: "red", message: err?.response?.data?.message ?? err?.message });
    } finally {
      setZipping(false);
    }
  };

  const spaceOptions = (spaces?.items ?? []).map((s) => ({ value: s.id, label: s.name }));

  return (
    <Stack gap="md">
      {stats && (
        <StatsOverview
          stats={stats}
          showSpaces={!fixedSpaceId && !spaceFilter}
          onPickSpace={(id) => setSpaceFilter(id)}
          onShowUnused={() => setStatus("unused")}
          spaceId={spaceId}
          onCleaned={refresh}
        />
      )}

      {fileMove.job?.running && <MoveProgress job={fileMove.job} />}

      <Group gap="sm" align="flex-end" wrap="wrap">
        <TextInput
          style={{ flex: "1 1 220px" }}
          label={t("Search")}
          placeholder={t("File name or page")}
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
        />
        {!fixedSpaceId && (
          <Select
            w={200}
            label={t("Space")}
            placeholder={t("All spaces")}
            clearable
            searchable
            data={spaceOptions}
            value={spaceFilter}
            onChange={(v) => setSpaceFilter(v ? String(v) : null)}
          />
        )}
        <Select
          w={150}
          label={t("Type")}
          allowDeselect={false}
          data={[
            { value: "all", label: t("All types") },
            ...(Object.keys(KIND_META) as FileKind[]).map((k) => ({
              value: k,
              label: t(KIND_META[k].label),
            })),
          ]}
          value={kind}
          onChange={(v) => setKind((v as FileKind) ?? "all")}
        />
        <Select
          w={160}
          label={t("Usage")}
          allowDeselect={false}
          data={[
            { value: "all", label: t("All files") },
            { value: "used", label: t("In use") },
            { value: "unused", label: t("Unused") },
            { value: "trash", label: t("Only in trash") },
          ]}
          value={status}
          onChange={(v) => setStatus((v as FileStatus) ?? "all")}
        />
        <Group gap={4} align="flex-end" wrap="nowrap">
          <Select
            w={140}
            label={t("Sort by")}
            allowDeselect={false}
            data={[
              { value: "date", label: t("Upload date") },
              { value: "name", label: t("Name") },
              { value: "size", label: t("Size") },
            ]}
            value={sort}
            onChange={(v) => setSort((v as FileSort) ?? "date")}
          />
          <Tooltip label={order === "asc" ? t("Ascending") : t("Descending")} withArrow>
            <ActionIcon
              variant="default"
              size={36}
              onClick={() => setOrder(order === "asc" ? "desc" : "asc")}
              aria-label={t("Sort order")}
            >
              {order === "asc" ? <IconArrowUp size={16} /> : <IconArrowDown size={16} />}
            </ActionIcon>
          </Tooltip>
        </Group>
        <Switch
          mb={8}
          label={t("Only my uploads")}
          checked={mine}
          onChange={(e) => setMine(e.currentTarget.checked)}
        />
      </Group>

      {selected.size > 0 && (
        <Card withBorder padding="xs" radius="md" className="lt4-files-selection">
          <Group justify="space-between">
            <Text size="sm">
              {t("{{count}} selected", { count: selected.size })} ·{" "}
              {formatSize(selectedItems.reduce((s, f) => s + (f.fileSize ?? 0), 0))}
            </Text>
            <Group gap="xs">
              <Button
                size="xs"
                variant="default"
                leftSection={<IconDownload size={14} />}
                loading={zipping}
                onClick={() => downloadZip(selectedItems)}
              >
                {t("Download as ZIP")}
              </Button>
              {audioSelected.length > 0 && (
                <Button
                  size="xs"
                  variant="default"
                  leftSection={<IconTransform size={14} />}
                  onClick={() => setAudioFiles(audioSelected)}
                >
                  {t("Convert audio ({{count}})", { count: audioSelected.length })}
                </Button>
              )}
              <Button
                size="xs"
                color="red"
                variant="light"
                leftSection={<IconTrash size={14} />}
                disabled={deletableSelected.length === 0}
                onClick={() => confirmDelete(selectedItems)}
              >
                {t("Delete")}
              </Button>
              <Button size="xs" variant="subtle" onClick={() => setSelected(new Set())}>
                {t("Clear selection")}
              </Button>
            </Group>
          </Group>
        </Card>
      )}

      {isLoading ? (
        <Group justify="center" p="xl">
          <Loader size="sm" />
        </Group>
      ) : items.length === 0 ? (
        <Stack align="center" py="xl" gap="xs">
          <IconFiles size={40} stroke={1.2} color="var(--mantine-color-dimmed)" />
          <Text c="dimmed">{t("No files found.")}</Text>
        </Stack>
      ) : (
        <>
          <Group justify="space-between">
            <Text size="xs" c="dimmed">
              {t("{{count}} files", { count: total })} · {formatSize(data?.totalSize)}
            </Text>
            {isFetching && <Loader size="xs" />}
          </Group>
          <Table.ScrollContainer minWidth={700}>
            <Table
              verticalSpacing={6}
              highlightOnHover
              className="lt4-files-table"
              style={{ tableLayout: "fixed" }}
            >
              <Table.Thead>
                <Table.Tr>
                  <Table.Th w={36}>
                    <Checkbox
                      aria-label={t("Select all")}
                      checked={allOnPageSelected}
                      indeterminate={!allOnPageSelected && items.some((i) => selected.has(i.id))}
                      onChange={() =>
                        setSelected((prev) => {
                          const next = new Set(prev);
                          if (allOnPageSelected) items.forEach((i) => next.delete(i.id));
                          else items.forEach((i) => next.add(i.id));
                          return next;
                        })
                      }
                    />
                  </Table.Th>
                  <Table.Th>{t("File")}</Table.Th>
                  <Table.Th w="20%">{t("Page")}</Table.Th>
                  <Table.Th w={110}>{t("Usage")}</Table.Th>
                  <Table.Th w={125}>{t("Uploaded")}</Table.Th>
                  <Table.Th w={115}>{t("Storage")}</Table.Th>
                  <Table.Th w={44} />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {items.map((f) => (
                  <FileRow
                    key={f.id}
                    file={f}
                    showSpace={!fixedSpaceId}
                    selected={selected.has(f.id)}
                    onToggle={() => toggle(f.id)}
                    onPreview={() => setPreview(f)}
                    onMove={fileMove.allowed ? () => setMoving(f) : undefined}
                    moving={fileMove.pending.has(f.id)}
                    onConvertAudio={() => setAudioFiles([f])}
                    onDelete={() => confirmDelete([f])}
                  />
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          {pages > 1 && (
            <Group justify="center">
              <Pagination total={pages} value={page} onChange={setPage} size="sm" />
            </Group>
          )}
        </>
      )}

      {audioFiles && (
        <AudioFilesModal files={audioFiles} onClose={() => setAudioFiles(null)} onReplaced={refresh} />
      )}
      <FilePreviewModal file={preview} onClose={() => setPreview(null)} />
      {moving && (
        <MoveFileModal file={moving} onClose={() => setMoving(null)} onStarted={fileMove.started} />
      )}
    </Stack>
  );
}

// -----------------------------------------------------------------------------

function StatsOverview({
  stats,
  showSpaces,
  onPickSpace,
  onShowUnused,
  spaceId,
  onCleaned,
}: {
  stats: IFileStats;
  showSpaces: boolean;
  onPickSpace: (id: string) => void;
  onShowUnused: () => void;
  spaceId: string | null | undefined;
  onCleaned: () => void;
}) {
  const { t } = useTranslation();

  const [cleanupOpen, setCleanupOpen] = useState(false);
  const cleanup = () => setCleanupOpen(true);

  return (
    <Stack gap="sm">
      <CleanupModal
        opened={cleanupOpen}
        onClose={() => setCleanupOpen(false)}
        spaceId={spaceId}
        minAgeHours={stats.bulkMinAgeHours}
        onCleaned={onCleaned}
      />
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
        <Card withBorder radius="md" padding="sm">
          <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
            {t("Storage used")}
          </Text>
          <Text fz={24} fw={700}>
            {formatSize(stats.size)}
          </Text>
          <Text size="xs" c="dimmed">
            {t("{{count}} files", { count: stats.count })}
          </Text>
        </Card>
        <Card withBorder radius="md" padding="sm">
          <Group justify="space-between" align="flex-start" wrap="nowrap">
            <div>
              <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
                {t("Unused")}
              </Text>
              <Text fz={24} fw={700} c={stats.unusedCount ? "orange" : undefined}>
                {formatSize(stats.unusedSize)}
              </Text>
              <Anchor size="xs" component="button" onClick={onShowUnused}>
                {t("{{count}} files", { count: stats.unusedCount })}
              </Anchor>
            </div>
            {stats.canManage && stats.cleanableCount + stats.trashCount > 0 && (
              <Button
                size="xs"
                variant="light"
                color="orange"
                leftSection={<IconSparkles size={14} />}
                onClick={cleanup}
              >
                {t("Clean up")}
              </Button>
            )}
          </Group>
        </Card>
        <Card withBorder radius="md" padding="sm">
          <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
            {t("Only in trash")}
          </Text>
          <Text fz={24} fw={700}>
            {formatSize(stats.trashSize)}
          </Text>
          <Text size="xs" c="dimmed">
            {t("{{count}} files", { count: stats.trashCount })}
          </Text>
        </Card>
      </SimpleGrid>

      {stats.size > 0 && (
        <div>
          <Progress.Root size={14} radius="sm">
            {stats.byKind.map((k) => (
              <Tooltip
                key={k.kind}
                label={`${t(KIND_META[k.kind].label)}: ${formatSize(k.size)} · ${t("{{count}} files", { count: k.count })}`}
                withArrow
              >
                <Progress.Section
                  value={(k.size / stats.size) * 100}
                  color={KIND_META[k.kind].color}
                />
              </Tooltip>
            ))}
          </Progress.Root>
          <Group gap="md" mt={6}>
            {stats.byKind.map((k) => (
              <Group key={k.kind} gap={6} wrap="nowrap">
                <span
                  className="lt4-files-dot"
                  style={{ background: `var(--mantine-color-${KIND_META[k.kind].color}-6)` }}
                />
                <Text size="xs">
                  {t(KIND_META[k.kind].label)} · {formatSize(k.size)}
                </Text>
              </Group>
            ))}
          </Group>
        </div>
      )}

      {showSpaces && stats.bySpace.length > 1 && (
        <Card withBorder radius="md" padding="sm">
          <Text size="xs" c="dimmed" tt="uppercase" fw={600} mb={6}>
            {t("By space")}
          </Text>
          <Stack gap={6}>
            {stats.bySpace.slice(0, 8).map((s) => (
              <Group key={s.spaceId} gap="sm" wrap="nowrap">
                <Anchor
                  size="sm"
                  component="button"
                  onClick={() => onPickSpace(s.spaceId)}
                  style={{ width: 180, textAlign: "left" }}
                  truncate
                >
                  {s.name}
                </Anchor>
                <Progress
                  style={{ flex: 1 }}
                  value={stats.size ? (s.size / stats.size) * 100 : 0}
                  size="sm"
                />
                <Text size="xs" w={140} ta="right">
                  {formatSize(s.size)} · {t("{{count}} files", { count: s.count })}
                </Text>
              </Group>
            ))}
          </Stack>
        </Card>
      )}
    </Stack>
  );
}

function CleanupModal({
  opened,
  onClose,
  spaceId,
  minAgeHours,
  onCleaned,
}: {
  opened: boolean;
  onClose: () => void;
  spaceId: string | null | undefined;
  minAgeHours: number;
  onCleaned: () => void;
}) {
  const { t } = useTranslation();
  const [includeTrash, setIncludeTrash] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["lt4-files-cleanup-preview", spaceId, includeTrash],
    queryFn: () => deleteUnusedFiles({ spaceId, includeTrash, dryRun: true }),
    enabled: opened,
    staleTime: 0,
  });

  const run = async () => {
    setBusy(true);
    try {
      const res = await deleteUnusedFiles({ spaceId, includeTrash });
      notifications.show({
        message: t("{{count}} files deleted ({{size}} freed)", {
          count: res.deleted,
          size: formatSize(res.freed),
        }),
      });
      onClose();
    } catch (err: any) {
      notifications.show({ color: "red", message: err?.response?.data?.message ?? err?.message });
    } finally {
      setBusy(false);
      onCleaned();
    }
  };

  return (
    <Modal opened={opened} onClose={onClose} title={t("Clean up unused files?")} centered>
      <Stack gap="sm">
        <Text size="sm">
          {t(
            "Files that are not used on any page are deleted permanently. Files uploaded in the last {{hours}} hours are kept, because they may just be inserted.",
            { hours: minAgeHours },
          )}
        </Text>
        <Switch
          label={t("Also delete files that are only used on pages in the trash")}
          checked={includeTrash}
          onChange={(e) => setIncludeTrash(e.currentTarget.checked)}
        />
        {isLoading ? (
          <Loader size="xs" />
        ) : (
          <Text size="sm" fw={600}>
            {t("{{count}} files ({{size}}) will be deleted.", {
              count: data?.count ?? 0,
              size: formatSize(data?.size ?? 0),
            })}
          </Text>
        )}
        <Text size="xs" c="dimmed">
          {t("Older versions in the page history are not checked. Restoring such a version may show missing images.")}
        </Text>
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button color="red" loading={busy} disabled={!data?.count} onClick={run}>
            {t("Delete unused files")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

// -----------------------------------------------------------------------------

function FileRow({
  file: f,
  showSpace,
  selected,
  onToggle,
  onPreview,
  onMove,
  moving,
  onConvertAudio,
  onDelete,
}: {
  file: IManagedFile;
  showSpace: boolean;
  selected: boolean;
  onToggle: () => void;
  onPreview: () => void;
  /** Fehlt, wenn die Person den externen Speicher nicht verwalten darf. */
  onMove?: () => void;
  moving: boolean;
  onConvertAudio: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const meta = KIND_META[f.kind] ?? KIND_META.other;
  const created = new Date(f.createdAt);
  const pageUrl = buildPageUrl(f.space.slug, f.page.slugId, f.page.title ?? undefined);

  return (
    <Table.Tr bg={selected ? "var(--mantine-primary-color-light)" : undefined}>
      <Table.Td>
        <Checkbox aria-label={f.fileName} checked={selected} onChange={onToggle} />
      </Table.Td>
      <Table.Td>
        <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
          <FileThumb file={f} />
          <div style={{ minWidth: 0 }}>
            <Anchor
              component="button"
              size="sm"
              fw={500}
              onClick={onPreview}
              className="lt4-files-name"
              title={f.fileName}
            >
              {f.fileName}
            </Anchor>
            <Text size="xs" c="dimmed" truncate>
              {t(KIND_SINGLE[f.kind] ?? "Other file")}
              {` · ${formatSize(f.fileSize)}`}
              {f.type === "page-cover" ? ` · ${t("Cover image")}` : ""}
            </Text>
          </div>
        </Group>
      </Table.Td>
      <Table.Td>
        <Anchor component={Link} to={pageUrl} size="sm" className="lt4-files-name">
          {f.page.title || t("Untitled")}
        </Anchor>
        <Text size="xs" c="dimmed" truncate>
          {showSpace ? f.space.name : null}
          {f.page.deleted ? `${showSpace ? " · " : ""}${t("In trash")}` : ""}
        </Text>
      </Table.Td>
      <Table.Td>
        <UsageBadge file={f} />
      </Table.Td>
      <Table.Td>
        <Group gap={6} wrap="nowrap">
          {f.creator && (
            <Tooltip label={f.creator.name ?? ""} withArrow>
              <div>
                <CustomAvatar
                  avatarUrl={f.creator.avatarUrl ?? undefined}
                  name={f.creator.name ?? "?"}
                  size={22}
                />
              </div>
            </Tooltip>
          )}
          <Tooltip label={formatFullDateTime(created)} withArrow>
            <Text size="xs" c="dimmed" truncate>
              {timeAgo(created)}
            </Text>
          </Tooltip>
        </Group>
      </Table.Td>
      <Table.Td>
        <Tooltip
          label={
            f.location === "internal"
              ? t("Stored on this server")
              : f.locationName || t("External")
          }
          withArrow
        >
          <Badge
            variant="light"
            color={f.location === "internal" ? "gray" : "blue"}
            leftSection={
              moving ? (
                <Loader size={10} />
              ) : f.location === "internal" ? (
                <IconServer size={11} />
              ) : (
                <IconCloud size={11} />
              )
            }
            style={{ textTransform: "none" }}
          >
            {f.location === "internal" ? t("Internal") : t("External")}
          </Badge>
        </Tooltip>
      </Table.Td>
      <Table.Td>
        <Menu withArrow position="bottom-end" shadow="md">
          <Menu.Target>
            <ActionIcon variant="subtle" color="gray" aria-label={t("File menu")}>
              <IconDots size={16} />
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item leftSection={<IconEye size={14} />} onClick={onPreview}>
              {t("Preview")}
            </Menu.Item>
            <Menu.Item leftSection={<IconDownload size={14} />} onClick={() => downloadFile(f)}>
              {t("Download")}
            </Menu.Item>
            {sourceKind(f.fileName, f.mimeType) !== "other" && (
              <Menu.Item
                leftSection={<IconTransform size={14} />}
                disabled={moving && f.kind === "audio"}
                onClick={() =>
                  f.kind === "audio"
                    ? onConvertAudio()
                    : openConvert({ sources: [{ url: f.url, name: f.fileName, mime: f.mimeType ?? undefined }] })
                }
              >
                {f.kind === "audio" ? t("Convert and compress…") : t("Convert")}
              </Menu.Item>
            )}
            <Menu.Item
              leftSection={<IconExternalLink size={14} />}
              component={Link}
              to={pageUrl}
            >
              {t("Open page")}
            </Menu.Item>
            {onMove && (
              <Menu.Item
                leftSection={<IconCloudUpload size={14} />}
                disabled={moving}
                onClick={onMove}
              >
                {f.location === "internal"
                  ? t("Move to external storage…")
                  : t("Change storage location…")}
              </Menu.Item>
            )}
            {f.canDelete && (
              <>
                <Menu.Divider />
                <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={onDelete}>
                  {t("Delete")}
                </Menu.Item>
              </>
            )}
          </Menu.Dropdown>
        </Menu>
      </Table.Td>
    </Table.Tr>
  );
}

function FileThumb({ file: f }: { file: IManagedFile }) {
  const meta = KIND_META[f.kind] ?? KIND_META.other;
  // Vorschaubild nur für kleinere Bilder (es gibt keine verkleinerten Fassungen)
  if (
    f.kind === "image" &&
    f.fileExt?.toLowerCase() !== ".heic" &&
    (f.fileSize ?? 0) <= THUMB_MAX_BYTES
  ) {
    return (
      <img
        src={f.url}
        alt=""
        loading="lazy"
        className="lt4-files-thumb"
        onError={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = "hidden")}
      />
    );
  }
  const Icon = meta.icon;
  return (
    <div className="lt4-files-thumb lt4-files-thumb-icon" style={{ color: `var(--mantine-color-${meta.color}-6)` }}>
      <Icon size={20} stroke={1.5} />
    </div>
  );
}

function UsageBadge({ file: f }: { file: IManagedFile }) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  const meta = STATUS_META[f.status];
  const live = f.usedIn.filter((p) => !p.trashed);
  const label =
    f.status === "used"
      ? live.length + f.hiddenUsages > 1
        ? t("{{count}} pages", { count: live.length + f.hiddenUsages })
        : t(meta.label)
      : t(meta.label);
  if (f.usedIn.length === 0 && f.hiddenUsages === 0) {
    return (
      <Tooltip label={t("This file is not used on any page.")} withArrow>
        <Badge variant="light" color={meta.color} style={{ textTransform: "none" }}>
          {label}
        </Badge>
      </Tooltip>
    );
  }
  return (
    <Popover opened={opened} onChange={setOpened} withArrow shadow="md" width={280}>
      <Popover.Target>
        <Badge
          variant="light"
          color={meta.color}
          style={{ textTransform: "none", cursor: "pointer" }}
          onClick={() => setOpened((o) => !o)}
        >
          {label}
        </Badge>
      </Popover.Target>
      <Popover.Dropdown>
        <Text size="xs" fw={600} mb={4}>
          {t("Used on")}
        </Text>
        <Stack gap={4}>
          {f.usedIn.map((p) => (
            <Group key={p.id} gap={6} wrap="nowrap">
              <Anchor
                component={Link}
                to={buildPageUrl(p.spaceSlug, p.slugId, p.title ?? undefined)}
                size="sm"
                truncate
                onClick={() => setOpened(false)}
              >
                {p.title || t("Untitled")}
              </Anchor>
              {p.trashed && (
                <Badge size="xs" color="gray" variant="light" style={{ textTransform: "none" }}>
                  {t("Trash")}
                </Badge>
              )}
            </Group>
          ))}
          {f.hiddenUsages > 0 && (
            <Text size="xs" c="dimmed">
              {t("{{count}} more pages you cannot open", { count: f.hiddenUsages })}
            </Text>
          )}
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}

function FilePreviewModal({ file, onClose }: { file: IManagedFile | null; onClose: () => void }) {
  const { t } = useTranslation();
  const body = useMemo(() => {
    if (!file) return null;
    switch (file.kind) {
      case "image":
        return <img src={file.url} alt={file.fileName} className="lt4-files-preview-img" />;
      case "video":
        return <video src={file.url} controls className="lt4-files-preview-media" />;
      case "audio":
        return <audio src={file.url} controls style={{ width: "100%" }} />;
      case "pdf":
        return <iframe src={file.url} title={file.fileName} className="lt4-files-preview-pdf" />;
      default:
        return (
          <Stack align="center" py="xl" gap="xs">
            <IconFile size={48} stroke={1.2} color="var(--mantine-color-dimmed)" />
            <Text c="dimmed" size="sm">
              {t("No preview available for this file type.")}
            </Text>
          </Stack>
        );
    }
  }, [file, t]);

  return (
    <Modal
      opened={!!file}
      onClose={onClose}
      size={file?.kind === "pdf" ? "xl" : "lg"}
      title={
        <Text fw={600} truncate maw={500}>
          {file?.fileName}
        </Text>
      }
      centered
    >
      {file && (
        <Stack gap="sm">
          {body}
          <Group justify="space-between">
            <Text size="xs" c="dimmed">
              {formatSize(file.fileSize)} · {file.mimeType ?? file.fileExt}
            </Text>
            <Button
              size="xs"
              variant="default"
              leftSection={<IconDownload size={14} />}
              onClick={() => downloadFile(file)}
            >
              {t("Download")}
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  );
}
