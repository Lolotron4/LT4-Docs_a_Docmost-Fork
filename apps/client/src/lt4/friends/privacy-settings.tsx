// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Meine Einstellungen: Wer darf mir Nachrichten schicken? Blockierte Personen.
import { Button, Divider, Group, Select, Stack, Switch, Text } from "@mantine/core";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import useUserRole from "@/hooks/use-user-role.tsx";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { AudioSettings } from "./call-ui";
import {
  CallPolicy,
  MessagePolicy,
  useBlockAction,
  usePrivacy,
  useSetCallPolicy,
  useSetConfirmLinks,
  useSetMessagePolicy,
} from "./friends-service";

export default function Lt4ChatPrivacySettings() {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const enabled = can("friends");
  const { data } = usePrivacy(enabled);
  const setPolicy = useSetMessagePolicy();
  const setCallPolicy = useSetCallPolicy();
  const setConfirmLinks = useSetConfirmLinks();
  const [audioOpen, setAudioOpen] = useState(false);
  const unblock = useBlockAction("unblock");
  if (!enabled || !data) return null;

  return (
    <>
      <Divider my="md" />
      <Stack gap="md">
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <div>
            <Text size="md">{t("Who can message me")}</Text>
            <Text size="sm" c="dimmed">
              {t(
                "Friends can always message you. People with the right “Message everyone” (e.g. teachers) can too.",
              )}
            </Text>
          </div>
          <Select
            w={220}
            allowDeselect={false}
            value={data.messagePolicy}
            disabled={setPolicy.isPending}
            onChange={(v) => v && setPolicy.mutate(v as MessagePolicy)}
            data={[
              { value: "everyone", label: t("Everyone") },
              { value: "fof", label: t("Friends of friends") },
              { value: "friends", label: t("Only friends") },
            ]}
            aria-label={t("Who can message me")}
          />
        </Group>
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <div>
            <Text size="md">{t("Who can call me")}</Text>
            <Text size="sm" c="dimmed">
              {t(
                "With “Nobody” you are also not notified when a voice chat starts in one of your groups. You can still join.",
              )}
            </Text>
          </div>
          <Select
            w={220}
            allowDeselect={false}
            value={data.callPolicy}
            disabled={setCallPolicy.isPending}
            onChange={(v) => v && setCallPolicy.mutate(v as CallPolicy)}
            data={[
              { value: "contacts", label: t("Everyone who can message me") },
              { value: "friends", label: t("Only friends") },
              { value: "nobody", label: t("Nobody") },
            ]}
            aria-label={t("Who can call me")}
          />
        </Group>
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <div>
            <Text size="md">{t("Microphone and speaker")}</Text>
            <Text size="sm" c="dimmed">
              {t("Choose devices for the voice chat and test the microphone.")}
            </Text>
          </div>
          <Button variant="default" onClick={() => setAudioOpen(true)}>
            {t("Audio settings")}
          </Button>
        </Group>
        <AudioSettings opened={audioOpen} onClose={() => setAudioOpen(false)} />
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <div>
            <Text size="md">{t("Ask before opening links in chat")}</Text>
            <Text size="sm" c="dimmed">
              {t(
                "Shows the real address of an external link before it opens. Links to pages in LT4-Docs open without asking.",
              )}
            </Text>
          </div>
          <Switch
            checked={data.confirmLinks}
            disabled={setConfirmLinks.isPending}
            onChange={(e) => setConfirmLinks.mutate(e.currentTarget.checked)}
            aria-label={t("Ask before opening links in chat")}
          />
        </Group>
        <div>
          <Text size="md">{t("Blocked people")}</Text>
          <Text size="sm" c="dimmed" mb="xs">
            {t(
              "Blocked people cannot message you or send you friend requests. Block someone from the “…” menu in the friends menu or in a chat.",
            )}
          </Text>
          {data.blocked.length === 0 ? (
            <Text size="sm" c="dimmed">
              {t("You have not blocked anyone.")}
            </Text>
          ) : (
            <Stack gap={6}>
              {data.blocked.map((b) => (
                <Group
                  key={b.userId}
                  justify="space-between"
                  wrap="nowrap"
                  maw={520}
                >
                  <Group gap="sm" wrap="nowrap">
                    <CustomAvatar
                      avatarUrl={b.avatarUrl ?? undefined}
                      name={b.name ?? "?"}
                      size={28}
                      radius="xl"
                    />
                    <Text size="sm">{b.name}</Text>
                  </Group>
                  <Button
                    size="compact-xs"
                    variant="default"
                    loading={
                      unblock.isPending && unblock.variables === b.userId
                    }
                    onClick={() => unblock.mutate(b.userId)}
                  >
                    {t("Unblock")}
                  </Button>
                </Group>
              ))}
            </Stack>
          )}
        </div>
      </Stack>
    </>
  );
}
