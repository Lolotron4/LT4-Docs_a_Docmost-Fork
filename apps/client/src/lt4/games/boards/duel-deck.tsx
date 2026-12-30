// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Karten-Wesen": vor dem Duell. Leitwesen und Deck aussuchen, eigene Decks bauen oder eins Karte für Karte auswählen.
import { CSSProperties, useState } from "react";
import { ActionIcon, Badge, Button, Group, Progress, SegmentedControl, Stack, Text, TextInput } from "@mantine/core";
import { IconArrowLeft, IconMinus, IconPencil, IconPlus } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { duelCard, duelCopies, duelDeckOk, DUEL_DECK, DUEL_LEADERS, duelPool, DuelSchool, DUEL_SCHOOLS } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { DeleteSave, GameConcept, useGameSaves, useSaveConcept } from "../tycoon-saves";
import { DuelArt, SCHOOL_COLOR } from "./duel-art";
import { CardFace, useCardHelp, useCardLabel } from "./duel-card";
import classes from "./duel.module.css";

interface Deck {
  lead: DuelSchool;
  deck: string[];
}
const count = (deck: string[], id: string) => deck.filter((x) => x === id).length;
const sorted = (deck: string[]) => [...new Set(deck)].sort((a, b) => duelCard(a)!.cost - duelCard(b)!.cost || (a < b ? -1 : 1));

/** Wie viele Karten kosten wie viel? */
function Curve({ deck }: { deck: string[] }) {
  const { t } = useTranslation();
  const bars = Array.from({ length: 8 }, (_, i) => deck.filter((id) => Math.min(7, duelCard(id)!.cost) === i).length).slice(1);
  const top = Math.max(4, ...bars);
  return (
    <div className={classes.curve} role="img" aria-label={t("Cards by cost: {{list}}", { list: bars.map((n, i) => `${i + 1}${i === 6 ? "+" : ""}: ${n}`).join(", ") })}>
      {bars.map((n, i) => (
        <span key={i}>
          <i>{n || ""}</i>
          <b style={{ height: `${(n / top) * 38}px` }} />
          {i + 1}{i === 6 ? "+" : ""}
        </span>
      ))}
    </div>
  );
}

function DeckList({ deck, onRemove }: { deck: string[]; onRemove?: (id: string) => void }) {
  const { t } = useTranslation();
  const label = useCardLabel();
  return (
    <div className={classes.deckList}>
      {sorted(deck).map((id) => {
        const c = duelCard(id)!;
        const row = (
          <>
            <b style={{ background: SCHOOL_COLOR[c.school] }}>{c.cost}</b>
            <span>{t(c.name)}</span>
            {count(deck, id) > 1 && <em>×{count(deck, id)}</em>}
          </>
        );
        return onRemove
          ? <button key={id} type="button" title={label(id)} aria-label={t("Remove {{name}} from the deck", { name: t(c.name) })} onClick={() => onRemove(id)}>{row}<IconMinus size={14} /></button>
          : <div key={id} title={label(id)}>{row}</div>;
      })}
    </div>
  );
}

export function LeaderTile({ lead, active, onClick, disabled }: { lead: DuelSchool; active?: boolean; onClick?: () => void; disabled?: boolean }) {
  const { t } = useTranslation();
  const x = DUEL_LEADERS[lead];
  return (
    <button type="button" className={classes.leaderTile} data-active={active || undefined} data-lead={lead} disabled={disabled} aria-pressed={active} onClick={onClick} style={{ "--school": SCHOOL_COLOR[lead] } as CSSProperties}>
      <DuelArt id={lead} />
      <span>
        <b>{t(x.name)}</b>
        <span>{t(x.about)}</span>
        <em>{t(x.power.name)} ({x.power.cost}⚡): {t(x.power.text)}</em>
      </span>
    </button>
  );
}

/** Deck bauen: links alle erlaubten Karten, rechts das Deck */
function Builder({ start, name: startName, onDone, onSaved, onPlay, busy }: { start: Deck; name: string; onDone: () => void; onSaved: (name: string) => void; onPlay: (d: Deck) => void; busy: boolean }) {
  const { t } = useTranslation();
  const [deck, setDeck] = useState(start.deck);
  const [name, setName] = useState(startName);
  const [cost, setCost] = useState("all");
  const [from, setFrom] = useState("all");
  const save = useSaveConcept();
  const label = useCardLabel();
  const help = useCardHelp();
  const { lead } = start;
  const pool = duelPool(lead).filter((c) => (cost === "all" || (cost === "6" ? c.cost >= 6 : c.cost === Number(cost))) && (from === "all" || (from === "own") === (c.school !== "all")));
  const ok = duelDeckOk(lead, deck);
  return (
    <Stack gap="sm" data-builder>
      <Group justify="space-between" gap="xs">
        <Button size="xs" variant="subtle" leftSection={<IconArrowLeft size={16} />} onClick={onDone}>{t("Back")}</Button>
        <Text fw={600}>{t(DUEL_LEADERS[lead].name)}</Text>
        <Badge size="lg" color={ok ? "green" : "gray"} variant="light">{t("{{n}} of {{max}} cards", { n: deck.length, max: DUEL_DECK })}</Badge>
      </Group>
      <Group gap="xs">
        <SegmentedControl size="xs" value={from} onChange={(x) => setFrom(String(x))} data={[{ value: "all", label: t("All") }, { value: "own", label: t("Only of this leader") }, { value: "common", label: t("For all leaders") }]} />
        <SegmentedControl size="xs" value={cost} onChange={(x) => setCost(String(x))} aria-label={t("Cost")} data={[{ value: "all", label: t("Any cost") }, ...["1", "2", "3", "4", "5"].map((x) => ({ value: x, label: x })), { value: "6", label: "6+" }]} />
      </Group>
      <div className={classes.builder}>
        <div className={classes.pool}>
          {pool.map((c) => {
            const n = count(deck, c.id);
            const full = n >= duelCopies(c) || deck.length >= DUEL_DECK;
            return (
              <button key={c.id} type="button" className={classes.pick} data-pool={c.id} data-taken={n > 0 || undefined} disabled={full} title={help(c).join("\n")} aria-label={`${label(c.id).replace(/\.$/, "")}. ${t("In the deck: {{n}}", { n })}`} onClick={() => setDeck([...deck, c.id])}>
                <CardFace id={c.id} full />
                <Badge className={classes.copies} size="sm" color={n ? "orange" : "gray"}>{n}/{duelCopies(c)}</Badge>
              </button>
            );
          })}
        </div>
        <Stack gap="xs" className={classes.deckSide}>
          <Curve deck={deck} />
          <DeckList deck={deck} onRemove={(id) => setDeck(deck.filter((_, i) => i !== deck.indexOf(id)))} />
          {!deck.length && <Text size="sm" c="dimmed">{t("Tap cards to add them. Up to 2 of each, golden cards only once.")}</Text>}
          <TextInput size="xs" label={t("Name of the deck")} maxLength={60} value={name} onChange={(e) => setName(e.currentTarget.value)} />
          <Group gap="xs">
            <Button size="xs" variant="default" disabled={!ok || !name.trim()} loading={save.isPending} onClick={() => save.mutate({ game: "duel", name: name.trim(), data: { lead, deck } }, { onSuccess: () => onSaved(name.trim()) })}>{t("Save")}</Button>
            <Button size="xs" disabled={!ok} loading={busy} onClick={() => onPlay({ lead, deck })}>{t("Play with this deck")}</Button>
          </Group>
          {!ok && <Text size="xs" c="dimmed">{t("A deck needs exactly {{n}} cards.", { n: DUEL_DECK })}</Text>}
        </Stack>
      </div>
    </Stack>
  );
}

export function ChooseScreen({ view, busy, move, seat, myTurn, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const [lead, setLead] = useState<DuelSchool>("ember");
  /** Kennung oder, gleich nach dem Speichern, Name des eigenen Decks */
  const [picked, setPicked] = useState<string | null>(null);
  const [build, setBuild] = useState<{ name: string; start: Deck } | null>(null);
  const saves = useGameSaves("duel");
  const own = ((saves.data?.concepts ?? []) as GameConcept<Deck>[]).filter((c) => c.data?.lead === lead && duelDeckOk(lead, c.data.deck));
  const label = useCardLabel();
  const help = useCardHelp();
  const mine = view.mine as { lead: DuelSchool | null; deck: string[]; offer: string[]; ready: boolean } | null;

  if (seat === null || !myTurn || !mine || mine.ready) {
    return (
      <Stack align="center" gap="sm" py="xl">
        <Text ta="center">{t("Both sides choose in secret. The duel starts when both are ready.")}</Text>
        {view.draft && <Text size="sm" c="dimmed">{[0, 1].map((i) => `${nameOf(i)}: ${view.picked[i]}/${DUEL_DECK}`).join(" · ")}</Text>}
        {mine?.lead && <LeaderTile lead={mine.lead} disabled />}
      </Stack>
    );
  }
  if (mine.lead) {
    return (
      <Stack gap="sm" data-draft>
        <Group justify="space-between">
          <Text fw={600}>{t("Card {{n}} of {{max}}: take one of three", { n: mine.deck.length + 1, max: DUEL_DECK })}</Text>
          <Button size="xs" variant="default" loading={busy} onClick={() => move({ t: "fill" })}>{t("Choose the rest for me")}</Button>
        </Group>
        <Progress value={(mine.deck.length / DUEL_DECK) * 100} size="sm" aria-label={t("{{n}} of {{max}} cards", { n: mine.deck.length, max: DUEL_DECK })} />
        <div className={classes.offer}>
          {mine.offer.map((id, i) => (
            <button key={`${mine.deck.length}${id}`} type="button" className={classes.pick} data-offer={i} disabled={busy} title={help(duelCard(id)!).join("\n")} aria-label={label(id)} onClick={() => move({ t: "draft", i })}><CardFace id={id} full /></button>
          ))}
        </div>
        <Stack gap="xs" maw={420} mx="auto" w="100%">
          <Curve deck={mine.deck} />
          <DeckList deck={mine.deck} />
        </Stack>
      </Stack>
    );
  }
  const play = (d: Deck) => move({ t: "choose", lead: d.lead, ...(d.deck === DUEL_LEADERS[d.lead].deck ? {} : { deck: d.deck }) });
  if (build) return <Builder key={`${build.start.lead}${build.name}`} start={build.start} name={build.name} busy={busy} onDone={() => setBuild(null)} onSaved={setPicked} onPlay={play} />;
  const chosen = own.find((c) => c.id === picked) ?? own.find((c) => c.name === picked);
  const deck = chosen?.data.deck ?? DUEL_LEADERS[lead].deck;
  return (
    <Stack gap="md" data-choose>
      <Text ta="center">{view.draft ? t("Choose your leader. Then you put your deck together: 20 times one of three cards.") : t("Choose your leader and a deck.")}</Text>
      <div className={classes.leaders}>
        {DUEL_SCHOOLS.map((x) => <LeaderTile key={x} lead={x} active={x === lead} onClick={() => { setLead(x); setPicked(null); }} />)}
      </div>
      {view.draft ? (
        <Button mx="auto" loading={busy} onClick={() => move({ t: "choose", lead })}>{t("Start with this leader")}</Button>
      ) : (
        <div className={classes.decks}>
          <Stack gap={6}>
            <Text size="sm" fw={600}>{t("Decks")}</Text>
            <Button size="xs" variant={chosen ? "default" : "filled"} justify="flex-start" onClick={() => setPicked(null)}>{t("Ready-made deck")}</Button>
            {own.map((c) => (
              <Group key={c.id} gap={4} wrap="nowrap">
                <Button size="xs" variant={chosen?.id === c.id ? "filled" : "default"} justify="flex-start" style={{ flex: 1, minWidth: 0 }} onClick={() => setPicked(c.id)}>{c.name}</Button>
                <ActionIcon variant="subtle" onClick={() => setBuild({ name: c.name, start: c.data })} aria-label={t("Edit \"{{name}}\"", { name: c.name })}><IconPencil size={16} /></ActionIcon>
                <DeleteSave id={c.id} name={c.name} />
              </Group>
            ))}
            <Button size="xs" variant="light" leftSection={<IconPlus size={16} />} onClick={() => setBuild({ name: "", start: { lead, deck: [] } })}>{t("Build a new deck")}</Button>
            <Button size="xs" variant="subtle" leftSection={<IconPencil size={16} />} onClick={() => setBuild({ name: "", start: { lead, deck: [...deck] } })}>{t("Change this deck")}</Button>
            <Button size="md" loading={busy} onClick={() => play({ lead, deck })} data-autofocus>{t("Into the duel")}</Button>
          </Stack>
          <Stack gap="xs">
            <Curve deck={deck} />
            <DeckList deck={deck} />
          </Stack>
        </div>
      )}
    </Stack>
  );
}
