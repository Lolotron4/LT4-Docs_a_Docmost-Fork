// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Dialog mit allen Angaben zu einem Eintrag, Abhaken und (für Lehrkräfte) wer fertig ist.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Anchor, Badge, Button, Collapse, Group, Loader, Modal, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconCheck, IconChevronDown, IconChevronUp, IconPencil, IconTrash, IconUsers } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { CustomAvatar } from "@/components/ui/custom-avatar";
import { buildPageUrl, getPageTitle } from "@/features/page/page.utils";
import { LinkedText } from "@/lt4/friends/chat-text";
import { KIND_META } from "./homework-items";
import { IHomework, useDeleteHomework, useHomeworkProgress, useSetHomeworkDone } from "./homework-service";
import { toDate } from "./homework-utils";

function Progress({ entry }: { entry: IHomework }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useHomeworkProgress(entry.id, true);
  if (isLoading) return <Loader size="xs" />;
  const people = data?.people ?? [];
  const done = people.filter((p) => p.doneAt).length;
  return (
    <div>
      <Button
        variant="light"
        size="xs"
        leftSection={<IconUsers size={14} />}
        rightSection={open ? <IconChevronUp size={14} /> : <IconChevronDown size={14} />}
        disabled={!people.length}
        onClick={() => setOpen((o) => !o)}
      >
        {t("{{done}} of {{total}} ticked off", { done, total: people.length })}
      </Button>
      <Collapse expanded={open}>
        <Stack gap={6} mt="xs" mah={260} style={{ overflowY: "auto" }}>
          {people.map((p) => (
            <Group key={p.id} gap="xs" wrap="nowrap">
              <CustomAvatar avatarUrl={p.avatarUrl ?? undefined} name={p.name ?? ""} size={22} />
              <Text size="sm" truncate style={{ flex: 1 }}>
                {p.name}
              </Text>
              {p.doneAt ? (
                <IconCheck size={16} color="var(--mantine-color-green-filled)" aria-label={t("Done")} />
              ) : (
                <Text size="xs" c="dimmed">
                  {t("Open")}
                </Text>
              )}
            </Group>
          ))}
        </Stack>
      </Collapse>
    </div>
  );
}

export function HomeworkDetail({
  entry,
  onClose,
  onEdit,
}: {
  entry: IHomework;
  onClose: () => void;
  onEdit: () => void;
}) {
  const { t, i18n } = useTranslation();
  const setDone = useSetHomeworkDone();
  const remove = useDeleteHomework();
  const shared = !!(entry.groupId || entry.spaceId);
  const date = toDate(entry.dueDate).toLocaleDateString(i18n.language, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const confirmDelete = () =>
    modals.openConfirmModal({
      title: t("Delete entry?"),
      children: (
        <Text size="sm">
          {shared ? t("The entry disappears from the calendar of everyone it is for.") : entry.title}
        </Text>
      ),
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => remove.mutate(entry.id, { onSuccess: onClose }),
    });

  return (
    <Modal
      opened
      onClose={onClose}
      title={
        <Group gap="xs">
          <Badge color={entry.color} variant="light" tt="none" size="lg">
            {[t(KIND_META[entry.kind].label), entry.subject].filter(Boolean).join(" · ")}
          </Badge>
        </Group>
      }
    >
      <Stack gap="sm">
        <Text fw={600} size="lg" style={{ overflowWrap: "anywhere" }}>
          {entry.title}
        </Text>
        <div>
          <Text size="sm">
            {date}
            {entry.dueTime ? `, ${entry.dueTime}` : ""}
          </Text>
          <Text size="sm" c="dimmed">
            {shared ? t("For {{name}}", { name: entry.targetName }) : t("Just me")}
            {shared && entry.creatorName ? ` · ${t("from {{name}}", { name: entry.creatorName })}` : ""}
          </Text>
        </div>
        {entry.description && (
          <Text size="sm" component="div" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            <LinkedText text={entry.description} />
          </Text>
        )}
        {entry.page && (
          <Anchor
            size="sm"
            component={Link}
            to={buildPageUrl(entry.page.spaceSlug, entry.page.slugId, entry.page.title ?? undefined)}
          >
            {entry.page.icon ?? "📄"} {getPageTitle(entry.page.title, undefined, t)}
          </Anchor>
        )}
        {entry.hasHiddenPage && (
          <Text size="xs" c="dimmed">
            {t("A page is linked that you cannot open.")}
          </Text>
        )}
        {entry.canSeeProgress && <Progress entry={entry} />}
        <Group justify="space-between" mt="xs">
          {entry.kind === "homework" ? (
            <Button
              variant={entry.done ? "default" : "filled"}
              color="green"
              leftSection={<IconCheck size={16} />}
              loading={setDone.isPending}
              onClick={() => setDone.mutate({ id: entry.id, done: !entry.done })}
            >
              {entry.done ? t("Mark as not done") : t("Mark as done")}
            </Button>
          ) : (
            <span />
          )}
          {entry.canManage && (
            <Group gap="xs">
              <Button variant="default" leftSection={<IconPencil size={16} />} onClick={onEdit}>
                {t("Edit")}
              </Button>
              <Button variant="light" color="red" leftSection={<IconTrash size={16} />} onClick={confirmDelete}>
                {t("Delete")}
              </Button>
            </Group>
          )}
        </Group>
      </Stack>
    </Modal>
  );
}
