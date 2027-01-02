// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Brett für "Ewige Feinde": Schlachtfeld, Ausbildung, Türme, Spezialangriff und Aufstieg ins nächste Zeitalter.
import { useEffect, useMemo, useRef, useState } from "react";
import { ActionIcon, Button, Group, SegmentedControl, Stack, Text, Tooltip } from "@mantine/core";
import { IconFocusCentered, IconPlayerPause, IconPlayerPlay } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  copyFeud, FEUD_AGES, FeudCommand, feudCan, feudCrumble, feudEnd, FeudEvent, FEUD_HZ, feudKind, FeudOrder, FEUD_QUEUE, feudRefund, feudRoles, FEUD_ROLES, FEUD_SLOTS, feudSlotCost, FEUD_SPECIAL_REST, feudTower, feudTowerCost,
  FEUD_TOWERS, feudUnit, FEUD_W, FeudWorld, FEUD_XP, runFeud,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { gameHeight } from "../full-screen";
import { playSound } from "../game-sound";
import { formatClock, useNow } from "../parts";
import { isTyping } from "../use-directions";
import { useLiveWorld } from "../use-live-world";
import { SLOTS_AT } from "./feud-art";
import { AGES, ROLE_HINTS, SPECIAL_HINTS, SPECIAL_ICONS, SPECIALS, TOWER_HINTS, TOWER_NAMES, UNIT_NAMES } from "./feud-names";
import { EDGE, feudColor, Fx, FX_MS, paintFeud, Scene, towerIcon, unitIcon, WORLD } from "./feud-scene";
import classes from "./feud.module.css";

interface FeudView {
  mode: "versus" | "coop";
  started: boolean;
  tick: number;
  start: number;
  rate: number;
  base: FeudWorld;
  turns: FeudOrder[];
  ready: boolean[];
  gone: boolean[];
  until: number | null;
  end: { best: number; reason: string } | null;
}
const RATES = [0, 1, 2, 4];
const TOWER_KEYS = ["q", "w", "e"];
/** Kleinster Maßstab; auf schmalen Bildschirmen wird geschwenkt */
const MIN_ZOOM = 0.39;
/** Vorlauf, damit eine kleine Ungenauigkeit der Uhr beim Fortsetzen keinen Countdown auslöst */
const SLACK = 1000;
const release = () => (document.activeElement as HTMLElement | null)?.blur();
const amount = (n: number) => Math.floor(n).toLocaleString();

export function FeudBoard(p: BoardProps) {
  return <Battle key={p.game.id} {...p} />;
}

function Battle(p: BoardProps) {
  const { game, seat, myTurn, busy, move, nameOf, clockOffset } = p;
  const { t } = useTranslation();
  const raw = p.view as FeudView;
  const view = useMemo(() => ({ ...raw, start: raw.start - (raw.tick ? SLACK : 0) }), [raw]);
  const { set } = view.base;
  const alone = game.seats.length === 1;
  const live = useLiveWorld<FeudWorld, FeudOrder>({ ...p, view }, {
    copy: copyFeud, run: runFeud, over: (w) => w.over,
    ticks: (_w, ms) => Math.min(feudEnd(set), view.tick + Math.max(0, Math.floor(((ms - (view.tick ? SLACK : 0)) * view.rate * FEUD_HZ) / 1000))),
    time: (_w, tick) => (view.tick ? SLACK : 0) + ((tick - view.tick) * 1000) / ((view.rate || 1) * FEUD_HZ),
  });
  const { world, advance, push } = live;
  // Der Haken rechnet ab dem ersten Bild auf dem gemeinsamen Stand; hier genügt eine Zahl zum Neuzeichnen
  const [, redraw] = useState(0);
  const w = world.current;
  const home = seat === null ? 0 : set.sides[seat];
  const me = seat === null ? null : w.pl[seat];
  const side = w.sides[home];
  const playing = myTurn && game.status === "running" && !view.end;
  const inGame = playing && view.started && !w.over && !!me;
  const acting = inGame && view.rate > 0;
  const names = set.sides.map((_, s) => (s < set.humans ? nameOf(s) : set.sides.length - set.humans > 1 ? t("Computer {{n}}", { n: s - set.humans + 1 }) : t("Computer")));

  const [slot, setSlot] = useState<number | null>(null);
  const [hint, setHint] = useState("");
  const [news, setNews] = useState<{ id: number; text: string; bad: boolean }[]>([]);
  const [wide, setWide] = useState(false);
  const [follow, setFollow] = useState(true);
  const canvas = useRef<HTMLCanvasElement>(null);
  const look = useRef({ width: 0, height: 0, zoom: 1, cam: 0 });
  const nextNews = useRef(1);
  const say = (text: string, bad = false) => {
    const id = nextNews.current++;
    setNews((x) => [...x.filter((n) => n.text !== text && !(bad && n.bad)).slice(-2), { id, text, bad }]);
    window.setTimeout(() => setNews((x) => x.filter((n) => n.id !== id)), 4500);
  };
  const setCam = (x: number) => {
    const l = look.current;
    l.cam = Math.max(0, Math.min(WORLD - l.width / l.zoom, x));
  };
  const state = useRef({ say, setCam, t, names, home, seat, slot, follow, view, move, playing });
  state.current = { say, setCam, t, names, home, seat, slot, follow, view, move, playing };

  // --------------------------------------------------------------- Bild
  useEffect(() => {
    release();
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const px = Math.min(2, window.devicePixelRatio || 1);
    const measure = () => {
      const width = el.parentElement!.clientWidth;
      const height = Math.round(Math.max(210, Math.min(gameHeight(el) - (width < 700 ? 460 : 390), width * (width < 700 ? 0.62 : 0.4))));
      const l = look.current;
      if (!width || (width === l.width && height === l.height)) return;
      const middle = l.cam + l.width / l.zoom / 2;
      Object.assign(l, { width, height, zoom: Math.max(width / WORLD, MIN_ZOOM) });
      el.width = Math.round(width * px);
      el.height = Math.round(height * px);
      el.style.height = `${height}px`;
      state.current.setCam(middle - width / l.zoom / 2);
      setWide(width / l.zoom < WORLD - 1);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el.parentElement!);
    window.addEventListener("resize", measure);
    const land: Scene["land"] = { age: -1, old: -1, at: 0 };
    let fx: Fx[] = [];
    let seen = -1;
    let drawn = 0;
    let asked = 0;
    let warned = false;
    let id = 0;
    const loop = () => {
      id = requestAnimationFrame(loop);
      const now = performance.now();
      const { w: x, before, ms, part } = advance();
      const s = state.current;
      // Beim ersten Bild und beim Aufholen keine alten Meldungen nachholen
      const events = x.events.filter((e) => e.t > seen && e.t > x.tick - 12);
      seen = Math.max(seen, x.tick);
      x.events = [];
      for (const ev of events) {
        const mine = "d" in ev && ev.d === s.home;
        if (FX_MS[ev.e] && fx.length < 160) {
          const bounty = ev.e === "die" && !mine && s.seat !== null ? Math.round((feudUnit(ev.k).cost * 1.12 * x.set.pace) / x.set.sides.filter((d) => d === s.home).length) : undefined;
          // Fallen mehrere auf einmal, steht ihr Gold in einer Zahl
          const near = bounty ? fx.find((f) => f.gold && now - f.at < 350) : undefined;
          if (near) near.gold! += bounty!;
          fx.push({ ev, at: now, gold: near ? undefined : bounty });
        }
        sound(ev, mine);
        if (ev.e === "age" && ev.s !== s.seat) s.say(s.t("{{name}} reaches: {{age}}", { name: s.names[ev.s], age: s.t(AGES[ev.a]) }), !mine);
        if (ev.e === "special" && ev.s !== s.seat) s.say(`${SPECIAL_ICONS[ev.a]} ${s.names[ev.s]}: ${s.t(SPECIALS[ev.a])}`, !mine);
      }
      if (!warned && x.tick > feudCrumble(x.set) && !x.over) {
        warned = true;
        s.say(s.t("The walls are crumbling: hits on fortresses count three times!"), true);
      }
      fx = fx.filter((f) => now - f.at < FX_MS[f.ev.e]!);
      const l = look.current;
      if (l.width) {
        if (s.follow) {
          // Dorthin schauen, wo gekämpft wird
          const front = (d: number) => x.units.find((u) => u.d === d)?.p ?? 0;
          const [a, b] = [front(s.home), front(1 - s.home)];
          const goal = !a && !b ? 0 : (a + (b ? FEUD_W - b : a)) / 2;
          s.setCam(l.cam + (goal + EDGE - l.width / l.zoom / 2 - l.cam) * 0.06);
        }
        paintFeud({ c, width: l.width, height: l.height, px, zoom: l.zoom, cam: l.cam, w: x, before, part, ms: now, home: s.home, fx, selected: s.slot, land });
        c.setTransform(px, 0, 0, px, 0, 0);
        if (l.width / l.zoom < WORLD - 1) overview(c, x, s.home, l);
        const wait = s.view.started && !s.view.end ? Math.ceil(-ms / 1000) : 0;
        if (wait > 0) {
          c.font = "800 84px system-ui, sans-serif";
          c.textAlign = "center";
          c.lineWidth = 8;
          c.strokeStyle = "#000a";
          c.fillStyle = "#fff";
          c.strokeText(String(wait), l.width / 2, l.height / 2 + 20);
          c.fillText(String(wait), l.width / 2, l.height / 2 + 20);
        }
      }
      if (now - drawn > 120) {
        drawn = now;
        redraw((n) => n + 1);
      }
      // Hier ist das Spiel schon entschieden: den Server bitten, gleich nachzusehen
      if (x.over && !s.view.end && s.playing && now - asked > 1500) {
        if (asked) s.move({ t: "check" });
        asked = now;
      }
    };
    id = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(id);
      watch.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [advance]);

  // Wer allein spielt und das Fenster schließt, soll seine Festung nicht verlieren
  const leaving = useRef(() => {});
  leaving.current = () => {
    if (playing && alone && view.started && view.rate > 0) move({ t: "rate", n: 0 });
  };
  useEffect(() => {
    const hide = () => document.hidden && leaving.current();
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      leaving.current();
    };
  }, []);

  // ------------------------------------------------------------- Befehle
  const no = (text: string) => {
    playSound("error");
    say(t(text), true);
  };
  const order = (o: FeudCommand) => {
    // Ohne das t der Übertragung: Sonst erkennt der Haken den bestätigten Befehl nicht wieder und führt ihn doppelt aus
    push(o as unknown as Omit<FeudOrder, "k" | "s">);
    redraw((n) => n + 1);
  };
  const ready = () => {
    release();
    if (acting) return true;
    if (inGame) no("The game is paused.");
    return false;
  };
  const train = (r: number) => {
    if (!ready() || r >= feudRoles(me!.age)) return;
    if (me!.queue.length >= FEUD_QUEUE) return no("Five units are already in training.");
    if (!feudCan.train(w, seat!, r)) return no("Not enough gold");
    playSound("tick");
    order({ c: "train", r });
  };
  const free = side.towers.findIndex((x, i) => i < side.slots && !x);
  const target = slot !== null && slot < side.slots ? slot : free;
  const build = (b: number) => {
    if (!ready()) return;
    if (target < 0) return no("All tower places are taken. Tap one to replace its tower.");
    const old = side.towers[target];
    if (old && old.s !== seat) return no("This tower belongs to your teammate.");
    if (old?.k === me!.age * FEUD_TOWERS + b) return no("This tower is already standing there.");
    if (!feudCan.tower(w, seat!, b, target)) return no("Not enough gold");
    order({ c: "tower", i: target, b });
    setSlot(null);
  };
  const pickSlot = (i: number) => {
    release();
    if (i < side.slots) return setSlot(slot === i ? null : i);
    if (i > side.slots || !ready()) return;
    if (!feudCan.slot(w, seat!)) return no("Not enough gold");
    order({ c: "slot" });
  };
  const sell = () => {
    if (!ready() || slot === null) return;
    order({ c: "sell", i: slot });
    playSound("coin");
    setSlot(null);
  };
  const rise = () => {
    if (!ready()) return;
    if (!feudCan.age(w, seat!)) return no(me!.age === FEUD_AGES - 1 ? "You have reached the last age." : "Not enough experience yet.");
    order({ c: "age" });
  };
  const special = () => {
    if (!ready()) return;
    if (!feudCan.special(w, seat!)) return no("Your special attack is not ready yet.");
    order({ c: "special" });
  };
  const speed = (n: number) => {
    release();
    move({ t: "rate", n });
  };
  const canRate = inGame && alone && w.tick > 0;
  const lastRate = useRef(1);
  if (view.rate) lastRate.current = RATES.indexOf(view.rate);

  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey || !inGame) return;
    const key = e.key.toLowerCase();
    const pan = key === "arrowleft" ? -90 : key === "arrowright" ? 90 : 0;
    if (pan && wide) {
      setFollow(false);
      setCam(look.current.cam + pan);
    } else if (e.repeat) return;
    else if (/^[1-5]$/.test(key)) train(Number(key) - 1);
    else if (TOWER_KEYS.includes(key)) build(TOWER_KEYS.indexOf(key));
    else if (key === "f") special();
    else if (key === "r") rise();
    else if (key === " " && canRate) speed(view.rate ? 0 : lastRate.current);
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  // ----------------------------------------------------- Maus und Finger
  const drag = useRef<{ x: number; cam: number; moved: boolean } | null>(null);
  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, cam: look.current.cam, moved: false };
  };
  const moving = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const by = e.clientX - d.x;
    if (Math.abs(by) > 6) d.moved = true;
    if (!d.moved || !wide) return;
    if (follow) setFollow(false);
    setCam(d.cam - by / look.current.zoom);
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved || e.type === "pointercancel" || !inGame) return;
    const box = canvas.current!.getBoundingClientRect();
    const l = look.current;
    const x = (e.clientX - box.left) / l.zoom + l.cam - EDGE;
    const y = (e.clientY - box.top - l.height) / l.zoom + 50;
    const i = SLOTS_AT.findIndex(([a, b], n) => n < side.slots && Math.abs(a - x) < 30 && y < b + 12 && y > b - 55);
    if (i >= 0) pickSlot(i);
  };

  // ------------------------------------------------------------- Anzeige
  const now = useNow(!!view.until && !view.started, clockOffset);
  const left = feudEnd(set) - w.tick;
  const color = seat === null ? "#228be6" : feudColor(set.sides, seat, home);
  const about = (text: string) => ({ onMouseEnter: () => setHint(text), onMouseLeave: () => setHint(""), onFocus: () => setHint(text), onBlur: () => setHint("") });
  const waiting = me ? Math.max(0, me.rest - w.tick) : 0;
  const chosen = slot === null ? null : side.towers[slot];
  const Fortress = ({ d }: { d: number }) => {
    const x = w.sides[d];
    return (
      <div className={classes.side} data-foe={d !== home || undefined}>
        <div className={classes.who}>
          {set.sides.map((q, s) => q === d && <span key={s}><i style={{ background: feudColor(set.sides, s, home) }} />{names[s]} · {t(AGES[w.pl[s].age])}</span>)}
        </div>
        <div className={classes.hp} role="img" aria-label={t("Fortress: {{n}} of {{m}}", { n: Math.ceil(x.hp), m: Math.round(x.max) })}>
          <div style={{ width: `${(100 * Math.max(0, x.hp)) / x.max}%` }} /><span>{amount(Math.ceil(Math.max(0, x.hp)))} / {amount(Math.round(x.max))}</span>
        </div>
      </div>
    );
  };
  const prepared = seat !== null && view.ready[seat];
  return (
    <Stack gap={8}>
      <div className={classes.bar}>
        {Fortress({ d: home })}
        <div className={classes.middle}>
          <span className={classes.clock} data-late={w.tick > feudCrumble(set) || undefined} title={t("Time left")}>{formatClock((left / FEUD_HZ) * 1000)}</span>
          {canRate && (
            <Group gap={4} wrap="nowrap">
              <Tooltip label={`${view.rate ? t("Pause") : t("Continue")} (${t("Space bar")})`} withArrow zIndex={450}>
                <ActionIcon size={28} variant={view.rate ? "default" : "filled"} onClick={() => speed(view.rate ? 0 : lastRate.current)} aria-label={view.rate ? t("Pause") : t("Continue")}>{view.rate ? <IconPlayerPause size={15} /> : <IconPlayerPlay size={15} />}</ActionIcon>
              </Tooltip>
              <SegmentedControl size="xs" value={String(lastRate.current)} onChange={(x) => speed(Number(x))} data={[1, 2, 3].map((n) => ({ value: String(n), label: `${RATES[n]}×` }))} aria-label={t("Speed")} />
            </Group>
          )}
        </div>
        {Fortress({ d: 1 - home })}
      </div>

      {!view.started && !view.end && (
        <div className={classes.prepare}>
          <Group gap="sm" justify="center">
            <Text size="sm">{t("Bring down the enemy fortress before yours falls.")}{view.until ? ` ${formatClock(view.until - now)}` : ""}</Text>
            {playing && <Button size="xs" loading={busy} color={prepared ? "gray" : undefined} onClick={() => move({ t: "ready", on: !prepared })}>{alone ? t("Start") : prepared ? t("Not ready yet") : t("I am ready")}</Button>}
          </Group>
          {!alone && <Text size="xs" ta="center">{view.ready.map((x, i) => (view.gone[i] ? null : `${x ? "✅" : "⏳"} ${nameOf(i)}`)).filter(Boolean).join("   ")}</Text>}
        </div>
      )}

      <div className={classes.stage}>
        <canvas ref={canvas} role="img" aria-label={t("Battlefield")} data-wide={wide || undefined} onPointerDown={down} onPointerMove={moving} onPointerUp={up} onPointerCancel={up} />
        <div className={classes.news} aria-live="polite">{news.map((n) => <span key={n.id} data-bad={n.bad || undefined}>{n.text}</span>)}</div>
        {inGame && !view.rate && <div className={classes.paused}>⏸ {t("Paused")}</div>}
        {wide && !follow && <ActionIcon className={classes.front} variant="default" size="lg" onClick={() => { release(); setFollow(true); }} aria-label={t("Follow the fight")}><IconFocusCentered size={18} /></ActionIcon>}
      </div>

      {inGame && me && (
        <>
          <div className={classes.money}>
            <span className={classes.gold} aria-label={t("Gold")}>🪙 {amount(me.gold)}</span>
            <div className={classes.xp} data-ready={feudCan.age(w, seat!) || undefined}>
              {me.age < FEUD_AGES - 1 ? <>⭐ {amount(me.xp)} / {amount(FEUD_XP[me.age + 1])} {t("experience")}</> : <>⭐ {t("You have reached the last age.")}</>}
              <div><div style={{ width: `${me.age < FEUD_AGES - 1 ? Math.min(100, (100 * (me.xp - FEUD_XP[me.age])) / (FEUD_XP[me.age + 1] - FEUD_XP[me.age])) : 100}%` }} /></div>
            </div>
            {me.age < FEUD_AGES - 1 && (
              <button type="button" className={classes.big} data-kind="age" disabled={!feudCan.age(w, seat!)} onClick={rise} {...about(t("New units and towers, a stronger fortress and a new special attack."))}>⬆ {t(AGES[me.age + 1])}<kbd>R</kbd></button>
            )}
            <button type="button" className={classes.big} data-kind="special" disabled={waiting > 0} onClick={special} {...about(t(SPECIAL_HINTS[me.age]))}>
              {SPECIAL_ICONS[me.age]} {t(SPECIALS[me.age])}{waiting > 0 ? ` ${Math.ceil(waiting / FEUD_HZ)}` : ""}<kbd>F</kbd>
              {waiting > 0 && <i style={{ width: `${100 - (100 * waiting) / FEUD_SPECIAL_REST}%` }} />}
            </button>
          </div>
          <div className={classes.panels}>
            <div className={classes.panel}>
              <div className={classes.row} role="group" aria-label={t("Train units")}>
                {FEUD_ROLES.slice(0, feudRoles(me.age)).map((_, r) => {
                  const k = feudKind(me.age, r);
                  const info = feudUnit(k);
                  return (
                    <button key={r} type="button" className={classes.card} data-poor={!feudCan.train(w, seat!, r) || undefined} data-unit={r} onClick={() => train(r)}
                      {...about(`${t(UNIT_NAMES[k])}: ${t(ROLE_HINTS[r])} ❤️ ${info.hp} · ⚔️ ${info.dmg}`)}>
                      <img src={unitIcon(k, color)} alt="" /><span>{t(UNIT_NAMES[k])}</span><b>🪙 {amount(info.cost)}</b><kbd>{r + 1}</kbd>
                    </button>
                  );
                })}
              </div>
              <div className={classes.line} role="group" aria-label={t("In training")}>
                {Array.from({ length: FEUD_QUEUE }, (_, i) => {
                  const k = me.queue[i];
                  return (
                    <button key={i} type="button" className={classes.slot} disabled={k === undefined} onClick={() => { if (ready()) order({ c: "cancel", i }); }} aria-label={k === undefined ? t("Empty place") : t("Cancel {{name}}", { name: t(UNIT_NAMES[k]) })}
                      {...(k === undefined ? {} : about(t("Tap to cancel and get the gold back.")))}>
                      {k !== undefined && <>{!i && <i style={{ width: `${Math.min(100, (100 * me.work) / feudUnit(k).time)}%` }} />}<img src={unitIcon(k, color)} alt="" /></>}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className={classes.panel}>
              <div className={classes.row} role="group" aria-label={t("Build towers")}>
                {Array.from({ length: FEUD_TOWERS }, (_, b) => {
                  const k = me.age * FEUD_TOWERS + b;
                  const info = feudTower(k);
                  return (
                    <button key={b} type="button" className={classes.card} data-poor={target < 0 || !feudCan.tower(w, seat!, b, target) || undefined} data-tower={b} onClick={() => build(b)}
                      {...about(`${t(TOWER_NAMES[k])}: ${t(TOWER_HINTS[b])} ⚔️ ${info.dmg}`)}>
                      <img src={towerIcon(k, color)} alt="" /><span>{t(TOWER_NAMES[k])}</span><b>🪙 {amount(target < 0 ? info.cost : feudTowerCost(w, seat!, b, target))}</b><kbd>{TOWER_KEYS[b].toUpperCase()}</kbd>
                    </button>
                  );
                })}
              </div>
              <div className={classes.slots} role="group" aria-label={t("Tower places")}>
                {Array.from({ length: FEUD_SLOTS }, (_, i) => {
                  const x = side.towers[i];
                  const next = i === side.slots;
                  const text = x ? t(TOWER_NAMES[x.k]) : i < side.slots ? t("Free tower place") : t("New tower place");
                  return (
                    <button key={i} type="button" className={classes.slot} disabled={i > side.slots} aria-pressed={i < side.slots ? slot === i : undefined} aria-label={text} onClick={() => pickSlot(i)} {...about(x ? `${text}. ${t("Tap, then choose a new tower or sell it.")}` : text)}>
                      {x ? <img src={towerIcon(x.k, feudColor(set.sides, x.s, home))} alt="" /> : next ? `🪙 ${amount(feudSlotCost(w, home) ?? 0)}` : i > side.slots ? "🔒" : "·"}
                    </button>
                  );
                })}
                <Button size="compact-xs" h={34} variant="default" disabled={!chosen || chosen.s !== seat} onClick={sell}>{t("Sell")}{chosen ? ` +${amount(feudRefund(chosen))}` : ""}</Button>
              </div>
            </div>
          </div>
          <div className={classes.hint}>{hint || (wide ? t("Drag the battlefield to look around.") : "")}</div>
        </>
      )}
      {view.end && (
        <Group gap="md" justify="center">
          {set.sides.map((_, s) => <Text key={s} size="sm"><b style={{ color: feudColor(set.sides, s, home) }}>●</b> {names[s]}: {t("{{a}} units sent, {{b}} defeated", { a: w.pl[s].sent, b: Math.round(w.pl[s].killed) })}</Text>)}
        </Group>
      )}
    </Stack>
  );
}

/** Übersicht über das ganze Feld, wenn nur ein Teil ins Bild passt */
function overview(c: CanvasRenderingContext2D, w: FeudWorld, home: number, l: { width: number; height: number; zoom: number; cam: number }) {
  const wide = l.width - 20;
  const y = l.height - 11;
  const at = (x: number) => 10 + ((x + EDGE) / WORLD) * wide;
  c.fillStyle = "#0b0f1899";
  c.beginPath();
  c.roundRect(10, y - 5, wide, 10, 5);
  c.fill();
  c.fillStyle = "#ffffff38";
  c.beginPath();
  c.roundRect(10 + (l.cam / WORLD) * wide, y - 5, (l.width / l.zoom / WORLD) * wide, 10, 5);
  c.fill();
  for (const u of w.units) {
    c.fillStyle = u.d === home ? "#74c0fc" : "#ff8787";
    c.beginPath();
    c.arc(at(u.d === home ? u.p : FEUD_W - u.p), y, feudUnit(u.k).size > 60 ? 3.6 : 2.2, 0, Math.PI * 2);
    c.fill();
  }
}

function sound(ev: FeudEvent, mine: boolean) {
  switch (ev.e) {
    case "melee":
      return playSound(ev.k >= feudKind(5, 0) ? "zap" : ev.k % FEUD_ROLES.length === 3 && ev.k >= feudKind(3, 0) ? "cannon" : "clack", 0.9, 0.35);
    case "shoot": {
      const age = Math.floor(ev.k >= 100 ? (ev.k - 100) / FEUD_TOWERS : ev.k / FEUD_ROLES.length);
      const big = ev.k >= 100 && (ev.k - 100) % FEUD_TOWERS > 0;
      return playSound(age === 5 ? "beam" : age > 2 ? (big ? "cannon" : "shot") : "launch", big ? 0.8 : 1.2, age > 2 && !big ? 0.35 : 0.2);
    }
    case "land":
      return ev.splash ? playSound("boom", 1.4, 0.25) : undefined;
    case "die":
      return playSound(mine ? "drop" : "coin", 1, mine ? 0.4 : 0.3);
    case "strike":
      return playSound(ev.a === 1 ? "step" : "boom", 1, ev.a === 1 ? 0.6 : 0.7);
    case "special":
      return playSound(ev.a === 5 ? "beam" : ev.a === 2 ? "good" : "engine");
    case "age":
      return playSound(mine ? "powerup" : "claim");
    case "base":
      return mine ? playSound("hurt", 1, 0.35) : undefined;
    case "tower":
      return mine ? playSound("place") : undefined;
  }
}
