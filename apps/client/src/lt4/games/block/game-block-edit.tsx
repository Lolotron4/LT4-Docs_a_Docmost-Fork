// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spiel für den Block aussuchen und einstellen. Gespeichert wird erst mit „Speichern“. Dasselbe Fenster benutzen Lesende,
// wenn sie das Spiel selbst aussuchen dürfen: Dann bleibt das Dokument, wie es ist.
import { useState } from "react";
import { Button, Checkbox, Group, Modal, NumberInput, SegmentedControl, Stack, Text, Textarea } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { IconArrowLeft } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { GAME_BLOCK_NOTE_MAX, type GameBlockAttributes, normalizeGameBots, normalizeGameOptions } from "@docmost/editor-ext";
import { type GameInfo, gameInfo, GAMES, startOptions } from "../catalog";
import { GameBrowser } from "../game-browser";
import { OptionFields } from "../game-picker";
import { NO_FILTER } from "../library";
import { useAllowedGames } from "../use-allowed-games";
import { botsFor, canTogether, needsPeople } from "./block-rules";

const ONLY_ALONE = GAMES.filter((g) => !canTogether(g)).map((g) => g.id);

export default function GameBlockEdit({ attrs, pick, reader = false, onClose, onSave }: {
  attrs: GameBlockAttributes;
  /** mit der Spieleliste beginnen statt mit den Einstellungen */
  pick: boolean;
  /** Lesende suchen sich ihr Spiel aus */
  reader?: boolean;
  onClose: () => void;
  onSave: (attrs: GameBlockAttributes) => void;
}) {
  const { t } = useTranslation();
  const small = useMediaQuery("(max-width: 48em)");
  const [filter, setFilter] = useState(NO_FILTER);
  const [game, setGame] = useState<GameInfo | null>((!pick && gameInfo(attrs.game)) || null);
  // Nur Schreibende: kein festes Spiel, Lesende suchen sich eines aus
  const [free, setFree] = useState(!pick && !attrs.game && attrs.choose);
  const allowed = useAllowedGames(true).data;
  const together = reader && attrs.mode === "together";
  const disabled = (together ? [...(allowed?.turnedOff ?? []), ...ONLY_ALONE] : allowed?.disabledGames) ?? [];
  const settings = !!game || free;
  return (
    <Modal
      opened onClose={onClose} zIndex={400} size={settings ? "md" : 980} fullScreen={small && !settings}
      title={game ? `${game.icon} ${t(game.name)}` : free ? t("Readers choose the game") : reader ? t("Choose game") : t("Choose a game for this page")}
    >
      {settings ? (
        <Settings key={game?.id ?? ""} game={game} attrs={attrs} reader={reader} onBack={() => { setGame(null); setFree(false); }} onSave={onSave} />
      ) : (
        <Stack gap="sm">
          {!reader && <Button variant="light" style={{ alignSelf: "flex-start" }} onClick={() => setFree(true)}>{t("No fixed game, readers choose")}</Button>}
          <GameBrowser disabledGames={disabled} filter={filter} onFilter={setFilter} onPick={setGame} />
        </Stack>
      )}
    </Modal>
  );
}

function Settings({ game, attrs, reader, onBack, onSave }: { game: GameInfo | null; attrs: GameBlockAttributes; reader: boolean; onBack: () => void; onSave: (attrs: GameBlockAttributes) => void }) {
  const { t } = useTranslation();
  // Beim Wechsel zu einem anderen Spiel bleiben Hinweis und Spielweise stehen
  const same = attrs.game === game?.id;
  const [options, setOptions] = useState(() => (game ? startOptions(game, same ? normalizeGameOptions(attrs.options) : {}) : {}));
  const together = canTogether(game);
  const [mode, setMode] = useState(attrs.mode);
  const shared = together && mode === "together";
  const [bots, setBots] = useState(() => (same ? normalizeGameBots(attrs.bots) : 0));
  const [choose, setChoose] = useState(attrs.choose || !game);
  const [note, setNote] = useState(attrs.note);
  // Zusammen warten freie Plätze auf Menschen, allein braucht es mindestens genug Computer zum Spielen
  const count = !game ? 0 : shared ? (game.bots ? Math.min(bots, game.players[1] - 1) : 0) : botsFor(game, bots);
  const save = () =>
    onSave({
      blockId: attrs.blockId, mode: shared ? "together" : "local", choose: reader ? attrs.choose : choose,
      game: game?.id ?? "", label: game ? `${game.icon} ${t(game.name)}` : "", options, bots: count, note: note.trim(),
    });
  return (
    <Stack gap="sm">
      {game && <Text size="sm" c="dimmed">{t(game.about)}</Text>}
      {!reader && (
        <>
          <SegmentedControl
            fullWidth value={shared ? "together" : "local"} onChange={(v) => setMode(v as GameBlockAttributes["mode"])} aria-label={t("How is it played?")}
            data={[{ value: "together", label: t("Together"), disabled: !together }, { value: "local", label: t("Local") }]}
          />
          <Text size="xs" c="dimmed">
            {!together
              ? t("This game is for one person: everyone plays their own game.")
              : shared
              ? t("Everyone who reads the page plays the same game, including guests of a shared page. Good for group games.")
              : game && needsPeople(game)
              ? t("This game needs several people. Readers invite friends from the block.")
              : t("Each person and each guest plays their own game.")}
          </Text>
          <Checkbox
            checked={choose} disabled={!game} onChange={(e) => setChoose(e.currentTarget.checked)} label={t("Readers & guests may choose a game")}
            description={game ? t("This game is then only the suggestion.") : undefined}
          />
        </>
      )}
      {game && <OptionFields game={game} options={options} onChange={setOptions} />}
      {game?.bots && (
        <NumberInput
          label={t("Computer players")} description={shared ? t("Free places can be taken by people who read the page.") : undefined}
          min={shared ? 0 : game.players[0] - 1} max={game.players[1] - 1} clampBehavior="strict" allowDecimal={false} value={count}
          onChange={(v) => setBots(Number(v) || 0)}
        />
      )}
      {!reader && (
        <Textarea
          label={t("Note or task (optional)")} placeholder={t("e.g. Who gets past level 5?")} autosize minRows={2} maxRows={6} maxLength={GAME_BLOCK_NOTE_MAX}
          value={note} onChange={(e) => setNote(e.currentTarget.value)}
        />
      )}
      <Group justify="space-between" mt="xs">
        <Button variant="subtle" color="gray" leftSection={<IconArrowLeft size={16} />} onClick={onBack}>{game ? t("Other game") : t("Choose game")}</Button>
        <Button onClick={save}>{reader ? t("Choose this game") : t("Save")}</Button>
      </Group>
    </Stack>
  );
}
