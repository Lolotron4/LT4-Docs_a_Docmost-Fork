// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Brett für "Häusermeer": 32 Felder im Quadrat, darunter Aktionen, Grundstück und Tausch.
import { useEffect, useState } from "react";
import { Button, Group, MultiSelect, NumberInput, Paper, Select, SimpleGrid, Stack, Table, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { SEAT_COLORS } from "../catalog";
import { DiceEntry, Die, SeatChips, SeatDot, ownDice } from "../parts";
import classes from "../games.module.css";

interface Field {
  kind: "start" | "street" | "station" | "event" | "tax" | "site" | "park" | "detour";
  name: string;
  price?: number;
  group?: number;
}
const GROUP_COLORS = ["#845ef7", "#22b8cf", "#f783ac", "#ff922b", "#e8590c", "#82c91e", "#1098ad", "#364fc7"];
const ICONS: Partial<Record<Field["kind"], string>> = { start: "🏁", station: "🚉", event: "🎁", tax: "🏛️", site: "🚧", park: "🌳", detour: "↪️" };
const CORNER = 88;
const SIDE = (640 - 2 * CORNER) / 7;

/** Lage eines Felds: Start unten rechts, dann im Uhrzeigersinn */
function cell(i: number): { x: number; y: number; w: number; h: number; side: number } {
  const side = Math.floor(i / 8);
  const k = i % 8;
  const far = 640 - CORNER;
  const along = k === 0 ? far : far - k * SIDE;
  const len = k === 0 ? CORNER : SIDE;
  if (side === 0) return { x: along, y: far, w: len, h: CORNER, side };
  if (side === 1) return { x: 0, y: along, w: CORNER, h: len, side };
  if (side === 2) return { x: k === 0 ? 0 : CORNER + (k - 1) * SIDE, y: 0, w: len, h: CORNER, side };
  return { x: far, y: k === 0 ? 0 : CORNER + (k - 1) * SIDE, w: CORNER, h: len, side };
}
/** Farbstreifen an der Innenkante */
function strip(c: ReturnType<typeof cell>) {
  const d = 15;
  if (c.side === 0) return { x: c.x, y: c.y, width: c.w, height: d };
  if (c.side === 1) return { x: c.x + c.w - d, y: c.y, width: d, height: c.h };
  if (c.side === 2) return { x: c.x, y: c.y + c.h - d, width: c.w, height: d };
  return { x: c.x, y: c.y, width: d, height: c.h };
}

export function EstateBoard(p: BoardProps) {
  const { view, game, seat, myTurn, busy, move, nameOf } = p;
  const { t } = useTranslation();
  const [picked, setPicked] = useState<number | null>(null);
  const [trading, setTrading] = useState(false);
  const fields: Field[] = view.fields;
  // Beim Kaufen das eigene Feld zeigen
  useEffect(() => {
    if (view.phase === "buy") setPicked(view.pos[view.turn]);
  }, [view.phase, view.turn, view.pos]);
  useEffect(() => setTrading(false), [view.turn, view.phase]);
  const mine = myTurn && !view.offer;
  const here = fields[view.pos[view.turn]];
  const act = (label: string, m: object, primary = false) => (
    <Button size="sm" variant={primary ? "filled" : "default"} loading={busy} onClick={() => move(m)}>{label}</Button>
  );
  return (
    <Stack gap="xs">
      <SeatChips
        game={game} turn={view.turn} nameOf={nameOf}
        info={(i) => (view.out[i] ? t("bankrupt") : `💶 ${view.money[i]} · 🏘️ ${view.worth[i]}${view.wait[i] ? ` · 🚧 ${view.wait[i]}` : ""}`)}
      />
      {/* Über dem Brett, damit man es ohne Scrollen sieht */}
      {view.offer && <Offer key={JSON.stringify(view.offer)} {...p} />}
      {mine && trading && <Trade {...p} onDone={() => setTrading(false)} />}
      {mine && ownDice(game) && view.phase === "roll" && <DiceEntry count={2} busy={busy} onRoll={(dice) => move({ t: "roll", dice })} />}
      <svg viewBox="-2 -2 644 644" className={classes.svg}>
        <rect width={640} height={640} rx={10} fill="#e6f4ea" />
        {fields.map((f, i) => {
          const c = cell(i);
          const [mx, my] = [c.x + c.w / 2, c.y + c.h / 2];
          const s = strip(c);
          const owner: number = view.owner[i];
          const level: number = view.houses[i];
          // Platz neben dem Farbstreifen
          const dx = f.group === undefined ? 0 : c.side === 1 ? -7 : c.side === 3 ? 7 : 0;
          const dy = f.group === undefined ? 0 : c.side === 0 ? 7 : c.side === 2 ? -7 : 0;
          const name = t(f.name);
          return (
            <g key={i} role="button" tabIndex={0} className={classes.hit} onClick={() => setPicked(i)} onKeyDown={(e) => e.key === "Enter" && setPicked(i)} aria-label={name}>
              <rect x={c.x} y={c.y} width={c.w} height={c.h} fill={picked === i ? "#fff3bf" : "#fff"} stroke="#495057" strokeWidth={1.2} />
              {f.group !== undefined && <rect {...s} fill={GROUP_COLORS[f.group]} />}
              {level > 0 && (
                <text x={s.x + s.width / 2} y={s.y + s.height / 2 + 4} fontSize={11} textAnchor="middle" fill="#fff" fontWeight={800} stroke="#212529" strokeWidth={2} paintOrder="stroke">
                  {level === 5 ? "🏨" : `⌂${level}`}
                </text>
              )}
              {ICONS[f.kind] && <text x={mx} y={my + (i % 8 ? 0 : 2)} fontSize={i % 8 ? 18 : 28} textAnchor="middle">{ICONS[f.kind]}</text>}
              <text x={mx + dx} y={my + dy + (ICONS[f.kind] ? (i % 8 ? 16 : 26) : 0)} fontSize={name.length > 12 ? 7.4 : 8.8} fontWeight={600} textAnchor="middle" fill="#212529">{name}</text>
              {f.price && f.kind !== "tax" && owner < 0 && <text x={mx + dx} y={my + dy + (ICONS[f.kind] ? 28 : 14)} fontSize={9} textAnchor="middle" fill="#495057">{f.price}</text>}
              {owner >= 0 && (
                <g transform={`translate(${mx + dx},${my + dy + (ICONS[f.kind] ? 28 : 15)})`}>
                  <rect x={-13} y={-7} width={26} height={12} rx={6} fill={SEAT_COLORS[owner]} />
                  <text y={2.5} fontSize={9} fontWeight={700} textAnchor="middle" fill="#fff">{owner + 1}</text>
                </g>
              )}
            </g>
          );
        })}
        {view.pos.map((pos: number, i: number) => {
          if (view.out[i]) return null;
          const c = cell(pos);
          const same = view.pos.map((x: number, k: number) => (x === pos && !view.out[k] ? k : -1)).filter((k: number) => k >= 0);
          const k = same.indexOf(i);
          return (
            <g key={i} transform={`translate(${c.x + 13 + (k % 3) * 19},${c.y + c.h - 13 - Math.floor(k / 3) * 19})`} pointerEvents="none">
              <circle r={10} fill={SEAT_COLORS[i]} stroke="#fff" strokeWidth={2.5} />
              {view.turn === i && <circle r={13} fill="none" stroke="#212529" strokeWidth={2} className={classes.pulse} />}
              <text y={4} fontSize={11} fontWeight={800} textAnchor="middle" fill="#fff">{i + 1}</text>
            </g>
          );
        })}
        <foreignObject x={CORNER + 6} y={CORNER + 6} width={640 - 2 * CORNER - 12} height={640 - 2 * CORNER - 12} pointerEvents="none">
          <div className={classes.estateCenter}>
            <div style={{ fontSize: 34, fontWeight: 800 }}>{t("Sea of Houses")}</div>
            <div style={{ fontSize: 15 }}>{t("Round {{n}} of {{m}}", { n: Math.min(view.round + 1, view.rounds), m: view.rounds })}</div>
            <div style={{ display: "flex", gap: 14, minHeight: 70 }}>{view.dice?.map((d: number, i: number) => <Die key={i} n={d} size={64} color={SEAT_COLORS[view.turn]} />)}</div>
            {view.card && <div className={classes.estateCard}>🎁 {nameOf(view.card.seat)}: {t(view.card.text)}</div>}
          </div>
        </foreignObject>
      </svg>

      {mine && (
        <Group justify="center" gap="xs">
          {view.phase === "roll" && (
            <>
              {!ownDice(game) && act(`🎲 ${t("Roll the dice")}`, { t: "roll" }, true)}
              {view.wait[seat!] > 0 && act(t("Pay {{n}} and go on", { n: view.pass }), { t: "free" })}
            </>
          )}
          {view.phase === "buy" && (
            <>
              {act(t("Buy {{name}} for {{n}}", { name: t(here.name), n: here.price }), { t: "buy" }, true)}
              {act(t("Do not buy"), { t: "skip" })}
            </>
          )}
          {view.phase === "debt" && (
            <>
              <Text size="sm" fw={600} c="red">{t("You owe {{n}}. Click your plots and sell something.", { n: -view.money[seat!] })}</Text>
              {!view.sell.length && act(t("Declare bankruptcy"), { t: "bankrupt" }, true)}
            </>
          )}
          {view.phase === "end" && act(view.again && !view.wait[seat!] ? t("Doubles! Roll again") : t("End turn"), { t: "end" }, true)}
          {(view.phase === "roll" || view.phase === "end") && view.offersLeft > 0 && (
            <Button size="sm" variant="default" onClick={() => setTrading((x) => !x)}>🤝 {t("Trade")}</Button>
          )}
        </Group>
      )}
      {picked !== null && <Plot {...p} i={picked} mine={mine} />}
    </Stack>
  );
}

/** Angaben zum angeklickten Feld */
function Plot({ view, seat, i, mine, busy, move, nameOf }: BoardProps & { i: number; mine: boolean }) {
  const { t } = useTranslation();
  const f: Field = view.fields[i];
  const owner: number = view.owner[i];
  const sell = view.sell.find((x: [number, number]) => x[0] === i);
  const group: number[] = f.group === undefined ? [] : view.groups[f.group];
  const whole = group.length > 0 && owner >= 0 && group.every((x) => view.owner[x] === owner);
  const text: Record<string, string> = {
    start: t("Everyone who passes gets 200."), site: t("Just looking, unless you were sent here to wait."), park: t("Take a break, nothing happens here."),
    detour: t("Go to the building site and wait up to three turns."), event: t("Something unexpected happens."), tax: t("Pay {{n}}.", { n: f.price }),
    station: t("Rent 25, 50, 100 or 200, depending on how many stations the owner has."),
  };
  return (
    <Paper withBorder p="sm" radius="md">
      <Group justify="space-between" align="flex-start" wrap="wrap">
        <Stack gap={4}>
          <Group gap={6}>
            {f.group !== undefined && <span style={{ width: 14, height: 14, borderRadius: 4, background: GROUP_COLORS[f.group] }} />}
            <Text fw={700}>{t(f.name)}</Text>
          </Group>
          {text[f.kind] && <Text size="sm">{text[f.kind]}</Text>}
          {(f.kind === "street" || f.kind === "station") && (
            <Text size="sm" component="div">
              {owner < 0 ? t("Free, price {{n}}", { n: f.price }) : <Group gap={6}><SeatDot seat={owner} /> {nameOf(owner)} · {t("current rent {{n}}", { n: view.rent[i] })}</Group>}
            </Text>
          )}
          {group.length > 0 && <Text size="xs" c="dimmed">{t("Belongs together: {{names}}", { names: group.map((x) => view.fields[x].name).join(", ") })}</Text>}
          {owner === seat && f.group !== undefined && !whole && <Text size="xs" c="dimmed">{t("You can build as soon as you own all streets of this color.")}</Text>}
          {mine && (
            <Group gap="xs" mt={4}>
              {view.build.includes(i) && <Button size="xs" loading={busy} onClick={() => move({ t: "build", i })}>{view.houses[i] === 4 ? t("Build a hotel for {{n}}", { n: view.cost[i] }) : t("Build a house for {{n}}", { n: view.cost[i] })}</Button>}
              {sell && <Button size="xs" variant="light" color="red" loading={busy} onClick={() => move({ t: "sell", i })}>{view.houses[i] ? t("Sell a building for {{n}}", { n: sell[1] }) : t("Sell the plot for {{n}}", { n: sell[1] })}</Button>}
            </Group>
          )}
        </Stack>
        {f.kind === "street" && (
          <Table w="auto" fz="xs" verticalSpacing={2} withTableBorder>
            <Table.Tbody>
              {view.levels.map((l: number, k: number) => (
                <Table.Tr key={k} bg={owner >= 0 && view.houses[i] === k ? "var(--mantine-primary-color-light)" : undefined}>
                  <Table.Td>{k === 0 ? t("Rent") : k === 5 ? `🏨 ${t("Hotel")}` : "🏠".repeat(k)}</Table.Td>
                  <Table.Td ta="right">{view.base[i] * l}{k === 0 ? ` (${t("whole color")}: ${view.base[i] * 2})` : ""}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Group>
    </Paper>
  );
}

const useNames = (view: any) => {
  const { t } = useTranslation();
  return (list: number[], money: number) => [...list.map((i) => t(view.fields[i].name)), ...(money > 0 ? [`💶 ${money}`] : [])].join(", ") || "–";
};

function Offer(p: BoardProps) {
  const { view, seat, myTurn, busy, move, nameOf } = p;
  const { t } = useTranslation();
  const [counter, setCounter] = useState(false);
  const names = useNames(view);
  const o = view.offer;
  if (counter && myTurn && seat === o.to) return <Trade {...p} counter={o} onDone={() => setCounter(false)} />;
  return (
    <Paper withBorder p="sm" radius="md">
      <Stack gap={6} align="center">
        <Text fw={700}>🤝 {t("Offer from {{name}} to {{other}}", { name: nameOf(o.from), other: nameOf(o.to) })}</Text>
        <Text size="sm">{t("{{name}} gives:", { name: nameOf(o.from) })} <b>{names(o.give, o.money)}</b></Text>
        <Text size="sm">{t("{{name}} gives:", { name: nameOf(o.to) })} <b>{names(o.want, -o.money)}</b></Text>
        {myTurn && seat === o.to && (
          <Group justify="center">
            <Button size="sm" loading={busy} onClick={() => move({ t: "answer", yes: true })}>{t("Accept")}</Button>
            <Button size="sm" variant="default" loading={busy} onClick={() => move({ t: "answer", yes: false })}>{t("Decline")}</Button>
            {view.canCounter && <Button size="sm" variant="default" loading={busy} onClick={() => setCounter(true)}>{t("Counteroffer")}</Button>}
          </Group>
        )}
      </Stack>
    </Paper>
  );
}

/** Angebot zusammenstellen; mit counter als Gegenangebot, vorausgefüllt mit dem erhaltenen Angebot */
function Trade({ view, game, seat, busy, move, nameOf, onDone, counter }: BoardProps & { onDone: () => void; counter?: { from: number; give: number[]; want: number[]; money: number } }) {
  const { t } = useTranslation();
  const others = game.seats.map((_, i) => i).filter((i) => i !== seat && !view.out[i]);
  const [to, setTo] = useState(String(counter?.from ?? others[0]));
  const [give, setGive] = useState<string[]>((counter?.want ?? []).map(String));
  const [want, setWant] = useState<string[]>((counter?.give ?? []).map(String));
  const [pay, setPay] = useState(Math.max(0, -(counter?.money ?? 0)));
  const [get, setGet] = useState(Math.max(0, counter?.money ?? 0));
  const options = (owner: number) => view.tradable.filter((i: number) => view.owner[i] === owner).map((i: number) => ({ value: String(i), label: `${t(view.fields[i].name)} (${view.fields[i].price})` }));
  const combo = { zIndex: 500 };
  return (
    <Paper withBorder p="sm" radius="md">
      <Stack gap="xs">
        {counter ? <Text fw={700} size="sm">🤝 {t("Counteroffer to {{name}}", { name: nameOf(counter.from) })}</Text> : <Select label={t("Trade with")} allowDeselect={false} comboboxProps={combo} value={to} onChange={(v) => { if (v) { setTo(v); setWant([]); } }} data={others.map((i) => ({ value: String(i), label: nameOf(i) }))} />}
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <Stack gap="xs">
            <MultiSelect label={t("You give")} comboboxProps={combo} data={options(seat!)} value={give} onChange={setGive} />
            <NumberInput label={t("You pay")} min={0} max={Math.max(0, view.money[seat!])} allowDecimal={false} value={pay} onChange={(v) => { setPay(Number(v) || 0); setGet(0); }} />
          </Stack>
          <Stack gap="xs">
            <MultiSelect label={t("You get")} comboboxProps={combo} data={options(Number(to))} value={want} onChange={setWant} />
            <NumberInput label={t("You receive money")} min={0} max={Math.max(0, view.money[Number(to)])} allowDecimal={false} value={get} onChange={(v) => { setGet(Number(v) || 0); setPay(0); }} />
          </Stack>
        </SimpleGrid>
        <Text size="xs" c="dimmed">{t("Streets with houses on their color cannot be traded.")}</Text>
        <Group justify="flex-end">
          <Button size="xs" variant="default" onClick={onDone}>{t("Cancel")}</Button>
          <Button size="xs" loading={busy} disabled={!give.length && !want.length} onClick={() => { move({ ...(counter ? { t: "counter" } : { t: "offer", to: Number(to) }), give: give.map(Number), want: want.map(Number), money: pay - get }); onDone(); }}>{counter ? t("Make a counteroffer") : t("Make an offer")}</Button>
        </Group>
      </Stack>
    </Paper>
  );
}
