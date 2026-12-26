// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spiel aussuchen, einstellen und in den Chat einladen (oder allein losspielen).
import { lazy, Suspense, useEffect, useState } from "react";
import { Button, CloseButton, Group, Modal, NumberInput, Select, SimpleGrid, Stack, Text, TextInput, UnstyledButton } from "@mantine/core";
import { IconArrowLeft, IconPlus, IconSearch } from "@tabler/icons-react";
import { useMutation } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { PageLinkPicker } from "../friends/page-link-picker";
import { GameInfo, GAMES, OptionDef } from "./catalog";
import { openGameAtom, startGame, useCreateGame } from "./games-service";
import { SavedGames } from "./tycoon-saves";
import classes from "./games.module.css";

const SavedChessSet = lazy(() => import("./boards/chess-set-picker").then((m) => ({ default: m.SavedChessSet })));

export function GamePicker({ opened, onClose, conversationId, disabledGames, onCreated }: {
  opened: boolean;
  onClose: () => void;
  conversationId: string;
  disabledGames: string[];
  onCreated: () => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [game, setGame] = useState<GameInfo | null>(null);
  useEffect(() => {
    if (opened) {
      setQuery("");
      setGame(null);
    }
  }, [opened]);
  const q = query.trim().toLowerCase();
  const list = GAMES.filter(
    (g) => !disabledGames.includes(g.id) && (!q || `${t(g.name)} ${g.name} ${g.search}`.toLowerCase().includes(q)),
  );
  return (
    <Modal opened={opened} onClose={onClose} title={game ? `${game.icon} ${t(game.name)}` : t("Play a game")} zIndex={400} size={game ? "md" : "xl"}>
      {game ? (
        <Setup key={game.id} game={game} conversationId={conversationId} onBack={() => setGame(null)} onDone={() => { onCreated(); onClose(); }} />
      ) : (
        <Stack gap="sm">
          <TextInput leftSection={<IconSearch size={16} />} placeholder={t("Search games…")} value={query} onChange={(e) => setQuery(e.currentTarget.value)} data-autofocus />
          <SimpleGrid cols={{ base: 1, xs: 2, sm: 3 }} spacing="xs">
            {list.map((g) => (
              <UnstyledButton key={g.id} className={classes.tile} onClick={() => setGame(g)}>
                <Group gap="sm" wrap="nowrap" align="flex-start">
                  <Text size="26px" lh={1} aria-hidden>{g.icon}</Text>
                  <div>
                    <Text size="sm" fw={600}>{t(g.name)}</Text>
                    <Text size="xs" c="dimmed">{t(g.about)}</Text>
                    <Text size="xs" c="dimmed">
                      👤 {g.players[0] === g.players[1] ? g.players[0] : `${g.players[0]}–${g.players[1]}`}
                      {g.bots ? " · 🤖" : ""}
                    </Text>
                  </div>
                </Group>
              </UnstyledButton>
            ))}
          </SimpleGrid>
          {!list.length && <Text size="sm" c="dimmed" ta="center">{t("No games found")}</Text>}
          <Text size="xs" c="dimmed">🤖 {t("= can also be played against the computer")}</Text>
        </Stack>
      )}
    </Modal>
  );
}

function Setup({ game, conversationId, onBack, onDone }: { game: GameInfo; conversationId: string; onBack: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const open = useSetAtom(openGameAtom);
  const create = useCreateGame();
  const [options, setOptions] = useState<Record<string, string | number | boolean>>(() =>
    Object.fromEntries((game.options ?? []).map((o) => [o.key, o.values ? o.values[0].value : ""])),
  );
  const [bots, setBots] = useState(0);
  const [turnMinutes, setTurnMinutes] = useState("1440");
  const [min, max] = game.players;
  const run = useMutation({
    mutationFn: async (alone: boolean) => {
      const set = Object.fromEntries(Object.entries(options).filter(([, v]) => v !== ""));
      const res = await create.mutateAsync({
        conversationId, game: game.id, options: set, bots: alone ? Math.max(bots, min - 1) : bots, turnMinutes: Number(turnMinutes),
      });
      if (alone && res.status === "open") await startGame(res.id);
      return res.id;
    },
    onSuccess: (id) => {
      open(id);
      onDone();
    },
  });
  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">{t(game.about)}</Text>
      {game.saves && <SavedGames game={game.id} conversationId={conversationId} onLoaded={(id) => { open(id); onDone(); }} />}
      {(game.options ?? []).filter((o) => !o.when || o.when(options)).map((o) =>
        o.pages ? (
          <PageOption key={o.key} option={o} value={String(options[o.key])} onChange={(v) => setOptions((x) => ({ ...x, [o.key]: v }))} />
        ) : o.values ? (
          <Select
            key={o.key} label={t(o.label)} allowDeselect={false} comboboxProps={{ zIndex: 500 }}
            data={o.values.map((v, i) => ({ value: String(i), label: t(v.label) }))}
            value={String(o.values.findIndex((v) => v.value === options[o.key]))}
            onChange={(i) => setOptions((x) => ({ ...x, [o.key]: o.values![Number(i)].value }))}
          />
        ) : (
          <TextInput
            key={o.key} label={t(o.label)} placeholder={t(o.text!.placeholder)} maxLength={o.text!.max} value={String(options[o.key])}
            onChange={(e) => {
              const v = e.currentTarget.value;
              setOptions((x) => ({ ...x, [o.key]: v }));
            }}
          />
        ),
      )}
      {game.id === "chess" && <Suspense fallback={null}><SavedChessSet /></Suspense>}
      {game.bots && (
        <NumberInput
          label={t("Computer players")} description={t("Free places can be taken by people from this chat.")}
          min={0} max={max - 1} clampBehavior="strict" allowDecimal={false} value={bots} onChange={(v) => setBots(Number(v) || 0)}
        />
      )}
      {max > 1 && game.id !== "clicker" && (
        <Select
          label={t("Thinking time per move")} description={t("After that, others may let the computer play for an absent person.")}
          allowDeselect={false} comboboxProps={{ zIndex: 500 }} value={turnMinutes} onChange={(v) => v && setTurnMinutes(v)}
          data={[{ value: "5", label: t("5 minutes") }, { value: "60", label: t("1 hour") }, { value: "1440", label: t("1 day") }]}
        />
      )}
      <Group justify="space-between" mt="xs">
        <Button variant="subtle" color="gray" leftSection={<IconArrowLeft size={16} />} onClick={onBack}>{t("Back")}</Button>
        <Group gap="xs">
          {(min === 1 || game.bots) && (
            <Button variant="default" loading={run.isPending} onClick={() => run.mutate(true)}>
              {min === 1 && !bots ? t("Play alone now") : t("Play against the computer now")}
            </Button>
          )}
          <Button loading={run.isPending} onClick={() => run.mutate(false)}>{t("Invite to the chat")}</Button>
        </Group>
      </Group>
    </Stack>
  );
}

/** Seiten aussuchen, z. B. mit Fragen fürs Quizduell */
function PageOption({ option, value, onChange }: { option: OptionDef; value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const ids = value ? value.split(",") : [];
  return (
    <Stack gap={6}>
      <Text size="sm" fw={500}>{t(option.label)}</Text>
      {ids.map((id) => (
        <Group key={id} justify="space-between" wrap="nowrap" className={classes.pageChoice}>
          <Text size="sm" truncate>{titles[id] ?? id}</Text>
          <CloseButton size="sm" aria-label={t("Remove")} onClick={() => onChange(ids.filter((x) => x !== id).join(","))} />
        </Group>
      ))}
      {ids.length < option.pages! && (
        <Button variant="light" size="xs" leftSection={<IconPlus size={14} />} onClick={() => setOpened(true)}>{t("Choose page")}</Button>
      )}
      <Text size="xs" c="dimmed">{t("The others see the questions in the game, even if they cannot open the page.")}</Text>
      <PageLinkPicker
        opened={opened} onClose={() => setOpened(false)}
        onPick={(_, page) => {
          setTitles((x) => ({ ...x, [page.slugId]: page.title }));
          onChange([...new Set([...ids, page.slugId])].join(","));
          setOpened(false);
        }}
      />
    </Stack>
  );
}
