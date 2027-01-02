// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einstellungen > Sticker: Sticker für den Freunde-Chat hochladen und in Gruppen ordnen.
import { useState } from "react";
import {
  ActionIcon,
  Box,
  Button,
  FileButton,
  Group,
  Loader,
  Modal,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
  Tooltip,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import {
  IconChevronDown,
  IconChevronUp,
  IconEye,
  IconEyeOff,
  IconFolderPlus,
  IconPencil,
  IconTrash,
  IconUpload,
} from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router-dom";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import useUserRole from "@/hooks/use-user-role.tsx";
import { errorMessage } from "@/lt4/common/request";
import {
  createSticker,
  createStickerGroup,
  deleteSticker,
  deleteStickerGroup,
  groupStickers,
  type ISticker,
  type IStickerGroup,
  MAX_STICKER_NAME,
  orderStickerGroups,
  renameStickerGroup,
  STICKERS_KEY,
  stickerUrl,
  updateSticker,
  useStickers,
} from "./sticker-service";
import { stickerNameFrom, toStickerImage } from "./sticker-image";

const NO_GROUP = "none";

export default function StickersSettings() {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const queryClient = useQueryClient();
  const { data, isLoading } = useStickers();
  /** Gruppe, in die gerade hochgeladen wird */
  const [busy, setBusy] = useState<string | null>(null);
  const [naming, setNaming] = useState<IStickerGroup | "new" | null>(null);

  if (!can("emojis")) return <Navigate to="/settings/account/profile" replace />;

  const groups = data?.groups ?? [];
  const refresh = () => queryClient.invalidateQueries({ queryKey: STICKERS_KEY });
  const fail = (err: unknown, title?: string) =>
    notifications.show({ title, message: t(errorMessage(err) ?? "Error"), color: "red" });
  const run = async (action: () => Promise<unknown>) => {
    let ok = true;
    try {
      await action();
    } catch (err) {
      ok = false;
      fail(err);
    }
    await refresh();
    return ok;
  };

  const upload = async (files: File[], groupId: string | null) => {
    if (!files.length) return;
    setBusy(groupId ?? NO_GROUP);
    for (const file of files) {
      try {
        await createSticker(stickerNameFrom(file.name, MAX_STICKER_NAME), await toStickerImage(file), groupId);
      } catch (err) {
        fail(err, file.name);
      }
    }
    await refresh();
    setBusy(null);
  };

  const move = (index: number, by: 1 | -1) => {
    const ids = groups.map((g) => g.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    void run(() => orderStickerGroups(ids));
  };

  const confirmDelete = (title: string, text: string, action: () => Promise<unknown>) =>
    modals.openConfirmModal({
      title,
      children: <Text size="sm">{text}</Text>,
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => void run(action),
    });

  return (
    <>
      <DocumentTitle title={t("Stickers")} />
      <SettingsTitle title={t("Stickers")} />
      <Group justify="space-between" align="flex-start" mb="lg">
        <Text size="sm" c="dimmed" style={{ flex: "1 1 320px" }}>
          {t("Stickers for the friends chat, for everyone in this workspace. Still pictures are scaled to at most 320 pixels, animated GIF, WebP and PNG files keep moving and can have at most 1 MB.")}
        </Text>
        <Button variant="default" leftSection={<IconFolderPlus size={16} />} onClick={() => setNaming("new")}>
          {t("New group")}
        </Button>
      </Group>

      {isLoading && <Loader size="sm" />}
      {data && (
        <Stack gap="xl">
          {groupStickers(groups, data.items).map(({ group, items }, index) => (
            <Box component="section" key={group?.id ?? NO_GROUP}>
              <Group justify="space-between" mb="xs" gap="xs">
                <Group gap={4} wrap="nowrap" style={{ minWidth: 0 }}>
                  <Title order={4} size="h5" style={{ overflowWrap: "anywhere" }}>
                    {group?.name ?? (groups.length ? t("Without group") : t("All stickers"))}
                  </Title>
                  {group && (
                    <>
                      <IconAction label={t("Rename group")} onClick={() => setNaming(group)}>
                        <IconPencil size={16} />
                      </IconAction>
                      <IconAction label={t("Move group up")} disabled={index === 0} onClick={() => move(index, -1)}>
                        <IconChevronUp size={16} />
                      </IconAction>
                      <IconAction
                        label={t("Move group down")}
                        disabled={index === groups.length - 1}
                        onClick={() => move(index, 1)}
                      >
                        <IconChevronDown size={16} />
                      </IconAction>
                      <IconAction
                        label={t("Delete group")}
                        color="red"
                        onClick={() =>
                          confirmDelete(
                            t("Delete group"),
                            t("The stickers of {{name}} are kept and then have no group.", { name: group.name }),
                            () => deleteStickerGroup(group.id),
                          )
                        }
                      >
                        <IconTrash size={16} />
                      </IconAction>
                    </>
                  )}
                </Group>
                <FileButton
                  onChange={(files) => upload(files, group?.id ?? null)}
                  accept="image/png,image/apng,image/jpeg,image/webp,image/gif,image/svg+xml"
                  multiple
                >
                  {(props) => (
                    <Button
                      {...props}
                      size="xs"
                      variant="light"
                      loading={busy === (group?.id ?? NO_GROUP)}
                      disabled={busy !== null}
                      leftSection={<IconUpload size={14} />}
                    >
                      {t("Upload stickers")}
                    </Button>
                  )}
                </FileButton>
              </Group>
              {items.length ? (
                <SimpleGrid cols={{ base: 1, xs: 2, md: 3 }} spacing="sm">
                  {items.map((s) => (
                    <StickerCard
                      key={s.id}
                      sticker={s}
                      groups={groups}
                      onUpdate={(change) => run(() => updateSticker(s.id, change))}
                      onDelete={() =>
                        confirmDelete(
                          t("Delete sticker"),
                          t("The picture of {{name}} is deleted for good. Messages that use it show a note instead. To only remove it from the sticker picker, hide it.", { name: s.name }),
                          () => deleteSticker(s.id),
                        )
                      }
                    />
                  ))}
                </SimpleGrid>
              ) : (
                <Text size="sm" c="dimmed">
                  {group ? t("No stickers in this group yet") : groups.length ? "–" : t("There are no stickers in this workspace yet.")}
                </Text>
              )}
            </Box>
          ))}
        </Stack>
      )}

      <GroupNameModal
        target={naming}
        onClose={() => setNaming(null)}
        onSave={async (name) => {
          const ok = await run(() =>
            naming && naming !== "new" ? renameStickerGroup(naming.id, name) : createStickerGroup(name),
          );
          if (ok) setNaming(null);
        }}
      />
    </>
  );
}

function IconAction({
  label,
  color = "gray",
  disabled,
  onClick,
  children,
}: {
  label: string;
  color?: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip label={label} withArrow>
      <ActionIcon variant="subtle" color={color} disabled={disabled} onClick={onClick} aria-label={label}>
        {children}
      </ActionIcon>
    </Tooltip>
  );
}

function GroupNameModal({
  target,
  onClose,
  onSave,
}: {
  target: IStickerGroup | "new" | null;
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const editing = target !== null && target !== "new";
  return (
    <Modal opened={target !== null} onClose={onClose} title={editing ? t("Rename group") : t("New group")}>
      {target !== null && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
            if (name) void onSave(name);
          }}
        >
          <TextInput
            name="name"
            label={t("Group name")}
            defaultValue={editing ? target.name : ""}
            maxLength={MAX_STICKER_NAME}
            required
            data-autofocus
          />
          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button type="submit">{t("Save")}</Button>
          </Group>
        </form>
      )}
    </Modal>
  );
}

function StickerCard({
  sticker,
  groups,
  onUpdate,
  onDelete,
}: {
  sticker: ISticker;
  groups: IStickerGroup[];
  onUpdate: (change: { name?: string; hidden?: boolean; groupId?: string | null }) => Promise<unknown>;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const commit = async () => {
    const name = draft?.trim();
    if (name && name !== sticker.name) await onUpdate({ name });
    setDraft(null);
  };
  const hideLabel = sticker.hidden ? t("Show in the sticker picker") : t("Hide in the sticker picker");

  return (
    <Paper withBorder p="sm" radius="md">
      <Stack gap="xs">
        <img
          src={stickerUrl(sticker.id)}
          alt=""
          loading="lazy"
          style={{ height: 110, width: "100%", objectFit: "contain", opacity: sticker.hidden ? 0.35 : 1 }}
        />
        <TextInput
          size="xs"
          aria-label={t("Name")}
          value={draft ?? sticker.name}
          maxLength={MAX_STICKER_NAME}
          onChange={(e) => setDraft(e.currentTarget.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setDraft(null);
          }}
        />
        {groups.length > 0 && (
          <Select
            size="xs"
            aria-label={t("Group")}
            allowDeselect={false}
            value={sticker.groupId ?? NO_GROUP}
            data={[
              ...groups.map((g) => ({ value: g.id, label: g.name })),
              { value: NO_GROUP, label: t("Without group") },
            ]}
            onChange={(v) => v && onUpdate({ groupId: v === NO_GROUP ? null : v })}
          />
        )}
        <Group gap={4} wrap="nowrap" justify="space-between">
          <Text size="xs" c="dimmed" truncate>
            {sticker.hidden ? t("Hidden in the sticker picker") : sticker.creatorName}
          </Text>
          <Group gap={0} wrap="nowrap">
            <IconAction label={hideLabel} onClick={() => void onUpdate({ hidden: !sticker.hidden })}>
              {sticker.hidden ? <IconEyeOff size={18} /> : <IconEye size={18} />}
            </IconAction>
            <IconAction label={t("Delete")} color="red" onClick={onDelete}>
              <IconTrash size={18} />
            </IconAction>
          </Group>
        </Group>
      </Stack>
    </Paper>
  );
}
