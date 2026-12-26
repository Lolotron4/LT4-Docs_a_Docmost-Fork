// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einstellungen > Externer Speicher: Ziele (Nextcloud, Storage Box, Dropbox …),
// Regeln für neue Dateien und Chat-Dateien, Dateien verschieben.
import { useEffect, useMemo, useState } from "react";
import {
  ActionIcon,
  Alert,
  Anchor,
  Badge,
  Button,
  Card,
  Checkbox,
  CopyButton,
  Group,
  Loader,
  Menu,
  Modal,
  MultiSelect,
  NumberInput,
  Pagination,
  PasswordInput,
  Progress,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Textarea,
  Tooltip,
} from "@mantine/core";
import {
  IconAlertTriangle,
  IconArrowBackUp,
  IconArrowRight,
  IconCheck,
  IconCloudUpload,
  IconCopy,
  IconDots,
  IconDownload,
  IconExternalLink,
  IconFile,
  IconFingerprint,
  IconFolder,
  IconPencil,
  IconPlugConnected,
  IconPlus,
  IconSearch,
  IconServer,
  IconShieldCheck,
  IconTrash,
} from "@tabler/icons-react";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import useUserRole from "@/hooks/use-user-role.tsx";
import {
  FILE_KINDS,
  DEFAULT_FOLDER,
  DEFAULT_FOLDER_RULES,
  FOLDER_CONTENTS,
  FOLDER_CONTENT_LABELS,
  FolderContent,
  FolderRule,
  FileFilter,
  FileKind,
  KIND_LABELS,
  MoveJob,
  MoveJobFile,
  PRESETS,
  StorageFile,
  StorageOverview,
  StoragePreset,
  StorageTarget,
  StorageType,
  TYPE_LABELS,
  errorMessage,
  formatBytes,
  storageApi,
} from "./external-storage-service";

const OAUTH: StorageType[] = ["dropbox", "onedrive", "gdrive"];
const PAGE_SIZE = 50;

function StatusBadge({ target }: { target: StorageTarget }) {
  const { t } = useTranslation();
  if (!target.enabled) return <Badge color="gray" variant="light">{t("Off")}</Badge>;
  if (OAUTH.includes(target.type) && !target.connected) {
    return <Badge color="yellow" variant="light">{t("Not connected")}</Badge>;
  }
  if (target.status === "online") return <Badge color="green" variant="light">{t("Reachable")}</Badge>;
  if (target.status === "offline") {
    return (
      <Tooltip label={target.lastError ?? ""} multiline w={320} disabled={!target.lastError}>
        <Badge color="red" variant="light">{t("Not reachable")}</Badge>
      </Tooltip>
    );
  }
  return <Badge color="gray" variant="light">{t("Not checked yet")}</Badge>;
}

export default function ExternalStorageSettings() {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const allowed = can("storage");
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<StorageTarget | "new" | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["lt4-storage"],
    queryFn: storageApi.overview,
    enabled: allowed,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["lt4-storage"] });

  // Rückkehr von Dropbox/OneDrive/Google
  useEffect(() => {
    const oauth = params.get("oauth");
    if (!oauth) return;
    if (oauth === "ok") {
      notifications.show({ color: "green", message: t("Account connected") });
    } else {
      notifications.show({
        color: "red",
        autoClose: 12000,
        title: t("Connecting failed"),
        message: params.get("reason") ?? "",
      });
    }
    setParams({}, { replace: true });
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!allowed) return <Navigate to="/settings/account/profile" replace />;

  return (
    <>
      <DocumentTitle title={t("External storage")} />
      <SettingsTitle title={t("External storage")} />
      <Text size="sm" c="dimmed" mb="md">
        {t(
          "Store files on other storage (Nextcloud, Hetzner Storage Box, Dropbox, OneDrive, Google Drive, S3 …) to save space on this server. Pages keep working as before. If external storage cannot be reached, a placeholder of the same size is shown instead of the file.",
        )}
      </Text>

      {isLoading && <Loader size="sm" />}
      {error && <Alert color="red">{errorMessage(error)}</Alert>}
      {data && (
        <Stack gap="xl">
          <UsageCards data={data} />
          <JobCard initial={data.job} targets={data.targets} onFinished={refresh} />
          <TargetsCard data={data} onEdit={setEditing} onChanged={refresh} />
          <RulesCard data={data} onChanged={refresh} />
          <FilesCard data={data} onChanged={refresh} />
        </Stack>
      )}

      {data && editing && (
        <TargetModal
          data={data}
          target={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}
    </>
  );
}

// ------------------------------------------------------------------ Belegung

function UsageCards({ data }: { data: StorageOverview }) {
  const { t } = useTranslation();
  const cards = [
    { label: t("Files in pages"), u: data.usage.pages },
    { label: t("Files in chats"), u: data.usage.chat },
  ];
  return (
    <SimpleGrid cols={{ base: 1, sm: 2 }}>
      {cards.map(({ label, u }) => {
        const total = u.internalBytes + u.externalBytes;
        const pct = total ? (u.externalBytes / total) * 100 : 0;
        return (
          <Card key={label} withBorder radius="md" p="md">
            <Text fw={600} mb={6}>{label}</Text>
            <Progress.Root size="lg" mb={8}>
              <Progress.Section value={total ? 100 - pct : 0} color="blue" />
              <Progress.Section value={pct} color="teal" />
            </Progress.Root>
            <Group justify="space-between">
              <Text size="sm">
                <IconServer size={14} style={{ verticalAlign: -2 }} /> {t("On this server")}:{" "}
                <b>{formatBytes(u.internalBytes)}</b> ({u.internalFiles})
              </Text>
              <Text size="sm">
                <IconCloudUpload size={14} style={{ verticalAlign: -2 }} /> {t("External")}:{" "}
                <b>{formatBytes(u.externalBytes)}</b> ({u.externalFiles})
              </Text>
            </Group>
          </Card>
        );
      })}
    </SimpleGrid>
  );
}

// ------------------------------------------------------------------ Fortschritt

/** Eine Zeile „Datei · Von → Nach“ in der Fortschrittsanzeige. */
function MoveLine({
  file,
  placeName,
  active,
  ok,
  skipped,
}: {
  file: MoveJobFile;
  placeName: (id: string) => string;
  active?: boolean;
  ok?: boolean;
  skipped?: boolean;
}) {
  const { t } = useTranslation();
  const icon = active ? (
    <Loader size={12} />
  ) : ok === false ? (
    <IconAlertTriangle size={14} color="var(--mantine-color-red-6)" />
  ) : (
    <IconCheck size={14} color={skipped ? "var(--mantine-color-dimmed)" : "var(--mantine-color-teal-6)"} />
  );
  return (
    <Group gap={8} wrap="nowrap" mt={active ? 6 : 0}>
      {icon}
      <Text size={active ? "sm" : "xs"} fw={active ? 500 : 400} truncate style={{ minWidth: 0, flex: 1 }} title={file.name}>
        {file.name}
        {file.size != null && (
          <Text span c="dimmed" size="xs">
            {" · "}
            {formatBytes(file.size)}
          </Text>
        )}
        {skipped && (
          <Text span c="dimmed" size="xs">
            {" · "}
            {t("already there")}
          </Text>
        )}
      </Text>
      <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>
        <Badge size="sm" variant="light" color={file.from === "internal" ? "blue" : "teal"} style={{ textTransform: "none" }}>
          {placeName(file.from)}
        </Badge>
        <IconArrowRight size={14} color="var(--mantine-color-dimmed)" />
        <Badge size="sm" variant="light" color={file.to === "internal" ? "blue" : "teal"} style={{ textTransform: "none" }}>
          {placeName(file.to)}
        </Badge>
      </Group>
    </Group>
  );
}

function JobCard({
  initial,
  targets,
  onFinished,
}: {
  initial: MoveJob | null;
  targets: StorageTarget[];
  onFinished: () => void;
}) {
  const { t } = useTranslation();
  const placeName = (id: string) =>
    id === "internal" ? t("This server") : (targets.find((x) => x.id === id)?.name ?? t("External"));
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ["lt4-storage-job"],
    queryFn: async () => (await storageApi.job()).job,
    initialData: initial,
    refetchInterval: (q) => (q.state.data?.running ? 1500 : false),
  });
  const job = data;
  const [wasRunning, setWasRunning] = useState(false);
  useEffect(() => {
    if (job?.running) setWasRunning(true);
    else if (wasRunning) {
      setWasRunning(false);
      onFinished();
      queryClient.invalidateQueries({ queryKey: ["lt4-storage-files"] });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.running]);
  if (!job) return null;
  const pct = job.total ? (job.done / job.total) * 100 : 100;
  return (
    <Card withBorder radius="md" p="md">
      <Group justify="space-between" mb={6}>
        <Text fw={600}>
          {job.running ? t("Moving files…") : t("Last move")}{" "}
          <Text span c="dimmed" size="sm">
            {t("{{done}} of {{total}} files", { done: job.done, total: job.total })}
          </Text>
        </Text>
        {job.running && (
          <Button size="xs" variant="default" onClick={() => storageApi.cancelJob().then(() => queryClient.invalidateQueries({ queryKey: ["lt4-storage-job"] }))}>
            {t("Stop")}
          </Button>
        )}
      </Group>
      <Progress value={pct} animated={job.running} mb={6} />
      <Text size="sm">
        {t("Moved: {{moved}}", { moved: job.moved })}
        {(job.bytesMoved ?? 0) > 0 && ` (${formatBytes(job.bytesMoved)})`}
        {job.failed > 0 && (
          <Text span c="red" size="sm">
            {" · "}
            {t("Failed: {{failed}}", { failed: job.failed })}
          </Text>
        )}
      </Text>
      {job.current && <MoveLine file={job.current} placeName={placeName} active />}
      {(job.recent?.length ?? 0) > 0 && (
        <Stack gap={2} mt={6}>
          <Text size="xs" c="dimmed" fw={600}>
            {t("Recently moved")}
          </Text>
          {job.recent!.slice(0, job.running ? 4 : 8).map((f, i) => (
            <MoveLine key={i} file={f} placeName={placeName} ok={f.ok} skipped={f.skipped} />
          ))}
        </Stack>
      )}
      {job.errors.length > 0 && (
        <Stack gap={2} mt={6}>
          {job.errors.slice(0, 5).map((e, i) => (
            <Text key={i} size="xs" c="red">{e}</Text>
          ))}
        </Stack>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ Ziele

function TargetsCard({
  data,
  onEdit,
  onChanged,
}: {
  data: StorageOverview;
  onEdit: (t: StorageTarget | "new") => void;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { can } = useUserRole();
  const canBackups = can("backups");
  const [busy, setBusy] = useState<string | null>(null);

  const test = async (target: StorageTarget) => {
    setBusy(target.id);
    try {
      const r = await storageApi.test(target.id);
      notifications.show(
        r.ok
          ? { color: "green", message: t("Connection works ({{ms}} ms)", { ms: r.ms }) }
          : { color: "red", autoClose: 15000, title: t("Connection failed"), message: r.error },
      );
    } catch (err) {
      notifications.show({ color: "red", message: errorMessage(err) });
    } finally {
      setBusy(null);
      onChanged();
    }
  };

  const connect = async (target: StorageTarget) => {
    try {
      const { url } = await storageApi.oauthStart(target.id);
      window.location.href = url;
    } catch (err) {
      notifications.show({ color: "red", message: errorMessage(err) });
    }
  };

  const bringBack = (target: StorageTarget) =>
    modals.openConfirmModal({
      title: t("Bring all files back"),
      children: (
        <Text size="sm">
          {t("All {{count}} files on {{name}} are copied back to this server and then removed from {{name}}.", {
            count: target.files,
            name: target.name,
          })}
        </Text>
      ),
      labels: { confirm: t("Bring back"), cancel: t("Cancel") },
      onConfirm: async () => {
        try {
          await storageApi.moveBulk({ area: "all", location: target.id, to: "internal" });
          queryClient.invalidateQueries({ queryKey: ["lt4-storage-job"] });
        } catch (err) {
          notifications.show({ color: "red", message: errorMessage(err) });
        }
      },
    });

  const remove = (target: StorageTarget) =>
    modals.openConfirmModal({
      title: t("Delete storage target"),
      children: <Text size="sm">{t("Delete {{name}}? The files on it are not touched.", { name: target.name })}</Text>,
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await storageApi.remove(target.id);
          onChanged();
        } catch (err) {
          notifications.show({ color: "red", message: errorMessage(err) });
        }
      },
    });

  return (
    <Card withBorder radius="md" p="md">
      <Group justify="space-between" mb="sm">
        <Text fw={600}>{t("Storage targets")}</Text>
        <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => onEdit("new")}>
          {t("Add storage")}
        </Button>
      </Group>
      {data.targets.length === 0 ? (
        <Text size="sm" c="dimmed">{t("No external storage yet. All files are stored on this server.")}</Text>
      ) : (
        <Table.ScrollContainer minWidth={640}>
          <Table verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t("Name")}</Table.Th>
                <Table.Th>{t("Type")}</Table.Th>
                <Table.Th>{t("Status")}</Table.Th>
                <Table.Th>{t("Files")}</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {data.targets.map((target) => {
                const forBackups = data.settings.backupTargetId === target.id;
                // Dorthin gehen Kopien aller Daten: ändern nur mit dem Recht "Sicherungen"
                const locked = forBackups && !canBackups;
                return (
                <Table.Tr key={target.id}>
                  <Table.Td>
                    <Text size="sm" fw={500}>{target.name}</Text>
                    {target.config.accountName && (
                      <Text size="xs" c="dimmed">{target.config.accountName}</Text>
                    )}
                    {forBackups && (
                      <Tooltip
                        label={t("Backups are copied here. Only people who may manage backups can change this storage.")}
                        multiline
                        w={260}
                      >
                        <Badge size="xs" variant="light" color="teal">{t("Backups")}</Badge>
                      </Tooltip>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">{t(TYPE_LABELS[target.type])}</Text>
                  </Table.Td>
                  <Table.Td>
                    <StatusBadge target={target} />
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">
                      {target.files} · {formatBytes(target.bytes)}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} justify="flex-end" wrap="nowrap">
                      {OAUTH.includes(target.type) && !target.connected ? (
                        <Button size="xs" leftSection={<IconPlugConnected size={14} />} disabled={locked} onClick={() => connect(target)}>
                          {t("Connect")}
                        </Button>
                      ) : (
                        <Button size="xs" variant="default" loading={busy === target.id} onClick={() => test(target)}>
                          {t("Test")}
                        </Button>
                      )}
                      <Menu position="bottom-end" withinPortal>
                        <Menu.Target>
                          <ActionIcon variant="subtle" color="gray">
                            <IconDots size={16} />
                          </ActionIcon>
                        </Menu.Target>
                        <Menu.Dropdown>
                          <Menu.Item leftSection={<IconPencil size={14} />} disabled={locked} onClick={() => onEdit(target)}>
                            {t("Edit")}
                          </Menu.Item>
                          {OAUTH.includes(target.type) && target.connected && (
                            <Menu.Item leftSection={<IconPlugConnected size={14} />} disabled={locked} onClick={() => connect(target)}>
                              {t("Connect again")}
                            </Menu.Item>
                          )}
                          <Menu.Item
                            leftSection={<IconArrowBackUp size={14} />}
                            disabled={target.files === 0}
                            onClick={() => bringBack(target)}
                          >
                            {t("Bring all files back")}
                          </Menu.Item>
                          <Menu.Divider />
                          <Menu.Item
                            color="red"
                            leftSection={<IconTrash size={14} />}
                            disabled={target.files > 0 || locked}
                            onClick={() => remove(target)}
                          >
                            {t("Delete")}
                          </Menu.Item>
                        </Menu.Dropdown>
                      </Menu>
                    </Group>
                  </Table.Td>
                </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      {data.mainDriver !== "local" && (
        <Text size="xs" c="dimmed" mt="xs">
          {t("Main storage of this server: {{driver}}", { driver: data.mainDriver })}
        </Text>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ Dialog Ziel

type FieldDef = {
  key: string;
  label: string;
  kind?: "text" | "secret" | "number" | "textarea" | "switch";
  placeholder?: string;
  description?: string;
  required?: boolean;
};

function fieldsFor(type: StorageType, mountRoot: string): FieldDef[] {
  const base: FieldDef = {
    key: "basePath",
    label: "Main folder on the storage",
    placeholder: "LT4-Docs-Data",
    description: "All folders below are created inside it.",
  };
  switch (type) {
    case "webdav":
      return [
        { key: "url", label: "WebDAV address", placeholder: "https://…", required: true },
        { key: "username", label: "User name" },
        { key: "password", label: "Password or app password", kind: "secret" },
        base,
      ];
    case "sftp":
      return [
        { key: "host", label: "Server", placeholder: "uXXXXXX.your-storagebox.de", required: true },
        { key: "port", label: "Port", kind: "number", placeholder: "22" },
        { key: "username", label: "User name", required: true },
        { key: "password", label: "Password", kind: "secret" },
        { key: "privateKey", label: "Private key (instead of password)", kind: "textarea", placeholder: "-----BEGIN OPENSSH PRIVATE KEY-----" },
        base,
      ];
    case "s3":
      return [
        { key: "endpoint", label: "Endpoint", placeholder: "https://fsn1.your-objectstorage.com", description: "Leave empty for Amazon S3." },
        { key: "region", label: "Region", placeholder: "fsn1" },
        { key: "bucket", label: "Bucket", required: true },
        { key: "accessKeyId", label: "Access key", required: true },
        { key: "secretAccessKey", label: "Secret key", kind: "secret", required: true },
        { key: "forcePathStyle", label: "Path-style addresses (MinIO and others)", kind: "switch" },
        { ...base, placeholder: "lt4-docs-data" },
      ];
    case "local":
      return [
        {
          key: "url",
          label: "Folder",
          placeholder: "proton",
          description: `Relative to ${mountRoot} (mounted into the container).`,
        },
        base,
      ];
    default:
      return [
        { key: "clientId", label: "App key / client ID", required: true },
        { key: "clientSecret", label: "App secret / client secret", kind: "secret", required: true },
        base,
      ];
  }
}

const OAUTH_HELP: Record<string, string> = {
  dropbox:
    "Create an app at dropbox.com/developers/apps (access type: App folder, permissions files.content.write and files.content.read, account_info.read). Enter the redirect address below there.",
  onedrive:
    "Register an app at entra.microsoft.com (App registrations, account type: personal and work accounts, platform Web). Enter the redirect address below, create a client secret and allow Files.ReadWrite and offline_access.",
  gdrive:
    "Create an OAuth client (type: web application) in the Google Cloud console, enable the Google Drive API and enter the redirect address below. Publish the consent screen (In production), otherwise Google ends the connection after 7 days.",
};

function TargetModal({
  data,
  target,
  onClose,
  onSaved,
}: {
  data: StorageOverview;
  target: StorageTarget | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [presetKey, setPresetKey] = useState<string>(
    target ? (PRESETS.find((p) => p.type === target.type)?.key ?? "webdav") : "nextcloud",
  );
  const preset: StoragePreset = PRESETS.find((p) => p.key === presetKey) ?? PRESETS[0];
  const type: StorageType = target?.type ?? preset.type;
  const [name, setName] = useState(target?.name ?? "");
  const [enabled, setEnabled] = useState(target?.enabled ?? true);
  const [values, setValues] = useState<Record<string, any>>(target?.config ?? preset.defaults ?? {});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (target) return;
    setValues({ ...(preset.defaults ?? {}) });
    setName((n) => n || "");
  }, [presetKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const fields = fieldsFor(type, data.mountRoot);
  const set = (k: string, v: any) => setValues((s) => ({ ...s, [k]: v }));

  // SFTP: Der Schlüssel gehört zu genau einem Server und wird vor dem Speichern bestätigt
  const host = String(values.host ?? "").trim();
  const port = Number(values.port) || 22;
  const savedHostKey: string | undefined =
    target?.config.host === host && (Number(target?.config.port) || 22) === port
      ? target?.config.hostKey
      : undefined;
  const [hostKey, setHostKey] = useState<HostKeyState | null>(null);
  const checked = hostKey?.host === host && hostKey.port === port ? hostKey : null;
  const [loadingKey, setLoadingKey] = useState(false);

  const loadHostKey = async () => {
    setLoadingKey(true);
    try {
      const { hostKey: key } = await storageApi.hostKey(host, port);
      setHostKey({ host, port, key });
    } catch (err) {
      setHostKey({ host, port, error: errorMessage(err) });
    } finally {
      setLoadingKey(false);
    }
  };

  const insecure = /^http:\/\//i.test(String((type === "s3" ? values.endpoint : values.url) ?? "").trim());
  const confirmKey = type === "sftp" && !savedHostKey && !checked;

  const save = async () => {
    if (confirmKey && host) return loadHostKey();
    setSaving(true);
    try {
      const { hostKey: _old, ...rest } = values;
      const body = {
        name: name.trim() || t(preset.label),
        enabled,
        config: type === "sftp" ? { ...rest, hostKey: checked?.key ?? savedHostKey } : rest,
      };
      const saved = target
        ? await storageApi.update({ targetId: target.id, ...body })
        : await storageApi.create({ ...body, type });
      notifications.show({ color: "green", message: t("Saved") });
      if (OAUTH.includes(type) && !saved.connected) {
        const { url } = await storageApi.oauthStart(saved.id);
        window.location.href = url;
        return;
      }
      onSaved();
    } catch (err) {
      notifications.show({ color: "red", message: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal opened onClose={onClose} title={target ? t("Edit storage") : t("Add storage")} size="lg">
      <Stack gap="sm">
        {!target && (
          <Select
            label={t("Provider")}
            data={PRESETS.map((p) => ({ value: p.key, label: t(p.label) }))}
            value={presetKey}
            onChange={(v) => v && setPresetKey(v)}
            allowDeselect={false}
            comboboxProps={{ withinPortal: true }}
          />
        )}
        {!target && preset.hint && (
          <Alert color="blue" variant="light">
            <Text size="sm">{t(preset.hint)}</Text>
          </Alert>
        )}
        {OAUTH.includes(type) && (
          <Alert color="gray" variant="light">
            <Text size="sm" mb={6}>{t(OAUTH_HELP[type])}</Text>
            <Group gap={6} wrap="nowrap">
              <Text size="xs" ff="monospace" style={{ wordBreak: "break-all" }}>{data.redirectUri}</Text>
              <CopyButton value={data.redirectUri}>
                {({ copied, copy }) => (
                  <ActionIcon variant="subtle" onClick={copy} aria-label={t("Copy")}>
                    {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                  </ActionIcon>
                )}
              </CopyButton>
            </Group>
          </Alert>
        )}
        <TextInput label={t("Name")} placeholder={t(preset.label)} value={name} onChange={(e) => setName(e.currentTarget.value)} />
        {fields.map((f) => {
          const label = t(f.label);
          const description = f.description ? t(f.description) : undefined;
          if (f.kind === "secret") {
            const has = target?.secrets?.[f.key];
            return (
              <PasswordInput
                key={f.key}
                label={label}
                required={f.required && !has}
                placeholder={has ? t("Saved – leave empty to keep") : f.placeholder}
                value={values[f.key] ?? ""}
                onChange={(e) => set(f.key, e.currentTarget.value)}
                autoComplete="new-password"
              />
            );
          }
          if (f.kind === "textarea") {
            const has = target?.secrets?.[f.key];
            return (
              <Textarea
                key={f.key}
                label={label}
                autosize
                minRows={2}
                maxRows={6}
                placeholder={has ? t("Saved – leave empty to keep") : f.placeholder}
                value={values[f.key] ?? ""}
                onChange={(e) => set(f.key, e.currentTarget.value)}
                styles={{ input: { fontFamily: "monospace", fontSize: 12 } }}
              />
            );
          }
          if (f.kind === "number") {
            return (
              <NumberInput
                key={f.key}
                label={label}
                placeholder={f.placeholder}
                value={values[f.key] ?? ""}
                onChange={(v) => set(f.key, v === "" ? undefined : Number(v))}
                min={1}
                max={65535}
                allowDecimal={false}
              />
            );
          }
          if (f.kind === "switch") {
            return (
              <Switch key={f.key} label={label} checked={!!values[f.key]} onChange={(e) => set(f.key, e.currentTarget.checked)} />
            );
          }
          const locked = f.key === "basePath" && (target?.files ?? 0) > 0;
          return (
            <TextInput
              key={f.key}
              label={label}
              required={f.required}
              disabled={locked}
              description={locked ? t("Can only be changed while the target holds no files.") : description}
              placeholder={f.placeholder}
              value={values[f.key] ?? ""}
              onChange={(e) => set(f.key, e.currentTarget.value)}
            />
          );
        })}
        {insecure && (
          <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={16} />}>
            <Text size="sm">
              {t("This address uses http without encryption. Password and files can be read on the way. Only use it inside your own network.")}
            </Text>
          </Alert>
        )}
        {type === "sftp" && (savedHostKey || checked) && (
          <HostKeyBox saved={savedHostKey} checked={checked} loading={loadingKey} onCheck={loadHostKey} />
        )}
        <FolderEditor
          base={(values.basePath ?? "").trim()}
          rules={values.folders ?? DEFAULT_FOLDER_RULES}
          onChange={(r) => set("folders", r)}
        />
        <Switch label={t("Enabled")} checked={enabled} onChange={(e) => setEnabled(e.currentTarget.checked)} />
        <Group justify="flex-end" mt="sm">
          <Button variant="default" onClick={onClose}>{t("Cancel")}</Button>
          <Button
            loading={saving || loadingKey}
            color={checked?.key && savedHostKey && checked.key !== savedHostKey ? "red" : undefined}
            onClick={save}
          >
            {OAUTH.includes(type) && !target?.connected
              ? t("Save and connect")
              : confirmKey
                ? t("Continue")
                : checked?.key && checked.key !== savedHostKey
                  ? t("Trust this server and save")
                  : checked?.error
                    ? t("Save anyway")
                    : t("Save")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

type HostKeyState = { host: string; port: number; key?: string; error?: string };

/** Fingerabdruck des SFTP-Servers zeigen und bestätigen lassen. */
function HostKeyBox({
  saved,
  checked,
  loading,
  onCheck,
}: {
  saved?: string;
  checked: HostKeyState | null;
  loading: boolean;
  onCheck: () => void;
}) {
  const { t } = useTranslation();
  const changed = !!checked?.key && !!saved && checked.key !== saved;
  const same = !!checked?.key && checked.key === saved;
  const key = checked?.key ?? saved;
  const text = checked?.error
    ? `${t("The server could not be reached, so its key is not checked yet.")} ${checked.error}`
    : changed
      ? t("The server now shows a different key than before. That is normal after a new installation, but it can also mean that someone is posing as your server. Only continue if you know why it changed.")
      : same
        ? t("The server still shows the saved key.")
        : checked
          ? t("Compare this fingerprint with the one your provider shows. From now on, LT4-Docs only connects if the server shows this key.")
          : t("LT4-Docs only connects if the server shows this key.");
  return (
    <Alert
      variant="light"
      color={checked?.error ? "yellow" : changed ? "red" : same || !checked ? "gray" : "blue"}
      icon={changed || checked?.error ? <IconAlertTriangle size={16} /> : same ? <IconShieldCheck size={16} /> : <IconFingerprint size={16} />}
      title={t("Server key (fingerprint)")}
    >
      <Stack gap={6}>
        <Text size="sm">{text}</Text>
        {changed && (
          <Text size="xs" ff="monospace" c="dimmed" td="line-through" style={{ wordBreak: "break-all" }}>
            {saved}
          </Text>
        )}
        {key && (
          <Text size="xs" ff="monospace" style={{ wordBreak: "break-all" }}>
            {key}
          </Text>
        )}
        <Group>
          <Button size="compact-xs" variant="default" loading={loading} onClick={onCheck}>
            {t("Check server key again")}
          </Button>
        </Group>
      </Stack>
    </Alert>
  );
}

// ------------------------------------------------------------------ Regeln

/** Eigene Ordner auf einem Ziel: Pfad + welche Inhalte hinein. */
function FolderEditor({
  base,
  rules,
  onChange,
}: {
  base: string;
  rules: FolderRule[];
  onChange: (r: FolderRule[]) => void;
}) {
  const { t } = useTranslation();
  const update = (i: number, patch: Partial<FolderRule>) =>
    onChange(rules.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const owner = (c: FolderContent) => rules.findIndex((r) => r.contents.includes(c));
  const unassigned = FOLDER_CONTENTS.filter((c) => owner(c) < 0 || !rules[owner(c)].path.trim());
  const prefix = base ? `${base.replace(/^\/+|\/+$/g, "")}/` : "";

  return (
    <Stack gap={6} mt={4}>
      <Text size="sm" fw={500}>{t("Folders")}</Text>
      <Text size="xs" c="dimmed" mt={-4}>
        {t("Create as many folders as you like inside the main folder (subfolders with /) and choose what goes into each. Changes only affect files moved afterwards.")}
      </Text>
      {rules.map((r, i) => (
        <Group key={i} gap="xs" align="flex-start" wrap="nowrap">
          <TextInput
            placeholder={t("e.g. Pages/Images")}
            leftSection={<IconFolder size={14} />}
            value={r.path}
            onChange={(e) => update(i, { path: e.currentTarget.value })}
            style={{ flex: "0 0 38%" }}
            aria-label={t("Folder")}
          />
          <MultiSelect
            placeholder={r.contents.length ? undefined : t("Nothing yet")}
            data={FOLDER_CONTENTS.map((c) => ({
              value: c,
              label: t(FOLDER_CONTENT_LABELS[c]),
              disabled: owner(c) >= 0 && owner(c) !== i,
            }))}
            value={r.contents}
            onChange={(v) => update(i, { contents: v as FolderContent[] })}
            style={{ flex: 1 }}
            aria-label={t("Contents")}
          />
          <ActionIcon
            variant="subtle"
            color="red"
            mt={4}
            onClick={() => onChange(rules.filter((_, j) => j !== i))}
            aria-label={t("Remove folder")}
          >
            <IconTrash size={16} />
          </ActionIcon>
        </Group>
      ))}
      <Group justify="space-between" align="flex-start">
        <Button
          size="xs"
          variant="light"
          leftSection={<IconPlus size={14} />}
          onClick={() => onChange([...rules, { path: "", contents: [] }])}
          disabled={rules.length >= 30}
        >
          {t("Add folder")}
        </Button>
        {rules !== DEFAULT_FOLDER_RULES && (
          <Button size="xs" variant="subtle" onClick={() => onChange(DEFAULT_FOLDER_RULES)}>
            {t("Reset")}
          </Button>
        )}
      </Group>
      {unassigned.length > 0 && (
        <Text size="xs" c="dimmed">
          {t("Not assigned, uses the standard folder:")}{" "}
          {unassigned.map((c) => `${t(FOLDER_CONTENT_LABELS[c])} → ${prefix}${DEFAULT_FOLDER[c]}`).join(", ")}
        </Text>
      )}
    </Stack>
  );
}

function RulesCard({ data, onChanged }: { data: StorageOverview; onChanged: () => void }) {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const canBackups = can("backups");
  const queryClient = useQueryClient();
  const s = data.settings;
  const usable = data.targets.filter((x) => x.enabled && (!OAUTH.includes(x.type) || x.connected));
  const targetOptions = usable.map((x) => ({ value: x.id, label: x.name }));
  const [minMb, setMinMb] = useState<number>(s.autoMinSizeMb);
  useEffect(() => setMinMb(s.autoMinSizeMb), [s.autoMinSizeMb]);

  const save = async (patch: Partial<typeof s>) => {
    try {
      await storageApi.updateSettings(patch);
      notifications.show({ color: "green", message: t("Saved") });
      onChanged();
    } catch (err) {
      notifications.show({ color: "red", message: errorMessage(err) });
    }
  };

  const moveChat = async (to: string) => {
    try {
      await storageApi.moveBulk({ area: "chat", location: to === "internal" ? "external" : "internal", to });
      queryClient.invalidateQueries({ queryKey: ["lt4-storage-job"] });
    } catch (err) {
      notifications.show({ color: "red", message: errorMessage(err) });
    }
  };

  const chat = data.usage.chat;
  return (
    <Card withBorder radius="md" p="md">
      <Text fw={600} mb="sm">{t("Rules for new files")}</Text>
      <Stack gap="md">
        <div>
          <Select
            label={t("Move new files in pages to")}
            description={t("Uploads are saved on this server first and moved in the background, so uploading never waits for external storage.")}
            data={[{ value: "", label: t("Keep on this server") }, ...targetOptions]}
            value={s.autoTargetId ?? ""}
            onChange={(v) => save({ autoTargetId: v || null })}
            allowDeselect={false}
            maw={420}
          />
          {s.autoTargetId && (
            <Group mt="xs" gap="lg" align="flex-end">
              <Checkbox.Group
                label={t("Only these kinds of files")}
                value={s.autoKinds}
                onChange={(v) => save({ autoKinds: v as FileKind[] })}
              >
                <Group gap="md" mt={4}>
                  {FILE_KINDS.map((k) => (
                    <Checkbox key={k} value={k} label={t(KIND_LABELS[k])} />
                  ))}
                </Group>
              </Checkbox.Group>
              <NumberInput
                label={t("From size (MB)")}
                description={t("0 = all sizes")}
                value={minMb}
                min={0}
                max={102400}
                decimalScale={2}
                w={160}
                onChange={(v) => setMinMb(Number(v) || 0)}
                onBlur={() => minMb !== s.autoMinSizeMb && save({ autoMinSizeMb: minMb })}
              />
            </Group>
          )}
        </div>

        <div>
          <Select
            label={t("Files in direct messages and group chats")}
            description={t("Files, images and voice messages sent in chats are stored here.")}
            data={[{ value: "", label: t("Keep on this server") }, ...targetOptions]}
            value={s.chatTargetId ?? ""}
            onChange={(v) => save({ chatTargetId: v || null })}
            allowDeselect={false}
            maw={420}
          />
          <Group gap="xs" mt="xs">
            {s.chatTargetId && chat.internalFiles > 0 && (
              <Button size="xs" variant="light" onClick={() => moveChat(s.chatTargetId!)}>
                {t("Move existing chat files there ({{count}})", { count: chat.internalFiles })}
              </Button>
            )}
            {chat.externalFiles > 0 && (
              <Button size="xs" variant="default" onClick={() => moveChat("internal")}>
                {t("Bring chat files back to this server ({{count}})", { count: chat.externalFiles })}
              </Button>
            )}
          </Group>
        </div>
        <Select
          label={t("Copy backups to")}
          description={
            canBackups
              ? t("Every new backup (manual and scheduled) is also copied there. Deleting a backup also deletes the copy.")
              : t("Only people who may manage backups can change this.")
          }
          data={[{ value: "", label: t("Do not copy") }, ...targetOptions]}
          value={s.backupTargetId ?? ""}
          onChange={(v) => save({ backupTargetId: v || null })}
          disabled={!canBackups}
          allowDeselect={false}
          maw={420}
        />
        {s.backupTargetId && !data.backupsEncrypted && (
          <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={16} />}>
            <Text size="sm">
              {t("Backups are copied to an external storage without encryption. Whoever can read that storage can read all pages. Set a password to protect them.")}{" "}
              {canBackups && (
                <Anchor component={Link} to="/settings/backups" size="sm">{t("Set password")}</Anchor>
              )}
            </Text>
          </Alert>
        )}
        {usable.length === 0 && (
          <Text size="xs" c="dimmed">{t("Add and connect a storage target first.")}</Text>
        )}
      </Stack>
    </Card>
  );
}

// ------------------------------------------------------------------ Dateien

function FilesCard({ data, onChanged }: { data: StorageOverview; onChanged: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<FileFilter>({ location: "all", sort: "size", kinds: [] });
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<StorageFile | null>(null);

  useEffect(() => {
    const h = setTimeout(() => setFilter((f) => ({ ...f, q })), 300);
    return () => clearTimeout(h);
  }, [q]);
  useEffect(() => {
    setPage(1);
    setSelected(new Set());
  }, [filter]);

  const { data: files, isFetching } = useQuery({
    queryKey: ["lt4-storage-files", filter, page],
    queryFn: () => storageApi.files({ ...filter, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
    placeholderData: (prev) => prev,
  });

  const targetsById = useMemo(() => new Map(data.targets.map((x) => [x.id, x])), [data.targets]);
  const usable = data.targets.filter((x) => x.enabled && (!OAUTH.includes(x.type) || x.connected));
  const items = files?.items ?? [];
  const allChecked = items.length > 0 && items.every((i) => selected.has(i.id));

  const started = () => {
    setSelected(new Set());
    queryClient.invalidateQueries({ queryKey: ["lt4-storage-job"] });
    onChanged();
  };

  const moveSelected = async (to: string) => {
    try {
      await storageApi.move([...selected], to);
      started();
    } catch (err) {
      notifications.show({ color: "red", message: errorMessage(err) });
    }
  };

  const moveAll = (to: string) =>
    modals.openConfirmModal({
      title: t("Move all matching files"),
      children: (
        <Text size="sm">
          {t("Move all {{count}} files that match the filter to {{target}}?", {
            count: files?.total ?? 0,
            target: to === "internal" ? t("this server") : (targetsById.get(to)?.name ?? ""),
          })}
        </Text>
      ),
      labels: { confirm: t("Move"), cancel: t("Cancel") },
      onConfirm: async () => {
        try {
          await storageApi.moveBulk({ ...filter, area: "pages", to });
          started();
        } catch (err) {
          notifications.show({ color: "red", message: errorMessage(err) });
        }
      },
    });

  const moveMenu = (label: string, onPick: (to: string) => void, disabled = false) => (
    <Menu withinPortal position="bottom-start">
      <Menu.Target>
        <Button size="xs" variant="light" disabled={disabled}>{label}</Button>
      </Menu.Target>
      <Menu.Dropdown>
        {usable.map((x) => (
          <Menu.Item key={x.id} leftSection={<IconCloudUpload size={14} />} onClick={() => onPick(x.id)}>
            {t("To {{name}}", { name: x.name })}
          </Menu.Item>
        ))}
        {usable.length > 0 && <Menu.Divider />}
        <Menu.Item leftSection={<IconServer size={14} />} onClick={() => onPick("internal")}>
          {t("Back to this server")}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );

  return (
    <Card withBorder radius="md" p="md">
      <Text fw={600} mb="sm">{t("Files in pages")}</Text>
      <Group gap="sm" mb="sm" align="flex-end">
        <TextInput
          leftSection={<IconSearch size={14} />}
          placeholder={t("Search file name")}
          value={q}
          onChange={(e) => setQ(e.currentTarget.value)}
          w={220}
        />
        <Select
          data={[
            { value: "all", label: t("All locations") },
            { value: "internal", label: t("On this server") },
            { value: "external", label: t("External (all)") },
            ...data.targets.map((x) => ({ value: x.id, label: x.name })),
          ]}
          value={filter.location ?? "all"}
          onChange={(v) => setFilter((f) => ({ ...f, location: v ?? "all" }))}
          allowDeselect={false}
          w={190}
        />
        <Select
          data={(data.spaces ?? []).map((x) => ({ value: x.id, label: x.name }))}
          placeholder={t("All spaces")}
          value={filter.spaceId ?? null}
          onChange={(v) => setFilter((f) => ({ ...f, spaceId: v || undefined }))}
          clearable
          searchable
          w={180}
        />
        <Select
          data={[
            { value: "", label: t("All kinds") },
            ...FILE_KINDS.map((k) => ({ value: k, label: t(KIND_LABELS[k]) })),
          ]}
          value={filter.kinds?.[0] ?? ""}
          onChange={(v) => setFilter((f) => ({ ...f, kinds: v ? [v as FileKind] : [] }))}
          allowDeselect={false}
          w={150}
        />
        <Select
          data={[
            { value: "size", label: t("Largest first") },
            { value: "newest", label: t("Newest first") },
            { value: "name", label: t("By name") },
          ]}
          value={filter.sort ?? "size"}
          onChange={(v) => setFilter((f) => ({ ...f, sort: (v as any) ?? "size" }))}
          allowDeselect={false}
          w={150}
        />
        {isFetching && <Loader size="xs" />}
      </Group>

      <Group gap="xs" mb="xs">
        {moveMenu(t("Move selected ({{count}})", { count: selected.size }), moveSelected, selected.size === 0)}
        {moveMenu(t("Move all matching ({{count}})", { count: files?.total ?? 0 }), moveAll, !files?.total)}
      </Group>

      <Table.ScrollContainer minWidth={700}>
        <Table verticalSpacing={6} highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={36}>
                <Checkbox
                  checked={allChecked}
                  indeterminate={!allChecked && items.some((i) => selected.has(i.id))}
                  onChange={() =>
                    setSelected((s) => {
                      const n = new Set(s);
                      if (allChecked) items.forEach((i) => n.delete(i.id));
                      else items.forEach((i) => n.add(i.id));
                      return n;
                    })
                  }
                  aria-label={t("Select all")}
                />
              </Table.Th>
              <Table.Th>{t("File")}</Table.Th>
              <Table.Th>{t("Page")}</Table.Th>
              <Table.Th>{t("Size")}</Table.Th>
              <Table.Th>{t("Location")}</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {items.map((f) => {
              const target = f.targetId ? targetsById.get(f.targetId) : null;
              return (
                <Table.Tr key={f.id}>
                  <Table.Td>
                    <Checkbox
                      checked={selected.has(f.id)}
                      onChange={() =>
                        setSelected((s) => {
                          const n = new Set(s);
                          if (n.has(f.id)) n.delete(f.id);
                          else n.add(f.id);
                          return n;
                        })
                      }
                      aria-label={f.fileName}
                    />
                  </Table.Td>
                  <Table.Td maw={260}>
                    <Anchor
                      component="button"
                      size="sm"
                      title={f.fileName}
                      onClick={() => setPreview(f)}
                      style={{ display: "block", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "left" }}
                    >
                      {f.fileName}
                    </Anchor>
                  </Table.Td>
                  <Table.Td maw={240}>
                    {f.pageSlug && f.spaceSlug ? (
                      <Anchor component={Link} to={`/s/${f.spaceSlug}/p/${f.pageSlug}`} size="sm" truncate="end" display="block">
                        {f.pageTitle || t("Untitled")}
                      </Anchor>
                    ) : (
                      <Text size="sm" c="dimmed">–</Text>
                    )}
                    {f.spaceName && <Text size="xs" c="dimmed" truncate="end">{f.spaceName}</Text>}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">{formatBytes(f.fileSize)}</Text>
                  </Table.Td>
                  <Table.Td>
                    {target ? (
                      <Badge
                        variant="light"
                        color={target.status === "offline" ? "red" : "teal"}
                        leftSection={target.status === "offline" ? <IconAlertTriangle size={12} /> : <IconCloudUpload size={12} />}
                      >
                        {target.name}
                      </Badge>
                    ) : (
                      <Badge variant="light" color="blue" leftSection={<IconServer size={12} />}>
                        {t("This server")}
                      </Badge>
                    )}
                  </Table.Td>
                </Table.Tr>
              );
            })}
            {items.length === 0 && (
              <Table.Tr>
                <Table.Td colSpan={5}>
                  <Text size="sm" c="dimmed">{t("No files found")}</Text>
                </Table.Td>
              </Table.Tr>
            )}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      {(files?.total ?? 0) > PAGE_SIZE && (
        <Pagination mt="sm" size="sm" total={Math.ceil((files?.total ?? 0) / PAGE_SIZE)} value={page} onChange={setPage} />
      )}
      <StorageFilePreview
        file={preview}
        targetName={preview?.targetId ? (targetsById.get(preview.targetId)?.name ?? t("External")) : t("This server")}
        onClose={() => setPreview(null)}
      />
    </Card>
  );
}

/** Adresse, unter der die Datei abgerufen wird (wie im Editor). */
function storageFileUrl(f: StorageFile) {
  return `/api/files/${f.id}/${encodeURIComponent(f.fileName)}`;
}

function previewKind(f: StorageFile): "image" | "video" | "audio" | "pdf" | "other" {
  const m = (f.mimeType ?? "").toLowerCase();
  if (m.startsWith("image/")) return "image";
  if (m.startsWith("video/")) return "video";
  if (m.startsWith("audio/")) return "audio";
  if (m === "application/pdf") return "pdf";
  return "other";
}

/**
 * Datei prüfen: lädt die Datei über denselben Weg wie die Seiten. Liegt sie
 * auf einem nicht erreichbaren Ziel, erscheint hier der Platzhalter.
 */
function StorageFilePreview({
  file,
  targetName,
  onClose,
}: {
  file: StorageFile | null;
  targetName: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const kind = file ? previewKind(file) : "other";
  const url = file ? storageFileUrl(file) : "";
  return (
    <Modal
      opened={!!file}
      onClose={onClose}
      size={kind === "pdf" ? "xl" : "lg"}
      centered
      title={
        <Text fw={600} truncate maw={500}>
          {file?.fileName}
        </Text>
      }
    >
      {file && (
        <Stack gap="sm">
          {kind === "image" && (
            <img src={url} alt={file.fileName} style={{ display: "block", maxWidth: "100%", maxHeight: "70vh", margin: "0 auto", objectFit: "contain" }} />
          )}
          {kind === "video" && <video src={url} controls style={{ display: "block", width: "100%", maxHeight: "70vh" }} />}
          {kind === "audio" && <audio src={url} controls style={{ width: "100%" }} />}
          {kind === "pdf" && <iframe src={url} title={file.fileName} style={{ width: "100%", height: "70vh", border: 0 }} />}
          {kind === "other" && (
            <Stack align="center" py="xl" gap="xs">
              <IconFile size={48} stroke={1.2} color="var(--mantine-color-dimmed)" />
              <Text c="dimmed" size="sm">
                {t("No preview available for this file type.")}
              </Text>
            </Stack>
          )}
          <Group justify="space-between" wrap="nowrap">
            <Text size="xs" c="dimmed" truncate>
              {formatBytes(file.fileSize)} · {targetName}
            </Text>
            <Group gap="xs" wrap="nowrap">
              <Button
                size="xs"
                variant="default"
                component="a"
                href={url}
                target="_blank"
                rel="noopener"
                leftSection={<IconExternalLink size={14} />}
              >
                {t("Open in new tab")}
              </Button>
              <Button
                size="xs"
                variant="default"
                component="a"
                href={url}
                download={file.fileName}
                leftSection={<IconDownload size={14} />}
              >
                {t("Download")}
              </Button>
            </Group>
          </Group>
        </Stack>
      )}
    </Modal>
  );
}
