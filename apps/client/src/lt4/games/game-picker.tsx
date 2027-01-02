// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spiel aussuchen, einstellen und in den Chat einladen (oder allein losspielen).
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Button, Checkbox, CloseButton, Group, Modal, NumberInput, ScrollArea, SegmentedControl, Select, Stack, Text, TextInput } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { IconArrowLeft, IconPlus } from "@tabler/icons-react";
import { useMutation } from "@tanstack/react-query";
import { useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { userAtom } from "@/features/user/atoms/current-user-atom.ts";
import { useFriendsOverview } from "../friends/friends-service";
import { PageLinkPicker } from "../friends/page-link-picker";
import { PresenceAvatar } from "../friends/presence-avatar";
import { GameInfo, GameOptions, isIdle, OptionDef, startOptions } from "./catalog";
import { GameTarget, openGameAtom, startGame, useCreateGame } from "./games-service";
import { GameBrowser } from "./game-browser";
import { NO_FILTER } from "./library";
import { SeatDot } from "./parts";
import { guestPlace, oneDevice } from "./place";
import { SavedGames } from "./tycoon-saves";
import classes from "./games.module.css";

const SavedChessSet = lazy(() => import("./boards/chess-set-picker").then((m) => ({ default: m.SavedChessSet })));

export function GamePicker({ opened, onClose, conversationId, round, disabledGames, onCreated, first, preset }: {
  opened: boolean;
  onClose: () => void;
  /** fehlt im Freunde-Menü: Dann wählt man aus, wer mitspielt, und es geht ohne Chat los. */
  conversationId?: string;
  /** die Unterhaltung ist eine Spielrunde ohne Chat */
  round?: boolean;
  disabledGames: string[];
  onCreated: () => void;
  /** gleich mit den Einstellungen dieses Spiels beginnen; „Zurück“ schließt dann */
  first?: GameInfo;
  /** Einstellungen dazu, z. B. aus dem Spiel-Block */
  preset?: { options: GameOptions; bots: number };
}) {
  const { t } = useTranslation();
  const small = useMediaQuery("(max-width: 48em)");
  const [filter, setFilter] = useState(NO_FILTER);
  const [game, setGame] = useState<GameInfo | null>(first ?? null);
  useEffect(() => {
    if (opened) {
      setFilter(NO_FILTER);
      setGame(first ?? null);
    }
  }, [opened, first]);
  // Zurück aus den Einstellungen: wieder zu dem Spiel, das man angeklickt hatte
  const list = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (game) last.current = game.id;
    else if (last.current) {
      const tiles = list.current?.querySelectorAll<HTMLElement>(`[data-game="${last.current}"]`);
      last.current = null;
      const tile = tiles?.[tiles.length - 1];
      tile?.focus({ preventScroll: true });
      tile?.scrollIntoView({ block: "center" });
    }
  }, [game]);
  return (
    <Modal
      opened={opened} onClose={onClose} title={game ? `${game.icon} ${t(game.name)}` : t("Play a game")} zIndex={400}
      size={game ? "md" : 980} fullScreen={small && !game}
    >
      {game ? (
        <Setup key={game.id} game={game} preset={game === first ? preset : undefined} conversationId={conversationId} round={round} onBack={first ? onClose : () => setGame(null)} onDone={() => { onCreated(); onClose(); }} />
      ) : (
        <div ref={list}>
          <GameBrowser disabledGames={disabledGames} filter={filter} onFilter={setFilter} onPick={setGame} />
        </div>
      )}
    </Modal>
  );
}

export function OptionFields({ game, options, onChange: setOptions }: { game: GameInfo; options: GameOptions; onChange: (change: (old: GameOptions) => GameOptions) => void }) {
  const { t } = useTranslation();
  return (
    <>
      {(game.options ?? []).filter((o) => !o.when || o.when(options)).map((o) =>
        o.pages ? (
          <PageOption key={o.key} option={o} value={String(options[o.key])} onChange={(v) => setOptions((x) => ({ ...x, [o.key]: v }))} />
        ) : o.values ? (
          <Select
            key={o.key} label={t(o.label)} allowDeselect={false} comboboxProps={{ zIndex: 500 }}
            data={o.values.map((v, i) => ({ value: String(i), label: t(v.label) })).filter((_, i) => o.values![i].value !== "pages" || !guestPlace())}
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
    </>
  );
}

function Setup({ game, preset, conversationId, round, onBack, onDone }: { game: GameInfo; preset?: { options: GameOptions; bots: number }; conversationId?: string; round?: boolean; onBack: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const open = useSetAtom(openGameAtom);
  const create = useCreateGame();
  const [options, setOptions] = useState(() => startOptions(game, preset?.options));
  const [bots, setBots] = useState(preset?.bots ?? 0);
  const [turnMinutes, setTurnMinutes] = useState("1440");
  const [min, max] = game.players;
  /** Namen aller Personen an diesem Gerät, null = jede Person spielt an ihrem eigenen */
  const [names, setNames] = useState<string[] | null>(null);
  const small = useMediaQuery("(max-width: 48em)");
  const maxBots = max - (names?.length ?? 1);
  const [invite, setInvite] = useState<string[]>([]);
  // Mehr Computer eingestellt, als noch Plätze frei sind: Die zuletzt Gewählten fallen heraus
  const invited = invite.slice(0, Math.max(0, max - 1 - bots));
  const target: GameTarget = conversationId ? { conversationId } : { invite: invited };
  const run = useMutation({
    mutationFn: async (alone: boolean) => {
      const set = Object.fromEntries(Object.entries(options).filter(([, v]) => v !== ""));
      const res = await create.mutateAsync({
        ...(conversationId || !alone ? target : { invite: [] }), game: game.id, options: set, turnMinutes: Number(turnMinutes),
        ...(names ? { local: names, bots: Math.min(bots, maxBots) } : { bots: alone ? Math.max(bots, min - 1) : bots }),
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
      {game.saves && <SavedGames game={game.id} target={target} onLoaded={(id) => { open(id); onDone(); }} />}
      <OptionFields game={game} options={options} onChange={setOptions} />
      {game.local && (
        <SegmentedControl
          orientation={small ? "vertical" : "horizontal"}
          fullWidth value={names ? "here" : "apart"} onChange={(v) => setNames(v === "here" ? Array(Math.max(2, min)).fill("") : null)}
          data={[
            { value: "apart", label: oneDevice() ? t("Against the computer") : t("Everyone on their own device") },
            { value: "here", label: t("Together on this device") },
          ]}
        />
      )}
      {names && <PeopleHere game={game} names={names} onChange={setNames} />}
      {!names && !oneDevice() && !conversationId && max > 1 && <InviteFriends value={invited} onChange={setInvite} max={max - 1 - bots} />}
      {game.id === "chess" && <Suspense fallback={null}><SavedChessSet /></Suspense>}
      {game.bots && maxBots > 0 && (
        <NumberInput
          label={t("Computer players")} description={conversationId && !round && !names ? t("Free places can be taken by people from this chat.") : undefined}
          min={0} max={maxBots} clampBehavior="strict" allowDecimal={false} value={Math.min(bots, maxBots)} onChange={(v) => setBots(Number(v) || 0)}
        />
      )}
      {!names && !oneDevice() && max > 1 && !isIdle(game.id) && (
        <Select
          label={t("Thinking time per move")} description={t("After that, others may let the computer play for an absent person.")}
          allowDeselect={false} comboboxProps={{ zIndex: 500 }} value={turnMinutes} onChange={(v) => v && setTurnMinutes(v)}
          data={[{ value: "5", label: t("5 minutes") }, { value: "60", label: t("1 hour") }, { value: "1440", label: t("1 day") }]}
        />
      )}
      <Group justify="space-between" mt="xs">
        <Button variant="subtle" color="gray" leftSection={<IconArrowLeft size={16} />} onClick={onBack}>{t("Back")}</Button>
        <Group gap="xs">
          {names && <Button loading={run.isPending} onClick={() => run.mutate(true)}>{t("Start game")}</Button>}
          {!names && (min === 1 || game.bots) && (
            <Button variant={oneDevice() ? "filled" : "default"} loading={run.isPending} onClick={() => run.mutate(true)}>
              {min === 1 && !bots ? t("Play alone now") : t("Play against the computer now")}
            </Button>
          )}
          {!names && !oneDevice() && (conversationId || max > 1) && (
            <Button loading={run.isPending} disabled={!conversationId && !invited.length} onClick={() => run.mutate(false)}>
              {conversationId && !round ? t("Invite to the chat") : t("Invite")}
            </Button>
          )}
        </Group>
      </Group>
    </Stack>
  );
}

/** Wer spielt an diesem Gerät mit? Namen sind freiwillig. */
function PeopleHere({ game, names, onChange }: { game: GameInfo; names: string[]; onChange: (v: string[]) => void }) {
  const { t } = useTranslation();
  const me = useAtomValue(userAtom);
  const [min, max] = game.players;
  return (
    <Stack gap={6}>
      <Text size="sm" fw={500}>{t("Who is playing?")}</Text>
      {names.map((name, i) => {
        const label = `${(!oneDevice() && !i && me?.name) || t("Player {{n}}", { n: i + 1 })}${game.sides ? ` (${t(game.sides[i])})` : ""}`;
        return (
          <Group key={i} gap={6} wrap="nowrap">
            <SeatDot seat={i} size={18} />
            <TextInput
              size="xs" style={{ flex: 1 }} aria-label={label} placeholder={label} maxLength={30} value={name}
              onChange={(e) => {
                const v = e.currentTarget.value;
                onChange(names.map((x, k) => (k === i ? v : x)));
              }}
            />
            {names.length > Math.max(2, min) && <CloseButton size="sm" aria-label={t("Remove")} onClick={() => onChange(names.filter((_, k) => k !== i))} />}
          </Group>
        );
      })}
      {names.length < max && (
        <Button variant="light" size="xs" leftSection={<IconPlus size={14} />} onClick={() => onChange([...names, ""])}>{t("Add person")}</Button>
      )}
      <Text size="xs" c="dimmed">
        {game.local === "hidden" ? t("Pass the device on after each turn. Your cards or ships are covered until the next person is ready.") : t("You take turns on this device.")}
      </Text>
    </Stack>
  );
}

/** Freunde aussuchen, die ohne Chat mitspielen sollen (wer online ist, steht oben) */
function InviteFriends({ value, onChange, max }: { value: string[]; onChange: (v: string[]) => void; max: number }) {
  const { t } = useTranslation();
  const friends = useFriendsOverview(true).data?.friends;
  const [filter, setFilter] = useState("");
  const list = (friends ?? []).filter((f) => (f.name ?? "").toLowerCase().includes(filter.trim().toLowerCase()));
  return (
    <Stack gap={6}>
      <Group justify="space-between">
        <Text size="sm" fw={500}>{t("Invite friends")}</Text>
        {!!friends?.length && <Text size="xs" c="dimmed">{t("{{n}} of max. {{max}}", { n: value.length, max })}</Text>}
      </Group>
      {friends && !friends.length && <Text size="xs" c="dimmed">{t("No friends yet. You can still play alone or against the computer if the game allows it.")}</Text>}
      {(friends?.length ?? 0) > 6 && <TextInput size="xs" placeholder={t("Filter friends…")} value={filter} onChange={(e) => setFilter(e.currentTarget.value)} />}
      <ScrollArea.Autosize mah={190}>
        <Stack gap={6} py={4}>
          {list.map((f) => {
            const on = value.includes(f.userId);
            return (
              <Checkbox
                key={f.userId} checked={on} disabled={!on && value.length >= max} styles={{ body: { alignItems: "center" } }}
                onChange={() => onChange(on ? value.filter((x) => x !== f.userId) : [...value, f.userId])}
                label={
                  <Group gap={8} wrap="nowrap">
                    <PresenceAvatar name={f.name} avatarUrl={f.avatarUrl} online={f.online} size={24} />
                    <Text size="sm">{f.name}</Text>
                  </Group>
                }
              />
            );
          })}
        </Stack>
      </ScrollArea.Autosize>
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
      {!oneDevice() && <Text size="xs" c="dimmed">{t("The others see the questions in the game, even if they cannot open the page.")}</Text>}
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
