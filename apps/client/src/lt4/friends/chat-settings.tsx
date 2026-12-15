// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einstellungen > Freunde & Chat: Speicherdauer der Chat-Nachrichten.
import { useEffect, useState } from "react";
import { Button, Group, NumberInput, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router-dom";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import useUserRole from "@/hooks/use-user-role.tsx";
import api from "@/lib/api-client";
import { FRIENDS_OVERVIEW_KEY } from "./friends-service";

interface ChatSettings {
  retentionDays: number;
  defaultDays: number;
  min: number;
  max: number;
}

const KEY = ["lt4-chat-settings"];
const PRESETS = [1, 7, 30, 90, 365, 1095];

export default function ChatSettingsPage() {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const allowed = can("settings");
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: KEY,
    queryFn: async () =>
      (await api.post<ChatSettings>("/lt4-friends/settings")).data,
    enabled: allowed,
  });
  const [days, setDays] = useState<number | string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setDays(data.retentionDays);
  }, [data]);

  if (!allowed) return <Navigate to="/settings/account/profile" replace />;

  const value = typeof days === "number" ? days : Number(days);
  const valid = Number.isInteger(value) && value >= 1 && value <= 1095;
  const shorter = !!data && valid && value < data.retentionDays;

  const presetLabel = (d: number) =>
    d === 1
      ? t("1 day")
      : d === 365
        ? t("1 year")
        : d === 1095
          ? t("3 years")
          : t("{{count}} days", { count: d });

  const save = async () => {
    setSaving(true);
    try {
      const res = await api.post<ChatSettings>("/lt4-friends/settings/update", {
        retentionDays: value,
      });
      queryClient.setQueryData(KEY, res.data);
      queryClient.invalidateQueries({ queryKey: [FRIENDS_OVERVIEW_KEY] });
      notifications.show({ message: t("Saved") });
    } catch (err: any) {
      notifications.show({
        color: "red",
        message: t(err?.response?.data?.message ?? "Something went wrong"),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DocumentTitle title={t("Friends and chat")} />
      <SettingsTitle title={t("Friends and chat")} />
      <Stack gap="md" maw={560}>
        <div>
          <Text fw={600}>{t("Message retention")}</Text>
          <Text size="sm" c="dimmed">
            {t(
              "Chat messages are deleted automatically after this time. Allowed: 1 day to 3 years. Default: {{days}} days.",
              { days: data?.defaultDays ?? 30 },
            )}
          </Text>
        </div>
        <Group align="flex-end" gap="sm">
          <NumberInput
            label={t("Delete messages after (days)")}
            min={1}
            max={1095}
            allowDecimal={false}
            clampBehavior="strict"
            value={days}
            onChange={(v) => setDays(typeof v === "bigint" ? Number(v) : v)}
            w={280}
          />
          <Button onClick={save} loading={saving} disabled={!valid || value === data?.retentionDays}>
            {t("Save")}
          </Button>
        </Group>
        <Group gap={6}>
          {PRESETS.map((d) => (
            <Button
              key={d}
              size="compact-xs"
              variant={value === d ? "filled" : "default"}
              onClick={() => setDays(d)}
            >
              {presetLabel(d)}
            </Button>
          ))}
        </Group>
        {shorter && (
          <Text size="sm" c="orange">
            {t("Messages older than {{days}} days are deleted right away when you save.", {
              days: value,
            })}
          </Text>
        )}
      </Stack>
    </>
  );
}
