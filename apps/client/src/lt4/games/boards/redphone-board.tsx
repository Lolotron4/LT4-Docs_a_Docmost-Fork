// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Rotes Telefon": Lagezentrum mit Weltkarte. Oben Ansehen und Spannung, darunter Karte, Befehle und Lagebericht.
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Button, Checkbox, Group, SegmentedControl, Select, Text, Tooltip } from "@mantine/core";
import { useReducedMotion } from "@mantine/hooks";
import { useTranslation } from "react-i18next";
import {
  PHONE_CRISIS, PHONE_KINDS, PHONE_MAX_ORDERS, PHONE_ORDERS, PHONE_REGIONS, PHONE_SHIELD_HIT, PHONE_SHIELDS, PHONE_SITES, PHONE_SPACE, PHONE_STAGES, PHONE_STANCES, PHONE_WAVES,
  phoneCost, phoneCoupChance, phoneIncome, phoneLean, PhoneOrder, PhoneOrderKind, phoneOrderProblem, phonePlanProblem, phoneScore, phoneSpaceStep, phoneStake, PhoneStance, phoneStrike,
  phoneTension, phoneWarChance, phoneWarRisk, PhoneWorld,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { MapBox, useMapZoom } from "../use-map-zoom";
import { playSound, SoundName } from "../game-sound";
import { PHONE_SHAPES, PHONE_SPOTS } from "./redphone-map";
import { PHONE_NAMES, PHONE_NEWS } from "./redphone-texts";
import classes from "./redphone.module.css";

interface Report {
  a: number | null;
  k: string;
  r?: number;
  ok?: boolean;
  to?: number;
  n?: number;
}
interface WarView {
  wave: number;
  pop: [number[], number[]];
  silo: [boolean[], boolean[]];
  last: { hit: [number[], number[]]; shot: [number[], number[]]; lost: [number, number] } | null;
  peace: [boolean, boolean];
  launches: [number, number];
  plan: { hit: number[]; def: number[]; peace: boolean } | null;
}
interface View extends PhoneWorld {
  side: [number, number];
  mode: "cold" | "hot";
  ending: "none" | "fight";
  rounds: number;
  round: number;
  pres: [number, number];
  gain: [number, number];
  phase: "plan" | "crisis" | "war" | "end";
  report: Report[];
  lastCrisis: { r: number; stage: number; picks: [PhoneStance, PhoneStance]; out: string } | null;
  me: number | null;
  intel: [boolean, boolean];
  ready: [boolean, boolean];
  plan: PhoneOrder[] | null;
  leak: PhoneOrder[];
  crisis: { r: number; stage: number; pick: PhoneStance | null } | null;
  war: WarView | null;
}

const SIDES = ["USA", "USSR"];
const COLORS = ["var(--usa)", "var(--sov)"];
/** Kurs -3 … +3 */
const FILLS = ["#d6353c", "#a62a30", "#6b3133", "#31443a", "#24486f", "#2160b0", "#2f80ec"];
const fillOf = (c: number) => FILLS[c + 3];

const INFO: Record<PhoneOrderKind, { icon: string; name: string; about: string }> = {
  talk: { icon: "🤝", name: "Negotiate", about: "One step towards you" },
  aid: { icon: "📦", name: "Economic aid", about: "Two steps towards you" },
  coup: { icon: "🕶️", name: "Covert operation", about: "Two steps towards you if it works, otherwise −3 prestige" },
  base: { icon: "🪖", name: "Station troops", about: "Blocks enemy talks and aid, protects against coups and wars" },
  war: { icon: "⚔️", name: "Proxy war", about: "Three steps towards you if you win" },
  arms: { icon: "🚀", name: "Build missiles", about: "Superiority pays off in a crisis" },
  space: { icon: "🛰️", name: "Space program", about: "Prestige, above all for being first" },
  spy: { icon: "🔎", name: "Intelligence", about: "Enemy coups fail more often. Next round you see two enemy orders before you plan" },
  phone: { icon: "☎️", name: "Red telephone", about: "Lowers the tension, much more if both call" },
};
const VIEWS: Record<string, MapBox> = {
  world: [0, 0, 1000, 484], america: [40, 130, 640, 354], europe: [430, 100, 170, 126], orient: [540, 170, 150, 110], africa: [420, 200, 280, 206], asia: [630, 160, 340, 270],
};
const WAR_VIEW: MapBox = [90, 60, 790, 250];
const REGION_OF = PHONE_REGIONS.map((r) => r.id);
const STANCE: Record<PhoneStance, { icon: string; name: string }> = { yield: { icon: "🕊️", name: "Back down" }, firm: { icon: "🛡️", name: "Stand firm" }, push: { icon: "🔥", name: "Escalate" } };

function useNames() {
  const { i18n } = useTranslation();
  const lang = i18n.language?.startsWith("de") ? "de" : "en";
  return { name: (id: string) => PHONE_NAMES[id]?.[lang] ?? id, news: (id: string) => ({ title: PHONE_NEWS[id]?.title[lang] ?? id, text: PHONE_NEWS[id]?.text[lang] ?? "" }) };
}

/** Marke einer Region: Quadrat = Verbündeter der USA, Raute = Verbündeter der UdSSR, Kreis = offen. Zahl = Ansehen pro Runde. */
function Mark({ x, y, r, c, v }: { x: number; y: number; r: number; c: number; v: number }) {
  const shape = { fill: Math.abs(c) >= 2 ? "#04100c" : "#0d1d17", stroke: c > 0 ? "#6db1ff" : c < 0 ? "#ff8b80" : "#cfe9dd", strokeWidth: r * (Math.abs(c) >= 2 ? 0.3 : 0.15) };
  return (
    <>
      {c >= 2 ? <rect x={x - r * 0.9} y={y - r * 0.9} width={r * 1.8} height={r * 1.8} rx={r * 0.25} {...shape} />
        : c <= -2 ? <rect x={x - r * 0.85} y={y - r * 0.85} width={r * 1.7} height={r * 1.7} transform={`rotate(45 ${x} ${y})`} {...shape} />
        : <circle cx={x} cy={y} r={r * 0.9} {...shape} />}
      <text x={x} y={y} fontSize={r * 1.3} fill="#fff">{v}</text>
    </>
  );
}

function WorldMap({ view, map, picked, onPick, plan, flashes }: {
  view: View; map: ReturnType<typeof useMapZoom>; picked: number | null; onPick: (i: number) => void; plan: PhoneOrder[]; flashes: { r: number; a: number | null; key: string }[];
}) {
  const { t } = useTranslation();
  const { name } = useNames();
  const unit = map.box[2] / 1000;
  const order = REGION_OF.map((_, i) => i).filter((i) => i !== picked);
  if (picked !== null) order.push(picked);
  return (
    <svg className={classes.map} {...map.svg} data-map aria-label={t("World map")}>
      <g transform="scale(0.1)" strokeWidth={6 * unit ** 0.8}>
        <path d={PHONE_SHAPES.x} fill="#12241d" className={classes.shape} strokeOpacity={0.2} />
        <path d={PHONE_SHAPES.usa} fill="#1f66c4" className={classes.shape} />
        <path d={PHONE_SHAPES.sov} fill="#b32b31" className={classes.shape} />
        {order.map((i) => (
          <path key={i} d={PHONE_SHAPES[REGION_OF[i]]} fill={fillOf(view.c[i])} strokeWidth={(i === picked ? 22 : 6) * unit ** 0.8} className={`${classes.shape} ${classes.land} ${i === picked ? classes.picked : ""}`} onClick={() => onPick(i)} />
        ))}
      </g>
      {["usa", "sov"].map((id, side) => (
        <text key={id} className={classes.name} x={PHONE_SPOTS[id][0]} y={PHONE_SPOTS[id][1]} fontSize={18 * Math.max(unit, 0.4)} strokeWidth={4 * unit}>{t(SIDES[side])}</text>
      ))}
      {order.map((i) => {
        const [x, y] = PHONE_SPOTS[REGION_OF[i]];
        const reg = PHONE_REGIONS[i];
        // Ohne Zoom liegen die europäischen Länder dicht beieinander
        const r = Math.min(reg.area === "europe" ? 5 : 9, 17 * unit);
        const named = unit < (reg.area === "europe" ? 0.3 : 0.65);
        const mine = plan.filter((o) => o.r === i);
        const bases = [0, 1].filter((a) => view.b[i][a]);
        return (
          <g
            key={i} className={classes.mark} role="button" tabIndex={0} aria-pressed={i === picked} data-region={reg.id}
            aria-label={`${name(reg.id)}, ${courseText(t, view.c[i])}`}
            onClick={() => onPick(i)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              onPick(i);
            }}
          >
            {view.hot.includes(i) && <circle cx={x} cy={y} r={r * 1.75} strokeWidth={r * 0.32} className={classes.hot} />}
            <Mark x={x} y={y} r={i === picked ? r * 1.2 : r} c={view.c[i]} v={reg.v} />
            {bases.map((a, k) => (
              <g key={a} transform={`translate(${x + r * (1.5 + k * 1.3)} ${y - r * 1.1})`}>
                <path d={`M0 ${-r * 0.7}L${r * 0.65} ${r * 0.5}H${-r * 0.65}Z`} fill={a === 0 ? "#6db1ff" : "#ff8b80"} stroke="#04100c" strokeWidth={r * 0.12} />
                <text y={r * 0.1} fontSize={r * 0.8} fill="#04100c">{view.b[i][a]}</text>
              </g>
            ))}
            {mine.map((o, k) => <text key={o.t} x={x + (k - (mine.length - 1) / 2) * r * 1.9} y={y - r * 2.1} fontSize={r * 1.7}>{INFO[o.t].icon}</text>)}
            {named && <text className={classes.name} x={x} y={y + r * 1.9} fontSize={12 * unit} strokeWidth={3.5 * unit}>{name(reg.id).replace(/(, | und | and ).*/, " +")}</text>}
          </g>
        );
      })}
      {flashes.map((f) => {
        const [x, y] = PHONE_SPOTS[REGION_OF[f.r]];
        return <circle key={f.key} cx={x} cy={y} r={46 * Math.max(unit, 0.3)} strokeWidth={5 * unit} stroke={f.a === 0 ? "#6db1ff" : f.a === 1 ? "#ff8b80" : "#ffc043"} className={classes.flash} />;
      })}
    </svg>
  );
}

type T = ReturnType<typeof useTranslation>["t"];
const courseText = (t: T, c: number): string =>
  c === 0 ? t("Undecided") : t(Math.abs(c) === 1 ? "Leans towards the {{side}}" : Math.abs(c) === 2 ? "Ally of the {{side}}" : "Firm ally of the {{side}}", { side: t(SIDES[c > 0 ? 0 : 1]) });

function Header({ view, nameOf }: { view: View; nameOf: (s: number) => string }) {
  const { t } = useTranslation();
  const money = (a: number) => {
    const x = phoneIncome(view, a);
    return t("Income: {{home}} at home + {{allies}} from allies − {{upkeep}} for troops", x);
  };
  const box = (a: number) => (
    <div className={`${classes.box} ${a ? `${classes.sov} ${classes.right}` : classes.usa}`} data-side={a}>
      <Text size="sm" fw={700} truncate>{t(SIDES[a])} · {nameOf(view.side.indexOf(a))}</Text>
      {view.mode === "cold" && (
        <>
          <div className={classes.big}>{view.pres[a]} <span className={classes.small}>{t("Prestige")}{view.gain[a] ? ` (+${view.gain[a]})` : ""}</span></div>
          <Tooltip label={money(a)} withArrow zIndex={450} multiline maw={280}>
            <div className={classes.small} tabIndex={0}>💰 {view.money[a]} · 🚀 {phoneStrike(view, a)} · 🛰️ {phoneSpaceStep(view.space[a])}/{PHONE_SPACE.length}</div>
          </Tooltip>
        </>
      )}
      {view.war && <div className={classes.small}>👥 {total(view.war.pop[a])} {t("million people")} · 🚀 {view.war.launches[a]}</div>}
    </div>
  );
  return (
    <div className={classes.top}>
      {box(0)}
      <div className={classes.box}>
        <Group justify="space-between" gap={4}>
          <Text size="sm" fw={700}>{view.phase === "war" || view.mode === "hot" ? t("Red alert") : view.year}</Text>
          {view.war ? (
            <span className={classes.small}>{t("Wave {{n}} of {{max}}", { n: Math.min(view.war.wave, PHONE_WAVES), max: PHONE_WAVES })}</span>
          ) : <span className={classes.small}>{t("Round {{n}} of {{max}}", { n: view.round + 1, max: view.rounds })}</span>}
        </Group>
        <div className={classes.gauge} role="meter" aria-valuenow={view.war ? 100 : view.ten} aria-valuemin={0} aria-valuemax={100} aria-label={t("World tension")}>
          <b style={{ left: `${PHONE_CRISIS}%` }} />
          <i style={{ left: `${view.war ? 100 : view.ten}%` }} />
        </div>
        <span className={classes.small}>{t("World tension")}: <b>{view.war ? 100 : view.ten}</b> · {t("crisis from {{n}}", { n: PHONE_CRISIS })}</span>
      </div>
      {box(1)}
    </div>
  );
}
const total = (a: number[]) => Math.round(a.reduce((x, y) => x + y, 0) * 10) / 10;

function useReportText() {
  const { t } = useTranslation();
  const { name } = useNames();
  return (e: Report): string => {
    const place = e.r === undefined ? "" : name(REGION_OF[e.r]);
    const now = e.to === undefined || e.r === undefined ? "" : ` → ${courseText(t, e.to)}`;
    switch (e.k) {
      case "spy": return e.ok ? t("Intelligence is listening in. Next round it sees two enemy orders.") : t("Both intelligence services watch each other, nobody learns anything.");
      case "phones": return t("Both sides pick up the red telephone: tension falls sharply, +{{n}} prestige each, one missile less each.", { n: e.n });
      case "phone": return t("Calls on the red telephone, nobody calls back.");
      case "base": return t("Troops arrive: {{place}} (now {{n}})", { place, n: e.n });
      case "blocked": return t("Talks blocked by enemy troops: {{place}}", { place });
      case "talk": return (e.ok ? t("Negotiations succeed: {{place}}", { place }) : t("Negotiations lead nowhere: {{place}}", { place })) + now;
      case "aid": return (e.ok ? t("Aid arrives: {{place}}", { place }) : t("Aid fizzles out: {{place}}", { place })) + now;
      case "coup": return t("Covert operation succeeds: {{place}}", { place }) + now;
      case "exposed": return t("Covert operation exposed: {{place}}, {{n}} prestige", { place, n: e.n });
      case "war": return (e.ok ? t("Proxy war won: {{place}}", { place }) : t("Proxy war lost: {{place}}", { place })) + now;
      case "arms": return t("New missiles, arsenal now {{n}}", { n: e.n });
      case "space": return e.ok ? t("First in space: {{step}}, +{{n}} prestige", { step: name(PHONE_SPACE[e.to!].id), n: e.n }) : t("The space program is making progress.");
      case "space2": return t("Catches up in space: {{step}}, +{{n}} prestige", { step: name(PHONE_SPACE[e.to!].id), n: e.n });
      default: return e.k;
    }
  };
}
const REPORT_ICON: Record<string, string> = { phones: "☎️", exposed: "🚨", blocked: "⛔", space2: "🛰️" };
const soundOf = (e: Report): SoundName =>
  (({ war: "cannon", base: "step", exposed: "error", coup: "zap", blocked: "error", space: "launch", space2: "launch", arms: "push", phone: "turn", phones: "done", spy: "scan" }) as Record<string, SoundName>)[e.k] ?? (e.ok ? "good" : "tick");

function ReportList({ view, shown }: { view: View; shown: number }) {
  const { t } = useTranslation();
  const text = useReportText();
  const { name } = useNames();
  const last = view.lastCrisis;
  const outcome = last && {
    calm: t("Both sides back down, the world breathes again."),
    usa: t("The {{side}} back down.", { side: t(SIDES[1]) }), sov: t("The {{side}} back down.", { side: t(SIDES[0]) }),
    stage: t("Nobody gives in. The crisis escalates."), step: t("Both sides secretly withdraw at the last moment."), war: t("Nobody gives in. The missiles are launched."),
  }[last.out];
  return (
    <div className={classes.report} aria-live="polite" data-report>
      {view.report.slice(0, shown).map((e, i) => (
        <div key={i}>
          <span aria-hidden>{REPORT_ICON[e.k] ?? INFO[e.k as PhoneOrderKind]?.icon} </span>
          {e.a !== null && <b style={{ color: COLORS[e.a] }}>{t(SIDES[e.a])}: </b>}
          {text(e)}
        </div>
      ))}
      {last && shown >= view.report.length && (
        <div>
          🚨 <b>{t("Crisis")}: {name(REGION_OF[last.r])}. </b>
          {[0, 1].map((a) => `${t(SIDES[a])}: ${t(STANCE[last.picks[a]].name)}`).join(" · ")}. {outcome}
        </div>
      )}
    </div>
  );
}

/** Zeigt den Lagebericht Eintrag für Eintrag; beim Öffnen des Fensters ist alles sofort da */
function useReplay(view: View) {
  const still = useReducedMotion();
  const id = `${view.round}:${view.phase === "crisis" || view.phase === "war" || view.phase === "end"}:${view.report.length}`;
  const [state, setState] = useState({ id, n: view.report.length });
  const n = state.id === id ? state.n : 0;
  useEffect(() => {
    if (state.id !== id) {
      setState({ id, n: still ? view.report.length : 0 });
      return;
    }
    if (n >= view.report.length) return;
    const timer = window.setTimeout(() => {
      playSound(soundOf(view.report[n]));
      setState({ id, n: n + 1 });
    }, n ? 650 : 250);
    return () => window.clearTimeout(timer);
  }, [id, n, state.id, still, view.report]);
  const e = n > 0 && state.id === id ? view.report[n - 1] : null;
  return { shown: n, flash: e?.r !== undefined && n <= view.report.length ? [{ r: e.r, a: e.a, key: `${id}:${n}` }] : [], skip: () => setState({ id, n: view.report.length }) };
}

function Planner({ view, busy, move, picked, draft, setDraft }: { view: View; busy: boolean; move: BoardProps["move"]; picked: number | null; draft: PhoneOrder[]; setDraft: (o: PhoneOrder[]) => void }) {
  const { t } = useTranslation();
  const { name } = useNames();
  const me = view.me!;
  const spent = draft.reduce((n, o) => n + phoneCost(view, o), 0);
  const same = (a: PhoneOrder, b: PhoneOrder) => a.t === b.t && a.r === b.r;
  const toggle = (o: PhoneOrder) => {
    const on = draft.some((x) => same(x, o));
    playSound(on ? "take" : "key");
    setDraft(on ? draft.filter((x) => !same(x, o)) : [...draft, o]);
  };
  const button = (kind: PhoneOrderKind) => {
    const o: PhoneOrder = { t: kind, ...(PHONE_ORDERS[kind].r ? { r: picked! } : {}) };
    const on = draft.some((x) => same(x, o));
    const bad = on ? null : phoneOrderProblem(view, me, o) ?? phonePlanProblem(view, me, [...draft, o]);
    const odds = kind === "coup" ? phoneCoupChance(view, picked!, me) : kind === "war" ? phoneWarChance(view, picked!, me) : null;
    const ten = phoneTension(o, me);
    return (
      <button key={kind} type="button" data-order={kind} className={`${classes.order} ${on ? classes.on : ""}`} disabled={!!bad || busy} aria-pressed={on} onClick={() => toggle(o)}>
        <span style={{ fontSize: 20 }} aria-hidden>{INFO[kind].icon}</span>
        <span style={{ minWidth: 0 }}>
          <Text size="sm" fw={700} component="span" display="block">{t(INFO[kind].name)} · 💰{"\u00a0"}{phoneCost(view, o)}{odds !== null && !phoneOrderProblem(view, me, o) ? ` · ${odds} %` : ""}</Text>
          <span className={classes.small}>
            {bad ? t(bad) : <>{t(INFO[kind].about)}{ten ? ` · ${t("Tension")} ${ten > 0 ? "+" : "−"}${Math.abs(ten)}` : ""}</>}
          </span>
        </span>
      </button>
    );
  };
  return (
    <>
      {picked === null ? <Text size="sm" ta="center">{t("Tap a region on the map to give orders there.")}</Text> : <RegionInfo view={view} i={picked} />}
      {picked !== null && <div className={classes.orders}>{PHONE_KINDS.filter((k) => PHONE_ORDERS[k].r).map(button)}</div>}
      <Text size="sm" fw={700}>{t("Orders without a region")}</Text>
      <div className={classes.orders}>{PHONE_KINDS.filter((k) => !PHONE_ORDERS[k].r).map(button)}</div>
      <div className={classes.dock}>
      <Group justify="space-between" gap={6}>
        <Text size="sm" fw={700}>{t("Your secret orders")}</Text>
        <Text size="sm">💰 {t("{{n}} of {{max}} left", { n: view.money[me] - spent, max: view.money[me] })}</Text>
      </Group>
      <div className={classes.slots}>
        {Array.from({ length: PHONE_MAX_ORDERS }, (_, k) => {
          const o = draft[k];
          if (!o) return <div key={k} className={classes.slot}><span className={classes.small}>{t("free")}</span></div>;
          return (
            <button key={k} type="button" className={classes.slot} disabled={busy} onClick={() => toggle(o)} title={t("Remove")}>
              {INFO[o.t].icon} <b>{t(INFO[o.t].name)}</b> ✕<br />{o.r === undefined ? "" : name(REGION_OF[o.r])}
            </button>
          );
        })}
      </div>
      <Button color="red" size="sm" loading={busy} data-submit onClick={() => { playSound("claim"); move({ t: "plan", orders: draft }); }}>
        {draft.length ? t("Give orders") : t("Wait this round")}
      </Button>
      </div>
    </>
  );
}

function RegionInfo({ view, i }: { view: View; i: number }) {
  const { t } = useTranslation();
  const { name } = useNames();
  const r = PHONE_REGIONS[i];
  const hot = view.hot.includes(i);
  return (
    <div className={classes.box}>
      <Group justify="space-between" gap={6}>
        <Text fw={700}>{name(r.id)}</Text>
        <span className={classes.small}>
          {t("{{n}} prestige per round", { n: r.v * (hot ? 3 : 1) })}{hot ? ` 🔥 ${t("Hot spot")}` : ""}{r.res ? ` · ${r.res === "oil" ? `🛢️ ${t("Oil")}` : `🏭 ${t("Industry")}`}` : ""}
        </span>
      </Group>
      <Group gap={8} wrap="nowrap" my={4}>
        <span className={classes.small}>{t(SIDES[0])}</span>
        <div className={classes.course} style={{ flex: 1 }} aria-hidden>{[3, 2, 1, 0, -1, -2, -3].map((c) => <i key={c} style={{ background: c ? fillOf(c) : "#8fb3a4" }} data-on={c === view.c[i] || undefined} />)}</div>
        <span className={classes.small}>{t(SIDES[1])}</span>
      </Group>
      <span className={classes.small}>
        {courseText(t, view.c[i])}
        {[0, 1].filter((a) => view.b[i][a]).map((a) => ` · ▲ ${t("{{n}} bases of the {{side}}", { n: view.b[i][a], side: t(SIDES[a]) })}`).join("")}
        {" · "}{t("Neighbors")}: {r.near.map((n) => (n === "usa" ? t(SIDES[0]) : n === "sov" ? t(SIDES[1]) : name(n))).join(", ")}
      </span>
    </div>
  );
}

function CrisisPanel({ view, busy, move, waitFor }: { view: View; busy: boolean; move: BoardProps["move"]; waitFor: string }) {
  const { t } = useTranslation();
  const { name } = useNames();
  const { r, stage, pick } = view.crisis!;
  useEffect(() => playSound("hurt"), [stage]);
  const firm = phoneStake(stage, false);
  const push = phoneStake(stage, true);
  const about: Record<PhoneStance, string> = {
    yield: t("You lose {{lose}} prestige if the other side does not back down too. No danger of war.", { lose: firm.lose }),
    firm: t("If the other side backs down: +{{win}} prestige and two steps in this region. If not: {{risk}} % danger of war.", { win: firm.win, risk: phoneWarRisk(stage, 0) }),
    push: t("If the other side backs down: +{{win}} prestige and three steps. If it stands firm: {{risk}} % danger of war. If both escalate: war for certain.", { win: push.win, risk: phoneWarRisk(stage, 1) }),
  };
  return (
    <div className={classes.crisis} role="alert" data-crisis>
      <Text fw={800} size="lg">🚨 {t("Crisis")}: {name(REGION_OF[r])}</Text>
      <Text size="sm" mb={8}>{t("Stage {{n}} of {{max}}. Both sides decide secretly. If nobody gives in, nuclear war threatens.", { n: stage, max: PHONE_STAGES })} {view.ending === "none" ? t("Then nobody wins.") : t("Then it is fought out in four waves.")}</Text>
      {view.me !== null && (
        <div className={classes.stances}>
          {PHONE_STANCES.map((x) => (
            <button key={x} type="button" data-stance={x} className={`${classes.stance} ${pick === x ? classes.on : ""}`} disabled={busy || !!pick} onClick={() => { playSound("claim"); move({ t: "stance", x }); }}>
              <Text fw={700} component="span" display="block">{STANCE[x].icon} {t(STANCE[x].name)}</Text>
              <span style={{ fontSize: 12.5, lineHeight: 1.35, display: "block" }}>{about[x]}</span>
            </button>
          ))}
        </div>
      )}
      {pick && <Text size="sm" mt={8}>{waitFor}</Text>}
    </div>
  );
}

function SpaceRace({ view }: { view: View }) {
  const { t } = useTranslation();
  const { name } = useNames();
  return (
    <div className={classes.steps} aria-label={t("Space program")}>
      {PHONE_SPACE.map((s) => (
        <div key={s.id} className={classes.step}>
          <b>{name(s.id)}</b>
          <div className={classes.small}>
            {[0, 1].map((a) => <span key={a} style={{ color: view.space[a] >= s.need ? COLORS[a] : undefined, marginRight: 6 }}>{t(SIDES[a])} {view.space[a] >= s.need ? "✓" : `${Math.max(0, view.space[a])}/${s.need}`}</span>)}
          </div>
          <span className={classes.small}>+{s.first} / +{s.second}</span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Ernstfall

function WarRoom({ view, busy, move, waitFor, myTurn }: { view: View; busy: boolean; move: BoardProps["move"]; waitFor: string; myTurn: boolean }) {
  const { t } = useTranslation();
  const { name } = useNames();
  const war = view.war!;
  const map = useMapZoom(WAR_VIEW, 6);
  const zero = () => Array<number>(12).fill(0);
  const [hit, setHit] = useState(zero);
  const [def, setDef] = useState(zero);
  const [peace, setPeace] = useState(false);
  const me = view.me;
  const live = (a: number, i: number) => (i < 8 ? war.pop[a][i] > 0 : war.silo[a][i - 8]);
  // Neue Welle: Ziele, die es nicht mehr gibt, und Raketen, die fehlen, fallen weg
  useEffect(() => {
    setHit(zero());
    setDef(zero());
    if (war.last) playSound("launch");
    if (!war.last) return;
    const timer = window.setTimeout(() => playSound("boom"), 1500);
    return () => window.clearTimeout(timer);
  }, [war.wave]); // eslint-disable-line react-hooks/exhaustive-deps
  const plan = myTurn && view.phase === "war";
  const shownHit = war.plan?.hit ?? hit;
  const shownDef = war.plan?.def ?? def;
  const left = me === null ? 0 : war.launches[me] - total(shownHit);
  const shields = PHONE_SHIELDS - total(shownDef);
  const add = (a: number, i: number, n: number) => {
    if (!plan || me === null || !live(a, i)) return;
    const own = a === me;
    const list = [...(own ? def : hit)];
    if (n > 0 ? (own ? shields : left) <= 0 : list[i] <= 0) return;
    list[i] += n;
    playSound(n > 0 ? "key" : "take");
    (own ? setDef : setHit)(list);
  };
  const arcs = useMemo(() => {
    if (!war.last) return [];
    return [0, 1].flatMap((a) =>
      PHONE_SITES[a].flatMap((s, i) => {
        const n = war.last!.hit[a][i] + war.last!.shot[a][i];
        if (!n) return [];
        const from = PHONE_SITES[1 - a][8 + (i % 4)];
        const mid = [(from.x + s.x) / 2, Math.min(from.y, s.y) - 95 - i * 5];
        return [{ key: `${war.wave}:${a}:${i}`, d: `M${from.x} ${from.y}Q${mid[0]} ${mid[1]} ${s.x} ${s.y}`, s, side: 1 - a, hit: war.last!.hit[a][i] }];
      }),
    );
  }, [war.wave, war.last]);
  const sites = (a: number) => (
    <div className={`${classes.box} ${a ? classes.sov : classes.usa}`}>
      <Text size="sm" fw={700}>
        {t(SIDES[a])}{me === null || view.phase !== "war" ? "" : ": "}{me === null || view.phase !== "war" ? "" : a === me ? t("Shields left: {{n}}", { n: shields }) : t("Missiles left: {{n}}", { n: left })}
      </Text>
      {PHONE_SITES[a].map((s, i) => {
        const ok = live(a, i);
        const n = a === me ? shownDef[i] : shownHit[i];
        const last = war.last && (war.last.hit[a][i] || war.last.shot[a][i]) ? ` (💥 ${war.last.hit[a][i]} · 🛡️ ${war.last.shot[a][i]})` : "";
        return (
          <div key={s.id} className={classes.site} style={ok ? undefined : { opacity: 0.45 }}>
            <span>{i < 8 ? "🏙️" : "🚀"} {name(s.id)} <span className={classes.small}>{i < 8 ? war.pop[a][i] : ok ? "" : t("destroyed")}{last}</span></span>
            {plan && (
              <>
                <button type="button" className={classes.count} disabled={!n} aria-label={t("One less: {{name}}", { name: name(s.id) })} onClick={() => add(a, i, -1)}>−</button>
                <b style={{ width: 16, textAlign: "center" }}>{n}</b>
                <button type="button" className={classes.count} data-add={`${a}-${i}`} disabled={!ok || (a === me ? shields : left) <= 0} aria-label={t("One more: {{name}}", { name: name(s.id) })} onClick={() => add(a, i, 1)}>+</button>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
  return (
    <>
      <svg className={classes.map} {...map.svg} data-map aria-label={t("World map")}>
        <g transform="scale(0.1)" strokeWidth={6}>
          {Object.entries(PHONE_SHAPES).map(([id, d]) => <path key={id} d={d} className={classes.shape} fill={id === "usa" ? "#173f70" : id === "sov" ? "#6b2327" : "#0e2019"} strokeOpacity={id === "usa" || id === "sov" ? 0.8 : 0.2} />)}
        </g>
        {[0, 1].map((a) => PHONE_SITES[a].map((s, i) => {
          const ok = live(a, i);
          const n = me === null ? 0 : a === me ? shownDef[i] : shownHit[i];
          const r = i < 8 ? 3 + Math.sqrt(s.pop) * 1.1 : 5;
          const color = !ok ? "#56635d" : a ? "#ff8b80" : "#6db1ff";
          return (
            <g key={`${a}${i}`} className={classes.mark} onClick={() => add(a, i, 1)}>
              <circle cx={s.x} cy={s.y} r={10} fill="transparent" />
              {i < 8 ? <circle cx={s.x} cy={s.y} r={r} fill="#04100c" stroke={color} strokeWidth={1.8} /> : <path d={`M${s.x} ${s.y - 5}l5 9h-10z`} fill={color} />}
              {!ok && <text x={s.x} y={s.y} fontSize={11} fill="#ffc043">✕</text>}
              {n > 0 && <text x={s.x} y={s.y - 11} fontSize={9.5} fill="#ffc043" className={classes.name}>{a === me ? "🛡️" : "🎯"}{n}</text>}
            </g>
          );
        }))}
        {arcs.map((x) => (
          <g key={x.key} pointerEvents="none">
            <path d={x.d} pathLength={1} className={classes.arc} stroke={x.side ? "#ff8b80" : "#6db1ff"} strokeWidth={1.6} />
            <circle cx={x.s.x} cy={x.s.y} r={x.hit ? 14 + x.hit * 4 : 7} fill={x.hit ? "#ffc043" : "none"} stroke="#fff" strokeWidth={x.hit ? 0 : 1.5} className={classes.blast} />
          </g>
        ))}
      </svg>
      {war.last && (
        <Text size="sm" ta="center" aria-live="polite">
          {t("Last wave: {{usa}} million lost in the USA, {{sov}} million in the USSR.", { usa: war.last.lost[0], sov: war.last.lost[1] })}
          {war.peace.map((p, a) => (p ? ` ☎️ ${t("The {{side}} offered a ceasefire.", { side: t(SIDES[a]) })}` : "")).join("")}
        </Text>
      )}
      {plan && <Text size="sm" ta="center">{t("Tap enemy targets to send missiles and your own places to protect them. A hit halves a city, a hit base launches no more missiles. Each shield stops a missile {{n}} % of the time.", { n: PHONE_SHIELD_HIT })}</Text>}
      <div className={`${classes.two} ${classes.wide}`}>{sites(0)}{sites(1)}</div>
      {plan && (
        <Group justify="space-between">
          <Checkbox checked={peace} onChange={(e) => setPeace(e.currentTarget.checked)} color="yellow" label={t("Red telephone: offer a ceasefire. If both do it, peace wins for both.")} />
          <Button color="red" loading={busy} data-submit onClick={() => move({ t: "strike", hit, def, peace })}>{total(hit) ? t("Launch wave {{n}}", { n: war.wave }) : t("Launch nothing")}</Button>
        </Group>
      )}
      {!plan && view.phase === "war" && <Text ta="center" size="sm">{waitFor}</Text>}
    </>
  );
}

export function RedPhoneBoard({ view, busy, move, myTurn, nameOf }: BoardProps) {
  const s = view as View;
  const { t } = useTranslation();
  const { name, news } = useNames();
  const [picked, setPicked] = useState<number | null>(null);
  const map = useMapZoom(VIEWS.world);
  // Von Hand verschoben: kein Knopf ist markiert
  const zoom = Object.keys(VIEWS).find((k) => VIEWS[k] === map.box) ?? "";
  const [draft, setDraft] = useState<{ round: number; orders: PhoneOrder[] }>({ round: s.round, orders: [] });
  const replay = useReplay(s);
  const top = useRef<HTMLDivElement>(null);
  const orders = draft.round === s.round ? draft.orders : [];
  const planning = s.phase === "plan" && s.me !== null && myTurn && !s.plan;
  const pick = (i: number) => {
    playSound("scan");
    setPicked(i === picked ? null : i);
  };
  const other = s.me === null ? null : 1 - s.me;
  const waitFor = s.me === null ? t("You are watching.") : t("Waiting for the {{side}} to decide …", { side: t(SIDES[other!]) });
  // Nach dem Abschicken liegt der Lagebericht oben, die Knöpfe unten
  useEffect(() => {
    if (s.round || s.phase !== "plan") top.current?.scrollIntoView?.({ block: "start" });
  }, [s.round, s.phase]);

  if (s.mode === "hot" || (s.war && s.phase !== "plan")) {
    return (
      <div className={classes.room} ref={top} data-redphone>
        <Header view={s} nameOf={nameOf} />
        <WarRoom view={s} busy={busy} move={move} waitFor={waitFor} myTurn={myTurn} />
      </div>
    );
  }
  const score = [0, 1].map((a) => phoneScore(s, a));
  const headline = s.ev && news(s.ev);
  let hint: ReactNode = null;
  if (s.phase === "plan" && s.me !== null) {
    if (s.plan) hint = waitFor;
    else if (!myTurn && s.intel[s.me]) hint = t("Your intelligence is listening in. You plan as soon as the {{side}} have given their orders.", { side: t(SIDES[other!]) });
  }
  return (
    <div className={classes.room} ref={top} data-redphone>
      <Header view={s} nameOf={nameOf} />
      {(s.report.length > 0 || s.lastCrisis) && (
        <div className={classes.box}>
          <Group justify="space-between" gap={6}>
            <Text size="sm" fw={700}>{t("Situation report")}</Text>
            {replay.shown < s.report.length && <Button size="compact-xs" variant="subtle" color="yellow" onClick={replay.skip}>{t("Show all")}</Button>}
          </Group>
          <ReportList view={s} shown={replay.shown} />
        </div>
      )}
      {s.phase === "crisis" && <CrisisPanel view={s} busy={busy} move={move} waitFor={waitFor} />}
      {s.phase === "plan" && headline && (
        <div className={classes.news} data-news={s.ev}>
          <Text size="sm" fw={700}>📰 {s.year}: {headline.title}</Text>
          <Text size="sm">{headline.text}</Text>
        </div>
      )}
      {s.leak.length > 0 && !s.plan && (
        <div className={classes.news}>
          <Text size="sm" fw={700}>🔎 {t("Intercepted orders of the {{side}}", { side: t(SIDES[other!]) })}</Text>
          {s.leak.map((o, i) => <Text key={i} size="sm">{INFO[o.t].icon} {t(INFO[o.t].name)}{o.r === undefined ? "" : `: ${name(REGION_OF[o.r])}`}</Text>)}
        </div>
      )}
      <Group gap={6} justify="space-between">
        <SegmentedControl
          size="xs" value={zoom} onChange={(v) => map.setBox(VIEWS[String(v)])} aria-label={t("Map section")} style={{ flexWrap: "wrap" }}
          data={[{ value: "world", label: t("World") }, ...["america", "europe", "orient", "africa", "asia"].map((v) => ({ value: v, label: name(v) }))]}
        />
        <Select
          size="xs" searchable clearable w={210} placeholder={t("Find a region")} aria-label={t("Find a region")} comboboxProps={{ zIndex: 450 }}
          data={REGION_OF.map((id, i) => ({ value: String(i), label: name(id) })).sort((a, b) => a.label.localeCompare(b.label))}
          value={picked === null ? null : String(picked)} onChange={(v) => setPicked(v === null ? null : Number(v))}
        />
      </Group>
      <WorldMap view={s} map={map} picked={picked} onPick={pick} plan={s.plan ?? orders} flashes={replay.flash} />
      <span className={classes.small}>
        □ {t("Ally of the {{side}}", { side: t(SIDES[0]) })} · ◇ {t("Ally of the {{side}}", { side: t(SIDES[1]) })} · ○ {t("open")} · ▲ {t("Bases")} · {t("Number: prestige per round")} · {t("Mouse wheel or two fingers zoom the map, dragging moves it")} · {t("Yellow ring: hot spot, counts three times this round")}
      </span>
      {planning ? (
        <Planner view={s} busy={busy} move={move} picked={picked} draft={orders} setDraft={(o) => setDraft({ round: s.round, orders: o })} />
      ) : (
        <>
          {picked !== null && <RegionInfo view={s} i={picked} />}
          {hint && <Text ta="center" size="sm" fw={600}>{hint}</Text>}
          {s.plan && s.phase === "plan" && <Text ta="center" size="sm">{s.plan.map((o) => `${INFO[o.t].icon} ${t(INFO[o.t].name)}${o.r === undefined ? "" : ` (${name(REGION_OF[o.r])})`}`).join(" · ") || t("Wait this round")}</Text>}
        </>
      )}
      <details>
        <summary style={{ cursor: "pointer", fontSize: 14, fontWeight: 700 }}>{t("Balance of power and space race")}</summary>
        <div className={classes.two} style={{ margin: "8px 0" }}>
          {score.map((x, a) => (
            <div key={a} className={`${classes.box} ${a ? classes.sov : classes.usa} ${classes.small}`}>
              <b>{t(SIDES[a])}: {t("+{{n}} prestige as it stands", { n: x.total })}</b><br />
              {t("Allies")} {x.regions} · {t("Hot spots")} {x.hot} · {t("Continents")} {x.areas.length * 4}{x.areas.length ? ` (${x.areas.map(name).join(", ")})` : ""}<br />
              {t("Allies")}: {PHONE_REGIONS.filter((_, i) => phoneLean(s, i, a) >= 2).map((r) => name(r.id)).join(", ") || "–"}
            </div>
          ))}
        </div>
        <SpaceRace view={s} />
      </details>
    </div>
  );
}
