// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spiel für den Block aussuchen und einstellen. Gespeichert wird erst mit „Speichern“.
import { useState } from "react";
import { Button, Group, Modal, NumberInput, Stack, Text, Textarea } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { IconArrowLeft } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { GAME_BLOCK_NOTE_MAX, type GameBlockAttributes, normalizeGameBots, normalizeGameOptions } from "@docmost/editor-ext";
import { useFriendsOverview } from "../../friends/friends-service";
import { type GameInfo, gameInfo, startOptions } from "../catalog";
import { GameBrowser } from "../game-browser";
import { OptionFields } from "../game-picker";
import { NO_FILTER } from "../library";
import { botsFor, needsPeople } from "./block-rules";

export default function GameBlockEdit({ attrs, pick, onClose, onSave }: {
  attrs: GameBlockAttributes;
  /** mit der Spieleliste beginnen statt mit den Einstellungen */
  pick: boolean;
  onClose: () => void;
  onSave: (attrs: GameBlockAttributes) => void;
}) {
  const { t } = useTranslation();
  const small = useMediaQuery("(max-width: 48em)");
  const [filter, setFilter] = useState(NO_FILTER);
  const [game, setGame] = useState<GameInfo | null>((!pick && gameInfo(attrs.game)) || null);
  const disabled = useFriendsOverview(true).data?.chat.disabledGames ?? [];
  return (
    <Modal opened onClose={onClose} title={game ? `${game.icon} ${t(game.name)}` : t("Choose a game for this page")} zIndex={400} size={game ? "md" : 980} fullScreen={small && !game}>
      {game ? (
        <Settings key={game.id} game={game} attrs={attrs} onBack={() => setGame(null)} onSave={onSave} />
      ) : (
        <GameBrowser disabledGames={disabled} filter={filter} onFilter={setFilter} onPick={setGame} />
      )}
    </Modal>
  );
}

function Settings({ game, attrs, onBack, onSave }: { game: GameInfo; attrs: GameBlockAttributes; onBack: () => void; onSave: (attrs: GameBlockAttributes) => void }) {
  const { t } = useTranslation();
  // Beim Wechsel zu einem anderen Spiel bleibt nur der Hinweis stehen
  const same = attrs.game === game.id;
  const [options, setOptions] = useState(() => startOptions(game, same ? normalizeGameOptions(attrs.options) : {}));
  const [bots, setBots] = useState(() => botsFor(game, same ? normalizeGameBots(attrs.bots) : 0));
  const [note, setNote] = useState(attrs.note);
  const [min, max] = game.players;
  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">{t(game.about)}</Text>
      <OptionFields game={game} options={options} onChange={setOptions} />
      {game.bots && (
        <NumberInput
          label={t("Computer players")} min={min - 1} max={max - 1} clampBehavior="strict" allowDecimal={false} value={bots}
          onChange={(v) => setBots(botsFor(game, Number(v) || 0))}
        />
      )}
      <Textarea
        label={t("Note or task (optional)")} placeholder={t("e.g. Who gets past level 5?")} autosize minRows={2} maxRows={6} maxLength={GAME_BLOCK_NOTE_MAX}
        value={note} onChange={(e) => setNote(e.currentTarget.value)}
      />
      <Text size="xs" c="dimmed">
        {needsPeople(game) ? t("This game needs several people. Readers invite friends from the block.") : t("Everyone who reads the page plays their own game with these settings.")}
      </Text>
      <Group justify="space-between" mt="xs">
        <Button variant="subtle" color="gray" leftSection={<IconArrowLeft size={16} />} onClick={onBack}>{t("Other game")}</Button>
        <Button onClick={() => onSave({ game: game.id, label: `${game.icon} ${t(game.name)}`, options, bots, note: note.trim() })}>{t("Save")}</Button>
      </Group>
    </Stack>
  );
}
