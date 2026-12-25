// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bretter der Kartenspiele: Poker, "Buntes Mau-Mau", "Stapel leer!", "Zehn Etappen", "Elferreihe", Solitär.
import { useEffect, useRef, useState } from "react";
import { Badge, Button, Checkbox, Group, Slider, Stack, Text } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { CardBack, cardClasses as classes, CardIcon, cardIds, CardSlot, Chips, ColorCard, DECK_COLORS, DECK_NAMES, DECK_SHAPES, FrenchCard, Hand, Pile, useCardFlight } from "../cards";
import { formatClock, PauseBar, SeatChips, SeatDot, useNow } from "../parts";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** Woher eine frisch gelegte Karte kommt: aus der eigenen Hand oder vom Platz der Person, die eben dran war */
function useOrigin(view: any, seat: number | null) {
  const seen = useRef({ view, actor: view.turn as number });
  if (seen.current.view !== view) seen.current = { view, actor: seen.current.view.turn };
  return seen.current.actor === seat ? "hand" : `seat${seen.current.actor}`;
}

export function PokerBoard(p: BoardProps) {
  const { view, game, seat, myTurn, busy, move, nameOf } = p;
  const { t } = useTranslation();
  const max = seat === null ? 0 : view.bet[seat] + view.stacks[seat];
  const min = Math.min(max, view.high + view.raise);
  const [picked, setTo] = useState(min);
  const to = Math.min(max, Math.max(min, picked));
  useEffect(() => setTo(min), [min, view.hand, view.turn]);
  const call = seat === null ? 0 : Math.min(view.high - view.bet[seat], view.stacks[seat]);
  const acting = myTurn && !view.pause;
  const flight = useCardFlight();
  // Reihum ab dem eigenen Platz, man selbst sitzt unten
  const others = range(game.seats.length).map((k) => (k + (seat ?? 0) + (seat === null ? 0 : 1)) % game.seats.length).filter((i) => i !== seat);
  const player = (i: number, mine: boolean) => (
    <div key={i} className={classes.player} data-turn={view.turn === i || undefined} data-folded={view.folded[i] || undefined}>
      <Group gap={5} wrap="nowrap">
        <SeatDot seat={i} />
        <Text size="xs" fw={600} maw={110} truncate>{nameOf(i)}</Text>
        {view.dealer === i && <Badge size="xs" circle color="yellow" autoContrast>D</Badge>}
      </Group>
      <Group gap={mine ? 6 : 4} mih={60} wrap="nowrap">
        {!view.cards[i].length ? (
          <Text size="xs">{t("Out")}</Text>
        ) : view.folded[i] && !mine ? (
          <Text size="xs">{t("Folded")}</Text>
        ) : (
          view.cards[i].map((c: number | null, k: number) => (
            <div key={k} data-card={`o${view.hand}-${i}-${k}${!mine && c !== null ? "x" : ""}`} data-from={mine || c === null ? "deck" : undefined}>
              <FrenchCard card={c} small={!mine} />
            </div>
          ))
        )}
      </Group>
      <Group gap={5} wrap="nowrap"><Chips n={view.stacks[i]} /><Text size="xs" fw={700}>{view.stacks[i]}</Text></Group>
      {view.bet[i] > 0 && !view.show && <Text size="xs">{t("Bet")}: {view.bet[i]}</Text>}
      {view.show?.names[i] && <Text size="xs">{t(view.show.names[i])}</Text>}
      {view.show?.won[i] > 0 && <Badge size="sm" color="green" variant="filled">+{view.show.won[i]}</Badge>}
    </div>
  );
  return (
    <Stack gap="xs" ref={flight} className={classes.board}>
      <div className={`${classes.table} ${classes.round}`}>
        <Stack gap="md">
          <Group justify="center" gap="xs" align="stretch">{others.map((i) => player(i, false))}</Group>
          <Stack gap={8} align="center">
            <Text ta="center" size="xs" data-anchor="deck">
              {view.hands ? t("Hand {{n}} of {{m}}", { n: view.hand, m: view.hands }) : t("Hand {{n}}", { n: view.hand })} · {t("Blinds")} {view.small}/{view.small * 2}
            </Text>
            <Group justify="center" gap={6} wrap="nowrap">
              {range(5).map((i) => (view.board[i] === undefined ? <CardSlot key={i} /> : <div key={i} data-card={`b${view.hand}-${i}`} data-from="deck"><FrenchCard card={view.board[i]} /></div>))}
            </Group>
            <span className={classes.pot}><Chips n={view.pot} size={26} />{t("Pot")}: {view.pot}</span>
          </Stack>
          {seat !== null && <Group justify="center">{player(seat, true)}</Group>}
        </Stack>
      </div>
      {view.name && !view.show && <Text size="sm" ta="center">{t("Your hand")}: <b>{t(view.name)}</b></Text>}
      {acting && (
        <Stack gap="xs" maw={560} mx="auto" w="100%">
          <Group justify="center">
            <Button variant="default" loading={busy} onClick={() => move({ t: "fold" })}>{t("Fold")}</Button>
            <Button loading={busy} onClick={() => move({ t: "call" })}>{call ? t("Call {{n}}", { n: call }) : t("Check (no bet)")}</Button>
            {max > view.high && <Button color="orange" loading={busy} onClick={() => move({ t: "raise", to })}>{to === max ? t("All-in ({{n}})", { n: to }) : t("Raise to {{n}}", { n: to })}</Button>}
          </Group>
          {max > min && <Slider min={min} max={max} step={Math.max(1, view.small)} value={to} onChange={(v) => setTo(v > max - view.small ? max : v)} thumbLabel={t("Bet")} />}
        </Stack>
      )}
      <PauseBar {...p} />
      <Text size="xs" c="dimmed" ta="center">{t("Play chips only, no real money.")}</Text>
    </Stack>
  );
}

// ------------------------------------------------------------- Buntes Mau-Mau

const ACTIONS = ["🚫", "⇄", "+2", "✱", "✱+4"];
const faceOf = (c: number) => ({ color: c >= 60 ? null : Math.floor(c / 15), text: c % 15 < 10 ? String(c % 15) : ACTIONS[(c % 15) - 10] });
export function ColorsBoard(p: BoardProps) {
  const { view, game, seat, myTurn, busy, move, nameOf } = p;
  const { t } = useTranslation();
  const [wild, setWild] = useState<number | null>(null);
  const [last, setLast] = useState(false);
  useEffect(() => {
    setWild(null);
    setLast(false);
  }, [view.hand.length, view.turn]);
  const play = (i: number) => {
    if (view.hand[i] >= 60) setWild(i);
    else move({ card: i, last });
  };
  const flight = useCardFlight();
  const ids = cardIds(view.hand);
  const from = useOrigin(view, seat);
  return (
    <Stack gap="xs" ref={flight} className={classes.board}>
      <SeatChips game={game} turn={view.turn} nameOf={nameOf} info={(i) => <><CardIcon />{view.counts[i]}{view.rounds > 1 ? ` · ${view.score[i]}` : ""}</>} />
      <div className={classes.table}>
        <Group justify="center" gap="xl">
          <Stack gap={2} align="center">
            <div data-anchor="deck"><CardBack thick={view.deck > 1} onClick={myTurn && !view.drawn && !view.pause ? () => move({ t: "draw" }) : undefined} label={t("Draw a card")} /></div>
            <Text size="xs" mt={6}>{view.deck}</Text>
          </Stack>
          <Pile card={view.top} count={view.counts.reduce((a: number, b: number) => a + b, 0)} from={from}>
            {(c) => <ColorCard {...faceOf(c)} />}
          </Pile>
          <Stack gap={2} align="center">
            <div style={{ width: 46, height: 46, borderRadius: 23, background: DECK_COLORS[view.color], border: "3px solid #fff", boxShadow: `0 0 18px ${DECK_COLORS[view.color]}`, transition: "background .3s, box-shadow .3s", textAlign: "center", lineHeight: "38px", fontSize: 20 }}>{DECK_SHAPES[view.color]}</div>
            <Text size="xs">{t(DECK_NAMES[view.color])} {view.dir === 1 ? "↻" : "↺"}</Text>
          </Stack>
        </Group>
      </div>
      {wild !== null ? (
        <Group justify="center">
          <Text size="sm">{t("Choose a color")}</Text>
          {range(4).map((c) => <Button key={c} color={DECK_COLORS[c]} loading={busy} onClick={() => move({ card: wild, color: c, last })}>{DECK_SHAPES[c]} {t(DECK_NAMES[c])}</Button>)}
        </Group>
      ) : (
        <Hand ids={ids}>
          {(i) => {
            const ok = view.playable.includes(i);
            return <ColorCard {...faceOf(view.hand[i])} dim={myTurn && !ok} onClick={ok ? () => play(i) : undefined} />;
          }}
        </Hand>
      )}
      {myTurn && !view.pause && (
        <Group justify="center">
          {view.pending > 0 && <Text size="sm" c="red" fw={600}>{t("Penalty: {{n}} cards", { n: view.pending })}</Text>}
          {view.hand.length === 2 && view.playable.length > 0 && <Checkbox checked={last} onChange={(e) => setLast(e.currentTarget.checked)} label={t("Call “Last card!”")} />}
          {view.drawn ? (
            <Button size="xs" variant="default" loading={busy} onClick={() => move({ t: "pass" })}>{t("Keep the card, pass")}</Button>
          ) : (
            <Button size="xs" variant="default" loading={busy} onClick={() => move({ t: "draw" })}>{view.pending ? t("Draw {{n}} cards", { n: view.pending }) : t("Draw a card")}</Button>
          )}
        </Group>
      )}
      <PauseBar {...p}>{view.won !== null && <Text fw={600}>{t("{{name}} wins the round.", { name: nameOf(view.won) })}</Text>}</PauseBar>
    </Stack>
  );
}

// ------------------------------------------------------------- Stapel leer!

const numColor = (n: number) => (n === 0 ? null : n <= 4 ? 1 : n <= 8 ? 2 : 0);
const NumCard = ({ n, ...p }: { n: number; onClick?: () => void; selected?: boolean; small?: boolean; dim?: boolean; thick?: boolean }) => <ColorCard color={numColor(n)} text={n === 0 ? "★" : String(n)} {...p} />;
export function StacksBoard({ view, game, seat, myTurn, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const [sel, setSel] = useState<{ from: "hand" | "stock" | "side"; i: number; n: number } | null>(null);
  useEffect(() => setSel(null), [view]);
  const pick = (from: "hand" | "stock" | "side", i: number, n: number | null) => {
    if (n === null) return;
    setSel((s) => (s?.from === from && s.i === i ? null : { from, i, n }));
  };
  const okPile = (k: number) => !!sel && (sel.n === 0 || sel.n === view.build[k].need);
  const me = seat;
  const flight = useCardFlight();
  const from = useOrigin(view, seat);
  return (
    <Stack gap="xs" ref={flight} className={classes.board}>
      <div className={classes.table}>
        <Stack gap="sm">
          <Text size="xs" ta="center">{t("Shared piles")}</Text>
          <Group justify="center" gap="sm">
            {view.build.map((b: { n: number; need: number; down: boolean; joker: boolean }, k: number) => {
              const on = myTurn && okPile(k) ? () => move({ from: sel!.from, i: sel!.i, pile: k }) : undefined;
              return (
                <Stack key={k} gap={2} align="center">
                  {b.n ? <div key={b.n} data-card={`b${k}-${b.n}`} data-from={from}><ColorCard color={numColor(b.n)} text={`${b.n}${b.joker ? "★" : ""}`} onClick={on} selected={!!on} thick={b.n > 1 && !on} /></div> : <CardSlot onClick={on} selected={!!on}>{b.need}</CardSlot>}
                  <Text size="10px" mt={5} aria-label={b.down ? t("Runs from 12 down to 1") : t("Runs from 1 up to 12")}>{b.down ? "12 ↘ 1" : "1 ↗ 12"}</Text>
                </Stack>
              );
            })}
          </Group>
          {game.seats.map((_, i) => i !== me && (
            <Group key={i} gap={6} justify="center" wrap="nowrap" data-anchor={`seat${i}`}>
              <SeatDot seat={i} />
              <Text size="xs" w={{ base: 58, sm: 90 }} truncate fw={view.turn === i ? 700 : 400}>{nameOf(i)}</Text>
              {view.stock[i].top !== null && <NumCard n={view.stock[i].top} small />}
              <Text size="xs" w={34}>×{view.stock[i].n}</Text>
              {view.side[i].map((s: number[], k: number) => (s.length ? <NumCard key={k} n={s[s.length - 1]} small /> : <CardSlot key={k} small />))}
            </Group>
          ))}
        </Stack>
      </div>
      {me !== null && (
        <>
          <Group justify="center" gap="lg" align="flex-end">
            <Stack gap={2} align="center">
              <Text size="xs">{t("Stockpile")} ({view.stock[me].n})</Text>
              {view.stock[me].top !== null && <div key={view.stock[me].n} data-card={`hs${view.stock[me].n}`}><NumCard n={view.stock[me].top} thick={view.stock[me].n > 1 && sel?.from !== "stock"} selected={sel?.from === "stock"} onClick={myTurn ? () => pick("stock", 0, view.stock[me].top) : undefined} /></div>}
            </Stack>
            <Stack gap={2} align="center">
              <Text size="xs">{t("Your side piles")}</Text>
              <Group gap={6} align="flex-start">
                {view.side[me].map((s: number[], k: number) => {
                  const drop = myTurn && sel?.from === "hand";
                  const act = drop ? () => move({ t: "discard", i: sel!.i, pile: k }) : myTurn && s.length ? () => pick("side", k, s[s.length - 1]) : undefined;
                  return (
                    <Stack key={k} gap={2} align="center">
                      {s.length ? <div key={s.length} data-card={`hd${k}-${s.length}`} data-from="hand"><NumCard n={s[s.length - 1]} onClick={act} selected={sel?.from === "side" && sel.i === k} /></div> : <CardSlot light onClick={act}>{drop ? "↓" : ""}</CardSlot>}
                      <Text size="10px" c="dimmed" maw={56} ta="center">{s.slice(-5, -1).map((x) => x || "★").join(" ")}</Text>
                    </Stack>
                  );
                })}
              </Group>
            </Stack>
          </Group>
          <Hand ids={cardIds(view.hand)}>
            {(i) => <NumCard n={view.hand[i]} selected={sel?.from === "hand" && sel.i === i} onClick={myTurn ? () => pick("hand", i, view.hand[i]) : undefined} />}
          </Hand>
          {myTurn && <Text size="xs" ta="center" c="dimmed">{t("Select a card, then a pile. Putting a hand card on a side pile ends your turn.")}</Text>}
        </>
      )}
    </Stack>
  );
}

// ------------------------------------------------------------ Zehn Etappen

const stageFace = (c: number) => (c === 100 ? { color: null, text: "★" } : c === 101 ? { color: null, text: "🚫" } : { color: Math.floor(c / 13), text: String(c % 13) });
export function useNeedText() {
  const { t } = useTranslation();
  return (needs: { kind: string; n: number }[]) =>
    needs.map((x) => (x.kind === "set" ? t("{{n}} equal numbers", { n: x.n }) : x.kind === "run" ? t("run of {{n}}", { n: x.n }) : t("{{n}} of one color", { n: x.n }))).join(" + ");
}
export function StagesBoard(p: BoardProps) {
  const { view, game, seat, myTurn, busy, move, nameOf } = p;
  const { t } = useTranslation();
  const needText = useNeedText();
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => setSel(null), [view]);
  const card = sel === null ? null : view.hand[sel];
  const melds: number[] = sel === null ? [] : (view.fits[sel] ?? []);
  const order = range(view.hand.length).sort((a, b) => (view.hand[a] % 100 % 13) + (view.hand[a] >= 100 ? 99 : 0) - ((view.hand[b] % 100 % 13) + (view.hand[b] >= 100 ? 99 : 0)));
  const acting = myTurn && !view.pause;
  const flight = useCardFlight();
  const ids = cardIds(view.hand);
  const from = useOrigin(view, seat);
  return (
    <Stack gap="xs" ref={flight} className={classes.board}>
      <SeatChips game={game} turn={view.turn} nameOf={nameOf} info={(i) => <>{t("Stage no.")} {Math.min(view.stage[i] + 1, view.total)}/{view.total}{view.laid[i] ? " ✓" : ""} · <CardIcon />{view.counts[i]} · {view.points[i]}</>} />
      {seat !== null && <Text ta="center" size="sm" fw={600}>{t("Your stage")}: {needText(view.needs[seat])}{view.laid[seat] ? " ✓" : ""}</Text>}
      <div className={classes.table}>
        <Stack gap="sm">
          <Group justify="center" gap="xl">
            <Stack gap={2} align="center">
              <div data-anchor="deck"><CardBack thick={view.deck > 1} onClick={acting && !view.drawn ? () => move({ t: "draw", from: "deck" }) : undefined} label={t("Draw a card")} /></div>
              <Text size="xs" mt={6}>{view.deck}</Text>
            </Stack>
            <Stack gap={2} align="center">
              {view.top === null ? <CardSlot /> : (
                <Pile card={view.top} count={view.counts.reduce((a: number, b: number) => a + b, 0)} from={from}>
                  {(c, top) => <ColorCard {...stageFace(c)} onClick={top && acting && !view.drawn && c !== 101 ? () => move({ t: "draw", from: "pile" }) : undefined} />}
                </Pile>
              )}
              <Text size="xs" mt={6}>{t("Discard pile")}</Text>
            </Stack>
          </Group>
          {view.melds.map((m: { seat: number; cards: number[] }, k: number) => (
            <Group key={k} gap={4} justify="center">
              <SeatDot seat={m.seat} />
              {cardIds(m.cards, `m${k}-`).map((id, i) => <div key={id} data-card={id} data-from={from} style={{ marginLeft: i ? -12 : 0 }}><ColorCard {...stageFace(m.cards[i])} small /></div>)}
              {melds.includes(k) && <Button size="compact-xs" loading={busy} onClick={() => move({ t: "hit", card: sel, meld: k })}>{t("Add here")}</Button>}
            </Group>
          ))}
        </Stack>
      </div>
      <Hand ids={order.map((i) => ids[i])}>
        {(k) => {
          const i = order[k];
          return <ColorCard {...stageFace(view.hand[i])} selected={sel === i || !!view.ready?.some((g: number[]) => g.includes(i) && sel === null)} onClick={acting && view.drawn ? () => setSel((s) => (s === i ? null : i)) : undefined} />;
        }}
      </Hand>
      {acting && (
        <Group justify="center">
          {!view.drawn && <Text size="sm">{t("Draw from the deck or take the open card.")}</Text>}
          {view.ready && <Button loading={busy} onClick={() => move({ t: "lay" })}>{t("Lay down the stage")}</Button>}
          {view.drawn && sel === null && <Text size="sm">{t("Select a card to add or discard.")}</Text>}
          {card === 101 && game.seats.length > 2
            ? game.seats.map((_, i) => i !== seat && <Button key={i} size="xs" variant="default" loading={busy} onClick={() => move({ t: "discard", card: sel, target: i })}>{t("{{name}} skips a turn", { name: nameOf(i) })}</Button>)
            : card !== null && <Button variant="default" loading={busy} onClick={() => move({ t: "discard", card: sel })}>{t("Discard and end turn")}</Button>}
        </Group>
      )}
      <PauseBar {...p} />
    </Stack>
  );
}

// ------------------------------------------------------------- Elferreihe

export function ElevensBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const flight = useCardFlight();
  const from = useOrigin(view, seat);
  return (
    <Stack gap="xs" ref={flight} className={classes.board}>
      <SeatChips game={game} turn={view.turn} nameOf={nameOf} info={(i) => <><CardIcon />{view.counts[i]}</>} />
      <div className={classes.table}>
        <Stack gap={7}>
          {range(4).map((c) => (
            <div key={c} className={classes.row}>
              {range(20).map((k) => {
                const r = view.rows[c];
                const id = c * 20 + k;
                return (
                  <div key={k}>
                    {r && k + 1 >= r[0] && k + 1 <= r[1] ? (
                      <div data-card={`r${id}`} data-from={from}><ColorCard color={c} text={String(k + 1)} className={view.last.includes(id) ? classes.fresh : undefined} /></div>
                    ) : (
                      <span className={classes.gap} style={k === 10 ? { background: DECK_COLORS[c] } : undefined}>{k === 10 ? 11 : ""}</span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </Stack>
      </div>
      <Hand ids={cardIds(view.hand)}>
        {(i) => {
          const c = view.hand[i];
          const ok = view.playable.includes(i);
          return <ColorCard color={Math.floor(c / 20)} text={String((c % 20) + 1)} dim={myTurn && !ok} onClick={ok ? () => move({ card: i }) : undefined} />;
        }}
      </Hand>
      <div data-anchor="deck" />
      {myTurn && (
        <Group justify="center">
          {!view.playable.length && !view.played && <Button loading={busy} onClick={() => move({ t: "draw" })}>{view.deck ? t("Draw a card ({{n}} of 3)", { n: view.draws + 1 }) : t("Pass")}</Button>}
          {view.played > 0 && <Button variant="default" loading={busy} onClick={() => move({ t: "end" })}>{t("End turn")}</Button>}
          <Text size="xs" c="dimmed">{t("Deck")}: {view.deck}</Text>
        </Group>
      )}
    </Stack>
  );
}

// ---------------------------------------------------------------- Solitär

const isRed = (c: number) => c >= 13 && c < 39;
/** Darf die Karte in der Spalte auf die oberste Karte? */
const fitsOn = (card: number, top: number) => top % 13 === (card % 13) + 1 && isRed(top) !== isRed(card);
type Pick = { from: "waste" | "found" | "col"; i: number; k: number; card: number };
export function SolitaireBoard({ view, game, seat, myTurn, busy, move, nameOf, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const [sel, setSel] = useState<Pick | null>(null);
  useEffect(() => setSel(null), [view]);
  const now = useNow(myTurn, clockOffset, 1000);
  const flight = useCardFlight();
  const simple = useMediaQuery("(max-width: 800px)");
  const step = simple ? 0.46 : 0.42;
  const tb = view.table;
  const others = game.seats.length > 1 && (
    <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.progress[i]}/52${view.done[i] === null ? "" : view.done[i] < 0 ? ` · ${t("gave up")}` : ` · ${formatClock(view.done[i])}`}`} />
  );
  if (!tb) return <Stack>{others}<Text ta="center" size="sm" c="dimmed">{t("You are watching.")}</Text></Stack>;
  const send = (p: Pick, to: number | "found") => move({ from: p.from === "col" ? "col" : p.from, i: p.i, k: p.k, to });
  const tap = (p: Pick) => {
    if (!myTurn) return;
    if (sel && p.from === "col" && fitsOn(sel.card, tb.up[p.i][tb.up[p.i].length - 1])) return send(sel, p.i);
    setSel(sel && sel.card === p.card ? null : p);
  };
  const isSel = (c: number) => sel?.card === c;
  const top = (up: number, down: number) => `calc(var(--cw) * ${down * 0.13 + up * step})`;
  return (
    <Stack gap="xs" ref={flight}>
      {others}
      <div className={classes.table}>
        <div className={classes.solitaire}>
          <Group justify="space-between" wrap="nowrap" align="flex-start" mb="md" gap={0}>
            <Group gap="var(--gap)" wrap="nowrap">
              <div data-anchor="deck">{tb.stock ? <CardBack thick={tb.stock > 1} onClick={myTurn ? () => move({ t: "draw" }) : undefined} label={t("Draw a card")} /> : <CardSlot onClick={myTurn && tb.wasteCount ? () => move({ t: "draw" }) : undefined} label={t("Turn over the pile")}>↻</CardSlot>}</div>
              <Group gap={0} wrap="nowrap">
                {tb.waste.map((c: number, i: number) => {
                  const last = i === tb.waste.length - 1;
                  return <div key={c} data-card={`c${c}`} data-from="deck" style={{ position: "relative", marginLeft: i ? "calc(var(--cw) * -0.6)" : 0 }}><FrenchCard card={c} aceLow simple={simple} selected={last && isSel(c)} onClick={last && myTurn ? () => tap({ from: "waste", i: 0, k: 0, card: c }) : undefined} /></div>;
                })}
              </Group>
            </Group>
            <Group gap="var(--gap)" wrap="nowrap">
              {tb.found.map((n: number, f: number) => {
                const drop = sel && myTurn && Math.floor(sel.card / 13) === f && sel.card % 13 === n && sel.from !== "found";
                const on = drop ? () => send(sel!, "found") : myTurn && n ? () => tap({ from: "found", i: f, k: 0, card: f * 13 + n - 1 }) : undefined;
                return (
                  <div key={f} className={classes.pile}>
                    <CardSlot onClick={n ? undefined : on} selected={!n && !!drop}>{["♠", "♥", "♦", "♣"][f]}</CardSlot>
                    {/* Die Karte darunter bleibt sichtbar, während die neue noch fliegt */}
                    {n > 1 && <div key={n - 1} data-card={`c${f * 13 + n - 2}`} aria-hidden><FrenchCard card={f * 13 + n - 2} aceLow simple={simple} /></div>}
                    {n > 0 && <div key={n} data-card={`c${f * 13 + n - 1}`}><FrenchCard card={f * 13 + n - 1} aceLow simple={simple} onClick={on} selected={!!drop || isSel(f * 13 + n - 1)} /></div>}
                  </div>
                );
              })}
            </Group>
          </Group>
          <div className={classes.columns}>
            {range(7).map((c) => {
              const down = tb.down[c];
              const up: number[] = tb.up[c];
              return (
                <div key={c} className={classes.column} style={{ height: top(Math.max(up.length - 1, 0) + 1.42 / step, down), minHeight: "calc(var(--cw) * 4.6)" }}>
                  {!up.length && !down && <CardSlot onClick={sel && sel.card % 13 === 12 && myTurn ? () => send(sel, c) : undefined} label={t("Empty column")} />}
                  {range(down).map((i) => <div key={`d${i}`} style={{ top: top(0, i) }}><CardBack /></div>)}
                  {up.map((x, k) => (
                    <div key={x} data-card={`c${x}`} style={{ top: top(k, down) }} onDoubleClick={() => k === up.length - 1 && myTurn && tb.found[Math.floor(x / 13)] === x % 13 && move({ from: "col", i: c, k, to: "found" })}>
                      <FrenchCard card={x} aceLow simple={simple} selected={isSel(x)} onClick={myTurn ? () => tap({ from: "col", i: c, k, card: x }) : undefined} />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <Group justify="center">
        <Badge variant="light" size="lg">{formatClock(seat !== null && view.done[seat] >= 0 && view.done[seat] !== null ? view.done[seat] : now - view.started)}</Badge>
        <Text size="sm">{t("Moves")}: {seat === null ? 0 : view.moves[seat]}</Text>
        {myTurn && (
          <>
            <Button size="xs" variant="default" disabled={!tb.undo || busy} onClick={() => move({ t: "undo" })}>{t("Undo")}</Button>
            <Button size="xs" variant="default" disabled={busy} onClick={() => move({ t: "auto" })}>{t("Put cards away")}</Button>
          </>
        )}
      </Group>
    </Stack>
  );
}
