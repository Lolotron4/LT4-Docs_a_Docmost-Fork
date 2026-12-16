// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Meine Einstellungen: Wer darf mir Nachrichten schicken? Blockierte Personen.
import { Button, Divider, Group, Select, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import useUserRole from "@/hooks/use-user-role.tsx";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import {
  MessagePolicy,
  useBlockAction,
  usePrivacy,
  useSetMessagePolicy,
} from "./friends-service";

export default function Lt4ChatPrivacySettings() {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const enabled = can("friends");
  const { data } = usePrivacy(enabled);
  const setPolicy = useSetMessagePolicy();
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
