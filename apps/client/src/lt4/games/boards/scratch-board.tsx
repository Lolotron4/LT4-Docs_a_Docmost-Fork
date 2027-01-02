// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Rubbelkiosk": links Tisch mit Losen und Robotern, rechts Lose, Ausbau, Treuepunkte und Album.
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Group, Progress, SegmentedControl, Stack, Switch, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import {
  scratchAirMax, scratchAirMs, scratchBlowerCost, scratchBotCost, scratchBotMax, scratchBotRate, SCRATCH_CAVE, scratchCurrent, SCRATCH_GAP, ScratchGoalKind, SCRATCH_GOALS, scratchGoalValue, scratchHas, scratchLuck, scratchLuckCost,
  SCRATCH_LUCK_MAX, scratchMotorCost, scratchNextPoint, ScratchNow, scratchOpenCost, scratchOver, ScratchPerk, SCRATCH_PERKS, scratchPlanCost, scratchPoints, scratchPrice, scratchRate, ScratchResult, ScratchRun, scratchSeries, SCRATCH_SERIES,
  SCRATCH_SKILL, scratchStars, ScratchStep, SCRATCH_STICKERS, scratchStreak, scratchSweep, SCRATCH_TABLE, scratchTableCost, SCRATCH_TICKETS, scratchTo, scratchToolCost, SCRATCH_TOOLS, scratchWorth,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { formatBig } from "../big-number";
import { playSound } from "../game-sound";
import { SeatChips } from "../parts";
import { SaveButton } from "../tycoon-saves";
import { useScratch } from "../use-scratch";
import { CapPicture, RobotPicture, StickerPicture, TicketPicture, ToolPicture, UpgradePicture } from "./scratch-art";
import { GOALS, PERKS, SERIES, STICKERS, TICKETS, TOOLS } from "./scratch-names";
import type { ScratchHand } from "./scratch-foil";
import { ScratchCard } from "./scratch-ticket";
import classes from "./scratch.module.css";

/** Bei diesen Losen kann ein Feld etwas kosten: Sie gehen nur auf, wenn die Hand auf ihnen angesetzt hat */
const CAREFUL = ["cave", "pick", "storm", "comet"];
const NEXT_KEY = "lt4-scratch-next";
function clockText(ms: number) {
  const s = Math.ceil(ms / 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
type Big = (n: number, small?: number) => string;
type Buy = (kind: ScratchStep[0], a?: number, b?: number) => void;

export function ScratchBoard({ view, game, seat, myTurn, busy, move, nameOf, clockOffset }: BoardProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language ?? "en";
  const own = seat === null ? null : view.seats[seat];
  const [tab, setTab] = useState("tickets");
  const [again, setAgain] = useState(() => localStorage.getItem(NEXT_KEY) !== "off");
  const [won, setWon] = useState<{ id: number; place: number; text: string; bad: boolean }[]>([]);
  const [zoom, setZoom] = useState(-1);
  const [news, setNews] = useState<{ id: number; text: string } | null>(null);
  const [greeting, setGreeting] = useState(true);
  const ids = useRef(0);
  const timers = useRef<Record<number, number>>({});
  const hands = useRef(new Map<number, ScratchHand>());
  /** Platz, auf dem die Hand angesetzt hat; -1 = daneben, null = gerade keine */
  const from = useRef<number | null>(null);
  const touched = useRef(0);
  const lastKind = useRef<number>(own?.run.desk.find(Boolean)?.i ?? 0);
  const big: Big = (n, small = 0) => formatBig(n, lang, small);
  const goalText = (i: number) => t(GOALS[SCRATCH_GOALS[i][0] as ScratchGoalKind], { n: big(SCRATCH_GOALS[i][1]) });

  const onResult = (x: ScratchResult, step: ScratchStep) => {
    const texts: string[] = [];
    if (step[0] === "e" && !x.idle) {
      const bad = x.got <= 0;
      playSound(bad ? "stick" : x.gold ? "powerup" : "coin");
      const id = ++ids.current;
      window.setTimeout(() => setWon((list) => list.filter((w) => w.id !== id)), 1300);
      const text = x.back ? t("Blank, but you get the price back") : x.got < 0 ? `−${big(-x.got, 1)}` : bad ? t("Blank") : `+${big(x.got, 1)}`;
      setWon((list) => [...list, { id, place: step[2] ?? 0, text, bad }]);
      if (x.sticker >= 0) texts.push(`${t("New sticker")}: ${t(STICKERS[x.sticker])}`);
    }
    if (x.goals.length) texts.push(`🏅 ${x.goals.map(goalText).join(", ")}`);
    if (!texts.length) return;
    playSound("good");
    setNews({ id: ++ids.current, text: texts.join(" · ") });
  };
  const c = useScratch({ view, own, busy, active: myTurn, others: game.seats.length > 1, clockOffset, send: move, onResult });
  const latest = useRef(c);
  latest.current = c;
  useEffect(() => {
    if (!news) return;
    const timer = window.setTimeout(() => setNews(null), 6000);
    return () => clearTimeout(timer);
  }, [news]);
  const stop = () => {
    Object.values(timers.current).forEach(clearTimeout);
    timers.current = {};
  };
  useEffect(() => stop, []);

  // Leertaste: Fertiges einlösen, sonst das zuletzt gerubbelte Los, sonst den Tisch füllen
  const keyed = useRef(() => {});
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key !== " " || e.repeat || (e.target as HTMLElement | null)?.closest?.("input, textarea, select, button, a, [role=button], [role=dialog] [role=dialog]")) return;
      e.preventDefault();
      keyed.current();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  const live = (i: number): ScratchRun => {
    if (i === seat && c.run) return c.run;
    const { run, done } = view.seats[i];
    const r = { ...run };
    if (!done) scratchTo(r, Math.min(c.now, view.limit && r.start ? r.start + view.limit : Infinity));
    return r;
  };
  // Beim Zuschauen läuft die Anzeige der anderen einmal pro Sekunde weiter
  const [, tick] = useState(0);
  useEffect(() => {
    if (myTurn || game.status !== "running") return;
    const timer = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(timer);
  }, [myTurn, game.status]);

  const chips = game.seats.length > 1 && (
    <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${big(live(i).total)}${view.seats[i].done ? (view.seats[i].time !== null ? ` ✓ ${clockText(view.seats[i].time)}` : " ✓") : ""}`} />
  );
  const r = c.run;
  if (!r) {
    return (
      <Stack gap="sm" align="center">
        {chips}
        <Text size="sm" c="dimmed">{t("Everyone runs their own kiosk. The numbers show how many bottle caps were won in total.")}</Text>
      </Stack>
    );
  }
  const can = myTurn && !c.over;
  const buy: Buy = (kind, a, b) => playSound(c.act(kind, a, b) ? "coin" : "error");
  const desk = () => latest.current.latest()?.desk ?? [];
  const isOver = (now: ScratchNow) => scratchOver(now.i, scratchCurrent(view.seed, now).cells, now.open);
  /** Legt ein Los auf einen Platz. Kurz nach dem letzten dort klappt es erst einen Moment später. */
  const put = (i: number, p: number) => {
    clearTimeout(timers.current[p]);
    if (latest.current.act("b", i, p)) return playSound("card");
    timers.current[p] = window.setTimeout(() => latest.current.act("b", i, p) && playSound("card"), SCRATCH_GAP);
  };
  const take = (i: number) => {
    lastKind.current = i;
    const all = desk();
    // Erst freie Plätze, dann unberührte Lose tauschen, dann ein fertiges einlösen
    let p = all.findIndex((x) => !x);
    if (p < 0) p = all.findIndex((x) => x && x.i !== i && !x.open.length);
    if (p < 0) {
      p = all.findIndex((x) => x && isOver(x));
      if (p >= 0) latest.current.act("e", p);
    }
    if (p >= 0) return put(i, p);
    playSound("error");
    setNews({ id: ++ids.current, text: t("The table is full. Redeem a ticket first.") });
  };
  const redeem = (p: number) => {
    const now = desk()[p];
    if (!now || !latest.current.act("e", p)) return;
    clearTimeout(timers.current[p]);
    if (again && now.open.length) put(now.i, p);
  };
  const ready = r.desk.flatMap((x, p) => (x && isOver(x) ? [p] : []));
  const redeemAll = () => ready.forEach(redeem);
  const kind = lastKind.current <= r.open && scratchPrice(r, lastKind.current) <= r.caps ? lastKind.current : 0;
  /** Freie Plätze und unberührte Lose einer anderen Sorte */
  const gaps = r.desk.flatMap((x, p) => (!x || (!x.open.length && x.i !== kind) ? [p] : []));
  const fill = () => gaps.forEach((p) => latest.current.act("b", kind, p) && playSound("card"));
  keyed.current = () => {
    if (!can) return;
    if (ready.length) redeemAll();
    else if (r.desk[touched.current]?.open.length) redeem(touched.current);
    else fill();
  };
  const airMax = scratchAirMax(r);
  const places = r.desk.length;
  const grab = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const foil = !!target.closest("[data-foil]");
    // Mit der Maus darf man auch neben einem Los ansetzen, mit dem Finger scrollt man dort
    if (e.button || !can || target.closest("button") || (!foil && e.pointerType !== "mouse")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    from.current = foil ? Number(target.closest<HTMLElement>("[data-place]")?.dataset.place ?? -1) : -1;
    if (from.current >= 0) touched.current = from.current;
    hands.current.forEach((h) => h.lift());
    rub(e);
  };
  const rub = (e: React.PointerEvent) => {
    if (from.current === null) return;
    const all = e.nativeEvent.getCoalescedEvents?.() ?? [];
    hands.current.forEach((h, p) => {
      const now = desk()[p];
      if (!now || (p !== from.current && CAREFUL.includes(SCRATCH_TICKETS[now.i].rule))) return;
      for (const x of all.length ? all : [e]) h.move(x);
    });
  };
  const drop = () => {
    from.current = null;
    hands.current.forEach((h) => h.lift());
  };
  const rate = scratchRate(r);
  const points = scratchPoints(r);
  const free = r.points - r.spent;

  const reopen = () =>
    modals.openConfirmModal({
      title: t("Open a new kiosk?"),
      children: <Text size="sm">{t("Bottle caps, tickets, robots and upgrades start over. In return you get loyalty points ({{n}}), which increase all prizes for good. Goals, stickers and rewards stay.", { n: big(points) })}</Text>,
      labels: { confirm: t("New kiosk"), cancel: t("Cancel") },
      zIndex: 450,
      onConfirm: () => {
        stop();
        if (latest.current.act("g")) playSound("done");
      },
    });

  return (
    <Stack gap="xs">
      {chips}
      {greeting && c.away > 0 && (
        <Alert color="green" p="xs" withCloseButton onClose={() => setGreeting(false)} closeButtonLabel={t("Close")}>
          {t("While you were away your robots won {{n}} bottle caps.", { n: big(c.away) })}
        </Alert>
      )}
      <div className={classes.layout} data-wide={places > 4 || undefined}>
        <div className={classes.kiosk}>
          <div style={{ textAlign: "center" }}>
            <div className={classes.bank} style={{ justifyContent: "center" }} data-caps={r.caps}><CapPicture size={30} />{big(r.caps, 1)}</div>
            <Text size="sm">
              {rate.net > 0 && <>{t("{{n}} per second", { n: big(rate.net, 1) })} · </>}{t("Luck")} {scratchLuck(r)}
              {r.streak > 1 && <> · {t("Streak {{n}}: +{{p}} %", { n: r.streak, p: Math.round((scratchStreak(r) - 1) * 100) })}</>}
            </Text>
            {c.left !== null && <Text size="sm" fw={700}>⏱ {clockText(c.left)}</Text>}
            {view.goal > 0 && <Progress mt={4} size="sm" color="yellow" value={Math.min(100, (r.total / view.goal) * 100)} aria-label={t("Goal")} />}
            {view.goal > 0 && <Text size="xs">{t("Goal")}: {big(r.total)} / {big(view.goal)}</Text>}
          </div>
          <Text size="sm" fw={700} mih={21} ta="center" c="yellow.3" aria-live="polite">{news?.text ?? ""}</Text>
          <div className={classes.counter}>
            {can && places > 1 && (
              <Group gap="xs" justify="center">
                <Button size="sm" color="yellow" c={ready.length ? "dark.9" : "dark.6"} variant={ready.length ? "filled" : "white"} disabled={!ready.length} onClick={redeemAll}>{t("Redeem finished tickets")}{ready.length > 0 && ` (${ready.length})`}</Button>
                <Button size="sm" variant="white" c={gaps.length ? "dark.9" : "dark.6"} disabled={!gaps.length} onClick={fill}>{t("Fill the table: {{name}}", { name: t(TICKETS[kind][0]) })}</Button>
              </Group>
            )}
            <div className={classes.desk} data-places={places} onPointerDown={grab} onPointerMove={rub} onPointerUp={drop} onPointerCancel={drop}>
              {r.desk.map((now, p) => {
                const pops = won.filter((w) => w.place === p).map((w) => <span key={w.id} className={classes.won} data-bad={w.bad || undefined} aria-live="polite">{w.text}</span>);
                if (!now) {
                  return (
                    <div key={p} className={classes.place} data-place={p}>
                      <button type="button" className={classes.empty} disabled={!can} onClick={() => put(kind, p)} aria-label={t("Put a ticket here: {{name}}", { name: t(TICKETS[kind][0]) })}>
                        <b aria-hidden>+</b>{t(TICKETS[kind][0])}
                      </button>
                      {pops}
                    </div>
                  );
                }
                const over = isOver(now);
                const worth = scratchWorth(r, view.seed, p);
                const n = now.open.length;
                const next = SCRATCH_TICKETS[now.i].rule === "cave" && !over && n ? SCRATCH_CAVE[n + 1] / SCRATCH_CAVE[n] : 0;
                return (
                  <div key={p} className={classes.place} data-place={p} data-zoom={zoom === p || undefined}>
                    <ScratchCard
                      key={`${r.shops}/${now.no}/${now.i}`} r={r} now={now} seed={view.seed} can={can} big={big} zoomed={zoom === p} onZoom={() => setZoom(zoom === p ? -1 : p)}
                      hand={(h) => (h ? hands.current.set(p, h) : hands.current.delete(p))}
                      onOpen={(cell) => {
                        touched.current = p;
                        return c.act("o", cell, p);
                      }}
                    />
                    <Text size="xs" ta="center" mih={19} lh={1.3} mt={4}>
                      {n > 0 && <>{t("Worth now")}: <b data-worth>{worth < 0 ? "−" : ""}{big(Math.abs(worth), 1)}</b></>}
                      {next > 0 && <> · {t("next field")}: <b>{big(worth * next, 1)}</b></>}
                    </Text>
                    <div className={classes.buttons}>
                      <Button size="xs" px={6} flex={1} color={over ? "yellow" : "gray"} c={over ? "dark.9" : "dark.6"} variant={over ? "filled" : "white"} disabled={!can} onClick={() => redeem(p)} title={n ? undefined : t("Put back (price refunded)")}>
                        {!n ? t("Put back") : worth > 0 ? t("Redeem") : t("Put away")}
                      </Button>
                      {airMax > 0 && (
                        <Button
                          size="xs" px={6} variant="white" color="orange" disabled={!can || r.air < 1 || over || !scratchSweep(now.i, scratchCurrent(view.seed, now).cells, now.open).length}
                          onClick={() => c.act("w", p) && playSound("slide")} title={t("Leaf blower")} aria-label={t("Leaf blower")}
                        >
                          <UpgradePicture id="blower" size={20} />
                        </Button>
                      )}
                    </div>
                    {pops}
                  </div>
                );
              })}
            </div>
            <Text size="xs" ta="center" opacity={0.85}>
              {airMax > 0
                ? <>{t("Leaf blower")} {Math.floor(r.air)}/{airMax}{r.air < airMax && <> · {t("Next charge in {{n}} s", { n: Math.ceil((1 - (r.air % 1)) * scratchAirMs(r) / 1000) })}</>}</>
                : places > 1 ? t("Hold the mouse button or use your finger to scratch, across several tickets too.") : t("Hold the mouse button or use your finger to scratch.")}
            </Text>
          </div>
          <div className={classes.robots} aria-hidden>
            {r.bots.map((n, i) => n > 0 && <span key={i}><RobotPicture i={i} still={!scratchBotRate(r, i).net} /><b>{big(n)}</b></span>)}
          </div>
        </div>

        <Stack gap={8}>
          {can && (
            <Group justify="space-between" mih={30} wrap="nowrap" className={classes.top}>
              <Switch
                size="xs" checked={again} label={t("Buy the same ticket again right away")}
                onChange={(e) => {
                  setAgain(e.currentTarget.checked);
                  localStorage.setItem(NEXT_KEY, e.currentTarget.checked ? "on" : "off");
                }}
              />
              {r.start > 0 && <SaveButton
                id={game.id} game="scratch" suggestion={t("Kiosk no. {{n}}", { n: r.shops + 1 })} onOpen={c.sync}
                hint={t("You can continue the saved kiosk from the friends menu or in any chat: Play a game. It stands still until then and stays even if the chat is deleted. While you play, it is also saved automatically every 10 minutes.")}
              />}
            </Group>
          )}
          <SegmentedControl
            size="xs" fullWidth value={tab} onChange={(x) => setTab(String(x))}
            data={[{ value: "tickets", label: t("Tickets") }, { value: "kiosk", label: t("Kiosk") }, { value: "robots", label: t("Robots") }, { value: "points", label: `${t("Loyalty")}${free ? ` (${big(free)})` : ""}` }, { value: "album", label: t("Album") }]}
          />
          {tab === "tickets" && <Tickets r={r} can={can} big={big} buy={buy} take={take} />}
          {tab === "kiosk" && <Upgrades r={r} can={can} big={big} buy={buy} />}
          {tab === "robots" && <Robots r={r} can={can} big={big} buy={buy} />}
          {tab === "points" && (
            <div className={classes.list}>
              <div className={classes.row}>
                <Text size="sm" fw={600}>{t("New kiosk")}</Text>
                <Text size="xs" c="dimmed">{t("Start over and get loyalty points for everything you have ever won. Each point increases all prizes by 6 % for good.")}</Text>
                <Text size="sm">{t("Loyalty points")}: <b>{big(r.points)}</b> (+{big(r.points * 6)} %) · {t("free")}: <b>{big(free)}</b></Text>
                <Button size="xs" disabled={!can || !points} onClick={reopen}>{points ? t("New kiosk (loyalty points: +{{n}})", { n: big(points) }) : t("Next point at {{n}} bottle caps won", { n: big(scratchNextPoint(r)) })}</Button>
                {points > 0 && <Text size="xs" c="dimmed">{t("Next point at {{n}} bottle caps won", { n: big(scratchNextPoint(r)) })}</Text>}
              </div>
              <Text size="xs" c="dimmed">{t("{{n}} of {{max}} loyalty rewards", { n: r.perks.length, max: SCRATCH_PERKS.length })}</Text>
              {SCRATCH_PERKS.map((p, i) => (
                <div key={p.id} className={classes.row} data-done={r.perks.includes(i) || undefined}>
                  <Group gap={9} wrap="nowrap">
                    <div style={{ flex: 1 }}>
                      <Text size="sm" fw={600}>{t(PERKS[p.id as ScratchPerk][0])}</Text>
                      <Text size="xs" c="dimmed">{t(PERKS[p.id as ScratchPerk][1])}</Text>
                    </div>
                    {scratchHas(r, p.id) ? <Text size="lg" c="green" fw={700} aria-label={t("Active")}>✓</Text> : <Button size="xs" w={106} px={6} color="violet" disabled={!can || free < p.cost} onClick={() => buy("x", i)}>{t("Points")}: {big(p.cost)}</Button>}
                  </Group>
                </div>
              ))}
            </div>
          )}
          {tab === "album" && <Album r={r} big={big} goalText={goalText} />}
        </Stack>
      </div>
    </Stack>
  );
}

function Tickets({ r, can, big, buy, take }: { r: ScratchRun; can: boolean; big: Big; buy: Buy; take: (i: number) => void }) {
  const { t } = useTranslation();
  const unlock = scratchOpenCost(r);
  // Ist der Tisch voll, tauscht ein Kauf das erste unberührte Los einer anderen Sorte
  const refundFor = (i: number) => (r.desk.includes(null) ? 0 : (r.desk.find((x) => x && x.i !== i && !x.open.length)?.price ?? 0));
  return (
    <div className={classes.list}>
      {SCRATCH_TICKETS.slice(0, r.open + 1).map((x, i) => i).reverse().map((i) => {
        const stars = scratchStars(r, i);
        const next = SCRATCH_SKILL[stars];
        const price = scratchPrice(r, i);
        const name = t(TICKETS[i][0]);
        return (
          <div key={i} className={classes.row} data-on={r.desk.some((x) => x?.i === i) || undefined} data-kind={SCRATCH_TICKETS[i].id}>
            <Group gap={9} wrap="nowrap">
              <TicketPicture i={i} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <Text size="sm" fw={600} lh={1.25}>{name}</Text>
                <Text size="xs" c="dimmed" lh={1.3}>{t(TICKETS[i][1])}</Text>
              </div>
              <Button size="xs" w={96} px={6} disabled={!can || price > r.caps + refundFor(i)} onClick={() => take(i)} aria-label={t("Buy {{name}} for {{cost}} bottle caps", { name, cost: big(price) })}>{price ? big(price) : t("Free")}</Button>
            </Group>
            <Group gap={6} wrap="nowrap">
              <Text size="10px" c="orange" style={{ letterSpacing: 1 }} aria-label={t("{{n}} stars", { n: stars })}>{"★".repeat(stars)}{"☆".repeat(SCRATCH_SKILL.length - stars)}</Text>
              {next && <Progress size={4} color="orange" value={(r.hand[i] / next) * 100} style={{ flex: 1 }} aria-hidden />}
              <Text size="10px" c="dimmed">{next ? `${r.hand[i]} / ${next}` : big(r.hand[i])}</Text>
            </Group>
          </div>
        );
      })}
      {unlock !== null && (
        <div className={classes.row} style={{ order: -1 }}>
          <Group gap={9} wrap="nowrap">
            <div style={{ filter: "grayscale(1)", opacity: 0.5, display: "flex" }}><TicketPicture i={r.open + 1} /></div>
            <div style={{ flex: 1 }}>
              <Text size="sm" fw={600}>{t("New kind of ticket")}</Text>
              <Text size="xs" c="dimmed">{t("{{n}} per ticket", { n: big(scratchPrice(r, r.open + 1)) })}</Text>
            </div>
            <Button size="xs" w={112} px={6} color="orange" disabled={!can || r.caps < unlock} onClick={() => buy("f")} aria-label={t("Unlock for {{n}} bottle caps", { n: big(unlock) })}>{big(unlock)}</Button>
          </Group>
        </div>
      )}
      <Text size="xs" c="dimmed">{t("The more tickets of a kind you scratch by hand, the more stars it gets. Each star increases its prizes by 40 %.")}</Text>
    </div>
  );
}

function Upgrades({ r, can, big, buy }: { r: ScratchRun; can: boolean; big: Big; buy: Buy }) {
  const { t } = useTranslation();
  const row = (id: string, picture: React.ReactNode, name: string, text: string, cost: number | null, kind: ScratchStep[0]) => (
    <div key={id} className={classes.row} data-upgrade={id}>
      <Group gap={9} wrap="nowrap">
        {picture}
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text size="sm" fw={600} lh={1.25}>{name}</Text>
          <Text size="xs" c="dimmed" lh={1.3}>{text}</Text>
        </div>
        {cost === null ? <Text size="lg" c="green" fw={700} aria-label={t("Fully upgraded")}>✓</Text> : <Button size="xs" w={112} px={6} disabled={!can || r.caps < cost} onClick={() => buy(kind)} aria-label={t("Buy {{name}} for {{cost}} bottle caps", { name, cost: big(cost) })}>{big(cost)}</Button>}
      </Group>
    </div>
  );
  const tool = Math.min(r.tool + 1, SCRATCH_TOOLS.length - 1);
  return (
    <div className={classes.list}>
      {row("tool", <ToolPicture n={tool} />, t(TOOLS[tool]), r.tool === tool ? t("The largest tool there is") : t("Scratches wider and faster than: {{name}}", { name: t(TOOLS[r.tool]) }), scratchToolCost(r), "t")}
      {row("table", <UpgradePicture id="table" />, t("Table for {{n}} tickets", { n: SCRATCH_TABLE[Math.min(r.table + 1, SCRATCH_TABLE.length - 1)] }), scratchTableCost(r) === null ? t("The largest table there is") : r.desk.length === 1 ? t("Several tickets side by side instead of just one") : t("More tickets side by side. You have room for {{n}} now.", { n: r.desk.length }), scratchTableCost(r), "d")}
      {row("luck", <UpgradePicture id="luck" />, t("Lucky charm {{n}} / {{max}}", { n: r.luck, max: SCRATCH_LUCK_MAX }), t("More winning fields on all new tickets, for robots too"), scratchLuckCost(r), "l")}
      {row("plan", <UpgradePicture id="plan" />, t("Prize plan {{n}}", { n: r.plan }), t("20 % higher prizes on all tickets"), scratchPlanCost(r), "p")}
      {row("motor", <UpgradePicture id="motor" />, t("Robot motors {{n}} / {{max}}", { n: r.motor, max: 15 }), t("Robots work 20 % faster"), scratchMotorCost(r), "m")}
      {row("blower", <UpgradePicture id="blower" />, t("Leaf blower {{n}} / {{max}}", { n: r.blower, max: 5 }), r.blower ? t("One more charge, and it charges faster") : t("Clears a whole ticket at once and recharges by itself"), scratchBlowerCost(r), "v")}
    </div>
  );
}

function Robots({ r, can, big, buy }: { r: ScratchRun; can: boolean; big: Big; buy: Buy }) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState("1");
  if (!r.open) return <Text size="sm" c="dimmed">{t("Unlock the first ticket, then you can buy robots for it here.")}</Text>;
  return (
    <>
      <Group gap="xs" justify="space-between">
        <Text size="xs" c="dimmed">{t("Buy at once")}</Text>
        <SegmentedControl size="xs" value={amount} onChange={(x) => setAmount(String(x))} data={[{ value: "1", label: "1" }, { value: "10", label: "10" }, { value: "max", label: t("Maximum") }]} />
      </Group>
      <div className={classes.list}>
        {SCRATCH_TICKETS.slice(1, r.open + 1).map((x, k) => k + 1).reverse().map((i) => {
          const n = amount === "max" ? Math.max(1, scratchBotMax(r, i)) : Number(amount);
          const cost = scratchBotCost(r, i, n);
          const { net } = scratchBotRate(r, i);
          const name = t(TICKETS[i][0]);
          return (
            <div key={i} className={classes.row} data-robots={SCRATCH_TICKETS[i].id}>
              <Group gap={9} wrap="nowrap">
                <RobotPicture i={i} size={40} still={!net} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Text size="sm" fw={600} lh={1.25}>{name}</Text>
                  <Text size="xs" c="dimmed">{!net ? t("Not worth it yet: prizes are too low") : r.bots[i] ? t("{{n}} per second", { n: big(net * r.bots[i], 1) }) : t("{{n}} per second each", { n: big(net, 1) })}</Text>
                </div>
                <Text size="xl" fw={800}>{r.bots[i]}</Text>
                <Button size="xs" w={118} px={6} disabled={!can || r.caps < cost || !net} onClick={() => buy("a", i, n)} aria-label={t("Buy {{n}} × {{name}} for {{cost}} bottle caps", { n, name, cost: big(cost) })}>{n > 1 ? `${n} × ` : ""}{big(cost)}</Button>
              </Group>
            </div>
          );
        })}
        <Text size="xs" c="dimmed">{t("Robots buy, scratch and redeem on their own and bring in the average of their ticket after deducting the price. They open everything, even lightning. They find no golden tickets and no stickers.")}</Text>
      </div>
    </>
  );
}

function Album({ r, big, goalText }: { r: ScratchRun; big: Big; goalText: (i: number) => string }) {
  const { t } = useTranslation();
  const full = scratchSeries(r);
  return (
    <div className={classes.list}>
      <Text size="xs" c="dimmed">{t("{{n}} of {{max}} stickers. They are sometimes hidden in tickets. Each gives 2 % more, each complete series another 10 %.", { n: r.stickers.length, max: SCRATCH_STICKERS })}</Text>
      {SERIES.map((name, s) => (
        <div key={name} className={classes.row} data-done={full.includes(s) || undefined}>
          <Text size="sm" fw={600}>{t(name)}{full.includes(s) ? " ✓" : ""}</Text>
          <div className={classes.stickers}>
            {Array.from({ length: SCRATCH_SERIES }, (_, k) => s * SCRATCH_SERIES + k).map((n) => {
              const has = r.stickers.includes(n);
              return <div key={n}><StickerPicture n={n} hidden={!has} /><Text size="10px" c={has ? undefined : "dimmed"} truncate>{has ? t(STICKERS[n]) : "?"}</Text></div>;
            })}
          </div>
        </div>
      ))}
      <Text size="xs" c="dimmed">{t("{{n}} of {{max}} goals reached, each gives 1 % more", { n: r.goals.length, max: SCRATCH_GOALS.length })}</Text>
      <div className={classes.goals}>
        {SCRATCH_GOALS.map(([kind, n], i) => (
          <div key={`${kind}${n}`} data-on={r.goals.includes(i) || undefined}>
            {r.goals.includes(i) ? "🏅 " : ""}{goalText(i)}
            {!r.goals.includes(i) && <Progress mt={3} size={3} value={Math.min(100, (scratchGoalValue(r, kind) / n) * 100)} aria-hidden />}
          </div>
        ))}
      </div>
      <Text size="xs" c="dimmed">{t("Won in total")}: {big(r.total)} · {t("Tickets")}: {big(r.done)} · {t("Best ticket")}: {big(r.best)} · {t("Kiosk no. {{n}}", { n: r.shops + 1 })}</Text>
    </div>
  );
}
