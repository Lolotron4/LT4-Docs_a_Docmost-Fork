// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Formular "Alte Versionen löschen": Regel einstellen, Vorschau, ausführen.
// Wird im Verlaufsfenster einer Seite und unter Einstellungen > Seitenverlauf genutzt.
import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Group,
  NumberInput,
  SegmentedControl,
  Stack,
  Text,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconAlertTriangle, IconTrash } from "@tabler/icons-react";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  CleanupMode,
  CleanupRule,
  CleanupScope,
  formatBytes,
  previewHistoryCleanup,
  runHistoryCleanup,
} from "./page-history-cleanup-service";

const errorMessage = (err: any) => {
  const msg = err?.response?.data?.message ?? err?.message;
  return Array.isArray(msg) ? msg.join(", ") : msg;
};

export const MODE_HELP: Record<CleanupMode, string> = {
  all: "Delete every version older than the chosen age.",
  thin: "For older versions keep only the last version of each day, delete the rest.",
};

interface RuleFieldsProps {
  value: CleanupRule;
  onChange: (rule: CleanupRule) => void;
  minDays?: number;
  disabled?: boolean;
}

export function CleanupRuleFields({ value, onChange, minDays = 0, disabled }: RuleFieldsProps) {
  const { t } = useTranslation();
  return (
    <Stack gap="sm">
      <div>
        <SegmentedControl
          disabled={disabled}
          value={value.mode}
          onChange={(v) => onChange({ ...value, mode: v as CleanupMode })}
          data={[
            { value: "all", label: t("Delete old versions") },
            { value: "thin", label: t("Thin out (one per day)") },
          ]}
        />
        <Text size="xs" c="dimmed" mt={4}>
          {t(MODE_HELP[value.mode])}
        </Text>
      </div>
      <Group grow align="flex-start">
        <NumberInput
          disabled={disabled}
          label={t("Older than (days)")}
          description={minDays === 0 ? t("0 = regardless of age") : undefined}
          min={minDays}
          max={3650}
          value={value.olderThanDays}
          onChange={(v) =>
            onChange({ ...value, olderThanDays: Math.max(minDays, Number(v) || 0) })
          }
        />
        <NumberInput
          disabled={disabled}
          label={t("Always keep newest versions")}
          description={t("per page, never deleted")}
          min={0}
          max={1000}
          value={value.keepLatest}
          onChange={(v) => onChange({ ...value, keepLatest: Math.max(0, Number(v) || 0) })}
        />
      </Group>
    </Stack>
  );
}

interface Props {
  scope: CleanupScope;
  /** Text für die Bestätigung, z. B. "this page" oder der Bereichsname. */
  scopeLabel: string;
  initial?: Partial<CleanupRule>;
  onDone?: (deleted: number) => void;
}

export default function HistoryCleanupForm({ scope, scopeLabel, initial, onDone }: Props) {
  const { t } = useTranslation();
  const [rule, setRule] = useState<CleanupRule>({
    olderThanDays: 90,
    keepLatest: 5,
    mode: "all",
    ...initial,
  });
  const [debounced] = useDebouncedValue(rule, 300);
  const [running, setRunning] = useState(false);

  const preview = useQuery({
    queryKey: ["lt4-history-cleanup-preview", scope.spaceId ?? null, scope.pageId ?? null, debounced],
    queryFn: () => previewHistoryCleanup(scope, debounced),
    gcTime: 0,
  });

  useEffect(() => {
    // nach dem Löschen neu zählen
    if (!running) preview.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const count = preview.data?.versions ?? 0;

  const run = () =>
    modals.openConfirmModal({
      title: t("Delete old versions?"),
      centered: true,
      zIndex: 1000,
      children: (
        <Text size="sm">
          {t(
            "{{count}} versions in {{pages}} pages ({{size}}) of {{scope}} will be deleted permanently. This cannot be undone.",
            {
              count,
              pages: preview.data?.pages ?? 0,
              size: formatBytes(preview.data?.bytes),
              scope: scopeLabel,
            },
          )}
        </Text>
      ),
      labels: { confirm: t("Delete permanently"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        setRunning(true);
        try {
          const res = await runHistoryCleanup(scope, rule);
          notifications.show({
            message: t("{{count}} old versions deleted", { count: res.deleted ?? 0 }),
          });
          onDone?.(res.deleted ?? 0);
        } catch (err) {
          notifications.show({ color: "red", message: errorMessage(err) });
        } finally {
          setRunning(false);
        }
      },
    });

  return (
    <Stack gap="md">
      <CleanupRuleFields value={rule} onChange={setRule} />

      {preview.isError ? (
        <Alert color="red" icon={<IconAlertTriangle size={16} />}>
          {errorMessage(preview.error)}
        </Alert>
      ) : (
        <Text size="sm" c={count > 0 ? undefined : "dimmed"} data-testid="lt4-history-preview">
          {preview.isFetching && !preview.data
            ? t("Counting…")
            : count > 0
              ? t("{{count}} versions in {{pages}} pages would be deleted ({{size}}).", {
                  count,
                  pages: preview.data?.pages ?? 0,
                  size: formatBytes(preview.data?.bytes),
                })
              : t("No versions match these settings.")}
        </Text>
      )}

      <Group justify="flex-end">
        <Button
          color="red"
          leftSection={<IconTrash size={16} />}
          disabled={count === 0 || preview.isFetching}
          loading={running}
          onClick={run}
        >
          {count > 0 ? t("Delete {{count}} versions", { count }) : t("Delete versions")}
        </Button>
      </Group>
    </Stack>
  );
}
