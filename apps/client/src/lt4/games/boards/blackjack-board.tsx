// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { useEffect, useState } from "react";
import { Badge, Button, Group, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { CardSlot, Chips, FrenchCard, useCardFlight, cardClasses as cards } from "../cards";
import { PauseBar, SeatDot, countText } from "../parts";

interface Hand { cards: number[]; bet: number; doubled: boolean; won: number | null }
const STAKES = [10, 20, 50, 100, 200];

export function BlackjackBoard(p: BoardProps) {
  const { view, game, seat, myTurn, busy, move, nameOf } = p;
  const { t } = useTranslation();
  const flight = useCardFlight();
  const stack = seat === null ? 0 : view.stacks[seat];
  const top = stack - (stack % 10);
  const [bet, setBet] = useState(50);
  const stake = Math.max(view.min, Math.min(top, bet));
  useEffect(() => setBet((b) => Math.max(view.min, Math.min(top, b))), [view.hand]); // eslint-disable-line react-hooks/exhaustive-deps
  const betting = !view.at && !view.pause && game.status === "running";
  const acting = myTurn && view.at?.[0] === seat;
  const total = (x: { n: number; soft: boolean }) => (x.soft && x.n < 21 ? `${x.n - 10}/${x.n}` : String(x.n));
  const player = (i: number, mine: boolean) => (
    <div key={i} className={cards.player} data-turn={view.at?.[0] === i || undefined} data-folded={(!view.hands[i].length && !betting) || undefined}>
      <Group gap={5} wrap="nowrap">
        <SeatDot seat={i} />
        <Text size="xs" fw={600} maw={120} truncate>{nameOf(i)}</Text>
        <Chips n={view.stacks[i]} /><Text size="xs" fw={700}>{view.stacks[i]}</Text>
        {view.loans?.[i] > 0 && <Text size="xs">{t("borrowed: {{n}}", { n: view.loans[i] })}</Text>}
      </Group>
      <Group gap="sm" justify="center" align="flex-start">
        {view.hands[i].map((h: Hand, k: number) => (
          <Stack key={k} gap={3} align="center" data-hand={k} style={{ opacity: acting && mine && view.hands[i].length > 1 && view.at[1] !== k ? 0.6 : 1 }}>
            <Group gap={0} wrap="nowrap">
              {h.cards.map((c, j) => (
                <div key={j} data-card={`${view.hand}-${i}-${k}-${j}`} data-from="deck" style={{ marginInlineStart: j ? (mine ? -26 : -20) : 0 }}><FrenchCard card={c} small={!mine} /></div>
              ))}
            </Group>
            <Group gap={5} wrap="nowrap">
              <Badge size="sm" variant="filled" color={view.points[i][k].n > 21 ? "red" : "dark"}>{total(view.points[i][k])}</Badge>
              <Text size="xs">{t("Bet")}: {h.bet}</Text>
            </Group>
            {h.won !== null && <Badge size="sm" variant="filled" color={h.won > 0 ? "green" : h.won < 0 ? "red" : "gray"}>{h.won > 0 ? `+${h.won}` : h.won < 0 ? h.won : t("Bet back")}</Badge>}
          </Stack>
        ))}
        {!view.hands[i].length && <Text size="xs">{view.bets[i] === 0 ? t("Out") : view.bets[i] ? `${t("Bet")}: ${view.bets[i]}` : t("Choosing a bet …")}</Text>}
      </Group>
    </div>
  );
  const others = game.seats.map((_, i) => i).filter((i) => i !== seat);
  return (
    <Stack gap="xs" ref={flight} className={cards.board}>
      <div className={`${cards.table} ${cards.round}`}>
        <Stack gap="md">
          <Stack gap={4} align="center">
            <Text size="xs" data-anchor="deck">{countText(t, "Hand", view.hand, view.max)}</Text>
            <Group gap={6} wrap="nowrap" justify="center">
              <Text size="sm" fw={700}>{t("Dealer")}</Text>
              {view.bank > 0 && <Badge variant="filled" color={view.bank > 21 ? "red" : "dark"} data-bank>{view.bank}</Badge>}
            </Group>
            <Group gap={6} justify="center" wrap="nowrap" mih={84}>
              {view.dealer.length ? view.dealer.map((c: number | null, i: number) => <div key={i} data-card={`${view.hand}-d${i}${c === null ? "" : "x"}`} data-from="deck"><FrenchCard card={c} /></div>) : <><CardSlot /><CardSlot /></>}
            </Group>
            <Text size="xs" ta="center">{t("The dealer draws up to 16 and stands from 17. Blackjack pays 3 to 2.")}</Text>
          </Stack>
          {others.length > 0 && <Group justify="center" gap="xs" align="stretch">{others.map((i) => player(i, false))}</Group>}
          {seat !== null && <Group justify="center">{player(seat, true)}</Group>}
        </Stack>
      </div>
      {betting && myTurn && (
        <Stack gap={8} align="center">
          <Text size="sm" fw={600}>{t("Your bet")}: {stake}</Text>
          <Group gap={6} justify="center">
            {STAKES.filter((n) => n <= top).map((n) => <Button key={n} size="xs" variant={stake === n ? "filled" : "default"} onClick={() => setBet(n)}>{n}</Button>)}
            <Button size="xs" variant="default" disabled={stake <= view.min} onClick={() => setBet(stake - 10)} aria-label={t("10 less")}>−10</Button>
            <Button size="xs" variant="default" disabled={stake >= top} onClick={() => setBet(stake + 10)} aria-label={t("10 more")}>+10</Button>
            <Button size="xs" variant={stake === top ? "filled" : "default"} onClick={() => setBet(top)}>{t("Everything")}</Button>
          </Group>
          <Button loading={busy} onClick={() => move({ t: "bet", n: stake })} data-autofocus>{t("Place bet")}</Button>
        </Stack>
      )}
      {acting && (
        <Group justify="center" gap="xs">
          <Button loading={busy} onClick={() => move({ t: "hit" })}>{t("Take a card")}</Button>
          <Button loading={busy} variant="default" onClick={() => move({ t: "stand" })}>{t("Stand")}</Button>
          {view.can.double && <Button loading={busy} variant="light" onClick={() => move({ t: "double" })}>{t("Double")}</Button>}
          {view.can.split && <Button loading={busy} variant="light" onClick={() => move({ t: "split" })}>{t("Split hand")}</Button>}
        </Group>
      )}
      <PauseBar {...p} label="Next hand" />
      <Text size="xs" c="dimmed" ta="center">{t("Play chips only, no real money.")}</Text>
    </Stack>
  );
}
