// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Löschanfragen: Seiten, die zum Löschen markiert wurden. Bereichs-Admins sehen
// ihre Bereiche, Personen mit "Bereiche verwalten" alle.
import {
  Badge,
  Button,
  Card,
  Container,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { IconTrashX } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { CustomAvatar } from "@/components/ui/custom-avatar";
import { formatFullDateTime, timeAgo } from "@/lib/time.ts";
import { listDeleteRequests } from "./page-policy-service";
import {
  DELETE_REQUESTS_KEY,
  PageLink,
  useDecideDeleteRequest,
} from "./page-policy";

export default function DeleteRequestsPage() {
  const { t } = useTranslation();
  const { data, isLoading } = useQuery({
    queryKey: [DELETE_REQUESTS_KEY, "list"],
    queryFn: listDeleteRequests,
  });
  const { approve, reject } = useDecideDeleteRequest();
  const items = data?.items ?? [];

  return (
    <Container size={900} py="lg">
      <DocumentTitle title={t("Deletion requests")} />
      <Title order={3} mb="xs">
        {t("Deletion requests")}
      </Title>
      <Text size="sm" c="dimmed" mb="md">
        {t(
          "Pages that people without the right to delete marked for deletion. Confirm to move a page to the trash, or reject the request to keep it.",
        )}
      </Text>

      {isLoading && <Loader size="sm" />}
      {!isLoading && data && !data.canDecide && (
        <Text c="dimmed">{t("Only admins of a space can confirm deletion requests.")}</Text>
      )}
      {!isLoading && data?.canDecide && items.length === 0 && (
        <Text c="dimmed">{t("No open deletion requests.")}</Text>
      )}

      <Stack gap="sm">
        {items.map((r) => (
          <Card key={r.id} withBorder padding="sm" radius="md">
            <Group justify="space-between" wrap="nowrap" align="flex-start">
              <Stack gap={4} style={{ minWidth: 0 }}>
                <Group gap={6} wrap="nowrap">
                  {r.icon && <span>{r.icon}</span>}
                  <PageLink spaceSlug={r.spaceSlug} slugId={r.slugId} title={r.title} />
                  <Badge variant="light" color="gray" size="sm">
                    {r.spaceName}
                  </Badge>
                  {r.childCount > 0 && (
                    <Badge variant="light" color="orange" size="sm">
                      {t("{{count}} subpages", { count: r.childCount })}
                    </Badge>
                  )}
                </Group>
                <Group gap={6} wrap="nowrap">
                  <CustomAvatar
                    size={18}
                    avatarUrl={r.requestedByAvatarUrl}
                    name={r.requestedByName ?? "?"}
                  />
                  <Text size="xs" c="dimmed" title={formatFullDateTime(new Date(r.createdAt))}>
                    {r.requestedByName ?? t("Someone")} · {timeAgo(new Date(r.createdAt))}
                  </Text>
                </Group>
                {r.reason && (
                  <Text size="sm" fs="italic">
                    „{r.reason}“
                  </Text>
                )}
              </Stack>
              <Group gap="xs" wrap="nowrap">
                <Button
                  size="xs"
                  color="red"
                  leftSection={<IconTrashX size={14} />}
                  onClick={() => approve(r.pageId, r.childCount)}
                >
                  {t("Confirm deletion")}
                </Button>
                <Button size="xs" variant="default" onClick={() => reject(r.pageId)}>
                  {t("Reject")}
                </Button>
              </Group>
            </Group>
          </Card>
        ))}
      </Stack>
    </Container>
  );
}
