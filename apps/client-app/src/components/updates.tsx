// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Updates über GitHub Releases: Hinweis oben im Fenster und Bereich in den Einstellungen.
import { useCallback, useEffect, useState } from "react";
import { Alert, Anchor, Button, Group, Progress, Stack, Switch, Text } from "@mantine/core";
import { IconDownload, IconRefresh } from "@tabler/icons-react";
import { listen } from "@tauri-apps/api/event";
import { errorText, isIOS, openExternal, updates } from "../lib/native";
import { flushSecureKv } from "../lib/secure-kv";
import { useStore } from "../lib/store";
import type { UpdateInfo } from "../lib/types";
import { useAppVersion } from "../lib/use-app-version";

/** iPad und iPhone: Nur AltStore kann die App dort aktualisieren. */
const ALTSTORE_HINT = "Öffne AltStore und aktualisiere LT4-Docs unter „My Apps“. Deine Daten bleiben erhalten.";

function useUpdater() {
  const store = useStore();
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const check = useCallback(async () => {
    setChecking(true);
    setError(null);
    try {
      const i = await updates.check();
      setInfo(i);
      return i;
    } catch (e) {
      setError(errorText(e));
      return null;
    } finally {
      setChecking(false);
    }
  }, []);

  const install = useCallback(async () => {
    setError(null);
    setProgress(0);
    const off = await listen<[number, number | null]>("lt4-update-progress", (ev) => {
      const [done, total] = ev.payload;
      setProgress(total ? Math.min(100, (done / total) * 100) : null);
    });
    try {
      // Vor dem Neustart alles sicher speichern.
      await store.flush().catch(() => undefined);
      await flushSecureKv().catch(() => undefined);
      await updates.install();
    } catch (e) {
      setError(errorText(e));
      setProgress(null);
    } finally {
      off();
    }
  }, [store]);

  const download = useCallback(async (url: string | null) => {
    if (!url) return;
    try {
      await openExternal(url);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  return { info, checking, error, progress, check, install, download };
}

/** Hinweis oben im Hauptfenster, wenn eine neue Version bereitliegt. */
export function UpdateBanner() {
  const store = useStore();
  const u = useUpdater();
  const settings = store.state.settings;
  const enabled = settings.autoUpdateCheck !== false;

  useEffect(() => {
    if (!enabled) return;
    // Kurz warten, damit der Start nicht gebremst wird.
    const t = window.setTimeout(() => u.check(), 4000);
    return () => window.clearTimeout(t);
  }, [enabled]);

  const i = u.info;
  if (!enabled || !i || !i.available || !i.latest || settings.skippedVersion === i.latest) return null;

  return (
    <Alert color="teal" mb="md" title={`Neue Version ${i.latest} verfügbar`}>
      <Stack gap="xs">
        <Text size="sm">
          Du nutzt {i.current}.{" "}
          {i.canInstall
            ? "Die App lädt die neue Version, prüft die Signatur und startet danach neu. Deine Daten bleiben erhalten."
            : isIOS()
              ? ALTSTORE_HINT
              : "Lade die neue Datei herunter und installiere sie über die alte. Musst du die alte App vorher deinstallieren, exportiere zuerst deine App-Daten unter Einstellungen › Daten."}
        </Text>
        {u.progress !== null && <Progress value={u.progress ?? 100} animated={u.progress == null} />}
        {u.error && (
          <Text size="sm" c="red">
            {u.error}
          </Text>
        )}
        <Group gap="xs">
          {i.canInstall ? (
            <Button size="xs" leftSection={<IconRefresh size={14} />} loading={u.progress !== null} onClick={u.install}>
              Jetzt aktualisieren
            </Button>
          ) : isIOS() ? null : (
            <Button size="xs" leftSection={<IconDownload size={14} />} onClick={() => u.download(i.downloadUrl)}>
              Herunterladen
            </Button>
          )}
          <Button
            size="xs"
            variant="subtle"
            color="gray"
            disabled={u.progress !== null}
            onClick={() => store.setSettings({ skippedVersion: i.latest })}
          >
            Später
          </Button>
        </Group>
      </Stack>
    </Alert>
  );
}

/** Einstellungen › Updates */
export function UpdateSettings({ onExport }: { onExport: () => void }) {
  const store = useStore();
  const u = useUpdater();
  const i = u.info;
  const version = useAppVersion();
  return (
    <Stack>
      <Text size="sm">
        Installierte Version: <b>{version}</b>
      </Text>
      <Switch
        label="Beim Start nach neuen Versionen suchen"
        description="Fragt GitHub, ob es eine neuere Version gibt. Es werden keine Daten aus deinem Notizbuch gesendet."
        checked={store.state.settings.autoUpdateCheck !== false}
        onChange={(e) => store.setSettings({ autoUpdateCheck: e.currentTarget.checked, skippedVersion: null })}
      />
      <Group>
        <Button variant="default" leftSection={<IconRefresh size={16} />} loading={u.checking} onClick={u.check}>
          Jetzt nach Updates suchen
        </Button>
      </Group>
      {u.error && (
        <Alert color="red" title="Update">
          {u.error}
        </Alert>
      )}
      {i && !i.available && !u.error && (
        <Alert color="green">
          Du hast die neueste Version{i.latest ? ` (${i.latest})` : ""}.
          {i.channel !== "latest" && ` Kanal: ${i.channel}.`}
        </Alert>
      )}
      {i && i.available && (
        <Alert color="teal" title={`Version ${i.latest} verfügbar`}>
          <Stack gap="xs">
            {i.notes && (
              <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>
                {i.notes}
              </Text>
            )}
            {u.progress !== null && <Progress value={u.progress ?? 100} animated={u.progress == null} />}
            <Group gap="xs">
              {i.canInstall && (
                <Button leftSection={<IconRefresh size={16} />} loading={u.progress !== null} onClick={u.install}>
                  Jetzt aktualisieren
                </Button>
              )}
              {isIOS() ? (
                <Text size="sm">{ALTSTORE_HINT}</Text>
              ) : (
                <Button
                  variant={i.canInstall ? "default" : "filled"}
                  leftSection={<IconDownload size={16} />}
                  onClick={() => u.download(i.downloadUrl)}
                >
                  {i.canInstall ? "Datei selbst herunterladen" : "Herunterladen"}
                </Button>
              )}
            </Group>
          </Stack>
        </Alert>
      )}
      <Text size="sm">
        {isIOS()
          ? "Ist die Signatur abgelaufen, startet die App nicht mehr. Erneuere sie dann in AltStore und lösche die App nicht, sonst sind alle Daten weg."
          : "Lässt sich eine neue Version nicht über die alte installieren, zum Beispiel auf Android, löscht das Deinstallieren alle Daten der App."}{" "}
        <Anchor component="button" type="button" size="sm" onClick={onExport}>
          {isIOS() ? "App-Daten sichern" : "Vorher App-Daten exportieren"}
        </Anchor>
      </Text>
      <Text size="xs" c="dimmed">
        Windows, macOS und das Linux-AppImage installieren Updates selbst. Jede neue Version ist
        signiert; die App installiert nur Dateien, deren Signatur zum Schlüssel in der App passt.
        Android und das .deb-Paket bekommen einen Download-Link, iPad und iPhone aktualisieren über AltStore.
      </Text>
    </Stack>
  );
}
