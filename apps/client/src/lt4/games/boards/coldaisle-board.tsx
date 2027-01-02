// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Brett für "Kaltgang": 3D-Bild mit Übersicht und Rundgang, Werkzeuge, Reiter. three.js lädt erst beim Öffnen des Spiels.
import { useEffect, useRef, useState } from "react";
import { ActionIcon, Button, Center, Group, Loader, SegmentedControl, Slider, Stack, Tabs, Text, Tooltip } from "@mantine/core";
import { IconArrowsMaximize, IconArrowsMinimize, IconHome, IconMinus, IconPlayerPause, IconPlayerPlay, IconPlus, IconRotate, IconRotateClockwise, IconWind } from "@tabler/icons-react";
import { useLocalStorage } from "@mantine/hooks";
import { useTranslation } from "react-i18next";
import {
  CA_BOXED, CA_CABLES, CA_DAY, CA_FEEDS, CA_HZ, CA_KINDS, CA_LEVELS, caBuildable, caCanBuild, caCopyPrice, CaDev, caDrop, caInStock, caIsRack, caKind, caLayout, caLink, caOver, caPlace, caRefit, caScrap, caTrouble, CaWorld,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { SEAT_COLORS } from "../catalog";
import { playSound } from "../game-sound";
import { formatClock, SeatChips } from "../parts";
import { SaveButton } from "../tycoon-saves";
import { useColdaisle } from "../use-coldaisle";
import { isTyping } from "../use-directions";
import { useCount } from "../use-money";
import { CABLES, DEVICES, GROUPS, MODULES } from "./coldaisle-names";
import { AiPanel, BalancePanel, CoinPanel, CompanyPanel, DevicePanel, incomePerDay, JobsPanel, namesOf, Tell, useCents } from "./coldaisle-panels";
import type { ColdScene, FrameState, Hit } from "./coldaisle-scene";
import classes from "./coldaisle.module.css";

type Tool = { t: "hand" } | { t: "remove" } | { t: "move"; id: number | null } | { t: "cable"; type: number; from: number | null } | { t: "build"; k: number; copy?: number; stock?: boolean };
const HAND: Tool = { t: "hand" };
const BAD = /outage|Overload|tripped|failed|hung up|leaks|defective|angry|shut itself/;
const GOOD = /reached|happy|launched|ready|back/;
/** So weit reicht der Arm im Rundgang (Meter) */
const ARM = 6;

/** Erste Schritte; der erste noch offene steht im Bild */
function guide(w: CaWorld): [number, string] | null {
  const { s } = w;
  if (s.won || s.lvl > 1) return null;
  const racks = s.dev.filter(caIsRack);
  const has = (id: string) => s.dev.filter((d) => caKind(d).id === id);
  const on = (list: CaDev[]) => list.some((d) => w.info.get(d.i)!.on);
  const steps: [boolean, string][] = [
    [racks.length > 0, "Choose the rack below and place it in the room. The blue field in front of it must stay free, that is where it draws in air."],
    [racks.some((d) => d.m!.some(Boolean)), "Tap the rack and fill it with processors. It also needs memory, a power supply unit and a rack switch."],
    [has("pdu").length > 0, "Place a power distributor, best at the wall."],
    [on(has("pdu")), "Choose the power cable, tap the mains connection (gray cabinet) and then the distributor."],
    [on(racks), "Now lay a power cable from the distributor to the rack."],
    [has("switch").length > 0, "Place a switch for the network."],
    [has("switch").some((d) => w.info.get(d.i)!.on && w.info.get(d.i)!.net), "The switch needs power from the distributor and a network cable from the router."],
    [racks.some((d) => w.info.get(d.i)!.run), "Lay a network cable from the switch to the rack."],
    [racks.some((d) => w.info.get(d.i)!.cool > 260), "The rack is getting hot! Place an air conditioner so that its blue aisle runs in front of the rack, and give it power."],
    [s.jobs.length > 0, "Everything is running. Accept your first request under Contracts."],
    [false, "Done! Keep everything running until the contract ends. Then use the money for more racks."],
  ];
  const i = steps.findIndex(([done]) => !done);
  return [i, steps[i][1]];
}

export function ColdAisleBoard(p: BoardProps) {
  const { t } = useTranslation();
  const cents = useCents();
  const { view, game, nameOf, seat } = p;
  const stats = (i: number) => view.stats[view.coop ? 0 : i];
  return (
    <Stack gap="xs">
      {game.seats.length > 1 && !view.coop && (
        <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `⭐ ${stats(i).lvl} · ${cents(stats(i).earned)}${view.seats[i].done ? ` ✓${view.seats[i].time !== null ? ` ${formatClock(view.seats[i].time)}` : ""}` : ""}`} />
      )}
      {seat !== null && view.own ? <Center3d {...p} /> : <Text size="sm" c="dimmed" ta="center">{t("Everyone runs their data center here. The numbers show reputation and earnings.")}{view.coop ? ` ⭐ ${view.stats[0].lvl} · ${cents(view.stats[0].earned)}` : ""}</Text>}
    </Stack>
  );
}

function Center3d({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const cents = useCents();
  const count = useCount();
  const active = myTurn && game.status === "running";
  const scene = useRef<ColdScene | null>(null);
  const [walk, setWalk] = useState(false);
  const pose = () => {
    const s = scene.current;
    return s && live.current.walk ? [Math.round(s.me.x * 100), Math.round(s.me.z * 100), Math.round((s.me.yaw % (2 * Math.PI)) * 100)] : null;
  };
  // Pause nur, wenn sonst niemand mehr mitspielt
  const alone = view.seats.every((x: { done: boolean }, i: number) => i === seat || x.done);
  const [halt, setHalt] = useState(false);
  const paused = halt && alone && active;
  const sim = useColdaisle({ own: view.own, n: view.seats[seat!].n, busy, active, coop: view.coop, others: game.seats.length > 1, paused, pose, send: move });
  const [, refresh] = useState(0);
  const [stuck, setStuck] = useState(false);
  const [tool, setTool] = useState<Tool>(HAND);
  const [rot, setRot] = useState(1);
  const [group, setGroup] = useState("rack");
  const [open, setOpen] = useState<number | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const [air, setAir] = useState(false);
  const [big, setBig] = useState(false);
  const [tab, setTab] = useState<string | null>("jobs");
  const [ready, setReady] = useState<"wait" | "ok" | "fail">("wait");
  const [aim, setAim] = useState<string | null>(null);
  const [hideGuide, setHideGuide] = useState(false);
  const [news, setNews] = useState<{ id: number; text: string; tone?: "good" | "bad" }[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hover = useRef<Hit>({});
  const pointer = useRef<[number, number] | null>(null);
  const keysDown = useRef(new Set<string>());
  const stick = useRef<[number, number]>([0, 0]);
  const [knob, setKnob] = useState<[number, number]>([0, 0]);
  const [touch, setTouch] = useState(() => typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches);
  const noLock = useRef(false);
  const [mouse, setMouse] = useLocalStorage({ key: "lt4-coldaisle-mouse", defaultValue: 5, getInitialValueInEffect: false });
  const nextNews = useRef(1);
  const w = sim.world();
  const { s } = w;
  const can = active && !caOver(s);
  const chosen = open !== null ? w.byId.get(open) : undefined;

  const say = (text: string, tone?: "good" | "bad") => {
    const id = nextNews.current++;
    setNews((x) => [...x.filter((n) => n.text !== text).slice(-3), { id, text, tone }]);
    window.setTimeout(() => setNews((x) => x.filter((n) => n.id !== id)), tone ? 8000 : 4500);
  };
  const act = (...commands: [string, ...number[]][]) => {
    if (!can) return;
    sim.act(...commands);
    refresh((n) => n + 1);
  };
  /** Ausgebaute Module verschwinden nicht stumm: verkauft oder im Lager */
  const tell: Tell = ({ kept, sold }) => {
    const names = (list: number[]) => namesOf(t, list);
    if (kept.length) say(`📦 ${t("Into storage: {{names}}", { names: names(kept) })}`);
    if (sold.length) say(`💰 ${t("Sold: {{names}} for {{price}}", { names: names(sold), price: cents(sold.reduce((n, c) => n + caScrap(c), 0)) })}`);
  };
  // Belegung eines Racks merken und in ein anderes übernehmen
  const [layout, setLayout] = useState<number[] | null>(null);
  const copyLayout = () => {
    if (!chosen?.m?.some(Boolean)) return;
    setLayout(chosen.m.map(Math.abs));
    say(`📋 ${t("Layout copied. Open another rack and paste it.")}`);
    playSound("tick");
  };
  const pasteLayout = () => {
    if (!chosen?.m || !can) return;
    if (!layout) return say(t("Copy the layout of a rack first."));
    const plan = caLayout(chosen.m, layout);
    if (plan.every((c, i) => c === chosen.m![i])) return;
    const trade = caRefit(s, chosen.m, plan);
    if (trade.price > Math.max(0, s.cash)) {
      playSound("error");
      return say(t("Not enough money."));
    }
    tell(trade);
    act(["p", chosen.i, ...plan]);
    setSlot(null);
    playSound("place");
  };
  const locked = () => !!canvas.current && document.pointerLockElement === canvas.current;
  /** Maus fangen: ohne die Beschleunigung des Betriebssystems, wo der Browser das kann */
  const grab = () => {
    const el = canvas.current;
    if (noLock.current || touch || !el || locked()) return;
    const ask = async (options?: object) => (el.requestPointerLock as (o?: object) => Promise<void> | undefined)?.call(el, options);
    ask({ unadjustedMovement: true }).catch((e) => (e?.name === "NotSupportedError" ? ask().catch(() => {}) : undefined));
  };
  const show = (d: CaDev | null, at: number | null = null) => {
    setOpen(d?.i ?? null);
    setSlot(d?.m ? at : null);
    if (d && locked()) document.exitPointerLock();
  };
  const choose = (x: Tool) => {
    if (x.t !== "hand" && !can) return;
    setTool(x);
    if (x.t !== "hand") show(null);
    playSound("tick");
  };
  const toggleWalk = () => {
    setWalk(!walk);
    if (!walk) {
      scene.current?.enter();
      grab();
    }
    if (walk && locked()) document.exitPointerLock();
    // Ohne Umweg über den Rand: Tasten sollen sofort gehen
    canvas.current?.focus({ preventScroll: true });
    playSound("tick");
  };
  const togglePause = () => {
    if (!alone || !can) return;
    setHalt(!paused);
    playSound("tick");
  };
  const turn = () => {
    setRot((r) => (r + 1) % 4);
    playSound("tick");
  };

  // ------------------------------------------------------------ Handeln
  const connect = (type: number, a: number, b: number) => {
    const link = caLink(sim.world(), type, a, b);
    if (typeof link === "string") {
      playSound("error");
      say(t(link));
      return false;
    }
    act(["c", type, link.from.i, link.to.i]);
    playSound("place");
    return true;
  };
  const use = (hit: Hit) => {
    const world = sim.world();
    const { dev, cell } = hit;
    if (tool.t === "hand" || !can) {
      if (dev && dev.i === open && hit.slot !== undefined && can) setSlot(hit.slot);
      else show(dev ?? null);
      if (dev) playSound("tick");
      return;
    }
    if (tool.t === "remove") {
      if (!dev) return;
      if (caKind(dev).group === "fixed") return say(t("This belongs to the building. You can only move it."));
      tell(caDrop(world.s, dev));
      act(["d", dev.i]);
      return playSound("take");
    }
    if (tool.t === "cable") {
      if (!dev) return setTool({ ...tool, from: null });
      if (tool.from === null || tool.from === dev.i) return setTool({ ...tool, from: tool.from === dev.i ? null : dev.i });
      const from = world.byId.get(tool.from);
      if (from && connect(tool.type, tool.from, dev.i)) {
        // Verteiler und Switch bleiben als Anfang gewählt, solange noch etwas frei ist
        const more = caKind(from).out[tool.type] > 0 || caKind(from).group === "fixed";
        setTool({ ...tool, from: more ? tool.from : null });
      }
      return;
    }
    if (tool.t === "move") {
      if (tool.id === null) return dev ? (setRot(dev.d), setTool({ t: "move", id: dev.i })) : undefined;
      const d = world.byId.get(tool.id);
      if (!d) return setTool({ t: "move", id: null });
      if (!cell || !caCanBuild(world, ...cell, d)) return playSound("error");
      const before = world.s.cab.length;
      act(["v", d.i, ...cell, rot]);
      if (sim.world().s.cab.length < before) say(t("Some cables were too short and have fallen off."));
      playSound("place");
      return setTool({ t: "move", id: null });
    }
    if (!cell) return;
    const price = caCopyPrice(world.s, tool.k, tool.copy ? world.byId.get(tool.copy) : undefined);
    if (!caCanBuild(world, ...cell)) return dev ? show(dev) : playSound("error");
    if (world.s.cash < price) {
      playSound("error");
      return say(t("Not enough money."));
    }
    const count0 = world.s.dev.length;
    act(["b", tool.k, ...cell, rot, ...(tool.copy ? [tool.copy] : [])]);
    const made = sim.world().s.dev;
    if (made.length > count0) playSound("place");
    // Aus dem Lager aufgestellt: aufhören, bevor der nächste Klick eins kauft
    if (tool.stock && !caInStock(sim.world().s, CA_BOXED + tool.k)) setTool(HAND);
  };
  const fixAt = (d?: CaDev) => {
    if (!d || !can) return;
    if (caTrouble(d) || caKind(d).id.endsWith("generator")) {
      act(["r", d.i]);
      playSound("powerup");
    } else if (d.m && d.u! > 30) {
      act(["k", d.i]);
      playSound("take");
    }
  };

  // ------------------------------------------------------------ Bild
  const frame = (dt: number, part: number): FrameState => {
    const world = sim.world();
    const at = hover.current;
    const cell = at.cell;
    let ghost: FrameState["ghost"] = null;
    if (can && cell && tool.t === "build") ghost = { k: tool.k, x: cell[0], y: cell[1], d: rot, ok: caCanBuild(world, ...cell) && world.s.cash >= caCopyPrice(world.s, tool.k, tool.copy ? world.byId.get(tool.copy) : undefined) };
    const moving = tool.t === "move" && tool.id !== null ? world.byId.get(tool.id) : undefined;
    if (can && cell && moving) ghost = { k: moving.k, x: cell[0], y: cell[1], d: rot, ok: caCanBuild(world, ...cell, moving) };
    let marks: number[] = [];
    let wire: FrameState["wire"] = null;
    if (tool.t === "cable" && can) {
      const from = tool.from !== null ? world.byId.get(tool.from) : undefined;
      if (from) {
        marks = world.s.dev.filter((d) => typeof caLink(world, tool.type, from.i, d.i, true) !== "string").map((d) => d.i);
        wire = { from: from.i, to: cell && at.dev !== from ? cell : null, type: tool.type, ok: !!at.dev && marks.includes(at.dev.i) };
      }
    }
    if (chosen) marks = [...marks, chosen.i];
    if (moving) marks = [...marks, moving.i];
    const people = (view.coop ? view.seats : []).flatMap((x: { pos: number[] | null; done: boolean }, i: number) => (i !== seat && x.pos && !x.done ? [{ seat: i, name: nameOf(i), color: SEAT_COLORS[i], pos: x.pos }] : []));
    return { w: world, part, dt, walk, hover: at.dev?.i ?? null, marks, ghost, wire, air, people };
  };
  const label = (d: CaDev) => {
    const x = sim.world().info.get(d.i);
    return [t(DEVICES[caKind(d).id][0]), d.m && `${Math.round(d.T! / 100)} °C`, ...(x?.why ?? []).map((r) => t(r)), (caTrouble(d) > 0 || (d.m && d.u! > 300)) && `${live.current.touch ? "" : "F: "}${t(caTrouble(d) ? "Fix" : "Clean")}`].filter(Boolean).join(" · ");
  };
  const live = useRef({ frame, walk, say, t, label, touch, mouse, paused });
  live.current = { frame, walk, say, t, label, touch, mouse, paused };

  useEffect(() => {
    let gone = false;
    let id = 0;
    let stage: ColdScene | null = null;
    let watch: ResizeObserver | null = null;
    import("./coldaisle-scene").then(({ ColdScene: Stage }) => {
      if (gone || !canvas.current) return;
      const el = canvas.current;
      stage = scene.current = new Stage(el);
      const measure = () => el.parentElement!.clientWidth && stage!.resize(el.parentElement!.clientWidth, el.parentElement!.clientHeight);
      measure();
      watch = new ResizeObserver(measure);
      watch.observe(el.parentElement!);
      let last = performance.now();
      let hudAt = 0;
      let seen = sim.world().s.nid;
      const loop = () => {
        id = requestAnimationFrame(loop);
        const now = performance.now();
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        const { w: world, part, stuck: waiting } = sim.advance();
        const me = live.current;
        if (me.walk) {
          const down = keysDown.current;
          const has = (...k: string[]) => (k.some((x) => down.has(x)) ? 1 : 0);
          stage!.walk(has("w", "arrowup") - has("s", "arrowdown") - stick.current[1], has("d") - has("a") + stick.current[0], has("arrowleft") - has("arrowright"), dt, down.has("shift"));
        }
        const at: [number, number] | null = me.walk && (document.pointerLockElement === el || me.touch || !pointer.current) ? [0, 0] : pointer.current;
        hover.current = at ? stage!.pick(...at, me.walk ? ARM : 99) : {};
        // In der Pause stehen auch Lüfter und Lämpchen still
        stage!.draw(me.frame(me.paused ? 0 : dt, part));
        for (const [n, text, value] of world.s.news) if (n > seen) {
          const tone = GOOD.test(text) ? "good" : BAD.test(text) ? "bad" : undefined;
          me.say(me.t(text, { n: value }), tone);
          playSound(tone === "bad" ? (/outage/.test(text) ? "crash" : "hurt") : tone === "good" ? "good" : "coin");
          seen = n;
        }
        const d = me.walk ? hover.current.dev : undefined;
        setAim(d ? me.label(d) : null);
        // Im Rundgang seltener: Jede Aktualisierung der Zahlen kostet ein Bild
        if (now - hudAt < (me.walk ? 600 : 250)) return;
        hudAt = now;
        setStuck(waiting);
        refresh((n) => n + 1);
      };
      id = requestAnimationFrame(loop);
      setReady("ok");
    }).catch(() => !gone && setReady("fail"));
    const el = canvas.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!live.current.walk) zoom(e.deltaY < 0 ? 0.9 : 1 / 0.9);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    const mouse = (e: MouseEvent) => {
      // Manche Browser melden beim Fangen der Maus einen einzelnen Riesensprung
      if (document.pointerLockElement !== el || Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return;
      const k = live.current.mouse * 0.00045;
      scene.current?.look(e.movementX * k, e.movementY * k);
    };
    document.addEventListener("mousemove", mouse);
    // Direkt nach Esc lehnt der Browser kurz ab. Erst wenn es nie klappt, bleibt es beim Ziehen
    let refused = 0;
    const refuse = () => (noLock.current = ++refused > 2);
    const caught = () => document.pointerLockElement === el && (refused = -1e9);
    document.addEventListener("pointerlockerror", refuse);
    document.addEventListener("pointerlockchange", caught);
    return () => {
      gone = true;
      cancelAnimationFrame(id);
      watch?.disconnect();
      el.removeEventListener("wheel", wheel);
      document.removeEventListener("mousemove", mouse);
      document.removeEventListener("pointerlockerror", refuse);
      document.removeEventListener("pointerlockchange", caught);
      if (document.pointerLockElement === el) document.exitPointerLock();
      stage?.dispose();
      scene.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const zoom = (k: number) => {
    const v = scene.current?.view;
    if (v) v.far = Math.max(3, Math.min(120, v.far * k));
  };
  const spin = (a: number) => scene.current && (scene.current.view.turn += a);
  const home = () => scene.current?.overview(caPlace(sim.world().s).w, caPlace(sim.world().s).h);
  const pan = (dx: number, dy: number) => {
    const v = scene.current?.view;
    if (!v) return;
    const k = (v.far * 0.573) / (canvas.current!.clientHeight || 1);
    const [sin, cos] = [Math.sin(v.turn), Math.cos(v.turn)];
    const deep = dy / Math.max(0.35, Math.sin(v.tilt));
    const place = caPlace(sim.world().s);
    v.x = Math.max(-2, Math.min(place.w + 2, v.x - (dx * cos + deep * sin) * k));
    v.z = Math.max(-2, Math.min(place.h + 2, v.z - (-dx * sin + deep * cos) * k));
  };

  // --------------------------------------------------------- Maus und Finger
  const fingers = useRef(new Map<number, [number, number]>());
  const drag = useRef<{ x: number; y: number; moved: boolean; button: number; dev?: number } | null>(null);
  const pinch = useRef<{ far: number; turn: number } | null>(null);
  const aimAt = (e: React.PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2];
  };
  const down = (e: React.PointerEvent) => {
    setTouch(e.pointerType === "touch");
    if (locked()) return;
    canvas.current!.focus({ preventScroll: true });
    // Rundgang: Der Klick fängt die Maus sofort, erst der nächste handelt
    if (walk && e.pointerType === "mouse" && !noLock.current) {
      grabbed.current = true;
      show(null);
      return grab();
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    pinch.current = null;
    if (fingers.current.size > 1) return void (drag.current = null);
    pointer.current = aimAt(e);
    const hit = scene.current?.pick(...pointer.current, walk ? ARM : 99) ?? {};
    drag.current = { x: e.clientX, y: e.clientY, moved: false, button: e.button, dev: !walk && e.button === 0 && tool.t === "cable" && can ? hit.dev?.i : undefined };
    if (drag.current.dev !== undefined && tool.t === "cable" && tool.from === null) setTool({ ...tool, from: drag.current.dev });
  };
  const moving = (e: React.PointerEvent) => {
    if (locked()) return;
    const old = fingers.current.get(e.pointerId);
    if (e.pointerType === "mouse" || old) pointer.current = aimAt(e);
    if (!old) return;
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const [dx, dy] = [e.clientX - old[0], e.clientY - old[1]];
    if (fingers.current.size === 2 && !walk) {
      const [a, b] = [...fingers.current.values()];
      const now = { far: Math.hypot(a[0] - b[0], a[1] - b[1]), turn: Math.atan2(b[1] - a[1], b[0] - a[0]) };
      if (pinch.current) {
        zoom(pinch.current.far / Math.max(1, now.far));
        const twist = now.turn - pinch.current.turn;
        if (Math.abs(twist) < 1) spin(twist);
      }
      pinch.current = now;
      return pan(dx / 2, dy / 2);
    }
    const d = drag.current;
    if (!d) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7) d.moved = true;
    if (!d.moved || d.dev !== undefined) return;
    if (walk) scene.current?.look(-dx * 0.005, -dy * 0.005);
    else if (d.button === 0) pan(dx, dy);
    else {
      spin(-dx * 0.008);
      const v = scene.current!.view;
      v.tilt = Math.max(0.25, Math.min(1.5, v.tilt + dy * 0.006));
    }
  };
  const grabbed = useRef(false);
  const up = (e: React.PointerEvent) => {
    if (grabbed.current) return void (grabbed.current = false);
    if (locked()) {
      if (e.button === 0) use(hover.current);
      else if (e.button === 2) choose(HAND);
      return;
    }
    fingers.current.delete(e.pointerId);
    pinch.current = null;
    const d = drag.current;
    drag.current = null;
    if (!d || e.type === "pointercancel" || !scene.current) return;
    const hit = scene.current.pick(...aimAt(e), walk ? ARM : 99);
    if (e.pointerType !== "mouse") pointer.current = null;
    if (d.moved) {
      // Kabel in einem Zug von Gerät zu Gerät gezogen
      if (d.dev !== undefined && tool.t === "cable" && hit.dev && hit.dev.i !== d.dev) {
        connect(tool.type, d.dev, hit.dev.i);
        setTool({ ...tool, from: null });
      }
      return;
    }
    if (d.button === 2) return tool.t === "hand" ? undefined : choose(HAND);
    // Der erste Klick hat das Gerät schon als Anfang gemerkt
    if (d.dev !== undefined && tool.t === "cable" && tool.from === d.dev && !cableAgain.current) return void (cableAgain.current = true);
    cableAgain.current = false;
    use(hit);
  };
  const cableAgain = useRef(false);

  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    if (isTyping(e) || e.altKey) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      // Markierter Text geht vor
      if (!chosen?.m || e.shiftKey || (key !== "c" && key !== "v") || (key === "c" && !getSelection()?.isCollapsed)) return;
      if (!e.repeat) (key === "c" ? copyLayout : pasteLayout)();
      return e.preventDefault();
    }
    if (walk && ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"].includes(key)) {
      // Pfeiltasten in den Reitern und Auswahlfeldern nicht wegnehmen
      if (key.startsWith("arrow") && (e.target as HTMLElement).closest?.("[role=tablist], [role=radiogroup], button")) return;
      keysDown.current.add(key);
      return e.preventDefault();
    }
    const go: Record<string, () => void> = {
      v: toggleWalk, h: () => choose(HAND), x: () => choose({ t: "remove" }), m: () => choose({ t: "move", id: null }), l: () => setAir((a) => !a), p: togglePause,
      r: () => (chosen && tool.t === "hand" ? act(["v", chosen.i, chosen.x, chosen.y, (chosen.d + 1) % 4]) : turn()), e: () => walk && use(hover.current), f: () => fixAt(walk || !chosen ? hover.current.dev : chosen),
      "1": () => choose({ t: "cable", type: 0, from: null }), "2": () => choose({ t: "cable", type: 1, from: null }), "3": () => choose({ t: "cable", type: 2, from: null }),
      arrowleft: () => pan(60, 0), arrowright: () => pan(-60, 0), arrowup: () => pan(0, 60), arrowdown: () => pan(0, -60), q: () => spin(-0.4), "+": () => zoom(0.85), "-": () => zoom(1.18),
    };
    if (key === "e" && !walk) go.e = () => spin(0.4);
    if (!go[key] || (key.startsWith("arrow") && (e.target as HTMLElement).closest?.("[role=tablist], [role=radiogroup], button"))) return;
    go[key]();
    e.preventDefault();
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    const off = (e: KeyboardEvent) => keysDown.current.delete(e.key.toLowerCase());
    const clear = () => keysDown.current.clear();
    window.addEventListener("keydown", on);
    window.addEventListener("keyup", off);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", on);
      window.removeEventListener("keyup", off);
      window.removeEventListener("blur", clear);
    };
  }, []);

  // ------------------------------------------------------------ Anzeige
  const cap = CA_FEEDS[s.feed].cap;
  const hot = Math.max(0, ...s.dev.map((d) => d.T ?? 0));
  const income = incomePerDay(s);
  const first = can && !hideGuide ? guide(w) : null;
  const next = CA_LEVELS[s.lvl];
  const moved = tool.t === "move" && tool.id !== null;
  const hint = tool.t === "cable" ? (tool.from === null ? "Tap the device where the cable starts." : "Now tap the device where it should end.")
    : tool.t === "move" ? (moved ? "Tap the new place. Press R to turn." : "Tap the device you want to move.")
    : tool.t === "remove" ? "Tap a device to sell it. Unplug single cables in the window of a device."
    : tool.t === "build" ? "Tap a free field. Press R to turn."
    : walk ? (touch ? "Walk with the round pad, look around by dragging, tap a device to open it." : "W A S D to walk, Shift to run, mouse to look. Click or E: open, F: fix or clean, Esc: free the mouse.")
    : "Drag to move the view, turn it with the right mouse button. Tap a device to open it.";
  const bad = s.dev.filter((d) => caTrouble(d) > 0).length;
  return (
    <div className={classes.wrap} data-big={big || undefined} data-lt4-coldaisle={s.t}>
      <div className={classes.bar}>
        <Fact label={t("Money")} value={cents(s.cash)} bad={s.cash < 0} />
        <Fact label={t("Profit yesterday")} value={income === null ? "–" : cents(income)} bad={income !== null && income < 0} />
        <Fact label={t("Reputation")} value={`⭐ ${s.lvl}${next !== undefined ? ` · ${s.rep}/${next}` : ""}`} />
        <Fact label={t("Electricity")} value={w.sum.mains ? `${count(Math.round(w.sum.load / 100) / 10)} / ${count(cap / 1000)} kW` : t("Outage!")} bad={!w.sum.mains || w.sum.load > cap * 0.9} />
        <Fact label={t("Hottest rack")} value={hot ? `${Math.round(hot / 100)} °C` : "–"} bad={hot > 3500} />
        <Fact label={t("Faults")} value={bad} bad={bad > 0} />
        <Fact label={s.limit ? t("Time left") : t("Day {{n}}", { n: Math.floor(s.t / CA_DAY) + 1 })} value={formatClock(((s.limit ? Math.max(0, s.limit - s.t) : s.t) / CA_HZ) * 1000)} />
        {s.goal > 0 && <Fact label={t("Goal")} value={`${cents(s.earned)} / ${cents(s.goal)}`} />}
        {active && (
          <Group ml="auto" gap={6}>
            {alone && can && (
              <Button size="xs" variant={paused ? "filled" : "default"} color={paused ? "orange" : undefined} leftSection={paused ? <IconPlayerPlay size={16} /> : <IconPlayerPause size={16} />} title={`${t(paused ? "Resume" : "Pause")} (P)`} data-pause={paused} onClick={(e) => { e.currentTarget.blur(); togglePause(); }}>{t(paused ? "Resume" : "Pause")}</Button>
            )}
            <SaveButton
              id={game.id} game="coldaisle" suggestion={t("Data center, day {{n}}", { n: Math.floor(s.t / CA_DAY) + 1 })} onOpen={sim.sync}
              hint={t("You can continue the saved data center from the friends menu or in any chat: Play a game. It stays even if the chat is deleted. While you play, it is also saved automatically every 10 minutes.")}
            />
          </Group>
        )}
      </div>

      <div className={classes.stage}>
        <canvas
          ref={canvas} tabIndex={0} aria-label={t("Data center in 3D")} data-aim={tool.t !== "hand" || undefined}
          onPointerDown={down} onPointerMove={moving} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { if (!fingers.current.size) pointer.current = null; }} onContextMenu={(e) => e.preventDefault()}
        />
        {ready === "wait" && <Center pos="absolute" inset={0}><Loader color="gray" /></Center>}
        {ready === "fail" && <Center pos="absolute" inset={0} p="md"><Text c="white" ta="center">{t("Your browser cannot show 3D graphics. Please turn on hardware acceleration (WebGL) or use another browser.")}</Text></Center>}
        <div className={classes.mode}>
          <SegmentedControl size="xs" value={walk ? "walk" : "over"} onChange={(v) => (v === "walk") !== walk && toggleWalk()} data={[{ value: "over", label: `🗺️ ${t("Overview")}` }, { value: "walk", label: `🚶 ${t("Walk around")}` }]} />
        </div>
        <div className={classes.right}>
          <Tip label={`${t(big ? "Smaller" : "Larger")}`} on={() => setBig(!big)}>{big ? <IconArrowsMinimize size={16} /> : <IconArrowsMaximize size={16} />}</Tip>
          <Tip label={`${t("Show air and heat")} (L)`} on={() => setAir(!air)} filled={air}><IconWind size={16} /></Tip>
          {!walk && (
            <>
              <Tip label={t("Zoom in")} on={() => zoom(0.8)}><IconPlus size={16} /></Tip>
              <Tip label={t("Zoom out")} on={() => zoom(1.25)}><IconMinus size={16} /></Tip>
              <Tip label={`${t("Turn the view")} (Q, E)`} on={() => spin(Math.PI / 4)}><IconRotate size={16} /></Tip>
              <Tip label={t("Show the whole room")} on={home}><IconHome size={16} /></Tip>
            </>
          )}
          {(tool.t === "build" || moved) && <Tip label={`${t("Turn")} (R)`} on={turn} filled><IconRotateClockwise size={16} /></Tip>}
        </div>
        {walk && <div className={classes.cross} />}
        {walk && aim && !chosen && <div className={classes.look}>{aim}</div>}
        {walk && touch && (
          <div
            className={classes.stick} aria-label={t("Walk")}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); steer(e); }} onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && steer(e)}
            onPointerUp={() => letGo()} onPointerCancel={() => letGo()}
          ><i style={{ transform: `translate(${knob[0] * 34}px, ${knob[1] * 34}px)` }} /></div>
        )}
        {chosen && (
          <DevicePanel
            key={chosen.i} w={w} act={act} can={can} d={chosen} tell={tell} slot={slot} setSlot={setSlot} clip={{ layout, copy: copyLayout, paste: pasteLayout }} onClose={() => { show(null); if (walk) grab(); }}
            onCopy={() => { setRot(chosen.d); choose({ t: "build", k: chosen.k, copy: chosen.i }); }} onMove={() => { setRot(chosen.d); choose({ t: "move", id: chosen.i }); }}
          />
        )}
        <div className={classes.news} aria-live="polite">
          {paused && <span data-pause>⏸ {t("Paused. You can keep building and look around.")}</span>}
          {stuck && <span data-bad>⏳ {t("No connection to the server. The data center is waiting.")}</span>}
          {news.map((n) => <span key={n.id} data-good={n.tone === "good" || undefined} data-bad={n.tone === "bad" || undefined}>{n.text}</span>)}
        </div>
      </div>

      <div className={classes.tools}>
        {first && (
          <div className={classes.guide} data-step={first[0]}>
            <b>{t("Step {{n}} of {{m}}", { n: first[0] + 1, m: 11 })}</b> <span>{t(first[1])}</span>
            <button type="button" onClick={() => setHideGuide(true)}>{t("Hide the hints")}</button>
          </div>
        )}
        {can && (
          <>
            <div className={classes.row} data-scroll>
              <Pick on={tool.t === "hand"} icon="✋" name={t("Look and open")} k="H" act={() => choose(HAND)} />
              {CABLES.map(([name, k], type) => (type < 2 || s.dev.some((d) => caKind(d).out[2])) && (
                <Pick key={name} id={`cable${type}`} on={tool.t === "cable" && tool.type === type} icon={["🟡", "🔵", "🟢"][type]} name={t(name)} sub={`${cents(CA_CABLES[type].price * 100)} / m`} k={k} act={() => choose({ t: "cable", type, from: null })} />
              ))}
              <Pick on={tool.t === "move"} icon="↔️" name={t("Move")} k="M" act={() => choose({ t: "move", id: null })} />
              <Pick on={tool.t === "remove"} icon="💰" name={t("Sell")} k="X" act={() => choose({ t: "remove" })} />
            </div>
            <SegmentedControl size="xs" value={group} onChange={(v) => setGroup(String(v))} data={GROUPS.map(([value, label]) => ({ value, label: t(label) }))} />
            <div className={classes.row} data-scroll>
              {caBuildable(s).filter((x) => x.k.group === group).map(({ k, index, open: free }) => (
                <Tooltip key={k.id} label={t(DEVICES[k.id][2])} withArrow multiline maw={260} zIndex={460} openDelay={400}>
                  <span><Pick id={k.id} on={tool.t === "build" && tool.k === index && !tool.copy} icon={DEVICES[k.id][1]} name={t(DEVICES[k.id][0])} sub={free ? `${caInStock(s, CA_BOXED + index) ? `📦 ${caInStock(s, CA_BOXED + index)}` : cents(k.price * 100)}${k.cap && k.group !== "rack" ? ` · ${count(k.cap / 1000)} kW` : ""}` : `🔒 ${t("from level {{n}}", { n: k.level })}`} off={!free} act={() => choose({ t: "build", k: index })} /></span>
                </Tooltip>
              ))}
              {tool.t === "build" && tool.copy && <Pick on icon="📋" name={t("Copy with modules")} sub={cents(caCopyPrice(s, tool.k, w.byId.get(tool.copy)))} act={() => {}} />}
            </div>
          </>
        )}
        <Text size="xs" c="dimmed" ta="center">{t(hint)}</Text>
        {walk && !touch && (
          <Group gap="xs" justify="center">
            <Text size="xs" id="coldaisle-mouse">{t("Mouse speed")}</Text>
            <Slider w={160} size="sm" min={1} max={12} value={mouse} onChange={setMouse} label={null} thumbProps={{ "aria-labelledby": "coldaisle-mouse" }} />
          </Group>
        )}
      </div>

      <div className={classes.panel}>
        <Tabs value={tab} onChange={setTab} keepMounted={false}>
          <Tabs.List mb="xs">
            <Tabs.Tab value="jobs">{t("Contracts")}</Tabs.Tab>
            <Tabs.Tab value="company">{t("Company")}</Tabs.Tab>
            <Tabs.Tab value="coin">Frostcoin</Tabs.Tab>
            <Tabs.Tab value="ai">{t("AI")}</Tabs.Tab>
            <Tabs.Tab value="balance">{t("Balance")}</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="jobs"><JobsPanel w={w} act={act} can={can} /></Tabs.Panel>
          <Tabs.Panel value="company"><CompanyPanel w={w} act={act} can={can} onBuild={(k) => { setGroup(CA_KINDS[k].group); choose({ t: "build", k, stock: true }); canvas.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }} /></Tabs.Panel>
          <Tabs.Panel value="coin"><CoinPanel w={w} act={act} can={can} /></Tabs.Panel>
          <Tabs.Panel value="ai"><AiPanel w={w} act={act} can={can} /></Tabs.Panel>
          <Tabs.Panel value="balance"><BalancePanel w={w} /></Tabs.Panel>
        </Tabs>
      </div>
    </div>
  );

  function steer(e: React.PointerEvent) {
    const r = e.currentTarget.getBoundingClientRect();
    const [x, y] = [((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1];
    const k = 1 / Math.max(1, Math.hypot(x, y));
    stick.current = [x * k, y * k];
    setKnob(stick.current);
  }
  function letGo() {
    stick.current = [0, 0];
    setKnob([0, 0]);
  }
}
const Fact = ({ label, value, bad }: { label: string; value: string | number; bad?: boolean }) => <div className={classes.fact} data-bad={bad || undefined}><span>{label}</span><b>{value}</b></div>;
const Tip = ({ label, on, filled, children }: { label: string; on: () => void; filled?: boolean; children: React.ReactNode }) => (
  <Tooltip label={label} withArrow position="left" zIndex={460}><ActionIcon variant={filled ? "filled" : "default"} onClick={(e) => { e.currentTarget.blur(); on(); }} aria-label={label}>{children}</ActionIcon></Tooltip>
);
const Pick = ({ id, on, icon, name, sub, k, off, act }: { id?: string; on: boolean; icon: string; name: string; sub?: string; k?: string; off?: boolean; act: () => void }) => (
  <button type="button" data-tool={id} aria-pressed={on} disabled={off} onClick={(e) => { e.currentTarget.blur(); act(); }}><em aria-hidden>{icon}</em><span>{name}{sub && <small>{sub}</small>}</span>{k && <kbd>{k}</kbd>}</button>
);
