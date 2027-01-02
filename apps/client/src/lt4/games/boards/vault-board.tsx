// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Altgeld": links der Blick in den Tresor, rechts Ausbau, Betrieb, Album und Prämien.
import { lazy, ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { Alert, Button, Center, Group, Loader, SegmentedControl, Stack, Switch, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import {
  vtBag, vtDrone, vtDrones, vtEmpty, vtFactor, vtGateCost, vtGone, VT_GOALS, VT_KEYS, VT_LEVELS, vtMachine, VT_PERKS, VT_PIECES, vtPower, VT_RELICS, VtResult, VtRun, vtSite, VtStep, vtSums, vtSwing, vtToolCost,
  VT_TOOLS, vtTrack, VtTrack, VT_TRACKS, vtTube, vtUp, vtUpCost, vtVortex, vtOverload, vtRally,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { formatBig } from "../big-number";
import { SEAT_COLORS } from "../catalog";
import { playSound } from "../game-sound";
import { SeatChips } from "../parts";
import { SaveButton } from "../tycoon-saves";
import { useVault } from "../use-vault";
import { GOALS, LEVELS, PERKS, RELICS, TOOLS, TRACKS } from "./vault-names";
import classes from "./vault.module.css";

const VaultView = lazy(() => import("./vault-view"));
const AUTO_KEY = "lt4-vault-auto";
const FINE_KEY = "lt4-vault-fine";
const touch = () => window.matchMedia?.("(pointer: coarse)").matches ?? false;
/** Tätigkeiten der Person selbst; der Rest steht unter „Betrieb“ */
const OWN: VtTrack[] = ["grip", "swing", "bag", "boots", "reach", "luck", "vortex"];
const PLANT: VtTrack[] = ["machine", "pay", "drones", "rotor", "overload", "rally"];

function clockText(ms: number) {
  const s = Math.ceil(ms / 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
type Big = (n: number, small?: number) => string;

export function VaultBoard(props: BoardProps) {
  const { t, i18n } = useTranslation();
  const { view, game, seat, nameOf } = props;
  const big: Big = (n, small = 0) => formatBig(n, i18n.language, small);
  const info = (i: number) => `${big(view.stats[i].pieces)}${view.seats[i].done ? (view.seats[i].time !== null ? ` ✓ ${clockText(view.seats[i].time)}` : " ✓") : ""}`;
  return (
    <Stack gap="xs">
      {game.seats.length > 1 && !view.coop && <SeatChips game={game} turn={null} nameOf={nameOf} info={info} />}
      {seat !== null && view.own ? <Vault {...props} big={big} /> : (
        <Text size="sm" c="dimmed" ta="center">
          {t("A vault is being emptied here. The numbers show how many coins and banknotes are gone.")}{view.coop ? ` ${big(view.stats[0].pieces)}` : ""}
        </Text>
      )}
    </Stack>
  );
}

function Vault({ view, game, seat, myTurn, busy, move, nameOf, clockOffset, big }: BoardProps & { big: Big }) {
  const { t } = useTranslation();
  const me = view.coop ? seat! : 0;
  const [tab, setTab] = useState("tools");
  const [auto, setAuto] = useState(() => (localStorage.getItem(AUTO_KEY) ?? (touch() ? "on" : "off")) === "on");
  const [fine, setFine] = useState(() => localStorage.getItem(FINE_KEY) === "on");
  const spot = useRef<[number, number, number, number] | null>(null);
  const [news, setNews] = useState<{ id: number; text: string } | null>(null);
  const [greeting, setGreeting] = useState(true);
  const [began, setBegan] = useState(() => view.own.all.done[0] > 0);
  const ids = useRef(0);
  const hold = useRef(false);
  const vortex = useRef(() => {});
  const goalText = (g: number) => t(GOALS[VT_GOALS[g][0]], { n: big(VT_GOALS[g][1]) });

  const onResult = (r: VtResult, step: VtStep) => {
    const texts: string[] = [];
    if (step[0] === "s") playSound(r.gold ? "powerup" : "slide");
    if (step[0] === "w") playSound("launch");
    if (r.gold) texts.push(t("Golden grab: +{{n}} tokens", { n: big(r.gold) }));
    if (r.drop) {
      playSound("coin");
      setBegan(true);
    }
    if (step[0] === "f") {
      playSound("good");
      texts.push(r.relic >= 0 ? `${RELICS[r.relic][0]} ${t(RELICS[r.relic][1])} (+${big(r.prize)})` : t("Lost item found again: +{{n}} tokens", { n: big(r.prize) }));
    }
    if (r.goals.length) {
      playSound("good");
      texts.push(`🏅 ${r.goals.map(goalText).join(", ")}`);
    }
    if (texts.length) setNews({ id: ++ids.current, text: texts.join(" · ") });
  };
  const c = useVault({ view, me, busy, active: myTurn, others: game.seats.length > 1, clockOffset, send: move, onResult });
  useEffect(() => {
    if (!news) return;
    const timer = window.setTimeout(() => setNews(null), 4500);
    return () => clearTimeout(timer);
  }, [news]);

  const r = c.run;
  const now = c.clock();
  const p = r.people[me];
  const can = myTurn && !c.over;
  const load = p.bag[0] + p.bag[1];
  const max = vtBag(r);
  const sums = vtSums(r);
  const gone = vtGone(r);
  const free = r.keys - r.spent;
  const buy = (kind: VtStep[0], a?: number) => playSound(c.act(kind, a) ? "done" : "error");
  const toggle = () => {
    localStorage.setItem(AUTO_KEY, auto ? "off" : "on");
    setAuto(!auto);
  };
  const refineView = () => {
    localStorage.setItem(FINE_KEY, fine ? "off" : "on");
    setFine(!fine);
  };
  const ability = (kind: "overload" | "rally") => c.act(kind === "overload" ? "b" : "y") && playSound("powerup");
  const next = () =>
    modals.openConfirmModal({
      title: t("Unlock the golden door?"),
      children: <Text size="sm">{t("Behind it lies the next vault, full to the brim with another million pieces. Tokens, tools and upgrades start over. You get {{n}} golden keys for lasting rewards. Album and goals stay.", { n: VT_KEYS })}</Text>,
      labels: { confirm: t("Unlock"), cancel: t("Not yet") },
      zIndex: 450,
      onConfirm: () => c.act("n") && playSound("done"),
    });
  const hint = !can ? "" : !began
    ? touch() ? t("Left finger: walk. Right finger: look around. Bring the coins to the hopper behind you.") : t("Click into the picture and hold the mouse button to grab. Walk with W A S D. Bring the coins to the hopper behind you. Esc releases the mouse.")
    : load >= max ? t("Your bag is full. Walk to the hopper or to a delivery shaft.") : "";

  /** Knopf einer Sonderfähigkeit mit Wartezeit */
  const move3 = (id: "vortex" | "overload" | "rally", key: string, ready: number, until: number, press: () => void) => {
    if (!vtUp(r, id)) return null;
    const wait = Math.max(0, ready - now);
    const on = until > now;
    return (
      <button type="button" className={classes.move} disabled={!can || (wait > 0 && !on)} data-on={on || undefined} onClick={press} title={t(TRACKS[id][2])}>
        <span>{TRACKS[id][0]}</span>{on ? clockText(until - now) : wait ? clockText(wait) : `${t(TRACKS[id][1])}${touch() ? "" : ` (${key})`}`}
      </button>
    );
  };

  return (
    <>
      {greeting && c.away > 0 && (
        <Alert color="green" p="xs" withCloseButton onClose={() => setGreeting(false)} closeButtonLabel={t("Close")}>
          {t("While you were away your drones and machines cleared {{n}} pieces.", { n: big(c.away) })}
        </Alert>
      )}
      <div className={classes.layout}>
        <div className={classes.stage} data-left={r.left} data-gone={gone}>
          <Suspense fallback={<Center h="100%"><Loader color="yellow" /></Center>}>
            <VaultView
              key={fine ? "fine" : "plain"} fine={fine} spot={spot}
              now={c.now} clock={c.clock} me={me} coop={view.coop} can={can} auto={auto} hold={hold} act={c.act} vortex={vortex}
              mates={view.coop ? game.seats.flatMap((_, i) => (i === seat || view.seats[i].done ? [] : [{ i, name: nameOf(i), color: SEAT_COLORS[i] }])) : []}
              onKey={(k) => (k === "auto" ? toggle() : k === "fine" ? refineView() : ability(k))}
            />
          </Suspense>
          <div className={classes.top}>
            <div className={classes.left}>{(VT_PIECES - gone).toLocaleString()}</div>
            <Text size="xs">{t("pieces left in vault no. {{n}}", { n: r.no + 1 })} · {t("{{n}} of 1 billion talers cleared", { n: big(r.worth) })}</Text>
            <div className={classes.bar} role="progressbar" aria-label={t("Cleared")} aria-valuenow={Math.floor(gone / 10_000)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${(gone / VT_PIECES) * 100}%` }} /></div>
            {c.left !== null && <Text size="sm" fw={700}>⏱ {clockText(c.left)}</Text>}
            {view.goal > 0 && view.goal < VT_PIECES && <Text size="xs">{t("Goal")}: {big(gone)} / {big(view.goal)}</Text>}
          </div>
          <div className={classes.money}><b data-money={r.money}>🎫 {big(r.money)}</b><Text size="xs">{t("Vault tokens")}</Text></div>
          {news && <div key={news.id} className={classes.news} aria-live="polite">{news.text}</div>}
          {hint && <div className={classes.hint}>{hint}</div>}
          <div className={classes.bottom}>
            <div className={classes.bag} data-full={load >= max || undefined}>
              🎒 {big(load)} / {big(max)}
              <div className={classes.bar}><i style={{ width: `${Math.min(100, (load / max) * 100)}%` }} /></div>
              <Text size="10px">{t("Furnace")}: {big(r.hop[0])} · {t("Confetti mill")}: {big(r.hop[1])}</Text>
            </div>
            <div className={classes.moves}>
              {move3("vortex", "Q", p.vortex, 0, () => vortex.current())}
              {move3("overload", "E", r.overAt, r.over, () => ability("overload"))}
              {move3("rally", "R", r.rallyAt, r.rally, () => ability("rally"))}
              <button type="button" className={classes.move} data-on={auto || undefined} aria-pressed={auto} onClick={toggle} title={t("Grabs on its own whenever you look at money")}>
                <span>🔁</span>{t("Auto grab")}{touch() ? "" : " (F)"}
              </button>
              {touch() && !auto && (
                <button
                  type="button" className={`${classes.move} ${classes.grab}`} onPointerDown={() => (hold.current = true)} onPointerUp={() => (hold.current = false)} onPointerCancel={() => (hold.current = false)}
                  onPointerLeave={() => (hold.current = false)} onContextMenu={(e) => e.preventDefault()}
                >
                  <span>✋</span>{t("Grab")}
                </button>
              )}
            </div>
          </div>
        </div>

        <Stack gap={8}>
          <Group justify="space-between" gap="xs">
            <Switch
              size="sm" checked={fine} onChange={refineView} label={`${t("High detail")}${touch() ? "" : " (G)"}`}
              title={t("Sharper picture with shadows, shiny metal and finer coins. Only for you on this device. Needs a good graphics card.")}
            />
            {can && r.start > 0 && (
              <SaveButton
                id={game.id} game="vault" suggestion={t("Vault no. {{n}}", { n: r.no + 1 })} onOpen={c.sync}
                hint={t("You can continue the saved vault from the friends menu or in any chat: Play a game. It stands still until then and stays even if the chat is deleted. While you play, it is also saved automatically every 10 minutes.")}
              />
            )}
          </Group>
          {vtEmpty(r) && <Button color="yellow" c="dark.9" size="md" disabled={!can} onClick={next}>🔑 {t("Unlock the golden door")}</Button>}
          <SegmentedControl
            size="xs" fullWidth value={tab} onChange={(x) => setTab(String(x))}
            data={[{ value: "tools", label: t("Tools") }, { value: "plant", label: t("Machines") }, { value: "album", label: t("Album") }, { value: "keys", label: `${t("Keys")}${free ? ` (${free})` : ""}` }]}
          />
          <div className={classes.list}>
            {tab === "tools" && <Tools r={r} can={can} big={big} buy={buy} />}
            {tab === "plant" && <Plant r={r} sums={sums} can={can} big={big} buy={buy} />}
            {tab === "album" && <Album r={r} big={big} goalText={goalText} />}
            {tab === "keys" && <Keys r={r} can={can} buy={buy} />}
          </div>
        </Stack>
      </div>
    </>
  );
}

interface Tab {
  r: VtRun;
  can: boolean;
  big: Big;
  buy: (kind: VtStep[0], a?: number) => void;
}
function Row({ icon, name, level, text, extra, done, children }: { icon: string; name: string; level?: string; text: string; extra?: ReactNode; done?: boolean; children?: ReactNode }) {
  return (
    <div className={classes.row} data-done={done || undefined}>
      <Group gap={9} wrap="nowrap">
        <span className={classes.icon} aria-hidden>{icon}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text size="sm" fw={600} lh={1.25}>{name}{level && <Text span size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}> {level}</Text>}</Text>
          <Text size="xs" c="dimmed" lh={1.3}>{text}</Text>
        </div>
        {children}
      </Group>
      {extra}
    </div>
  );
}
function Price({ cost, name, money, can, big, onClick, free }: { cost: number | null; name: string; money: number; can: boolean; big: Big; onClick: () => void; free?: string }) {
  const { t } = useTranslation();
  if (cost === null) return <Text size="lg" c="green" fw={700} aria-label={t("Fully upgraded")}>✓</Text>;
  return <Button size="xs" w={84} px={4} style={{ flex: "none" }} disabled={!can || money < cost} onClick={onClick} aria-label={t("Buy {{name}} for {{cost}} tokens", { name, cost: big(cost) })}>{cost ? big(cost) : free ?? t("Free")}</Button>;
}
function Upgrade({ id, r, can, big, buy, value }: Tab & { id: VtTrack; value?: string }) {
  const { t } = useTranslation();
  const i = vtTrack(id);
  const name = t(TRACKS[id][1]);
  return (
    <Row icon={TRACKS[id][0]} name={name} level={`${r.up[i]}/${VT_TRACKS[i].max}`} text={`${t(TRACKS[id][2])}${value ? ` · ${value}` : ""}`}>
      <Price cost={vtUpCost(r, i)} name={name} money={r.money} can={can} big={big} onClick={() => buy("u", i)} />
    </Row>
  );
}

function Tools(p: Tab) {
  const { t } = useTranslation();
  const { r, can, big, buy } = p;
  const n = Math.min(r.tool + 1, VT_TOOLS.length - 1);
  const sec = (ms: number) => t("{{n}} s", { n: (ms / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 }) });
  const values: Partial<Record<VtTrack, string>> = {
    grip: t("now {{n}} pieces", { n: big(vtPower(r)) }), swing: sec(vtSwing(r)), bag: big(vtBag(r)), vortex: vtUp(r, "vortex") ? sec(vtVortex(r).ms) : undefined,
  };
  return (
    <>
      <Row icon={TOOLS[n][0]} name={t(TOOLS[n][1])} text={r.tool === n ? t("The best tool there is") : t("Grabs {{n}} times as much as: {{name}}", { n: (VT_TOOLS[n].power / VT_TOOLS[r.tool].power).toLocaleString(undefined, { maximumFractionDigits: 1 }), name: t(TOOLS[r.tool][1]) })}>
        <Price cost={vtToolCost(r)} name={t(TOOLS[n][1])} money={r.money} can={can} big={big} onClick={() => buy("t")} />
      </Row>
      {OWN.map((id) => <Upgrade key={id} id={id} {...p} value={values[id]} />)}
    </>
  );
}

function Plant(p: Tab & { sums: number[] }) {
  const { t } = useTranslation();
  const { r, sums, can, big, buy } = p;
  const drones = vtDrones(r);
  const site = vtSite(r, sums);
  const gate = vtGateCost(r);
  const values: Partial<Record<VtTrack, string>> = {
    machine: t("{{n}} per second", { n: big(vtMachine(r), 1) }), pay: `× ${vtFactor(r).toLocaleString(undefined, { maximumFractionDigits: 2 })}`, rotor: t("{{n}} per second", { n: big(vtDrone(r) * drones, 1) }),
    overload: vtUp(r, "overload") ? `× ${vtOverload(r).x.toLocaleString()}` : undefined, rally: vtUp(r, "rally") ? `× ${vtRally(r).x}` : undefined,
  };
  return (
    <>
      {gate !== null && (
        <Row icon="🚪" name={`${t("Open level {{n}}", { n: r.open + 2 })}: ${t(LEVELS[r.open + 1])}`} text={gate ? t("{{n}} times as much money per piece", { n: big(VT_LEVELS[r.open + 1].parts[0].value / VT_LEVELS[r.open].parts[0].value) }) : t("There is nothing left up here, so this door opens for free.")}>
          <Price cost={gate} name={t(LEVELS[r.open + 1])} money={r.money} can={can} big={big} onClick={() => buy("g")} />
        </Row>
      )}
      {VT_LEVELS.slice(0, r.open + 1).map((l, i) => i).reverse().map((i) => (
        <Row
          key={i} icon={VT_LEVELS[i].parts.length > 1 ? "💰" : VT_LEVELS[i].parts[0].kind ? "💵" : "🪙"} done={!sums[i]} name={`${i + 1}. ${t(LEVELS[i])}`}
          text={sums[i] ? t("{{n}} pieces left", { n: big(sums[i]) }) : t("Empty")}
          extra={drones > 0 && sums[i] > 0 && (
            <Button size="compact-xs" variant={site === i ? "filled" : "default"} disabled={!can || r.site === i} onClick={() => buy("o", i)}>🛸 {site === i ? t("Drones work here") : t("Send drones here")}</Button>
          )}
        >
          {!vtTube(r, i) && <Stack gap={0} align="center"><Text size="10px" c="dimmed">{t("Delivery shaft")}</Text><Price cost={VT_LEVELS[i].tube} name={t("Delivery shaft")} money={r.money} can={can} big={big} onClick={() => buy("r", i)} /></Stack>}
        </Row>
      ))}
      {PLANT.map((id) => <Upgrade key={id} id={id} {...p} value={values[id]} />)}
      <Text size="xs" c="dimmed">{t("Coins go into the furnace, banknotes into the confetti mill. You are paid as soon as the machines are done with them. A delivery shaft saves you the way back to the hopper.")}</Text>
    </>
  );
}

function Album({ r, big, goalText }: { r: VtRun; big: Big; goalText: (i: number) => string }) {
  const { t } = useTranslation();
  return (
    <>
      <Text size="xs" c="dimmed">{t("{{n}} of {{max}} lost items. They are buried in the hills, a pink light shows them once they stick out. Each gives 3 % more tokens. Every vault hides 15.", { n: r.relics.length, max: VT_RELICS })}</Text>
      <div className={classes.relics}>
        {RELICS.map(([icon, name], i) => <div key={name}><span aria-hidden style={r.relics.includes(i) ? undefined : { filter: "brightness(0)", opacity: 0.18 }}>{icon}</span>{r.relics.includes(i) ? t(name) : "?"}</div>)}
      </div>
      <Text size="xs" c="dimmed">{t("{{n}} of {{max}} goals reached, each gives 1 % more", { n: r.goals.length, max: VT_GOALS.length })}</Text>
      <div className={classes.goals}>{VT_GOALS.map((_, i) => <div key={i} data-on={r.goals.includes(i) || undefined}>{r.goals.includes(i) ? "🏅 " : ""}{goalText(i)}</div>)}</div>
      <Text size="xs" c="dimmed">
        {t("Coins")}: {big(r.all.done[0])} · {t("Banknotes")}: {big(r.all.done[1])} · {t("Emptied vaults: {{n}}", { n: r.all.vaults })}{r.all.best ? ` · ${t("Best time")}: ${clockText(r.all.best)}` : ""}
      </Text>
    </>
  );
}

function Keys({ r, can, buy }: { r: VtRun; can: boolean; buy: Tab["buy"] }) {
  const { t } = useTranslation();
  const free = r.keys - r.spent;
  return (
    <>
      <Text size="xs" c="dimmed">{t("Once a vault is completely empty, you unlock the golden door and get {{n}} golden keys. Rewards stay for all further vaults.", { n: VT_KEYS })}</Text>
      <Text size="sm">🔑 {t("Free keys")}: <b>{free}</b></Text>
      {VT_PERKS.map((x, i) => (
        <Row key={x.id} icon="🔑" done={r.perks.includes(i)} name={t(PERKS[x.id][0])} text={t(PERKS[x.id][1])}>
          {r.perks.includes(i) ? <Text size="lg" c="green" fw={700} aria-label={t("Active")}>✓</Text> : <Button size="xs" w={76} px={4} color="violet" style={{ flex: "none" }} disabled={!can || free < x.cost} onClick={() => buy("x", i)}>🔑 {x.cost}</Button>}
        </Row>
      ))}
    </>
  );
}
