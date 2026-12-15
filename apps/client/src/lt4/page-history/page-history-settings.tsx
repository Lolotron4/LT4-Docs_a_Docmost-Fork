// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einstellungen > Seitenverlauf: Speicherverbrauch der Versionen, alte Versionen
// gesammelt löschen (ganzer Arbeitsbereich oder ein Bereich) und automatisch aufräumen.
import { useEffect, useState } from "react";
import {
  Button,
  Card,
  Group,
  Loader,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Text,
  Title,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router-dom";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import useUserRole from "@/hooks/use-user-role.tsx";
import { formatFullDateTime } from "@/lib/time.ts";
import HistoryCleanupForm, { CleanupRuleFields } from "./history-cleanup-form";
import {
  CleanupRule,
  formatBytes,
  getHistoryOverview,
  updateAutoCleanup,
} from "./page-history-cleanup-service";

const errorMessage = (err: any) => {
  const msg = err?.response?.data?.message ?? err?.message;
  return Array.isArray(msg) ? msg.join(", ") : msg;
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card withBorder radius="md" p="md">
      <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
        {label}
      </Text>
      <Text size="xl" fw={600} mt={4}>
        {value}
      </Text>
    </Card>
  );
}

export default function PageHistorySettings() {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const allowed = can("history_delete");
  const queryClient = useQueryClient();
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const [auto, setAuto] = useState<(CleanupRule & { enabled: boolean }) | null>(null);
  const [saving, setSaving] = useState(false);
  const [formKey, setFormKey] = useState(0);

  const { data, isLoading } = useQuery({
    queryKey: ["lt4-history-overview"],
    queryFn: getHistoryOverview,
    enabled: allowed,
  });

  useEffect(() => {
    if (data && !auto) {
      const a = data.auto;
      setAuto({
        enabled: a.enabled,
        olderThanDays: a.olderThanDays,
        keepLatest: a.keepLatest,
        mode: a.mode,
      });
    }
  }, [data, auto]);

  if (!allowed) return <Navigate to="/settings/account/profile" replace />;

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["lt4-history-overview"] });
    queryClient.invalidateQueries({ queryKey: ["page-history-list"] });
    setFormKey((k) => k + 1);
  };

  const saveAuto = async () => {
    if (!auto) return;
    setSaving(true);
    try {
      await updateAutoCleanup(auto);
      notifications.show({ message: t("Automatic cleanup saved") });
      queryClient.invalidateQueries({ queryKey: ["lt4-history-overview"] });
    } catch (err) {
      notifications.show({ color: "red", message: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const spaces = data?.spaces ?? [];
  const selectedSpace = spaces.find((s) => s.spaceId === spaceId);

  return (
    <>
      <DocumentTitle title={t("Page history")} />
      <SettingsTitle title={t("Page history")} />

      <Text size="sm" c="dimmed" mb="md">
        {t(
          "Every page keeps older versions in its history. Over time they take up a lot of space in the database. Here you can delete old versions for the whole workspace or a single space. The current content of the pages is never changed.",
        )}
      </Text>

      {isLoading || !data ? (
        <Loader size="sm" />
      ) : (
        <Stack gap="xl">
          <SimpleGrid cols={{ base: 1, sm: 4 }}>
            <Stat label={t("Saved versions")} value={data.stats.versions.toLocaleString()} />
            <Stat label={t("Pages with history")} value={data.stats.pages.toLocaleString()} />
            <Stat label={t("Storage used")} value={formatBytes(data.stats.bytes)} />
            <Stat
              label={t("Oldest version")}
              value={data.stats.oldest ? formatFullDateTime(new Date(data.stats.oldest)) : "–"}
            />
          </SimpleGrid>

          {spaces.length > 0 && (
            <Table striped withTableBorder>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t("Space")}</Table.Th>
                  <Table.Th ta="right">{t("Versions")}</Table.Th>
                  <Table.Th ta="right">{t("Storage used")}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {spaces.map((s) => (
                  <Table.Tr key={s.spaceId}>
                    <Table.Td>{s.name || t("Untitled")}</Table.Td>
                    <Table.Td ta="right">{s.versions.toLocaleString()}</Table.Td>
                    <Table.Td ta="right">{formatBytes(s.bytes)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}

          <Card withBorder radius="md" p="lg">
            <Title order={4} mb="xs">
              {t("Delete old versions now")}
            </Title>
            <Select
              mb="md"
              label={t("Where")}
              value={spaceId ?? "all"}
              onChange={(v) => setSpaceId(!v || v === "all" ? null : v)}
              allowDeselect={false}
              data={[
                { value: "all", label: t("Whole workspace") },
                ...spaces.map((s) => ({ value: s.spaceId, label: s.name || t("Untitled") })),
              ]}
              maw={360}
            />
            <HistoryCleanupForm
              key={`${spaceId ?? "all"}-${formKey}`}
              scope={{ spaceId }}
              scopeLabel={
                selectedSpace
                  ? t("space “{{name}}”", { name: selectedSpace.name || t("Untitled") })
                  : t("the whole workspace")
              }
              initial={{ olderThanDays: 180, keepLatest: 10, mode: "all" }}
              onDone={refresh}
            />
          </Card>

          {auto && (
            <Card withBorder radius="md" p="lg">
              <Group justify="space-between" mb="xs">
                <Title order={4}>{t("Clean up automatically")}</Title>
                <Switch
                  checked={auto.enabled}
                  onChange={(e) => setAuto({ ...auto, enabled: e.currentTarget.checked })}
                  aria-label={t("Clean up automatically")}
                />
              </Group>
              <Text size="sm" c="dimmed" mb="md">
                {t(
                  "Once a day the server deletes versions of all pages that match these rules. Each run is recorded in the audit log.",
                )}
              </Text>
              <CleanupRuleFields
                value={auto}
                onChange={(r) => setAuto({ ...auto, ...r })}
                minDays={1}
                disabled={!auto.enabled}
              />
              <Group justify="space-between" mt="md">
                <Text size="xs" c="dimmed">
                  {data.auto.lastRunAt
                    ? t("Last run: {{date}}, {{count}} versions deleted", {
                        date: formatFullDateTime(new Date(data.auto.lastRunAt)),
                        count: data.auto.lastDeleted ?? 0,
                      })
                    : t("Not run yet")}
                </Text>
                <Button onClick={saveAuto} loading={saving}>
                  {t("Save")}
                </Button>
              </Group>
            </Card>
          )}
        </Stack>
      )}
    </>
  );
}
