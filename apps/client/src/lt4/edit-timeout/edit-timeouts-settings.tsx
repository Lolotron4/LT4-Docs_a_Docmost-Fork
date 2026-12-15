// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einstellungen > Bearbeitungssperren: laufende und vergangene Sperren, neue verhängen, aufheben.
import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  Group,
  Stack,
  Table,
  Text,
  Tooltip,
} from "@mantine/core";
import { IconClockPause, IconPlus, IconUsersGroup } from "@tabler/icons-react";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router-dom";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { CustomAvatar } from "@/components/ui/custom-avatar";
import useUserRole from "@/hooks/use-user-role.tsx";
import {
  EDIT_TIMEOUTS_KEY,
  IEditTimeout,
  liftEditTimeout,
  listEditTimeouts,
} from "./edit-timeout-service";
import { EditTimeoutModal } from "./edit-timeout-modal";
import { formatEnd, formatRemaining } from "./edit-timeout-watcher";

function TargetCell({ item }: { item: IEditTimeout }) {
  const { t } = useTranslation();
  if (item.target.type === "user") {
    return (
      <Group gap="xs" wrap="nowrap">
        <CustomAvatar avatarUrl={item.target.avatarUrl} name={item.target.name ?? "?"} size="sm" />
        <Text size="sm" fw={500}>
          {item.target.name ?? t("Deleted member")}
        </Text>
      </Group>
    );
  }
  return (
    <Group gap="xs" wrap="nowrap">
      <IconUsersGroup size={20} />
      <div>
        <Text size="sm" fw={500}>
          {item.target.name ?? t("Deleted group")}
        </Text>
        <Text size="xs" c="dimmed">
          {t("Group · members: {{count}}", { count: item.target.memberCount })}
        </Text>
      </div>
    </Group>
  );
}

export default function EditTimeoutsSettings() {
  const { t, i18n } = useTranslation();
  const { can } = useUserRole();
  const allowed = can("edit_timeouts");
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: [EDIT_TIMEOUTS_KEY],
    queryFn: listEditTimeouts,
    enabled: allowed,
    refetchInterval: 30_000,
  });

  if (!allowed) return <Navigate to="/settings/account/profile" replace />;

  const items = data?.items ?? [];
  const active = items.filter((i) => i.status === "active");
  const past = items.filter((i) => i.status !== "active");

  const confirmLift = (item: IEditTimeout) =>
    modals.openConfirmModal({
      title: t("Lift timeout"),
      children: (
        <Text size="sm">
          {t("{{name}} can edit pages again right away.", {
            name: item.target.name ?? "",
          })}
        </Text>
      ),
      labels: { confirm: t("Lift timeout"), cancel: t("Cancel") },
      onConfirm: async () => {
        try {
          await liftEditTimeout(item.id);
          notifications.show({ message: t("Timeout lifted") });
          void queryClient.invalidateQueries({ queryKey: [EDIT_TIMEOUTS_KEY] });
        } catch (err: any) {
          notifications.show({
            color: "red",
            message: err?.response?.data?.message ?? t("Failed to lift the timeout"),
          });
        }
      },
    });

  const untilText = (item: IEditTimeout) =>
    item.endsAt ? formatEnd(item.endsAt, i18n.language) : t("Until lifted");

  return (
    <>
      <DocumentTitle title={t("Edit timeouts")} />
      <SettingsTitle title={t("Edit timeouts")} />

      <Group justify="space-between" align="flex-start" mb="md" wrap="nowrap">
        <Text size="sm" c="dimmed" maw={560}>
          {t(
            "Temporarily stop people or groups from editing pages, for example when someone keeps deleting or vandalizing content. They can still read. Only people below your own role are affected.",
          )}
        </Text>
        <Button leftSection={<IconPlus size={16} />} color="orange" onClick={() => setOpen(true)}>
          {t("Pause editing")}
        </Button>
      </Group>

      <Text fw={600} mb="xs">
        {t("Active timeouts")}
      </Text>
      {active.length === 0 ? (
        <Card withBorder mb="xl">
          <Group gap="sm">
            <IconClockPause size={20} color="var(--mantine-color-dimmed)" />
            <Text size="sm" c="dimmed">
              {isLoading ? t("Loading...") : t("Nobody is timed out right now.")}
            </Text>
          </Group>
        </Card>
      ) : (
        <Table.ScrollContainer minWidth={700} mb="xl">
          <Table verticalSpacing="sm" highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t("Who")}</Table.Th>
                <Table.Th>{t("Until")}</Table.Th>
                <Table.Th>{t("Where")}</Table.Th>
                <Table.Th>{t("Reason")}</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {active.map((item) => (
                <Table.Tr key={item.id}>
                  <Table.Td>
                    <TargetCell item={item} />
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">{untilText(item)}</Text>
                    {item.endsAt && (
                      <Text size="xs" c="dimmed">
                        {t("still {{remaining}}", { remaining: formatRemaining(item.endsAt, t) })}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">{item.spaceName ?? t("All spaces")}</Text>
                    {item.blockComments && (
                      <Badge size="xs" variant="light" color="gray">
                        {t("Comments blocked")}
                      </Badge>
                    )}
                  </Table.Td>
                  <Table.Td maw={260}>
                    <Text size="sm" lineClamp={2}>
                      {item.reason || "–"}
                    </Text>
                    {item.createdBy && (
                      <Text size="xs" c="dimmed">
                        {t("by {{name}}", { name: item.createdBy.name })}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Tooltip
                      label={t("This timeout was started for a person at or above your role")}
                      disabled={item.canLift}
                    >
                      <Button
                        size="xs"
                        variant="light"
                        disabled={!item.canLift}
                        onClick={() => confirmLift(item)}
                      >
                        {t("Lift timeout")}
                      </Button>
                    </Tooltip>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}

      {past.length > 0 && (
        <Stack gap="xs">
          <Text fw={600}>{t("Ended in the last 30 days")}</Text>
          <Table.ScrollContainer minWidth={700}>
            <Table verticalSpacing="xs">
              <Table.Tbody>
                {past.map((item) => (
                  <Table.Tr key={item.id} style={{ opacity: 0.75 }}>
                    <Table.Td>
                      <TargetCell item={item} />
                    </Table.Td>
                    <Table.Td>
                      <Badge size="sm" variant="light" color={item.status === "lifted" ? "blue" : "gray"}>
                        {item.status === "lifted" ? t("Lifted") : t("Expired")}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs" c="dimmed">
                        {formatEnd(item.createdAt, i18n.language)} –{" "}
                        {item.liftedAt
                          ? formatEnd(item.liftedAt, i18n.language)
                          : untilText(item)}
                      </Text>
                      {item.liftedByName && (
                        <Text size="xs" c="dimmed">
                          {t("lifted by {{name}}", { name: item.liftedByName })}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{item.spaceName ?? t("All spaces")}</Text>
                    </Table.Td>
                    <Table.Td maw={260}>
                      <Text size="sm" lineClamp={2}>
                        {item.reason || "–"}
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </Stack>
      )}

      <EditTimeoutModal opened={open} onClose={() => setOpen(false)} />
    </>
  );
}
