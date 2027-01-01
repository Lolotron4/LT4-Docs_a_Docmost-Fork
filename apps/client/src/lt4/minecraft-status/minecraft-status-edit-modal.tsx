// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Einstellungen des Server-Status-Blocks: Spiel, Titel, Adresse, Edition, was
 * angezeigt wird und wie oft neu geprüft wird. "Verbindung testen" fragt den
 * Server sofort ab. Wird auch von der LT4-Docs-App genutzt (nur relative Importe).
 */
import { useState } from "react";
import {
  Alert,
  Button,
  Group,
  Modal,
  NumberInput,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  type GameId,
  type McEdition,
  type McStatusResult,
  type MinecraftStatusAttributes,
  GAMES,
  GAME_IDS,
  MC_DEFAULT_PORT,
  MC_REFRESH_CHOICES_SEC,
  clampMcPort,
  formatGameAddress,
  formatMcAddress,
  normalizeGameId,
  normalizeMcEdition,
  parseMcAddress,
  stripMcCodes,
} from "@docmost/editor-ext";
import type { McFetch } from "./minecraft-status-block";
import { errorText, gameHint } from "./minecraft-status-block";

type Props = {
  opened: boolean;
  attrs: MinecraftStatusAttributes;
  fetchStatus: McFetch;
  onClose: () => void;
  onSave: (next: Partial<MinecraftStatusAttributes>) => void;
};

export default function MinecraftStatusEditModal({ opened, attrs, fetchStatus, onClose, onSave }: Props) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(attrs.title || "");
  const [edition, setEdition] = useState<McEdition>(normalizeMcEdition(attrs.edition));
  const [game, setGame] = useState<GameId>(normalizeGameId(attrs.game));
  const isMc = game === "minecraft";
  const both = isMc && edition === "both";
  const [address, setAddress] = useState(
    isMc
      ? formatMcAddress(attrs.host || "", Number(attrs.port) || 0, normalizeMcEdition(attrs.edition))
      : formatGameAddress(attrs.host || "", Number(attrs.port) || 0, GAMES[game].port),
  );
  // Auch ein Port allein zählt, dann gilt der Name von Java
  const [address2, setAddress2] = useState(
    attrs.host2 || attrs.port2
      ? formatMcAddress(attrs.host2 || attrs.host || "", Number(attrs.port2) || 0, "bedrock")
      : "",
  );
  const [queryPort, setQueryPort] = useState<string | number>(Number(attrs.queryPort) || "");
  const [showPlayers, setShowPlayers] = useState(attrs.showPlayers !== false);
  const [showNames, setShowNames] = useState(attrs.showNames !== false);
  const [showMotd, setShowMotd] = useState(attrs.showMotd !== false);
  const [showVersion, setShowVersion] = useState(attrs.showVersion !== false);
  const [showAddress, setShowAddress] = useState(attrs.showAddress !== false);
  const [version, setVersion] = useState(attrs.version || "");
  const [version2, setVersion2] = useState(attrs.version2 || "");
  const [refreshSec, setRefreshSec] = useState(String(Number(attrs.refreshSec) || 0));
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<McStatusResult | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const parsed = address.trim() ? parseMcAddress(address) : null;
  const addressError = address.trim() && !parsed ? t("Please enter a valid address, e.g. play.example.com or 1.2.3.4:25565") : null;

  const parsed2 = both && address2.trim() ? parseMcAddress(address2) : null;
  const address2Error = both && address2.trim() && !parsed2
    ? t("Please enter a valid address, e.g. play.example.com or 1.2.3.4:25565")
    : null;

  const target = {
    host: parsed?.host ?? "",
    port: parsed?.port ?? 0,
    edition,
    game,
    host2: parsed2?.host ?? "",
    port2: parsed2?.port ?? 0,
    queryPort: isMc ? 0 : clampMcPort(queryPort),
  };

  const runTest = async () => {
    if (!parsed || address2Error) return;
    setTesting(true);
    setTest(null);
    setTestError(null);
    try {
      setTest(await fetchStatus({ ...target, blockId: attrs.blockId }, true));
    } catch {
      setTestError(t("The status could not be loaded."));
    } finally {
      setTesting(false);
    }
  };

  const save = () => {
    onSave({
      title: title.trim(),
      ...target,
      showPlayers,
      showNames,
      showMotd,
      showVersion,
      version: version.trim(),
      version2: both ? version2.trim() : "",
      showAddress,
      refreshSec: Number(refreshSec) || 0,
    });
  };

  return (
    <Modal opened={opened} onClose={onClose} title={t("Game server status")} size="lg" centered>
      <Stack gap="md">
        <Select
          label={t("Game")}
          value={game}
          onChange={(v) => {
            setGame(normalizeGameId(v));
            setQueryPort("");
            setVersion("");
            setVersion2("");
            setTest(null);
          }}
          allowDeselect={false}
          data={GAME_IDS.map((id) => ({ value: id, label: GAMES[id].label }))}
          comboboxProps={{ withinPortal: true }}
        />
        <TextInput
          label={t("Title")}
          placeholder={t("e.g. Our survival server")}
          value={title}
          onChange={(e) => setTitle(e.currentTarget.value)}
          maxLength={120}
        />
        {isMc && <div>
          <Text size="sm" fw={500} mb={4}>
            {t("Edition")}
          </Text>
          <SegmentedControl
            fullWidth
            value={edition}
            onChange={(v) => {
              setEdition(v as McEdition);
              setTest(null);
            }}
            data={[
              { value: "java", label: "Java Edition" },
              { value: "bedrock", label: "Bedrock Edition" },
              { value: "both", label: t("Both") },
            ]}
          />
        </div>}
        <TextInput
          label={both ? t("Server address (Java)") : t("Server address")}
          description={
            isMc
              ? t("Without a port, {{port}} is used (Java also follows SRV records).", {
                  port: MC_DEFAULT_PORT[edition],
                })
              : t("Without a port, {{port}} is used.", { port: GAMES[game].port })
          }
          placeholder="play.example.com"
          value={address}
          onChange={(e) => {
            setAddress(e.currentTarget.value);
            setTest(null);
          }}
          error={addressError}
          data-autofocus
        />
        {both && (
          <TextInput
            label={t("Server address (Bedrock)")}
            description={t("Leave empty if Bedrock uses the same address with port 19132.")}
            placeholder={parsed ? parsed.host : "play.example.com"}
            value={address2}
            onChange={(e) => {
              setAddress2(e.currentTarget.value);
              setTest(null);
            }}
            error={address2Error}
          />
        )}
        {!isMc && (
          <NumberInput
            label={t("Query port (optional)")}
            description={t("Only if your server uses a different port for status queries.")}
            placeholder={GAMES[game].queryPort ? String(GAMES[game].queryPort) : t("automatic")}
            value={queryPort}
            onChange={(v) => {
              setQueryPort(v);
              setTest(null);
            }}
            min={1}
            max={65535}
            allowDecimal={false}
            allowNegative={false}
            hideControls
          />
        )}
        <Group gap="sm" align="center">
          <Button variant="light" onClick={runTest} loading={testing} disabled={!parsed || !!address2Error}>
            {t("Test connection")}
          </Button>
          <div>
            {test &&
              (test.parts ?? [test]).map((r) => (
                <Text key={r.edition} size="sm" c={r.online ? "green" : "red"}>
                  {[
                    test.parts && (r.edition === "bedrock" ? "Bedrock" : "Java"),
                    ...(r.online
                      ? [
                          t("Online"),
                          r.version,
                          r.playersOnline != null &&
                            t("{{online}} of {{max}} players", { online: r.playersOnline, max: r.playersMax ?? 0 }),
                          stripMcCodes(r.motd).split("\n")[0].slice(0, 60),
                        ]
                      : [errorText(t, r.error, game)]),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              ))}
          </div>
          {testError && (
            <Text size="sm" c="red">
              {testError}
            </Text>
          )}
        </Group>

        <Stack gap={8}>
          <Text size="sm" fw={500}>
            {t("Show")}
          </Text>
          <Switch label={isMc ? t("Message of the day (MOTD)") : t("Server name and map")} checked={showMotd} onChange={(e) => setShowMotd(e.currentTarget.checked)} />
          <Switch label={t("Player count")} checked={showPlayers} onChange={(e) => setShowPlayers(e.currentTarget.checked)} />
          <Switch
            label={t("Names of players online")}
            description={isMc ? t("Only if the server shares them (Java, up to 12 names).") : t("Only if the server shares them.")}
            checked={showNames && showPlayers}
            disabled={!showPlayers}
            onChange={(e) => setShowNames(e.currentTarget.checked)}
          />
          <Switch label={t("Version")} checked={showVersion} onChange={(e) => setShowVersion(e.currentTarget.checked)} />
          <Switch
            label={t("Address with copy button")}
            checked={showAddress}
            onChange={(e) => setShowAddress(e.currentTarget.checked)}
          />
        </Stack>

        {showVersion && (
          <Group grow align="flex-start">
            <TextInput
              label={both ? t("Version (Java, optional)") : t("Version (optional)")}
              description={t("Replaces the detected version. Leave empty to use the detected one.")}
              placeholder={(test?.parts?.[0] ?? test)?.version || t("automatic")}
              value={version}
              onChange={(e) => setVersion(e.currentTarget.value)}
              maxLength={60}
            />
            {both && (
              <TextInput
                label={t("Version (Bedrock, optional)")}
                description={t("Replaces the detected version. Leave empty to use the detected one.")}
                placeholder={test?.parts?.[1]?.version || t("automatic")}
                value={version2}
                onChange={(e) => setVersion2(e.currentTarget.value)}
                maxLength={60}
              />
            )}
          </Group>
        )}

        <Select
          label={t("Update automatically")}
          value={refreshSec}
          onChange={(v) => setRefreshSec(v ?? "0")}
          allowDeselect={false}
          data={[
            ...MC_REFRESH_CHOICES_SEC.map((s) => ({
              value: String(s),
              label:
                s < 60
                  ? t("every {{sec}} seconds", { sec: s })
                  : s === 60
                    ? t("every minute")
                    : t("every {{min}} minutes", { min: s / 60 }),
            })),
            { value: "0", label: t("only with the button") },
          ]}
          comboboxProps={{ withinPortal: true }}
        />

        {!isMc && (
          <Alert variant="light" color="gray">
            {gameHint(t, game)}
          </Alert>
        )}
        {isMc && edition === "bedrock" && (
          <Alert variant="light" color="gray">
            {t("Bedrock servers do not share player names, only the number of players.")}
          </Alert>
        )}

        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button onClick={save} disabled={!!addressError || !!address2Error}>
            {t("Save")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
