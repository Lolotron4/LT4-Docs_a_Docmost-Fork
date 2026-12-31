// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einrichtungsseite ("Workspace erstellen"): statt eines neuen Workspace eine
// vorhandene Sicherung hochladen und einspielen. Der Server erlaubt das nur,
// solange es noch keinen Workspace gibt.
import { useEffect, useState } from "react";
import {
  Alert,
  Anchor,
  Badge,
  Button,
  Checkbox,
  FileButton,
  Group,
  Loader,
  PasswordInput,
  Progress,
  Radio,
  ScrollArea,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { IconAlertTriangle, IconArrowLeft, IconLock, IconRestore, IconUpload } from "@tabler/icons-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import api from "@/lib/api-client";
import APP_ROUTE from "@/lib/app-route.ts";
import { formatFullDateTime } from "@/lib/time.ts";
import { errorMessage, post } from "@/lt4/common/request";
import {
  BACKUP_ACCEPT,
  BackupKind,
  BackupStatus,
  formatSize,
  KIND_LABEL,
  STEP_LABEL,
  useReloadAfterRestart,
} from "./backup-shared";

type SetupBackup = {
  id: string;
  fileName: string;
  kind: BackupKind;
  createdAt: string;
  size: number;
  includesFiles: boolean;
  encrypted: boolean;
};

type SetupOverview = { backups: SetupBackup[]; filesSupported: boolean };

const QUERY_KEY = ["lt4-backups-setup"];
const POLL_MS = 1500;

export default function SetupRestore({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [restoreFiles, setRestoreFiles] = useState(true);
  const [password, setPassword] = useState("");
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [phase, setPhase] = useState<"choose" | "restoring" | "restarting">("choose");
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading, error: listError } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => post<SetupOverview>("/lt4-backups/setup"),
    refetchOnMount: "always",
  });
  const backups = data?.backups ?? [];
  const selected = backups.find((b) => b.id === selectedId);
  const canRestoreFiles = !!selected?.includesFiles && !!data?.filesSupported;

  // Wiederherstellung verfolgen. Antwortet der Server nicht mehr, startet er gerade neu.
  useEffect(() => {
    if (phase !== "restoring") return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const status = await post<BackupStatus>("/lt4-backups/setup/status");
        if (stopped) return;
        setStep(status.step);
        if (status.state === "idle") {
          if (status.error) {
            setError(`${t("The backup could not be restored.")} ${t(status.error)}`);
            setPhase("choose");
          } else {
            setPhase("restarting");
          }
          return;
        }
      } catch {
        if (!stopped) setPhase("restarting");
        return;
      }
      timer = setTimeout(poll, POLL_MS);
    };
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [phase, t]);

  useReloadAfterRestart(phase === "restarting", APP_ROUTE.AUTH.LOGIN);

  const upload = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setUploadProgress(0);
    const body = new FormData();
    body.append("file", file);
    try {
      const res = await api.post<SetupBackup>("/lt4-backups/setup/upload", body, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 0,
        onUploadProgress: (e) =>
          setUploadProgress(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
      });
      const uploaded = res.data;
      queryClient.setQueryData<SetupOverview>(QUERY_KEY, (old) => ({
        filesSupported: old?.filesSupported ?? true,
        backups: [uploaded, ...(old?.backups ?? [])],
      }));
      setSelectedId(uploaded.id);
      setPassword("");
      setRestoreFiles(true);
    } catch (err: any) {
      // 413 ohne Text von uns: der Reverse-Proxy hat abgelehnt
      const fromProxy = err?.response?.status === 413 && !err.response.data?.message;
      setError(
        fromProxy
          ? t(
              "The file is too large for the reverse proxy. Raise its upload limit or copy the backup into the lt4-backups folder on the server, then it appears here.",
            )
          : t(errorMessage(err) ?? "Failed to upload file"),
      );
    } finally {
      setUploadProgress(null);
    }
  };

  const restore = async () => {
    if (!selected) return;
    setError(null);
    try {
      await post("/lt4-backups/setup/restore", {
        id: selected.id,
        restoreFiles: canRestoreFiles && restoreFiles,
        password: selected.encrypted ? password : undefined,
        confirm: "RESTORE",
      });
      setStep("check");
      setPhase("restoring");
    } catch (err) {
      setError(t(errorMessage(err) ?? ""));
    }
  };

  if (phase !== "choose") {
    return (
      <Stack align="center" py="lg" gap="md" role="status">
        <Title order={2} ta="center" fw={500}>
          {t("Restore backup")}
        </Title>
        <Loader />
        <Text ta="center">
          {phase === "restarting"
            ? t("Restore finished. The server is restarting, the page reloads automatically…")
            : t(STEP_LABEL[step ?? ""] ?? "Working…")}
        </Text>
        <Text size="sm" c="dimmed" ta="center">
          {t("Then sign in with an account from the backup.")}
        </Text>
      </Stack>
    );
  }

  const uploading = uploadProgress !== null;
  const shownError = error ?? (listError ? t(errorMessage(listError) ?? "") : null);

  return (
    <Stack gap="md">
      <Title order={2} ta="center" fw={500}>
        {t("Restore backup")}
      </Title>
      <Text size="sm" c="dimmed">
        {t(
          "Upload a backup (.tar.gz or .lt4backup) from Settings > Backups. It brings back all pages, members and settings. You then sign in with an account from the backup.",
        )}
      </Text>

      {shownError && (
        <Alert color="red" icon={<IconAlertTriangle size={18} />}>
          {shownError}
        </Alert>
      )}

      <FileButton onChange={upload} accept={BACKUP_ACCEPT}>
        {(props) => (
          <Button
            {...props}
            variant={selected ? "default" : "filled"}
            leftSection={<IconUpload size={16} />}
            disabled={uploading}
            fullWidth
          >
            {uploading
              ? t("Uploading… {{percent}} %", { percent: uploadProgress })
              : t("Upload backup")}
          </Button>
        )}
      </FileButton>
      {uploading && <Progress value={uploadProgress} aria-label={t("Upload backup")} />}

      {isLoading && <Loader size="sm" mx="auto" />}
      {backups.length > 0 && (
        <Radio.Group
          label={t("Backups on the server")}
          value={selectedId}
          onChange={(id) => {
            setSelectedId(id);
            setPassword("");
            setRestoreFiles(true);
          }}
        >
          <ScrollArea.Autosize mah={260} mt="xs" type="auto" offsetScrollbars>
            <Stack gap="xs">
              {backups.map((b) => (
                <Radio.Card key={b.id} value={b.id} p="sm" disabled={uploading}>
                  <Group wrap="nowrap" align="flex-start">
                    <Radio.Indicator mt={2} />
                    <div>
                      <Text size="sm" fw={500}>
                        {formatFullDateTime(new Date(b.createdAt))}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {b.includesFiles ? t("Database and attachments") : t("Database only")}
                        {" · "}
                        {formatSize(b.size)}
                      </Text>
                      <Badge mt={4} size="sm" variant="light" color={KIND_LABEL[b.kind]?.color ?? "gray"}>
                        {t(KIND_LABEL[b.kind]?.label ?? b.kind)}
                      </Badge>
                      {b.encrypted && (
                        <Badge mt={4} ml={4} size="sm" variant="light" color="gray" leftSection={<IconLock size={10} />}>
                          {t("Encrypted")}
                        </Badge>
                      )}
                    </div>
                  </Group>
                </Radio.Card>
              ))}
            </Stack>
          </ScrollArea.Autosize>
        </Radio.Group>
      )}

      {selected && (
        <>
          <Checkbox
            label={t("Also restore attachments")}
            description={
              selected.includesFiles ? undefined : t("This backup contains no attachments. Current files stay as they are.")
            }
            checked={canRestoreFiles && restoreFiles}
            disabled={!canRestoreFiles}
            onChange={(e) => setRestoreFiles(e.currentTarget.checked)}
          />
          {selected.encrypted && (
            <PasswordInput
              label={t("Backup password")}
              description={t("This backup is encrypted. Enter the password that was set when it was created.")}
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
              autoComplete="off"
              maxLength={200}
            />
          )}
          <Button
            leftSection={<IconRestore size={16} />}
            disabled={uploading || (selected.encrypted && !password)}
            onClick={restore}
            fullWidth
          >
            {t("Restore now")}
          </Button>
        </>
      )}

      <Anchor component="button" type="button" size="sm" onClick={onBack} disabled={uploading} ta="center">
        <Group gap={4} justify="center">
          <IconArrowLeft size={14} />
          {t("Create a new workspace instead")}
        </Group>
      </Anchor>
    </Stack>
  );
}
