// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einstellungen > Sicherungen: Sicherungspasswort setzen, ändern oder entfernen.
import { useState } from "react";
import { Alert, Badge, Button, Card, Checkbox, Group, Modal, PasswordInput, Stack, Text } from "@mantine/core";
import { IconAlertTriangle, IconLock } from "@tabler/icons-react";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import { errorMessage, post } from "@/lt4/common/request";
import type { Overview } from "./backup-settings";

export type PasswordState = "none" | "set" | "unreadable";

const MIN_LENGTH = 10;

export function BackupPasswordCard({
  state,
  external,
  onSaved,
}: {
  state: PasswordState;
  /** Sicherungen werden auf einen externen Speicher kopiert */
  external: boolean;
  onSaved: (overview: Overview) => void;
}) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);

  const save = async (password: string | null) => {
    try {
      onSaved(await post<Overview>("/lt4-backups/password", { password }));
      notifications.show({
        message: password ? t("New backups are now encrypted") : t("New backups are no longer encrypted"),
      });
      setOpened(false);
    } catch (err) {
      notifications.show({ color: "red", message: t(errorMessage(err) ?? "") });
    }
  };

  const remove = () =>
    modals.openConfirmModal({
      title: t("Remove backup password"),
      children: (
        <Text size="sm">
          {t(
            "New backups are then stored without encryption. Encrypted backups that already exist still need the current password.",
          )}
        </Text>
      ),
      labels: { confirm: t("Remove"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => save(null),
    });

  return (
    <Card withBorder mb="lg">
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Stack gap={4}>
          <Group gap="xs">
            <Text fw={600}>{t("Backup password")}</Text>
            <Badge variant="light" color={state === "set" ? "green" : "gray"} leftSection={<IconLock size={10} />}>
              {state === "set" ? t("Encrypted") : t("Not encrypted")}
            </Badge>
          </Group>
          <Text size="sm" c="dimmed">
            {t(
              "With a password, all new backups are encrypted, also scheduled ones and copies on external storage. They can then only be opened with this password.",
            )}
          </Text>
        </Stack>
        <Group gap="xs" wrap="nowrap">
          {state !== "none" && (
            <Button variant="subtle" color="red" onClick={remove}>
              {t("Remove")}
            </Button>
          )}
          <Button variant="default" onClick={() => setOpened(true)}>
            {state === "none" ? t("Set password") : t("Change password")}
          </Button>
        </Group>
      </Group>
      {state === "unreadable" && (
        <Alert color="red" mt="sm" icon={<IconAlertTriangle size={18} />}>
          {t(
            "The saved password can no longer be read because APP_SECRET was changed. No backups are created until you set it again or remove it.",
          )}
        </Alert>
      )}
      {state === "none" && external && (
        <Alert color="yellow" mt="sm" icon={<IconAlertTriangle size={18} />}>
          {t(
            "Backups are copied to an external storage without encryption. Whoever can read that storage can read all pages. Set a password to protect them.",
          )}
        </Alert>
      )}
      <PasswordModal opened={opened} onClose={() => setOpened(false)} onSave={save} />
    </Card>
  );
}

function PasswordModal({
  opened,
  onClose,
  onSave,
}: {
  opened: boolean;
  onClose: () => void;
  onSave: (password: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [noted, setNoted] = useState(false);
  const [saving, setSaving] = useState(false);
  const short = password.length > 0 && password.length < MIN_LENGTH;
  const differs = repeat.length > 0 && repeat !== password;

  const reset = () => {
    setPassword("");
    setRepeat("");
    setNoted(false);
  };

  return (
    <Modal opened={opened} onClose={onClose} title={t("Backup password")} onExitTransitionEnd={reset}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          await onSave(password);
          setSaving(false);
        }}
      >
        <Stack>
          <Alert color="orange" icon={<IconAlertTriangle size={18} />}>
            {t(
              "Write this password down somewhere outside of LT4-Docs, for example in a password manager. Without it nobody can open the backups on a new server, not even you.",
            )}
          </Alert>
          <PasswordInput
            label={t("Password")}
            description={t("At least {{count}} characters", { count: MIN_LENGTH })}
            error={short ? t("Too short") : undefined}
            value={password}
            onChange={(e) => setPassword(e.currentTarget.value)}
            autoComplete="new-password"
            maxLength={200}
            data-autofocus
          />
          <PasswordInput
            label={t("Repeat password")}
            error={differs ? t("The passwords do not match") : undefined}
            value={repeat}
            onChange={(e) => setRepeat(e.currentTarget.value)}
            autoComplete="new-password"
            maxLength={200}
          />
          <Text size="xs" c="dimmed">
            {t("Backups that already exist stay as they are and keep their old password.")}
          </Text>
          <Checkbox
            label={t("I have written the password down")}
            checked={noted}
            onChange={(e) => setNoted(e.currentTarget.checked)}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button
              type="submit"
              loading={saving}
              disabled={password.length < MIN_LENGTH || password !== repeat || !noted}
            >
              {t("Save")}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
