// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// App-Daten exportieren und einlesen (Einstellungen › Daten und beim ersten Start).
import { useState } from "react";
import { Alert, Button, Checkbox, Group, PasswordInput, Stack, Switch, Text } from "@mantine/core";
import { IconDownload, IconFileImport } from "@tabler/icons-react";
import { flushLocalGames } from "../games";
import { errorText, isMobileApp } from "../lib/native";
import { flushSecureKv } from "../lib/secure-kv";
import { useStore } from "../lib/store";
import {
  exportAppData,
  importAppData,
  isNewerApp,
  MIN_PASSWORD,
  parseMeta,
  pickAppData,
  unlockAppData,
  type PickedFile,
} from "../lib/transfer";
import { useAppVersion } from "../lib/use-app-version";

function size(bytes: number) {
  const mb = bytes / 1024 / 1024;
  return mb < 1 ? "unter 1 MB" : `${mb.toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB`;
}

export function ExportAppData() {
  const store = useStore();
  const [encrypt, setEncrypt] = useState(true);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Awaited<ReturnType<typeof exportAppData>>>(null);

  const run = async () => {
    setError(null);
    setDone(null);
    if (encrypt && [...first].length < MIN_PASSWORD)
      return setError(`Das Passwort muss mindestens ${MIN_PASSWORD} Zeichen haben.`);
    if (encrypt && first !== second) return setError("Die beiden Passwörter stimmen nicht überein.");
    setBusy(true);
    try {
      // Der Editor speichert leicht verzögert
      await new Promise((r) => setTimeout(r, 700));
      await store.flush();
      await flushSecureKv();
      await flushLocalGames();
      const res = await exportAppData(store.state, encrypt ? first : null);
      if (res) {
        setDone(res);
        setFirst("");
        setSecond("");
        store.setSettings({ lastExportAt: new Date().toISOString() });
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap="sm">
      <Text fw={600}>App-Daten exportieren</Text>
      <Text size="sm">
        Packt alles in eine Datei: Seiten, Bilder, Datenbanken, Antworten, Spielstände, Server-Liste und Einstellungen.
        Gedacht für ein neues Gerät oder bevor du die App neu installierst.
      </Text>
      <Switch
        label="Mit Passwort verschlüsseln"
        checked={encrypt}
        onChange={(e) => setEncrypt(e.currentTarget.checked)}
      />
      {encrypt ? (
        <Group grow align="flex-start">
          <PasswordInput
            label="Passwort für die Datei"
            description={`Mindestens ${MIN_PASSWORD} Zeichen`}
            autoComplete="new-password"
            value={first}
            onChange={(e) => setFirst(e.currentTarget.value)}
          />
          <PasswordInput
            label="Passwort wiederholen"
            description="Ohne Passwort lässt sie sich nicht öffnen"
            autoComplete="new-password"
            value={second}
            onChange={(e) => setSecond(e.currentTarget.value)}
            onKeyDown={(e) => e.key === "Enter" && !busy && run()}
          />
        </Group>
      ) : (
        <Alert color="yellow">Ohne Passwort kann jeder, der die Datei hat, alles darin lesen.</Alert>
      )}
      {error && <Alert color="red">{error}</Alert>}
      {done && (
        <Alert color={done.skipped || !done.verified ? "yellow" : "green"} title="App-Daten gespeichert">
          <Text size="sm" style={{ overflowWrap: "anywhere" }}>
            {/* Android und iOS liefern nur eine interne Adresse, die niemandem hilft */}
            {isMobileApp() ? "Am gewählten Ort" : done.path} ({size(done.bytes)}).{" "}
            {done.verified
              ? "Die Datei wurde zur Kontrolle gelesen und ist vollständig."
              : "Die Datei ließ sich zur Kontrolle nicht öffnen. Prüfe sie, bevor du die App deinstallierst."}
          </Text>
          {done.skipped > 0 && (
            <Text size="sm" mt="xs">
              {done.skipped} beschädigte Einträge ließen sich nicht lesen und fehlen in der Datei.
            </Text>
          )}
        </Alert>
      )}
      <Group>
        <Button leftSection={<IconDownload size={16} />} loading={busy} onClick={run}>
          App-Daten exportieren
        </Button>
      </Group>
    </Stack>
  );
}

/** Datei wählen, Passwort prüfen, Inhalt zeigen. `children` bekommt die geprüfte Datei. */
export function PickAppData({
  label,
  children,
}: {
  label: string;
  children: (file: PickedFile) => React.ReactNode;
}) {
  const version = useAppVersion();
  const [file, setFile] = useState<PickedFile | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const meta = parseMeta(file?.info.meta ?? null);

  const attempt = async (fn: () => Promise<PickedFile | null>) => {
    setBusy(true);
    setError(null);
    try {
      const next = await fn();
      if (next) setFile(next);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPassword("");
      setBusy(false);
    }
  };

  return (
    <Stack gap="sm">
      <Group>
        <Button
          variant="default"
          leftSection={<IconFileImport size={16} />}
          loading={busy && !file}
          onClick={() => attempt(pickAppData)}
        >
          {file ? "Andere Datei wählen" : label}
        </Button>
      </Group>
      {file && !file.info.meta && (
        <Group align="flex-end">
          <PasswordInput
            label="Passwort der Datei"
            flex={1}
            autoFocus
            autoComplete="off"
            value={password}
            onChange={(e) => setPassword(e.currentTarget.value)}
            onKeyDown={(e) => e.key === "Enter" && password && !busy && attempt(() => unlockAppData(file, password))}
          />
          <Button loading={busy} disabled={!password} onClick={() => attempt(() => unlockAppData(file, password))}>
            Öffnen
          </Button>
        </Group>
      )}
      {error && <Alert color="red">{error}</Alert>}
      {file && meta && (
        <>
          <Alert color="blue" title="In der Datei">
            <Text size="sm">
              Seiten: {meta.pages} · Bereiche: {meta.spaces} · Bilder und Anhänge: {meta.attachments}. Dazu Antworten,
              Spielstände und Einstellungen. Exportiert am {new Date(file.info.createdAt * 1000).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })}{" "}
              mit Version {file.info.appVersion}.
            </Text>
          </Alert>
          {isNewerApp(file.info.appVersion, version) && (
            <Alert color="yellow">
              Die Datei stammt aus einer neueren App als diese ({version}). Aktualisiere am besten zuerst die App, sonst
              könnten neue Inhalte fehlen.
            </Alert>
          )}
          {children(file)}
        </>
      )}
    </Stack>
  );
}

function ReplaceAll({ file }: { file: PickedFile }) {
  const store = useStore();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Checkbox
        label={`Ja, alles auf diesem Gerät ersetzen (Seiten zurzeit: ${store.state.pages.length})`}
        checked={sure}
        onChange={(e) => setSure(e.currentTarget.checked)}
      />
      {error && <Alert color="red" title="Nicht eingelesen">{error}</Alert>}
      <Group>
        <Button
          color="red"
          disabled={!sure}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await importAppData(file);
            } catch (e) {
              setError(errorText(e));
              setBusy(false);
            }
          }}
        >
          Ersetzen und neu laden
        </Button>
      </Group>
    </>
  );
}

export function ImportAppData() {
  return (
    <Stack gap="sm">
      <Text fw={600}>App-Daten einlesen</Text>
      <Text size="sm">
        Ersetzt alles in dieser App durch den Inhalt einer exportierten Datei. Deine App-Sperre auf diesem Gerät bleibt,
        Benachrichtigungen musst du neu koppeln.
      </Text>
      <PickAppData label="Datei wählen">{(file) => <ReplaceAll key={file.path} file={file} />}</PickAppData>
    </Stack>
  );
}
