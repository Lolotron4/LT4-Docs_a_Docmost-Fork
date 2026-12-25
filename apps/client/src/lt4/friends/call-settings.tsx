// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Abschnitt "Voice-Chat" in Einstellungen > Freunde und Chat.
import { useState } from "react";
import {
  Button,
  Group,
  NumberInput,
  PasswordInput,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import api from "@/lib/api-client";
import { errorText } from "./friends-service";
import { JoinReply } from "./call-types";
import { testIceServers } from "./call-test";

export interface CallSettingsForm {
  callsEnabled: boolean;
  callMaxParticipants: number;
  soundboardEnabled: boolean;
  screenShareEnabled: boolean;
  callMusicEnabled: boolean;
  callStunUrls: string;
  callTurnUrls: string;
  callRelayOnly: boolean;
}

export interface CallSettingsInfo {
  hasCallTurnSecret: boolean;
  turnReady: boolean;
  turnFromEnv: boolean;
  defaultStunUrls: string;
  limits: { minCallPeople: number; maxCallPeople: number };
}

export function CallSettings({
  form,
  info,
  dirty,
  secret,
  onChange,
  onSecret,
}: {
  form: CallSettingsForm;
  info: CallSettingsInfo;
  /** ungespeicherte Änderungen: der Test prüft nur gespeicherte Werte */
  dirty: boolean;
  /** undefined = Geheimnis unverändert, "" = löschen */
  secret: string | undefined;
  onChange: (patch: Partial<CallSettingsForm>) => void;
  onSecret: (value: string | undefined) => void;
}) {
  const { t } = useTranslation();
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ text: string; ok: boolean }[] | null>(null);

  const test = async () => {
    setTesting(true);
    setResult(null);
    try {
      const { data } = await api.post<JoinReply["ice"]>("/lt4-friends/settings/ice");
      const r = await testIceServers(data.iceServers);
      const line = (name: string, state: "ok" | "failed" | "off") => ({
        ok: state === "ok",
        text:
          state === "ok"
            ? t("{{name}} works from this device.", { name })
            : state === "off"
              ? t("{{name}} is not set up.", { name })
              : t("{{name}} cannot be reached from this device.", { name }),
      });
      setResult([line("STUN", r.stun), line("TURN", r.turn)]);
    } catch (err) {
      setResult([{ text: t(errorText(err)), ok: false }]);
    } finally {
      setTesting(false);
    }
  };

  return (
    <Stack gap="xs">
      <div>
        <Text fw={600}>{t("Voice chat")}</Text>
        <Text size="sm" c="dimmed">
          {t(
            "Calls between two people and voice chats in groups. The sound goes encrypted straight from browser to browser, is not recorded and does not pass through this server.",
          )}
        </Text>
      </div>
      <Switch
        label={t("Allow voice chat")}
        checked={form.callsEnabled}
        onChange={(e) => onChange({ callsEnabled: e.currentTarget.checked })}
      />
      {form.callsEnabled && (
        <>
          <NumberInput
            label={t("People per group voice chat")}
            description={t(
              "Every browser connects to every other one. More than 8 people need good internet connections.",
            )}
            maw={460}
            min={info.limits.minCallPeople}
            max={info.limits.maxCallPeople}
            allowDecimal={false}
            clampBehavior="strict"
            value={form.callMaxParticipants}
            onChange={(v) => onChange({ callMaxParticipants: Number(v) })}
          />
          <Switch
            label={t("Allow soundboard")}
            description={t(
              "Everyone in a voice chat can play short sounds. Each person can mute the soundboard for themselves.",
            )}
            checked={form.soundboardEnabled}
            onChange={(e) => onChange({ soundboardEnabled: e.currentTarget.checked })}
          />
          <Switch
            label={t("Allow screen sharing")}
            description={t(
              "One person per voice chat can show a screen or a window. This needs much more upload than sound.",
            )}
            checked={form.screenShareEnabled}
            onChange={(e) => onChange({ screenShareEnabled: e.currentTarget.checked })}
          />
          <Switch
            label={t("Allow listening to music together")}
            description={t(
              "Whoever adds a saved file lets everyone in the voice chat hear it while it is in the list.",
            )}
            checked={form.callMusicEnabled}
            onChange={(e) => onChange({ callMusicEnabled: e.currentTarget.checked })}
          />
          <TextInput
            label={t("STUN server")}
            description={t(
              "Helps browsers in different networks find each other. Leave empty to only allow calls within the same network (or through TURN).",
            )}
            maw={460}
            value={form.callStunUrls}
            placeholder={info.defaultStunUrls}
            onChange={(e) => onChange({ callStunUrls: e.currentTarget.value })}
          />
          <TextInput
            label={t("TURN server (optional)")}
            description={
              info.turnFromEnv
                ? t("Currently set by the server (LT4_TURN_URLS). An address here replaces it.")
                : t(
                    "Forwards the sound when a direct connection is blocked, e.g. between a school network and mobile data.",
                  )
            }
            maw={460}
            value={form.callTurnUrls}
            placeholder="turn:turn.example.com:3478"
            onChange={(e) => onChange({ callTurnUrls: e.currentTarget.value })}
          />
          {(form.callTurnUrls || info.hasCallTurnSecret) && (
            <PasswordInput
              label={t("TURN secret")}
              description={t("The value of “static-auth-secret” in coturn.")}
              maw={460}
              autoComplete="off"
              value={secret ?? ""}
              placeholder={
                info.hasCallTurnSecret && secret === undefined
                  ? t("Saved – enter a new secret to replace it")
                  : undefined
              }
              onChange={(e) => onSecret(e.currentTarget.value || undefined)}
            />
          )}
          {info.hasCallTurnSecret && (
            <Button
              size="compact-xs"
              variant="default"
              style={{ alignSelf: "flex-start" }}
              disabled={secret === ""}
              onClick={() => onSecret("")}
            >
              {t("Remove saved secret")}
            </Button>
          )}
          <Switch
            label={t("Always use the TURN server")}
            description={t(
              "People in a call then cannot find out each other's IP address. Only works with a TURN server.",
            )}
            checked={form.callRelayOnly}
            disabled={!info.turnReady && !form.callTurnUrls && !form.callRelayOnly}
            onChange={(e) => onChange({ callRelayOnly: e.currentTarget.checked })}
          />
          <Group gap="sm">
            <Button
              size="compact-sm"
              variant="default"
              loading={testing}
              disabled={dirty}
              onClick={test}
            >
              {t("Test connection")}
            </Button>
            {dirty && (
              <Text size="xs" c="dimmed">
                {t("Save first, then test.")}
              </Text>
            )}
          </Group>
          {result && !dirty && (
            <div role="status">
              {result.map((r) => (
                <Text key={r.text} size="sm" c={r.ok ? "green" : "orange"}>
                  {r.text}
                </Text>
              ))}
            </div>
          )}
        </>
      )}
    </Stack>
  );
}
