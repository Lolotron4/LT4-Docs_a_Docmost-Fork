// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Teilen-Dialog: Schalter "Erweiterter Zugriff" und Liste der Gast-Passwörter.
import { useState } from "react";
import {
  ActionIcon,
  Button,
  Checkbox,
  Group,
  PasswordInput,
  Stack,
  Switch,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import { IconKey, IconPlus, IconTrash } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  GuestWriteSettings,
  MAX_GUEST_PASSWORDS,
  MIN_GUEST_PASSWORD_LENGTH,
  useAddGuestPassword,
  useDeleteGuestPassword,
  useGuestWriteSettings,
  useSetGuestWrite,
} from "./guest-write-service";
import classes from "./guest-write.module.css";

export function ShareGuestWrite({ shareId, readOnly }: { shareId: string; readOnly: boolean }) {
  const { t } = useTranslation();
  // Nur wer die Seite bearbeiten darf, sieht die Liste der Passwörter
  const { data } = useGuestWriteSettings(shareId, !readOnly);
  const toggle = useSetGuestWrite(shareId);
  const [adding, setAdding] = useState(false);
  if (!data) return null;

  const showForm = adding || !data.passwords.length;

  return (
    <Stack gap="xs" mt="sm">
      <Group justify="space-between" wrap="nowrap" gap="xl">
        <div>
          <Text size="sm">{t("Extended access")}</Text>
          <Text size="xs" c="dimmed">
            {t("Guests can write comments and notes with an additional password")}
          </Text>
        </div>
        <Switch
          size="xs"
          checked={toggle.isPending ? toggle.variables.enabled : data.enabled}
          onChange={(e) => toggle.mutate({ enabled: e.currentTarget.checked })}
          aria-label={t("Extended access")}
        />
      </Group>

      {data.enabled && (
        <>
          {data.passwords.map((p) => (
            <PasswordRow key={p.id} shareId={shareId} password={p} />
          ))}
          {showForm ? (
            <AddPasswordForm
              shareId={shareId}
              onDone={() => setAdding(false)}
              canCancel={data.passwords.length > 0}
            />
          ) : (
            data.passwords.length < MAX_GUEST_PASSWORDS && (
              <Button
                size="compact-xs"
                variant="default"
                leftSection={<IconPlus size={13} />}
                onClick={() => setAdding(true)}
              >
                {t("Add another password")}
              </Button>
            )
          )}
        </>
      )}
    </Stack>
  );
}

function PasswordRow({
  shareId,
  password,
}: {
  shareId: string;
  password: GuestWriteSettings["passwords"][number];
}) {
  const { t, i18n } = useTranslation();
  const remove = useDeleteGuestPassword(shareId);
  const [confirming, setConfirming] = useState(false);
  const [deleteContent, setDeleteContent] = useState(false);

  return (
    <div className={classes.password}>
      <Group justify="space-between" wrap="nowrap" gap="xs">
        <Group gap={8} wrap="nowrap" miw={0}>
          <IconKey size={16} stroke={1.6} aria-hidden style={{ flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <Text size="sm" truncate>
              {password.label}
            </Text>
            <Text size="xs" c="dimmed">
              {password.lastUsedAt
                ? t("Last used {{date}}", {
                    date: new Date(password.lastUsedAt).toLocaleString(i18n.language, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }),
                  })
                : t("Not used yet")}
            </Text>
          </div>
        </Group>
        {!confirming && (
          <Tooltip label={t("Delete password")} withArrow>
            <ActionIcon
              size="sm"
              variant="subtle"
              color="red"
              aria-label={t("Delete password {{name}}", { name: password.label })}
              onClick={() => setConfirming(true)}
            >
              <IconTrash size={15} />
            </ActionIcon>
          </Tooltip>
        )}
      </Group>
      {confirming && (
        <Stack gap={8} mt={8}>
          <Text size="xs">
            {t("Guests who used this password can no longer write. Other passwords keep working.")}
          </Text>
          <Checkbox
            size="xs"
            checked={deleteContent}
            onChange={(e) => setDeleteContent(e.currentTarget.checked)}
            label={t("Also delete all comments (with replies) and notes written with it")}
          />
          <Group gap={6} justify="flex-end">
            <Button size="compact-xs" variant="default" onClick={() => setConfirming(false)}>
              {t("Cancel")}
            </Button>
            <Button
              size="compact-xs"
              color="red"
              loading={remove.isPending}
              onClick={() => remove.mutate({ passwordId: password.id, deleteContent })}
            >
              {t("Delete")}
            </Button>
          </Group>
        </Stack>
      )}
    </div>
  );
}

function AddPasswordForm({
  shareId,
  onDone,
  canCancel,
}: {
  shareId: string;
  onDone: () => void;
  canCancel: boolean;
}) {
  const { t } = useTranslation();
  const add = useAddGuestPassword(shareId);
  const [label, setLabel] = useState("");
  const [password, setPassword] = useState("");
  const tooShort = password.length > 0 && password.length < MIN_GUEST_PASSWORD_LENGTH;

  return (
    <form
      className={classes.password}
      onSubmit={(e) => {
        e.preventDefault();
        if (password.length < MIN_GUEST_PASSWORD_LENGTH) return;
        add.mutate(
          { label: label.trim() || undefined, password },
          {
            onSuccess: () => {
              setLabel("");
              setPassword("");
              onDone();
            },
          },
        );
      }}
    >
      <Stack gap={8}>
        <TextInput
          size="xs"
          label={t("Label (only visible here)")}
          placeholder={t("e.g. Class 10b")}
          maxLength={60}
          value={label}
          onChange={(e) => setLabel(e.currentTarget.value)}
        />
        <PasswordInput
          size="xs"
          label={t("Password")}
          maxLength={72}
          value={password}
          onChange={(e) => setPassword(e.currentTarget.value)}
          autoComplete="new-password"
          error={
            tooShort ? t("At least {{count}} characters", { count: MIN_GUEST_PASSWORD_LENGTH }) : undefined
          }
        />
        <Text size="xs" c="dimmed">
          {t("Note the password down, it cannot be shown again later.")}
        </Text>
        <Group gap={6} justify="flex-end">
          {canCancel && (
            <Button size="compact-xs" variant="default" onClick={onDone}>
              {t("Cancel")}
            </Button>
          )}
          <Button
            size="compact-xs"
            type="submit"
            loading={add.isPending}
            disabled={password.length < MIN_GUEST_PASSWORD_LENGTH}
          >
            {t("Add password")}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
