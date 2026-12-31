// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hardware-Klicker": links Prozessor und Angebote, rechts Geräte, Forschung, Patente und Erfolge.
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Group, Progress, SegmentedControl, Stack, Switch, Text, Tooltip } from "@mantine/core";
import { IconPropeller } from "@tabler/icons-react";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import {
  CLICKER_CLICKS, clickerClickUpgrade, clickerCost, clickerDeviceRate, CLICKER_DEVICES, clickerGold, ClickerGoalKind, clickerGoalValue, CLICKER_HEAT, CLICKER_GOALS, clickerHas, clickerLabCost, CLICKER_LABS, clickerMax, clickerNextPatent,
  clickerNodeCost, CLICKER_NODES, clickerOffer, ClickerPerk, clickerPatents, CLICKER_PERKS, clickerPower, clickerRate, ClickerResult, ClickerRun, ClickerStep, clickerTo, clickerUnitRate, clickerUpgrade,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { formatBig } from "../big-number";
import { playSound } from "../game-sound";
import { SeatChips } from "../parts";
import { SaveButton } from "../tycoon-saves";
import { useClicker } from "../use-clicker";
import { DevicePicture, Processor } from "./clicker-art";
import classes from "./clicker.module.css";

const DEVICES = ["Soldering iron", "Workbench", "3D printer", "Workstation", "Pick-and-place machine", "Server rack", "Clean room", "Chip factory", "Data center", "AI cluster", "Quantum computer", "Orbital factory"];
const OFFERS = {
  order: { icon: "📦", name: "Bulk order", text: "Bulk order: +{{n}} chips" },
  rate: { icon: "⚡", name: "Overclocking", text: "Overclocking: 5 × production" },
  click: { icon: "🔥", name: "Soldering fever", text: "Soldering fever: 15 × per click" },
};
const PERKS: Record<ClickerPerk, [string, string]> = {
  night: ["Night shift", "While the game is closed, the factory runs at full power, for up to 24 hours"],
  start: ["Seed capital", "Each generation starts with 10 soldering irons, 10 workbenches and 5 3D printers"],
  gold: ["Golden touch", "Golden clicks come twice as often"],
  sales: ["Sales team", "Offers stay visible twice as long and work twice as long"],
  cheap: ["Bulk discount", "All devices cost 10 % less"],
  robot: ["Soldering robot", "Clicks five times per second on its own"],
  know: ["Know-how", "Half of the research steps are kept in a new generation"],
  chiplet: ["Chiplets", "Everything makes twice as many chips"],
  hands: ["Practiced hands", "Twice as many chips per click"],
  plant: ["Second factory", "Each generation also starts with 10 workstations, 10 pick-and-place machines and 5 server racks"],
  lab: ["Research grant", "Research projects cost half as much"],
  parts: ["Spare parts store", "Device upgrades cost half as much"],
  clients: ["Major customers", "Major customers order twice as much in bulk orders"],
  weekend: ["Weekend shift", "While the game is closed, the factory runs for up to 72 hours"],
  pride: ["Trophy cabinet", "Each goal gives 2 % more instead of 1 %"],
  finger: ["Goldfinger", "Golden clicks count twice as much again"],
  lawyer: ["Patent attorney", "10 % more patents for the same chips"],
  robots: ["Robot squad", "5 more robot clicks per second"],
  stack: ["3D stacking", "Everything makes 1.5 times as many chips"],
  archive: ["Research archive", "Finished research projects are kept in a new generation"],
};
/** Name und Wirkung; ohne Text ergibt sie sich aus den Werten */
const LABS: Record<string, [string, string?]> = {
  solder: ["Better solder"],
  mouse: ["Ergonomic mouse"],
  cad: ["CAD software"],
  gilding: ["Gold contacts", "Golden clicks count twice as much"],
  line: ["Assembly line"],
  ads: ["Advertising department", "Bulk orders are twice as large"],
  air: ["Dust-free air"],
  bulk: ["Framework contracts", "All devices cost another 10 % less"],
  cooling: ["Liquid cooling"],
  euv: ["EUV lithography", "2 % more chips for each step of smaller structures"],
  network: ["Networked production", "1 % more chips for every 20 devices"],
  qubits: ["Error correction"],
  design: ["Chip design with AI"],
  nanotubes: ["Carbon nanotubes"],
  photonics: ["Photonic chips"],
  fusion: ["Fusion power plant"],
};
const GOALS: Record<ClickerGoalKind, string> = {
  clicks: "{{n}} clicks", made: "{{n}} chips made", devices: "{{n}} devices at once", same: "{{n}} of one kind", kinds: "{{n}} kinds of devices",
  node: "Structures of {{n}}", gold: "{{n}} golden clicks", bonus: "{{n}} offers accepted", gens: "{{n}} new generations", labs: "{{n}} research projects in one generation", perks: "{{n}} patent improvements",
};
const nodeText = (nm: number, lang: string) => (nm >= 1000 ? `${(nm / 1000).toLocaleString(lang)} µm` : `${nm} nm`);
function clockText(ms: number) {
  const s = Math.ceil(ms / 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

interface Plus {
  id: number;
  x: number;
  y: number;
  text: string;
  gold?: boolean;
}

/** Verbesserungen nach Preis */
const PERK_ORDER = CLICKER_PERKS.map((_, i) => i).sort((a, b) => CLICKER_PERKS[a].cost - CLICKER_PERKS[b].cost);

export function ClickerBoard({ view, game, seat, myTurn, busy, move, nameOf, clockOffset }: BoardProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language ?? "en";
  const own = seat === null ? null : view.seats[seat];
  const [tab, setTab] = useState("devices");
  const [amount, setAmount] = useState("1");
  const [plus, setPlus] = useState<Plus[]>([]);
  const [news, setNews] = useState<{ id: number; text: string } | null>(null);
  const [greeting, setGreeting] = useState(true);
  const field = useRef<HTMLDivElement>(null);
  const ids = useRef(0);
  const last = useRef({ x: 50, y: 45 });
  const big = (n: number, small = 0) => formatBig(n, lang, small);

  const float = (x: number, y: number, text: string, gold?: boolean) => {
    const id = ++ids.current;
    setPlus((p) => [...p.slice(-14), { id, x, y, text, gold }]);
    window.setTimeout(() => setPlus((p) => p.filter((q) => q.id !== id)), 900);
  };
  const goalText = (i: number) => {
    const [kind, n] = CLICKER_GOALS[i];
    return t(GOALS[kind], { n: kind === "node" ? nodeText(CLICKER_NODES[n], lang) : big(n) });
  };
  const onResult = (r: ClickerResult, step: ClickerStep) => {
    if (r.golden) {
      playSound("coin");
      float(last.current.x, last.current.y - 8, `✨ × ${clickerGold(latest.current.run ?? own.run)}`, true);
    }
    if (step[0] === "l") playSound("powerup");
    if (r.goals.length) {
      playSound("good");
      setNews({ id: ++ids.current, text: `🏅 ${r.goals.map(goalText).join(", ")}` });
    } else if (step[0] === "l" && r.got) setNews({ id: ++ids.current, text: `📦 ${t(OFFERS.order.text, { n: big(r.got) })}` });
  };
  const c = useClicker({ view, own, busy, active: myTurn, others: game.seats.length > 1, clockOffset, send: move, onResult });
  const latest = useLatest(c);
  useEffect(() => {
    if (!news) return;
    const timer = window.setTimeout(() => setNews(null), 5000);
    return () => clearTimeout(timer);
  }, [news]);

  const live = (i: number): ClickerRun => {
    if (i === seat && c.run) return c.run;
    const { run, done } = view.seats[i];
    const r = { ...run };
    if (!done) clickerTo(r, Math.min(c.now, view.limit && r.start ? r.start + view.limit : Infinity));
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
        <Text size="sm" c="dimmed">{t("Everyone runs their own chip factory. The numbers show how many chips were made in total.")}</Text>
      </Stack>
    );
  }
  const can = myTurn && !c.over;
  /** Den Schutz schaltet, wer eingeladen hat, für alle */
  const host = seat === view.seats.findIndex((x: { done: boolean }) => !x.done);
  const offer = can ? clickerOffer(r, view.seed, c.now) : null;
  const patents = clickerPatents(r);
  const free = r.patents - r.spent;

  const hit = (x: number, y: number, e: { timeStamp: number; isTrusted: boolean }) => {
    if (!c.click(e.timeStamp, e.isTrusted)) return;
    last.current = { x, y };
    playSound("key", 0.9 + Math.random() * 0.25);
    float(x + Math.random() * 8 - 4, y, `+${big(clickerPower(r, c.now), 1)}`);
  };
  const buy = (kind: ClickerStep[0], a?: number, b?: number) => playSound(c.act(kind, a, b) ? "coin" : "error");
  const count = (i: number) => (amount === "max" ? Math.max(1, clickerMax(r, i)) : Number(amount));
  // Nur zeigen, was bald erreichbar ist; das nächste Gerät als Schatten
  const known = Math.min(CLICKER_DEVICES.length, Math.max(1, r.own.reduce((top, n, i) => (n ? i + 1 : top), 0) + 1, CLICKER_DEVICES.filter((d) => r.made >= d.cost * 0.5).length));

  const nextGeneration = () =>
    modals.openConfirmModal({
      title: t("Start a new generation?"),
      children: <Text size="sm">{t("Chips, devices, upgrades and research start over. In return you get patents ({{n}}), which make everything faster for good. Goals and patent improvements stay.", { n: patents })}</Text>,
      labels: { confirm: t("New generation"), cancel: t("Cancel") },
      zIndex: 450,
      onConfirm: () => {
        if (latest.current.act("g")) playSound("done");
      },
    });
  return (
    <Stack gap="xs">
      {chips}
      {greeting && c.away > 0 && (
        <Alert color="green" p="xs" withCloseButton onClose={() => setGreeting(false)} closeButtonLabel={t("Close")}>
          {t("While you were away your factory made {{n}} chips.", { n: big(c.away) })}
        </Alert>
      )}
      <div className={classes.layout}>
        <div className={classes.field} ref={field} data-hot={!!c.fan || undefined} data-boost={r.boost?.k}>
          <div style={{ textAlign: "center" }}>
            <div className={classes.count} data-chips={r.chips}>{big(r.chips)}</div>
            <Text size="xs">{t("Computer chips")}</Text>
            <Text size="sm">{t("{{n}} per second", { n: big(clickerRate(r, c.now), 1) })} · {t("{{n}} per click", { n: big(clickerPower(r, c.now), 1) })}</Text>
            {c.left !== null && <Text size="sm" fw={700}>⏱ {clockText(c.left)}</Text>}
            {view.goal > 0 && <Progress mt={4} size="sm" color="yellow" value={Math.min(100, (r.total / view.goal) * 100)} aria-label={t("Goal")} />}
            {view.goal > 0 && <Text size="xs">{t("Goal")}: {big(r.total)} / {big(view.goal)}</Text>}
          </div>
          <button
            type="button" className={classes.chip} disabled={!can} aria-label={t("Make chips")}
            onPointerDown={(e) => {
              if (e.button) return;
              const box = field.current!.getBoundingClientRect();
              hit(((e.clientX - box.left) / box.width) * 100, ((e.clientY - box.top) / box.height) * 100, e.nativeEvent);
            }}
            // Tastatur: ein Druck, ein Klick; Gedrückthalten zählt nicht
            onKeyDown={(e) => {
              if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
            }}
            onClick={(e) => e.detail === 0 && hit(50, 45, e.nativeEvent)}
          >
            <Processor gen={r.gens} node={nodeText(CLICKER_NODES[r.node], lang)} />
          </button>
          {plus.map((p) => <span key={p.id} className={classes.plus} data-gold={p.gold || undefined} style={{ left: `${p.x}%`, top: `${p.y}%` }} aria-hidden>{p.text}</span>)}
          {can && c.fan && (
            <button
              key={`fan${r.fans ?? 0}`} type="button" className={classes.fan} style={{ left: `${c.fan.x}%`, top: `${c.fan.y}%` }} aria-label={t("Fan: cool the processor")}
              onClick={(e) => e.isTrusted && c.act("f") && playSound("powerup")}
            >
              <IconPropeller size={30} />
            </button>
          )}
          {offer && (
            <button key={offer.slot} type="button" className={classes.offer} style={{ left: `${offer.x}%`, top: `${offer.y}%`, marginLeft: -20 }} onClick={() => c.act("l", offer.slot)} aria-label={`${t("Offer")}: ${t(OFFERS[offer.kind].name)}`} data-offer={offer.kind}>
              {OFFERS[offer.kind].icon}
            </button>
          )}
          <Text size="sm" fw={700} h={40} ta="center" lineClamp={2} aria-live="polite">
            {can && c.fan ? `🔥 ${t("Overheated! Click the fan, then it goes on.")}` : r.boost ? `${OFFERS[r.boost.k].icon} ${t(OFFERS[r.boost.k].text)} (${Math.max(0, Math.ceil((r.boost.until - c.now) / 1000))} s)` : news?.text ?? (r.start ? "" : t("Click the processor to start."))}
          </Text>
          {r.guard && !c.fan && (r.heat ?? 0) > CLICKER_HEAT / 2 && (
            <div className={classes.heat}><Text size="xs">🌡 {t("Temperature")}</Text><Progress size="sm" color="orange" value={((r.heat ?? 0) / CLICKER_HEAT) * 100} style={{ flex: 1 }} aria-label={t("Temperature")} /></div>
          )}
          <div className={classes.shelf} aria-hidden>
            {/* So viele Bilder wie Ausbaustufen, ab Stufe 3 ein Bild mit Zahl */}
            {r.own.flatMap((n, i) => {
              const level = r.up[i];
              if (!n) return [];
              if (level < 3) return Array.from({ length: Math.max(1, level) }, (_, k) => <DevicePicture key={`${i}-${k}`} i={i} size={28} />);
              return [<span key={i} className={classes.stack} data-level={level}><DevicePicture i={i} size={28} /><b>x{level}</b></span>];
            })}
          </div>
        </div>

        <Stack gap={8}>
          {can && (
            <Group justify="space-between" mih={30}>
              <Tooltip multiline w={270} zIndex={500} label={`${t("Whoever clicks too evenly or for very long without a break overheats the processor. Clicks only count again after a click on the fan. Production goes on.")}${host ? "" : ` ${t("Only the person who invited can switch this.")}`}`}>
                <div><Switch size="xs" checked={!!r.guard} disabled={!host} onChange={(e) => c.act("s", e.currentTarget.checked ? 1 : 0)} label={t("Auto-clicker protection")} /></div>
              </Tooltip>
              {r.start > 0 && <SaveButton
                id={game.id} game="clicker" suggestion={t("Factory generation {{n}}", { n: r.gens + 1 })} onOpen={c.sync}
                hint={t("You can continue the saved factory from the friends menu or in any chat: Play a game. It stands still until then and stays even if the chat is deleted. While you play, it is also saved automatically every 10 minutes.")}
              />}
            </Group>
          )}
          <SegmentedControl
            size="xs" fullWidth value={tab} onChange={(x) => setTab(String(x))}
            data={[{ value: "devices", label: t("Devices") }, { value: "research", label: t("Research") }, { value: "patents", label: `${t("Patents")}${free ? ` (${big(free)})` : ""}` }, { value: "goals", label: t("Goals") }]}
          />
          {tab === "devices" && (
            <>
              <Group gap="xs" justify="space-between">
                <Text size="xs" c="dimmed">{t("Buy at once")}</Text>
                <SegmentedControl size="xs" value={amount} onChange={(x) => setAmount(String(x))} data={[{ value: "1", label: "1" }, { value: "10", label: "10" }, { value: "100", label: "100" }, { value: "max", label: t("Maximum") }]} />
              </Group>
              <div className={classes.list}>
                {CLICKER_DEVICES.slice(0, known).map((d, i) => {
                  const n = count(i);
                  const cost = clickerCost(r, i, n);
                  const up = clickerUpgrade(r, i);
                  const name = t(DEVICES[i]);
                  return (
                    <div key={d.id} className={classes.row} data-device={d.id}>
                      <Group gap={9} wrap="nowrap">
                        <DevicePicture i={i} size={38} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <Text size="sm" fw={600} lh={1.25}>{name}</Text>
                          <Text size="xs" c="dimmed">{r.own[i] ? t("{{n}} per second", { n: big(clickerDeviceRate(r, i), 1) }) : t("{{n}} per second each", { n: big(clickerUnitRate(r, i), 1) })}</Text>
                        </div>
                        <span className={classes.own}>{r.own[i]}</span>
                        <Button size="xs" w={112} px={6} disabled={!can || r.chips < cost} onClick={() => buy("b", i, n)} aria-label={t("Buy {{n}} × {{name}} for {{cost}} chips", { n, name, cost: big(cost) })}>
                          {n > 1 ? `${n} × ` : ""}{big(cost)}
                        </Button>
                      </Group>
                      {up && r.own[i] >= up.need ? (
                        <Button size="compact-xs" variant="light" color="orange" disabled={!can || r.chips < up.cost} onClick={() => buy("u", i)}>{t("Upgrade level {{n}}: twice as fast", { n: r.up[i] + 1 })} · {big(up.cost)}</Button>
                      ) : up && r.own[i] > 0 ? (
                        <Group gap={6} wrap="nowrap">
                          <Progress size={4} color="orange" value={(r.own[i] / up.need) * 100} style={{ flex: 1 }} aria-hidden />
                          <Text size="10px" c="dimmed">{t("Upgrade from {{n}}", { n: up.need })}</Text>
                        </Group>
                      ) : null}
                    </div>
                  );
                })}
                {known < CLICKER_DEVICES.length && (
                  <div className={classes.row}>
                    <Group gap={9} wrap="nowrap"><DevicePicture i={known} size={38} hidden /><Text size="sm" c="dimmed">{t("Coming soon")} · {big(CLICKER_DEVICES[known].cost)}</Text></Group>
                  </div>
                )}
              </div>
            </>
          )}
          {tab === "research" && <Research r={r} can={can} buy={buy} big={big} lang={lang} />}
          {tab === "patents" && (
            <div className={classes.list}>
              <div className={classes.row}>
                <Text size="sm" fw={600}>{t("New generation")}</Text>
                <Text size="xs" c="dimmed">{t("Start over and get patents for all chips you have ever made. Each patent gives 8 % more for good.")}</Text>
                <Text size="sm">{t("Patents")}: <b>{big(r.patents)}</b> (+{big(r.patents * 8)} %) · {t("free")}: <b>{big(free)}</b></Text>
                <Button size="xs" disabled={!can || !patents} onClick={nextGeneration}>{patents ? t("New generation (patents: +{{n}})", { n: big(patents) }) : t("Next patent at {{n}} chips made", { n: big(clickerNextPatent(r)) })}</Button>
              </div>
              <Text size="xs" c="dimmed">{t("{{n}} of {{max}} patent improvements", { n: r.perks.length, max: CLICKER_PERKS.length })}</Text>
              {PERK_ORDER.filter((i) => !r.perks.includes(i)).concat(PERK_ORDER.filter((i) => r.perks.includes(i))).map((i) => [CLICKER_PERKS[i], i] as const).map(([p, i]) => (
                <div key={p.id} className={classes.row} data-done={r.perks.includes(i) || undefined}>
                  <Group gap={9} wrap="nowrap">
                    <div style={{ flex: 1 }}>
                      <Text size="sm" fw={600}>{t(PERKS[p.id][0])}</Text>
                      <Text size="xs" c="dimmed">{t(PERKS[p.id][1])}</Text>
                    </div>
                    {clickerHas(r, p.id) ? <Text size="lg" c="green" fw={700} aria-label={t("Active")}>✓</Text> : (
                      <Button size="xs" w={106} px={6} color="violet" disabled={!can || free < p.cost} onClick={() => buy("x", i)}>{t("Patents")}: {big(p.cost)}</Button>
                    )}
                  </Group>
                </div>
              ))}
            </div>
          )}
          {tab === "goals" && (
            <div className={classes.list}>
              <Text size="xs" c="dimmed">{t("{{n}} of {{max}} goals reached, each gives 1 % more", { n: r.goals.length, max: CLICKER_GOALS.length })}</Text>
              <div className={classes.goals}>
                {CLICKER_GOALS.map(([kind, n], i) => (
                  <div key={`${kind}${n}`} data-on={r.goals.includes(i) || undefined}>
                    {r.goals.includes(i) ? "🏅 " : ""}{goalText(i)}
                    {!r.goals.includes(i) && <Progress mt={3} size={3} value={Math.min(100, (clickerGoalValue(r, kind) / n) * 100)} aria-hidden />}
                  </div>
                ))}
              </div>
              <Text size="xs" c="dimmed">
                {t("Made in total")}: {big(r.total)} · {t("Clicks")}: {big(r.clicks)} · {t("Golden clicks")}: {big(r.gold)} · {t("Generation")}: {r.gens + 1}
              </Text>
            </div>
          )}
        </Stack>
      </div>
    </Stack>
  );
}

function useLatest<T>(value: T) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}

function Research({ r, can, buy, big, lang }: { r: ClickerRun; can: boolean; buy: (kind: ClickerStep[0], a?: number) => void; big: (n: number) => string; lang: string }) {
  const { t } = useTranslation();
  const node = clickerNodeCost(r);
  const click = clickerClickUpgrade(r);
  const open = CLICKER_LABS.map((_, i) => i).filter((i) => !r.labs?.includes(i));
  // Wie bei den Geräten: was bald erreichbar ist, und das nächste als Schatten
  const near = open.filter((i, k) => k === 0 || r.made >= clickerLabCost(r, i) * 0.1);
  const next = open.find((i) => !near.includes(i));
  const effect = (i: number) => {
    const l = CLICKER_LABS[i];
    const text = LABS[l.id][1];
    if (text) return t(text);
    if (l.kinds) return t("{{a}} and {{b}} make {{x}} times as many chips", { a: t(DEVICES[l.kinds[0]]), b: t(DEVICES[l.kinds[1]]), x: l.x!.toLocaleString(lang) });
    return l.click ? t("{{x}} times as many chips per click", { x: l.x!.toLocaleString(lang) }) : t("Everything makes {{x}} times as many chips", { x: l.x!.toLocaleString(lang) });
  };
  return (
    <div className={classes.list}>
      <div className={classes.row}>
        <Text size="sm" fw={600}>{t("Smaller structures")}</Text>
        <Text size="xs" c="dimmed">{t("The finer the lines on the chip, the more fit on a wafer: 30 % more chips per step.")}</Text>
        <div className={classes.nodes}>
          {CLICKER_NODES.map((n, i) => <span key={n} data-on={i < r.node || undefined} data-now={i === r.node || undefined}>{nodeText(n, lang)}</span>)}
        </div>
        {node === null ? <Text size="xs" c="green">{t("Everything researched")}</Text> : (
          <Button size="xs" disabled={!can || r.chips < node} onClick={() => buy("p")}>{t("Research {{name}}", { name: nodeText(CLICKER_NODES[r.node + 1], lang) })} · {big(node)}</Button>
        )}
      </div>
      <div className={classes.row}>
        <Text size="sm" fw={600}>{t("Better clicking")} ({r.click}/{CLICKER_CLICKS.length})</Text>
        <Text size="xs" c="dimmed">{t("Twice as many chips per click, plus 1 % of your production per level.")}</Text>
        {!click ? <Text size="xs" c="green">{t("Everything researched")}</Text> : r.clicks < click.need ? (
          <>
            <Progress size={4} color="orange" value={(r.clicks / click.need) * 100} aria-hidden />
            <Text size="xs" c="dimmed">{t("From {{n}} clicks (now {{m}})", { n: big(click.need), m: big(r.clicks) })}</Text>
          </>
        ) : (
          <Button size="xs" color="orange" disabled={!can || r.chips < click.cost} onClick={() => buy("k")}>{t("Improve clicking")} · {big(click.cost)}</Button>
        )}
      </div>
      <Text size="sm" fw={600} mt={4}>{t("Research projects")} ({r.labs?.length ?? 0}/{CLICKER_LABS.length})</Text>
      <Text size="xs" c="dimmed">{clickerHas(r, "archive") ? t("Finished projects are kept in a new generation.") : t("Projects last until the next generation.")}</Text>
      {near.map((i) => (
        <div key={i} className={classes.row} data-lab={CLICKER_LABS[i].id}>
          <Group gap={9} wrap="nowrap">
            <div style={{ flex: 1, minWidth: 0 }}>
              <Text size="sm" fw={600}>{t(LABS[CLICKER_LABS[i].id][0])}</Text>
              <Text size="xs" c="dimmed">{effect(i)}</Text>
            </div>
            <Button size="xs" w={112} px={6} disabled={!can || r.chips < clickerLabCost(r, i)} onClick={() => buy("r", i)} aria-label={`${t("Research {{name}}", { name: t(LABS[CLICKER_LABS[i].id][0]) })} · ${big(clickerLabCost(r, i))}`}>{big(clickerLabCost(r, i))}</Button>
          </Group>
        </div>
      ))}
      {next !== undefined && <div className={classes.row}><Text size="sm" c="dimmed">{t("Coming soon")} · {big(clickerLabCost(r, next))}</Text></div>}
      {!!r.labs?.length && (
        <div className={classes.goals}>
          {[...r.labs].sort((a, b) => a - b).map((i) => <div key={i} data-on><b>✓ {t(LABS[CLICKER_LABS[i].id][0])}</b><br />{effect(i)}</div>)}
        </div>
      )}
    </div>
  );
}
