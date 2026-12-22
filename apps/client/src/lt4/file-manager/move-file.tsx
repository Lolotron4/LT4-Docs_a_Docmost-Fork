// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Datei-Manager: einzelne Datei auf einen externen Speicher (oder zurück auf
// den Server) verschieben. Das Verschieben selbst läuft im Hintergrund über
// den externen Speicher (/api/lt4-storage), hier stehen Dialog und Fortschritt.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Badge, Button, Card, Group, Loader, Modal, Progress, Radio, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import useUserRole from "@/hooks/use-user-role.tsx";
import {
  errorMessage,
  MoveJob,
  storageApi,
  StorageType,
  TYPE_LABELS,
} from "../external-storage/external-storage-service";
import { formatSize, IManagedFile } from "./file-manager-service";

const JOB_KEY = ["lt4-storage-job"];

/** Darf verschoben werden, was läuft gerade, und Meldung am Ende. */
export function useFileMove(onFinished: () => void) {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const allowed = can("storage");
  const queryClient = useQueryClient();
  // hier angestoßene Dateien: ID -> Name
  const [pending, setPending] = useState<Map<string, string>>(new Map());
  const wasRunning = useRef(false);

  const { data: job } = useQuery({
    queryKey: JOB_KEY,
    queryFn: async () => (await storageApi.job()).job,
    enabled: allowed,
    refetchInterval: (q) => (q.state.data?.running ? 1000 : false),
  });

  useEffect(() => {
    if (job?.running) {
      wasRunning.current = true;
      return;
    }
    if (!wasRunning.current || !job) return;
    wasRunning.current = false;
    if (pending.size > 0) {
      if (job.failed > 0) {
        notifications.show({
          color: "red",
          title: t("Moving failed"),
          message: job.errors.slice(0, 3).join("\n"),
          autoClose: 10000,
        });
      }
      if (job.moved > 0) {
        notifications.show({
          color: "green",
          message:
            job.moved === 1 && pending.size === 1 && job.total === 1
              ? t('"{{name}}" has been moved', { name: [...pending.values()][0] })
              : t("{{count}} files have been moved", { count: job.moved }),
        });
      }
      setPending(new Map());
    }
    onFinished();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job]);

  const started = (file: IManagedFile, next: MoveJob) => {
    setPending((prev) => new Map(prev).set(file.id, file.fileName));
    wasRunning.current = true;
    queryClient.setQueryData(JOB_KEY, next);
  };

  return { allowed, job: allowed ? job : null, pending, started };
}

export function MoveProgress({ job }: { job: MoveJob }) {
  const { t } = useTranslation();
  return (
    <Card withBorder radius="md" padding="xs">
      <Group justify="space-between" mb={6} wrap="nowrap">
        <Text size="sm" truncate>
          {t("Moving files…")} {job.current?.name}
        </Text>
        <Text size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>
          {t("{{done}} of {{total}} files", { done: job.done, total: job.total })}
        </Text>
      </Group>
      <Progress value={job.total ? (job.done / job.total) * 100 : 100} animated />
    </Card>
  );
}

export function MoveFileModal({
  file,
  onClose,
  onStarted,
}: {
  file: IManagedFile;
  onClose: () => void;
  onStarted: (file: IManagedFile, job: MoveJob) => void;
}) {
  const { t } = useTranslation();
  const [to, setTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { data, isLoading, error } = useQuery({
    queryKey: ["lt4-storage-destinations"],
    queryFn: storageApi.destinations,
    staleTime: 0,
  });

  const external = file.location !== "internal";
  const targets = (data?.targets ?? []).filter((x) => x.id !== file.locationId);
  const usable = targets.filter((x) => x.status !== "offline");
  // Nur eine Möglichkeit: gleich auswählen
  const only = !external && usable.length === 1 ? usable[0].id : null;
  const value = to ?? only;

  const move = async () => {
    if (!value) return;
    setBusy(true);
    try {
      const job = await storageApi.move([file.id], value);
      onStarted(file, job);
      onClose();
    } catch (err) {
      notifications.show({ color: "red", message: errorMessage(err) });
      setBusy(false);
    }
  };

  const nothing = !isLoading && !error && targets.length === 0 && !external;

  return (
    <Modal opened onClose={onClose} title={t("Move file")} centered>
      <Stack gap="sm">
        <div>
          <Text size="sm" fw={600} style={{ wordBreak: "break-word" }}>
            {file.fileName}
          </Text>
          <Text size="xs" c="dimmed">
            {formatSize(file.fileSize)} ·{" "}
            {t("Currently stored on: {{name}}", {
              name: external ? file.locationName || t("External") : t("This server"),
              interpolation: { escapeValue: false },
            })}
          </Text>
        </div>

        {isLoading && <Loader size="sm" />}
        {error && (
          <Text size="sm" c="red">
            {errorMessage(error)}
          </Text>
        )}
        {nothing && <Text size="sm">{t("No external storage has been set up yet.")}</Text>}

        {!isLoading && !error && !nothing && (
          <>
            <Radio.Group value={value} onChange={(v) => setTo(String(v))}>
              <Stack gap="xs">
                {external && <Radio value="internal" label={t("This server")} />}
                {targets.map((x) => (
                  <Radio
                    key={x.id}
                    value={x.id}
                    disabled={x.status === "offline"}
                    label={
                      <Group gap="xs">
                        <span>{x.name}</span>
                        <Text span size="xs" c="dimmed">
                          {t(TYPE_LABELS[x.type as StorageType])}
                        </Text>
                        {x.status === "offline" && (
                          <Badge size="xs" color="red" variant="light">
                            {t("Not reachable")}
                          </Badge>
                        )}
                      </Group>
                    }
                  />
                ))}
              </Stack>
            </Radio.Group>
            <Text size="xs" c="dimmed">
              {t("The file keeps working on all pages. Only the place where it is stored changes.")}{" "}
              {t("The file stays where it is until it has arrived completely.")}
            </Text>
          </>
        )}

        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          {nothing ? (
            <Button component={Link} to="/settings/external-storage">
              {t("Set up external storage")}
            </Button>
          ) : (
            <Button loading={busy} disabled={!value} onClick={move}>
              {t("Move")}
            </Button>
          )}
        </Group>
      </Stack>
    </Modal>
  );
}
