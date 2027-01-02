// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spielfläche von "Strippenzieher": 3D-Bild, Steuerung mit Maus und Tastatur oder Fingern, Anzeigen, Ausbau.
import { ReactNode, useEffect, useRef, useState } from "react";
import { Button, Slider, Switch, Text } from "@mantine/core";
import { useFullscreenElement } from "@mantine/hooks";
import { useTranslation } from "react-i18next";
import {
  hpAddress, hpBonus, hpCarry, hpCleared, hpCost, hpDone, hpHall, HP_CLOCKS, HP_FIX_MS, HP_HALLS, hpLeft, HP_LIVES, hpLost, hpOver, HP_TICK_MS, hpPay, hpPullMs, hpScanner, hpServices, hpTangle, HP_UPGRADES, HpWorld,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { SEAT_COLORS } from "../catalog";
import { playSound, SoundName } from "../game-sound";
import { SaveButton } from "../tycoon-saves";
import { isTyping } from "../use-directions";
import { useCount } from "../use-money";
import { useHeap } from "../use-heap";
import { CABLE_COLORS, CABLE_NAMES, HALL_NAMES, SERVICE_NAMES, UPGRADE_TEXTS } from "./heap-names";
import { HeapAim, HeapScene } from "./heap-scene";
import classes from "./heap.module.css";

interface Hud {
  aim: HeapAim;
  /** 0–1 beim Ziehen und Reparieren */
  work: number;
  /** Scanner: Richtung in Grad und Entfernung */
  way: { a: number; turn: number; away: number } | null;
  /** Restzeit in Sekunden, nur mit Uhr */
  left: number | null;
}
/** Ab so vielen Sekunden wird es eng */
const HURRY = 20;
const clockText = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
type Mode = "paused" | "play" | "shop";
const STICK = 46;
const SPEED_KEY = "lt4-heap-look";
const FINE_KEY = "lt4-heap-fine";
const MOVE: Record<string, [number, number]> = { w: [1, 0], arrowup: [1, 0], s: [-1, 0], arrowdown: [-1, 0], a: [0, -1], arrowleft: [0, -1], d: [0, 1], arrowright: [0, 1] };
const readLook = () => {
  try {
    return Math.max(1, Math.min(10, Number(localStorage.getItem(SPEED_KEY)) || 5));
  } catch {
    return 5;
  }
};
const readFine = () => {
  try {
    return localStorage.getItem(FINE_KEY) === "on";
  } catch {
    return false;
  }
};
/** Unveränderlicher Ausschnitt des Stands für React */
const signature = (w: HpWorld) => [w.hall, w.lives, w.c, w.coins, w.up.join(), w.broken, w.players.map((p) => p.hold.join()).join(";")].join("|");

export default function HeapStage({ view, game, seat, myTurn, busy, move, nameOf, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const count = useCount();
  const place = view.coop ? seat! : 0;
  const active = myTurn && game.status === "running";
  const f = useHeap({ own: view.own, n: view.seats[seat!].n, place, busy, active, coop: view.coop, others: game.seats.length > 1, clockOffset, send: move });
  const [, setSeen] = useState("");
  const [hud, setHud] = useState<Hud>({ aim: null, work: 0, way: null, left: null });
  const [mode, setMode] = useState<Mode>("paused");
  /** Mauszeiger mit Absicht frei, das Spiel läuft weiter */
  const [loose, setLoose] = useState(false);
  const [news, setNews] = useState<{ id: number; text: string; kind: "good" | "bad" | "info" }[]>([]);
  /** Zugabe auf die Uhr, blitzt kurz auf */
  const [bonus, setBonus] = useState<{ id: number; s: number } | null>(null);
  const [speed, setSpeed] = useState(readLook);
  /** hohe Details, nur für diese Person auf diesem Gerät; ein Wechsel baut das Bild neu auf */
  const [fine, setFine] = useState(readFine);
  /** Standort und Blick über den Wechsel hinweg */
  const spot = useRef<{ hall: number; lives?: number; at: [number, number, number, number] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [touch, setTouch] = useState(() => window.matchMedia?.("(pointer: coarse)").matches ?? false);
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const { ref: full, toggle, fullscreen } = useFullscreenElement<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const scene = useRef<HeapScene | null>(null);
  const keys = useRef(new Set<string>());
  const press = useRef(false);
  const job = useRef<{ aim: NonNullable<HeapAim>; since: number } | null>(null);
  const nextNews = useRef(1);
  const w = f.world();
  const h = hpHall(w.seed, w.hall);
  const hold = w.players[place].hold;
  const cleared = hpCleared(w);
  const over = hpOver(w) || !active;

  const say = (text: string, kind: "good" | "bad" | "info" = "info") => {
    const id = nextNews.current++;
    setNews((x) => [...x.filter((n) => n.text !== text).slice(-2), { id, text, kind }]);
    window.setTimeout(() => setNews((x) => x.filter((n) => n.id !== id)), kind === "good" ? 6500 : 3500);
  };
  const refresh = () => setSeen(signature(f.world()));

  // ----------------------------------------------------------------- Handlungen
  /** Meldungen zu allem, was sich im Stand getan hat, auch durch andere */
  const was = useRef({ hall: w.hall, lives: w.lives, services: hpServices(w), broken: w.broken, cleared });
  const report = () => {
    const now = f.world();
    const old = was.current;
    const next = { hall: now.hall, lives: now.lives, services: hpServices(now), broken: now.broken, cleared: hpCleared(now) };
    was.current = next;
    if (next.hall !== old.hall) {
      job.current = null;
      return say(t("New hall: {{name}}", { name: t(HALL_NAMES[next.hall]) }), "info");
    }
    if (next.lives !== old.lives) {
      job.current = null;
      playSound(next.lives ? "error" : "lose");
      if (next.lives) say(t("Time is up! The hall starts again, your equipment stays. Attempts left: {{n}}", { n: next.lives }), "bad");
      return;
    }
    if (next.services > old.services) say(t("Back online: {{name}}", { name: t(SERVICE_NAMES[next.hall][next.services - 1]) }), "good");
    if (next.broken >= 0 && next.broken !== old.broken) {
      say(t("Rack {{name}} has failed! Hold the button in front of it to repair it.", { name: hpHall(now.seed, now.hall).racks[next.broken].name }), "bad");
      playSound("zap");
    }
    if (next.cleared && !old.cleared) playSound("win");
  };
  const act = (kind: "g" | "p" | "d" | "u" | "r" | "n", value: number, sound: SoundName) => {
    const before = hpLeft(f.world(), f.now());
    const e = f.act(kind, value);
    if (!e) return null;
    if (e === "late" || e === "lost") return refresh(), null;
    const more = Math.round((hpLeft(f.world(), f.now()) - before) / 1000);
    if (f.world().clock && kind !== "n" && more > 0) setBonus({ id: nextNews.current++, s: more });
    playSound(e === "service" ? "done" : e === "done" ? "good" : sound, e === "done" ? 1 + Math.random() * 0.12 : 1);
    refresh();
    return e;
  };
  /** Taste gedrückt: einstecken geht sofort, ziehen und reparieren dauert */
  const begin = () => {
    const now = f.world();
    const aim = scene.current?.aim;
    press.current = true;
    if (!aim || over) return;
    if (aim.t === "port") {
      const cables = hpHall(now.seed, now.hall).cables;
      const mine = now.players[place].hold;
      const i = mine.find((k) => cables[k].ends.some((e, b) => e === aim.a && !(Number(now.c[k]) & (b + 1))));
      if (i !== undefined) return void act("p", i * 2 + (cables[i].ends[0] === aim.a ? 0 : 1), "stick");
      playSound("error");
      return say(mine.length ? t("None of your plugs belongs in {{name}}.", { name: hpAddress(h, aim.a) }) : t("Your hands are empty. Pull a cable out of the heap first."));
    }
    if (aim.t === "cable" && now.players[place].hold.length >= hpCarry(now)) {
      playSound("error");
      return say(t("Your hands are full. Plug in what you carry first."));
    }
    if (aim.t === "rack" && now.broken !== aim.i) return;
    job.current = { aim, since: performance.now() };
    playSound("slide");
  };
  const release = () => {
    press.current = false;
    job.current = null;
  };
  /** Läuft jedes Bild: Fortschritt beim Ziehen und Reparieren */
  const work = (now: number) => {
    const j = job.current;
    if (!j) {
      // Weiter gedrückt gehalten: gleich das nächste Kabel
      const a = scene.current!.aim;
      if (press.current && a?.t === "cable" && !over && f.world().players[place].hold.length < hpCarry(f.world())) job.current = { aim: a, since: now };
      return 0;
    }
    const world = f.world();
    const a = scene.current!.aim;
    // Beim Ziehen darf das Kabel aus dem Fadenkreuz rutschen, solange man beim Haufen bleibt
    if ((j.aim.t === "rack" && (a?.t !== "rack" || a.i !== j.aim.i)) || (j.aim.t === "cable" && (!a || a.t !== "cable"))) {
      job.current = null;
      return 0;
    }
    const total = j.aim.t === "rack" ? HP_FIX_MS : j.aim.t === "cable" ? hpPullMs(world, j.aim.i) : 0;
    const part = (now - j.since) / total;
    if (part < 1) return part;
    job.current = null;
    if (j.aim.t === "rack") act("r", j.aim.i, "powerup");
    else if (j.aim.t === "cable") act("g", j.aim.i, "take");
    return 0;
  };
  const drop = (i?: number) => {
    const mine = f.world().players[place].hold;
    const k = i ?? mine[mine.length - 1];
    if (k !== undefined) act("d", k, "drop");
  };
  const buy = (i: number) => {
    const world = f.world();
    if (!act("u", i * 10 + world.up[i] + 1, "coin")) playSound("error");
  };

  // ------------------------------------------------------------------ Steuerung
  const play = () => {
    setMode("play");
    setLoose(false);
    stage.current?.focus({ preventScroll: true });
    if (touch) return;
    // Ohne Mausfang (manche Browser) dreht man sich mit gedrückter Maustaste
    try {
      void (canvas.current?.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {});
    } catch {
      /* siehe oben */
    }
  };
  /** Nur den Mauszeiger freigeben: keine Pause, das Vollbild bleibt. Noch einmal oder ein Klick in die Halle fängt ihn wieder */
  const free = () => {
    if (over) return;
    if (mode !== "play" || loose) return play();
    release();
    setLoose(true);
    live.current.loose = true;
    if (document.pointerLockElement) document.exitPointerLock();
  };
  const screen = async () => {
    const caught = !!document.pointerLockElement;
    await toggle()?.catch(() => {});
    // Manche Browser geben beim Wechsel die Maus frei: wieder fangen, sonst bleibt es bei der Pause
    if (caught) setTimeout(() => {
      if (!document.pointerLockElement && canvas.current && !live.current.over) void Promise.resolve(canvas.current.requestPointerLock()).then(() => document.pointerLockElement && setMode("play"), () => {});
    }, 150);
  };
  const shop = () => {
    if (document.pointerLockElement) document.exitPointerLock();
    release();
    keys.current.clear();
    setMode((m) => (m === "shop" ? "paused" : "shop"));
  };
  const next = () => {
    if (over || !hpCleared(f.world())) return;
    if (act("n", 0, "go") && mode !== "play") play();
  };
  const refine = () => {
    setFine(!fine);
    release();
    say(fine ? t("High detail off") : t("High detail on"));
    try {
      localStorage.setItem(FINE_KEY, fine ? "off" : "on");
    } catch {
      /* ohne Speicher gilt es bis zum Schließen */
    }
  };
  /** Die Uhr läuft, solange man in der Halle oder im Laden ist; in der Pause steht sie */
  const ticked = useRef(0);
  const beep = useRef(0);
  const tick = (now: number): number | null => {
    const world = f.world();
    if (!world.clock) return null;
    const runs = mode !== "paused" && !over && !hpCleared(world);
    if (runs && (now - ticked.current > HP_TICK_MS || hpLeft(world, f.now()) === 0)) {
      ticked.current = now;
      f.act("t", 0);
    }
    const left = Math.ceil((runs ? hpLeft(f.world(), f.now()) : f.world().left!) / 1000);
    if (runs && left <= 10 && left !== beep.current) playSound("tick");
    beep.current = left;
    return left;
  };
  const live = useRef({ loose, tick, refine, free, screen, next, begin, release, work, drop, shop, play, report, refresh, mode, speed, over, view, game, nameOf });
  live.current = { loose, tick, refine, free, screen, next, begin, release, work, drop, shop, play, report, refresh, mode, speed, over, view, game, nameOf };

  useEffect(() => {
    let s: HeapScene;
    try {
      s = new HeapScene(canvas.current!, fine);
    } catch {
      setFailed(true);
      return;
    }
    scene.current = s;
    const measure = () => {
      const r = stage.current!.getBoundingClientRect();
      if (r.width && r.height) s.resize(Math.round(r.width), Math.round(r.height));
    };
    const world = () => {
      const { view: v, game: g, nameOf: name } = live.current;
      const mates = v.coop ? g.seats.map((x: unknown, i: number) => i).filter((i: number) => i !== place && !v.seats[i].done) : [];
      s.setWorld(f.world(), place, mates.map((i: number) => ({ seat: i, color: SEAT_COLORS[i], name: name(i) })));
    };
    world();
    if (spot.current?.hall === f.world().hall && spot.current.lives === f.world().lives) [s.x, s.z, s.yaw, s.pitch] = spot.current.at;
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(stage.current!);
    let id = 0;
    let last = performance.now();
    let hudAt = 0;
    const loop = (now: number) => {
      id = requestAnimationFrame(loop);
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      world();
      const input = { ahead: pad.current[0], side: pad.current[1] };
      if (live.current.mode === "play") for (const k of keys.current) {
        input.ahead += MOVE[k][0];
        input.side += MOVE[k][1];
      }
      s.frame(dt, input, now);
      f.here.current = [s.x, s.z, s.yaw];
      const done = live.current.mode === "play" ? live.current.work(performance.now()) : 0;
      if (now - hudAt < 70) return;
      hudAt = now;
      const left = live.current.tick(now);
      s.hurry = left !== null && left <= HURRY && live.current.mode !== "paused";
      live.current.report();
      live.current.refresh();
      const goal = hpScanner(f.world()) ? s.targets()[0] : undefined;
      const next: Hud = { left, aim: s.aim, work: Math.round(done * 50) / 50, way: goal ? { a: goal.a, turn: Math.round((s.bearing(goal.a) * 180) / Math.PI / 3) * 3, away: Math.round(goal.away) } : null };
      setHud((x) => (JSON.stringify(x) === JSON.stringify(next) ? x : next));
    };
    id = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(id);
      watch.disconnect();
      spot.current = { hall: f.world().hall, lives: f.world().lives, at: [s.x, s.z, s.yaw, s.pitch] };
      s.dispose();
      scene.current = null;
    };
  }, [fine]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => void (document.pointerLockElement && document.exitPointerLock()), []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const l = live.current;
      if (k === "b" && !e.repeat) l.shop();
      else if (k === "f") {
        if (!e.repeat) void l.screen();
      } else if (k === "m") {
        if (!e.repeat) l.free();
      }
      else if (k === "g" && l.mode !== "shop") {
        if (!e.repeat) l.refine();
      } else if (l.mode === "shop" && k === "escape") l.shop();
      else if (l.mode !== "play") return;
      else if (k in MOVE) keys.current.add(k);
      else if (k === "e" || k === " ") {
        if (!e.repeat) l.begin();
      } else if (k === "enter") l.next();
      else if (k === "q" && !e.repeat) l.drop();
      else return;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keys.current.delete(k);
      if (k === "e" || k === " ") live.current.release();
    };
    const lost = () => {
      keys.current.clear();
      live.current.release();
    };
    const lock = () => {
      if (document.pointerLockElement) return;
      lost();
      if (live.current.loose) return;
      setMode((m) => (m === "play" ? "paused" : m));
    };
    const turn = (e: MouseEvent) => {
      if (!document.pointerLockElement) return;
      const k = live.current.speed * 0.00045;
      // Manche Browser melden beim Fangen einen einzelnen Riesensprung
      if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) scene.current?.look(e.movementX * k, e.movementY * k);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", lost);
    document.addEventListener("pointerlockchange", lock);
    document.addEventListener("mousemove", turn);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", lost);
      document.removeEventListener("pointerlockchange", lock);
      document.removeEventListener("mousemove", turn);
    };
  }, []);

  // Nach dem Ende die Maus freigeben
  useEffect(() => {
    if (!over) return;
    if (document.pointerLockElement) document.exitPointerLock();
    setMode("paused");
  }, [over]);

  /** Finger: links laufen, rechts umsehen; Maus ohne Mausfang: ziehen zum Umsehen */
  const pad = useRef<[number, number]>([0, 0]);
  const fingers = useRef(new Map<number, { x: number; y: number; walk: boolean }>());
  const pointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && document.pointerLockElement) return e.button === 0 ? begin() : e.button === 2 ? drop() : undefined;
    if (e.pointerType === "mouse" && loose) return play();
    if (e.pointerType !== "mouse") setTouch(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    const walk = e.pointerType !== "mouse" && e.clientX - r.left < r.width * 0.42;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, walk });
    if (walk) setStick({ x: e.clientX - r.left, y: e.clientY - r.top, dx: 0, dy: 0 });
  };
  const pointerMove = (e: React.PointerEvent) => {
    const p = fingers.current.get(e.pointerId);
    if (!p) return;
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    if (p.walk) {
      const k = Math.min(1, STICK / Math.max(1, Math.hypot(dx, dy)));
      pad.current = [(-dy * k) / STICK, (dx * k) / STICK];
      setStick((s) => s && { ...s, dx: dx * k, dy: dy * k });
    } else {
      scene.current?.look(dx * speed * 0.0011, dy * speed * 0.0011);
      Object.assign(p, { x: e.clientX, y: e.clientY });
    }
  };
  const pointerUp = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && document.pointerLockElement) return release();
    if (fingers.current.get(e.pointerId)?.walk) {
      pad.current = [0, 0];
      setStick(null);
    }
    fingers.current.delete(e.pointerId);
  };

  // -------------------------------------------------------------------- Anzeige
  const done = hpDone(w);
  const { aim } = hud;
  const fits = aim?.t === "port" && hold.some((k) => h.cables[k].ends.some((e, b) => e === aim.a && !(Number(w.c[k]) & (b + 1))));
  let hint: ReactNode = null;
  if (aim?.t === "cable" && h.cables[aim.i]) {
    const c = h.cables[aim.i];
    const over = hpTangle(w, aim.i);
    hint = <><b style={{ color: CABLE_COLORS[c.kind] }}>{t(CABLE_NAMES[c.kind])}</b> {hpAddress(h, c.ends[0])} ↔ {hpAddress(h, c.ends[1])} · {count(hpPay(w, c.kind))} €<br />{over ? t("Hold to pull, {{n}} cables lie on top", { n: over }) : t("Hold to pull, it lies loose")}</>;
  } else if (aim?.t === "port") hint = <><b>{hpAddress(h, aim.a)}</b>{fits ? <> · <span className={classes.fits}>{t("fits, click to plug in")}</span></> : null}</>;
  else if (aim?.t === "rack") hint = <><b>{t("Rack {{name}}", { name: h.racks[aim.i]?.name })}</b>{w.broken === aim.i ? <> · {t("Hold to repair")}</> : null}</>;

  const best = HP_UPGRADES.some((u, i) => w.up[i] < u.max && hpCost(i, w.up[i]) <= w.coins);
  const stop = { "data-mantine-stop-propagation": "true" };
  const detail = (
    <Switch
      size="sm" checked={fine} onChange={refine} label={`${t("High detail")}${touch ? "" : " (G)"}`} {...stop}
      title={t("Sharper picture with shadows, reflections and finer cables and racks. Only for you on this device. Needs a good graphics card.")}
    />
  );
  if (failed) return <Text c="red" ta="center" py="xl">{t("The 3D view needs WebGL, which this browser does not offer.")}</Text>;
  return (
    <>
      <div
        ref={(el) => { stage.current = el; full(el); }} className={classes.stage} data-full={fullscreen || undefined} tabIndex={0} aria-label={t("Hall")}
        {...(mode === "shop" ? stop : {})}
      >
        <canvas
          ref={canvas} data-mode={mode} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp}
          onContextMenu={(e) => e.preventDefault()}
        />
        <div className={classes.top}>
          <div className={classes.box}>
            <b>{t(HALL_NAMES[w.hall])}</b> <span className={classes.dim}>{t("Hall {{n}} of {{m}}", { n: w.hall + 1, m: w.halls })}</span>
            <div className={classes.bar} role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={w.c.length} aria-label={t("Cables")}><i style={{ width: `${(done / w.c.length) * 100}%` }} /></div>
            <span className={classes.dim}>{t("{{n}} of {{m}} cables", { n: done, m: w.c.length })}</span>
          </div>
          <div className={classes.side}>
            <span className={classes.box}><b>{count(w.coins)} €</b></span>
            <button type="button" className={classes.key} data-new={best || undefined} onClick={shop} {...stop}>🛒 {t("Shop")} <kbd>B</kbd></button>
            {!touch && !over && mode === "play" && <button type="button" className={classes.key} data-new={loose || undefined} onClick={free} aria-label={t("Free the mouse")} aria-pressed={loose} title={t("Free the mouse")} {...stop}>🖱 <kbd>M</kbd></button>}
            <button type="button" className={classes.key} onClick={() => void screen()} aria-label={t("Full screen")} title={t("Full screen")} {...stop}>⛶ <kbd>F</kbd></button>
          </div>
        </div>
        {hud.left !== null && !cleared && (
          <div className={classes.clock} data-hurry={(hud.left <= HURRY && mode !== "paused") || undefined} role="timer" aria-label={t("Time left")}>
            <b>{clockText(hud.left)}</b>
            <span title={t("Attempts left: {{n}}", { n: w.lives })} aria-label={t("Attempts left: {{n}}", { n: w.lives })}>{"♥".repeat(w.lives ?? 0)}<i>{"♥".repeat(HP_LIVES - (w.lives ?? 0))}</i></span>
            {bonus && <em key={bonus.id}>+{bonus.s} s</em>}
          </div>
        )}
        {hud.way && mode === "play" && (
          <div className={classes.way}><i style={{ transform: `rotate(${hud.way.turn}deg)` }}>➤</i> {hpAddress(h, hud.way.a)} · {hud.way.away} m</div>
        )}
        {mode === "play" && (
          <>
            <div className={classes.cross} data-hit={fits || aim?.t === "cable" || (aim?.t === "rack" && w.broken === aim.i) || undefined} style={{ "--work": hud.work } as React.CSSProperties} />
            {loose ? <div className={classes.hint}>{t("The mouse is free. Click into the hall or press M to go on.")}</div> : hint && <div className={classes.hint}>{hint}</div>}
          </>
        )}
        <div className={classes.news} aria-live="polite">{news.map((n) => <span key={n.id} data-kind={n.kind}>{n.text}</span>)}</div>
        <div className={classes.hold}>
          {hold.map((i) => {
            const c = h.cables[i];
            return (
              <div key={i} className={classes.cable} style={{ borderColor: CABLE_COLORS[c.kind] }} title={t(CABLE_NAMES[c.kind])}>
                {c.ends.map((e, b) => <span key={b} data-in={Number(w.c[i]) & (b + 1) ? true : undefined} data-aim={(aim?.t === "port" && aim.a === e) || undefined}>{hpAddress(h, e)}</span>)}
              </div>
            );
          })}
          {hold.length > 0 && <span className={classes.dim}>{hold.length}/{hpCarry(w)}</span>}
        </div>
        {stick && <div className={classes.stick} style={{ left: stick.x, top: stick.y }}><i style={{ transform: `translate(${stick.dx}px, ${stick.dy}px)` }} /></div>}
        {touch && mode === "play" && (
          <div className={classes.buttons}>
            <button type="button" aria-label={t("Put down")} onClick={() => drop()}>⤓</button>
            <button type="button" className={classes.main} aria-label={t("Pull or plug in")} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); begin(); }} onPointerUp={release} onPointerCancel={release} onContextMenu={(e) => e.preventDefault()}>✋</button>
          </div>
        )}
        {cleared && !over && mode !== "shop" && (
          <div className={classes.sheet} data-clear>
            <b>🎉 {t("{{name}} is back online!", { name: t(HALL_NAMES[w.hall]) })}</b>
            <span>{t("Next: {{name}} with {{n}} cables", { name: t(HALL_NAMES[w.hall + 1]), n: HP_HALLS[w.hall + 1].cables })}</span>
            <Button {...stop} onClick={next}>{t("Go to the next hall")}{touch ? "" : " ⏎"}</Button>
          </div>
        )}
        {mode === "paused" && !cleared && (
          <div className={classes.cover} onClick={() => !over && play()}>
            <div className={classes.sheet} onClick={(e) => e.stopPropagation()}>
              {over ? <><b>{t("Game over")}</b>{hpLost(w) && <span>{t("The time has run out. You connected {{n}} cables.", { n: w.total })}</span>}</> : (
                <>
                  <Button size="md" onClick={play} data-autofocus>{t("Enter the hall")}</Button>
                  <ul>
                    {touch ? (
                      <><li>{t("Left thumb: walk, right thumb: look around")}</li><li>{t("Hold ✋: pull a cable. Tap ✋: plug it in at the port you aim at")}</li></>
                    ) : (
                      <>
                        <li><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> {t("walk, mouse: look around")}</li>
                        <li>{t("Hold the left mouse button or")} <kbd>E</kbd>: {t("pull a cable, repair a rack")}</li>
                        <li>{t("Click on a port: plug in")}</li>
                        <li><kbd>Q</kbd>: {t("put a cable down")} · <kbd>B</kbd>: {t("Shop")} · <kbd>G</kbd>: {t("High detail")}</li>
                        <li><kbd>F</kbd>: {t("Full screen")} · <kbd>M</kbd>: {t("free the mouse")}</li>
                      </>
                    )}
                  </ul>
                  {w.clock && <span className={classes.dim}>{t("The clock stands still during a break, but not in the shop. Every cable brings {{n}} s, at most {{m}} fit on the clock.", { n: Math.round(hpBonus(w, f.now()) / 1000), m: clockText(HP_CLOCKS[w.clock].max / 1000) })}</span>}
                  <label className={classes.speed}>
                    {t("Turning speed")}
                    <Slider min={1} max={10} value={speed} label={null} aria-label={t("Turning speed")} onChange={(v) => { setSpeed(v); try { localStorage.setItem(SPEED_KEY, String(v)); } catch { /* ohne Speicher gilt es bis zum Schließen */ } }} />
                  </label>
                  {fullscreen && detail}
                </>
              )}
            </div>
          </div>
        )}
        {mode === "shop" && (
          <div className={classes.cover} onClick={shop}>
            <div className={classes.shop} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("Shop")}>
              <div className={classes.shopHead}><b>🛒 {t("Shop")}</b><b>{count(w.coins)} €</b></div>
              {view.coop && game.seats.length > 1 && <span className={classes.dim}>{t("Money and equipment belong to the whole team.")}</span>}
              <div className={classes.goods}>
                {HP_UPGRADES.map((u, i) => {
                  const [icon, name, text] = UPGRADE_TEXTS[u.id];
                  const lvl = w.up[i];
                  const cost = hpCost(i, lvl);
                  return (
                    <button key={u.id} type="button" disabled={lvl >= u.max || cost > w.coins || over} onClick={() => buy(i)} data-upgrade={u.id} {...stop}>
                      <em>{icon}</em>
                      <span><b>{t(name)}</b><small>{t(text)}</small><small className={classes.dots}>{"●".repeat(lvl)}{"○".repeat(u.max - lvl)}</small></span>
                      <strong>{lvl >= u.max ? t("Maximum") : `${count(cost)} €`}</strong>
                    </button>
                  );
                })}
              </div>
              <Button {...stop} onClick={play}>{t("Back to work")}</Button>
            </div>
          </div>
        )}
      </div>
      <div className={classes.foot}>
        {detail}
        <SaveButton
          id={game.id} game="heap" suggestion={t("{{n}} cables connected", { n: w.total })} onOpen={f.sync}
          hint={t("You can continue the saved game from the friends menu or in any chat: Play a game. It stays even if the chat is deleted. The game is also saved automatically every 25 cables.")}
        />
        <Text size="xs" c="dimmed">{w.clock ? t("The clock only runs while someone plays. After the third time it runs out, the game is over.") : t("Work in the hall only continues while someone plays. There is no time limit.")}</Text>
      </div>
    </>
  );
}
