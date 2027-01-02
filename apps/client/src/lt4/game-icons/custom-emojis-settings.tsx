// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einstellungen > Emojis: eigene Emojis hochladen, umbenennen, ausblenden, löschen.
import { useState } from "react";
import {
  ActionIcon,
  Button,
  FileButton,
  Group,
  Loader,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconEye, IconEyeOff, IconTrash, IconUpload } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router-dom";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import useUserRole from "@/hooks/use-user-role.tsx";
import { errorMessage } from "@/lt4/common/request";
import type { CustomEmoji } from "./custom-emojis";
import {
  createCustomEmoji,
  CUSTOM_EMOJI_KEY,
  deleteCustomEmoji,
  EMOJI_NAME,
  emojiNameFrom,
  toEmojiPng,
  updateCustomEmoji,
  useCustomEmojis,
} from "./custom-emoji-service";

export default function CustomEmojisSettings() {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const allowed = can("emojis");
  const queryClient = useQueryClient();
  const { data: items = [], isLoading } = useCustomEmojis();
  const [busy, setBusy] = useState(false);

  if (!allowed) return <Navigate to="/settings/account/profile" replace />;

  const refresh = () => queryClient.invalidateQueries({ queryKey: CUSTOM_EMOJI_KEY });
  const fail = (err: unknown, title?: string) =>
    notifications.show({ title, message: t(errorMessage(err) ?? "Error"), color: "red" });
  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
    } catch (err) {
      fail(err);
    }
    await refresh();
  };

  const upload = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    const names = items.map((e) => e.name ?? "");
    for (const file of files) {
      const name = emojiNameFrom(file.name, names);
      try {
        const image = await toEmojiPng(file).catch(() => {
          throw new Error("The picture could not be read.");
        });
        await createCustomEmoji(name, image);
        names.push(name);
      } catch (err) {
        fail(err, file.name);
      }
    }
    await refresh();
    setBusy(false);
  };

  const remove = (e: CustomEmoji) =>
    modals.openConfirmModal({
      title: t("Delete emoji"),
      children: (
        <Text size="sm">
          {t("The picture of {{name}} is deleted for good. Pages and messages that use it show an empty box instead. To only remove it from the emoji picker, hide it.", { name: e.name })}
        </Text>
      ),
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => run(() => deleteCustomEmoji(e.id)),
    });

  return (
    <>
      <DocumentTitle title={t("Emojis")} />
      <SettingsTitle title={t("Emojis")} />
      <Group justify="space-between" align="flex-start" mb="md">
        <Text size="sm" c="dimmed" style={{ flex: "1 1 320px" }}>
          {t("Own emojis for everyone in this workspace. They appear in the emoji picker and after typing a colon. Pictures are scaled to 128 × 128 pixels, animations stand still.")}
        </Text>
        <FileButton onChange={upload} accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" multiple>
          {(props) => (
            <Button {...props} loading={busy} leftSection={<IconUpload size={16} />}>
              {t("Upload emojis")}
            </Button>
          )}
        </FileButton>
      </Group>

      {isLoading && <Loader size="sm" />}
      {!isLoading && items.length === 0 && (
        <Text size="sm" c="dimmed" ta="center" py="xl">
          {t("No own emojis yet")}
        </Text>
      )}

      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
        {items.map((e) => (
          <EmojiCard
            key={e.id}
            emoji={e}
            onRename={(name) => run(() => updateCustomEmoji(e.id, { name }))}
            onHide={() => run(() => updateCustomEmoji(e.id, { hidden: !e.hidden }))}
            onDelete={() => remove(e)}
          />
        ))}
      </SimpleGrid>
    </>
  );
}

function EmojiCard({
  emoji,
  onRename,
  onHide,
  onDelete,
}: {
  emoji: CustomEmoji;
  onRename: (name: string) => Promise<void>;
  onHide: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? emoji.name ?? "";
  const valid = EMOJI_NAME.test(value);

  const commit = async () => {
    if (draft === null) return;
    if (valid && draft !== emoji.name) await onRename(draft);
    setDraft(null);
  };

  return (
    <Paper withBorder p="sm" radius="md">
      <Group wrap="nowrap" gap="sm">
        <Text component="span" fz={40} lh={1} style={{ opacity: emoji.hidden ? 0.4 : 1 }} aria-hidden>
          {String.fromCodePoint(emoji.code)}
        </Text>
        <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
          <TextInput
            size="xs"
            aria-label={t("Name")}
            value={value}
            maxLength={32}
            error={valid ? null : t("Names have 2 to 32 letters, digits, _ or -.")}
            onChange={(ev) => setDraft(ev.currentTarget.value)}
            onBlur={commit}
            onKeyDown={(ev) => {
              if (ev.key === "Enter") ev.currentTarget.blur();
              if (ev.key === "Escape") setDraft(null);
            }}
          />
          <Text size="xs" c="dimmed" truncate>
            {emoji.hidden ? t("Hidden in the emoji picker") : emoji.creatorName}
          </Text>
        </Stack>
        <Tooltip label={emoji.hidden ? t("Show in the emoji picker") : t("Hide in the emoji picker")}>
          <ActionIcon
            variant="subtle"
            color="gray"
            onClick={onHide}
            aria-label={emoji.hidden ? t("Show in the emoji picker") : t("Hide in the emoji picker")}
          >
            {emoji.hidden ? <IconEyeOff size={18} /> : <IconEye size={18} />}
          </ActionIcon>
        </Tooltip>
        <Tooltip label={t("Delete")}>
          <ActionIcon variant="subtle" color="red" onClick={onDelete} aria-label={t("Delete")}>
            <IconTrash size={18} />
          </ActionIcon>
        </Tooltip>
      </Group>
    </Paper>
  );
}
