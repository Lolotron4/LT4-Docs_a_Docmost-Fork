// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einstellungen > Freunde & Chat: Speicherdauer, Dateien, Sprachnachrichten,
// Umfragen, Gruppen und GIF-Anbieter.
import { useEffect, useState } from "react";
import {
  Anchor,
  Button,
  Divider,
  Group,
  MultiSelect,
  NumberInput,
  PasswordInput,
  Select,
  Stack,
  Switch,
  Text,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router-dom";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import useUserRole from "@/hooks/use-user-role.tsx";
import api from "@/lib/api-client";
import { errorText, FRIENDS_OVERVIEW_KEY } from "./friends-service";
import { useRoleLabels, useRolesQuery } from "@/lt4/roles/use-roles";

type GifProvider = "none" | "giphy" | "klipy";
type GifRating = "g" | "pg" | "pg-13";

interface ChatSettings {
  retentionDays: number;
  fileRetentionDays: number;
  filesEnabled: boolean;
  maxFileSizeMb: number;
  voiceEnabled: boolean;
  pollsEnabled: boolean;
  groupsEnabled: boolean;
  gifProvider: GifProvider;
  gifRating: GifRating;
  blockExemptRoles: string[];
  hasGifApiKey: boolean;
  gifApiKeyHint: string;
  defaultRetentionDays: number;
  limits: { minDays: number; maxDays: number; minFileMb: number; maxFileMb: number };
}

type Form = Omit<ChatSettings, "hasGifApiKey" | "gifApiKeyHint" | "defaultRetentionDays" | "limits">;

const KEY = ["lt4-chat-settings"];
const PRESETS = [1, 7, 30, 90, 365, 1095];
const FORM_KEYS: (keyof Form)[] = [
  "retentionDays",
  "fileRetentionDays",
  "filesEnabled",
  "maxFileSizeMb",
  "voiceEnabled",
  "pollsEnabled",
  "groupsEnabled",
  "gifProvider",
  "gifRating",
  "blockExemptRoles",
];

const toNum = (v: string | number) => (typeof v === "number" ? v : Number(v));

export default function ChatSettingsPage() {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const allowed = can("settings");
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: KEY,
    queryFn: async () => (await api.post<ChatSettings>("/lt4-friends/settings")).data,
    enabled: allowed,
  });
  const [form, setForm] = useState<Form | null>(null);
  // undefined = Schlüssel unverändert, "" = löschen, sonst neuer Schlüssel
  const [apiKey, setApiKey] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const roles = useRolesQuery();
  const { nameOf } = useRoleLabels();

  useEffect(() => {
    if (data) {
      setForm(Object.fromEntries(FORM_KEYS.map((k) => [k, data[k]])) as unknown as Form);
      setApiKey(undefined);
    }
  }, [data]);

  if (!allowed) return <Navigate to="/settings/account/profile" replace />;
  if (!data || !form) return null;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const { limits } = data;
  const days = form.retentionDays;
  const daysValid = Number.isInteger(days) && days >= limits.minDays && days <= limits.maxDays;
  const fileDaysValid =
    Number.isInteger(form.fileRetentionDays) &&
    form.fileRetentionDays >= limits.minDays &&
    form.fileRetentionDays <= limits.maxDays;
  const mbValid =
    Number.isInteger(form.maxFileSizeMb) &&
    form.maxFileSizeMb >= limits.minFileMb &&
    form.maxFileSizeMb <= limits.maxFileMb;
  const valid = daysValid && fileDaysValid && mbValid;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const changed = FORM_KEYS.some((k) => !same(form[k], data[k])) || apiKey !== undefined;
  const shorter = daysValid && days < data.retentionDays;
  const effectiveFileDays = Math.min(form.fileRetentionDays, days);
  const fileShorter = fileDaysValid && effectiveFileDays < Math.min(data.fileRetentionDays, data.retentionDays);
  const gifOn = form.gifProvider !== "none";
  const keyMissing = gifOn && (apiKey === "" || (apiKey === undefined && !data.hasGifApiKey));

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
        ...form,
        fileRetentionDays: Math.min(form.fileRetentionDays, form.retentionDays),
        ...(apiKey !== undefined ? { gifApiKey: apiKey } : {}),
      });
      queryClient.setQueryData(KEY, res.data);
      queryClient.invalidateQueries({ queryKey: [FRIENDS_OVERVIEW_KEY] });
      notifications.show({ message: t("Saved") });
    } catch (err) {
      notifications.show({ color: "red", message: t(errorText(err)) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DocumentTitle title={t("Friends and chat")} />
      <SettingsTitle title={t("Friends and chat")} />
      <Stack gap="lg" maw={600} pb="xl">
        <Stack gap="xs">
          <div>
            <Text fw={600}>{t("Message retention")}</Text>
            <Text size="sm" c="dimmed">
              {t(
                "Chat messages are deleted automatically after this time. Allowed: 1 day to 3 years. Default: {{days}} days.",
                { days: data.defaultRetentionDays },
              )}
            </Text>
          </div>
          <NumberInput
            label={t("Delete messages after (days)")}
            min={limits.minDays}
            max={limits.maxDays}
            allowDecimal={false}
            clampBehavior="strict"
            value={days}
            onChange={(v) => set("retentionDays", toNum(v as any))}
            w={280}
          />
          <Group gap={6}>
            {PRESETS.map((d) => (
              <Button
                key={d}
                size="compact-xs"
                variant={days === d ? "filled" : "default"}
                onClick={() => set("retentionDays", d)}
              >
                {presetLabel(d)}
              </Button>
            ))}
          </Group>
          {shorter && (
            <Text size="sm" c="orange">
              {t("Messages older than {{days}} days are deleted right away when you save.", { days })}
            </Text>
          )}
        </Stack>

        <Divider />

        <Stack gap="xs">
          <Text fw={600}>{t("Files and voice messages")}</Text>
          <Switch
            label={t("Allow file attachments")}
            checked={form.filesEnabled}
            onChange={(e) => set("filesEnabled", e.currentTarget.checked)}
          />
          <Switch
            label={t("Allow voice messages")}
            description={t("Up to 10 minutes per voice message.")}
            checked={form.voiceEnabled}
            onChange={(e) => set("voiceEnabled", e.currentTarget.checked)}
          />
          <Group align="flex-start" gap="md">
            <NumberInput
              label={t("Maximum file size (MB)")}
              description={t("Also applies to voice messages. 1 to {{max}} MB.", { max: limits.maxFileMb })}
              min={limits.minFileMb}
              max={limits.maxFileMb}
              allowDecimal={false}
              clampBehavior="strict"
              value={form.maxFileSizeMb}
              onChange={(v) => set("maxFileSizeMb", toNum(v as any))}
              w={260}
            />
            <NumberInput
              label={t("Delete files after (days)")}
              description={t("At most as long as messages are kept.")}
              min={limits.minDays}
              max={limits.maxDays}
              allowDecimal={false}
              clampBehavior="strict"
              value={form.fileRetentionDays}
              onChange={(v) => set("fileRetentionDays", toNum(v as any))}
              w={260}
            />
          </Group>
          {form.fileRetentionDays > days && daysValid && (
            <Text size="sm" c="dimmed">
              {t("Files are deleted together with their messages after {{days}} days.", { days })}
            </Text>
          )}
          {fileShorter && (
            <Text size="sm" c="orange">
              {t("Files older than {{days}} days are deleted right away when you save.", {
                days: effectiveFileDays,
              })}
            </Text>
          )}
        </Stack>

        <Divider />

        <Stack gap="xs">
          <Text fw={600}>{t("Polls and group chats")}</Text>
          <Switch
            label={t("Allow polls in chats")}
            checked={form.pollsEnabled}
            onChange={(e) => set("pollsEnabled", e.currentTarget.checked)}
          />
          <Switch
            label={t("Allow group chats")}
            description={t("Members can only add their friends to a group.")}
            checked={form.groupsEnabled}
            onChange={(e) => set("groupsEnabled", e.currentTarget.checked)}
          />
        </Stack>

        <Divider />

        <Stack gap="xs">
          <div>
            <Text fw={600}>{t("Blocking")}</Text>
            <Text size="sm" c="dimmed">
              {t(
                "Everyone can block people so they can no longer message them or send friend requests. People with these roles cannot be blocked, e.g. teachers and admins.",
              )}
            </Text>
          </div>
          <MultiSelect
            label={t("Roles that cannot be blocked")}
            maw={460}
            clearable
            searchable
            value={form.blockExemptRoles}
            onChange={(v) => set("blockExemptRoles", v)}
            data={(roles.data?.roles ?? [])
              .slice()
              .sort((a, b) => a.rank - b.rank)
              .map((r) => ({ value: r.key, label: nameOf(r) }))}
            placeholder={form.blockExemptRoles.length ? undefined : t("No exceptions")}
          />
        </Stack>

        <Divider />

        <Stack gap="xs">
          <div>
            <Text fw={600}>{t("GIFs")}</Text>
            <Text size="sm" c="dimmed">
              {t(
                "The GIF button needs a free API key from GIPHY or KLIPY. Searches and GIFs go through this server, so the provider does not see who is chatting.",
              )}
            </Text>
          </div>
          <Group align="flex-start" gap="md">
            <Select
              label={t("GIF provider")}
              w={200}
              allowDeselect={false}
              value={form.gifProvider}
              onChange={(v) => v && set("gifProvider", v as GifProvider)}
              data={[
                { value: "none", label: t("Off") },
                { value: "klipy", label: "KLIPY" },
                { value: "giphy", label: "GIPHY" },
              ]}
            />
            <Select
              label={t("Content rating")}
              w={200}
              allowDeselect={false}
              disabled={!gifOn}
              value={form.gifRating}
              onChange={(v) => v && set("gifRating", v as GifRating)}
              data={[
                { value: "g", label: t("G (all ages)") },
                { value: "pg", label: "PG" },
                { value: "pg-13", label: "PG-13" },
              ]}
            />
          </Group>
          {gifOn && (
            <>
              <PasswordInput
                label={t("API key")}
                placeholder={
                  data.hasGifApiKey && apiKey === undefined
                    ? t("Saved ({{hint}}) – enter a new key to replace it", { hint: data.gifApiKeyHint })
                    : t("Paste the API key")
                }
                value={apiKey ?? ""}
                onChange={(e) => setApiKey(e.currentTarget.value)}
                error={keyMissing ? t("An API key is needed for GIFs.") : undefined}
                maw={460}
                autoComplete="off"
              />
              <Group gap="xs">
                {data.hasGifApiKey && (
                  <Button size="compact-xs" variant="default" color="red" onClick={() => setApiKey("")}>
                    {t("Remove saved key")}
                  </Button>
                )}
                <Text size="xs" c="dimmed">
                  {form.gifProvider === "giphy" ? (
                    <Anchor href="https://developers.giphy.com/dashboard/" target="_blank" rel="noopener" size="xs">
                      developers.giphy.com
                    </Anchor>
                  ) : (
                    <Anchor href="https://klipy.com/docs" target="_blank" rel="noopener" size="xs">
                      klipy.com/docs
                    </Anchor>
                  )}
                </Text>
              </Group>
            </>
          )}
        </Stack>

        <Group>
          <Button onClick={save} loading={saving} disabled={!valid || !changed}>
            {t("Save")}
          </Button>
        </Group>
      </Stack>
    </>
  );
}
