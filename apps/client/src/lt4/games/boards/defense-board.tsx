// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hardware Defence": Die Welle läuft im Browser. Danach gehen die Eingaben an den Server, der sie mit
// denselben Regeln (lib/arcade/defense) nachspielt.
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Badge, Button, Group, SegmentedControl, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  defenseAct, DefenseAct, defenseAt, DEFENSE_FALL_POINTS, DEFENSE_H, DEFENSE_HZ, DEFENSE_LEVELS, defenseRoad, DefenseRun, DefenseShot, DEFENSE_W, defenseWave, ENEMIES, EnemyKind, sellValue,
  startDefenseWave, stepDefense, TowerKind, TOWER_KINDS, TOWERS, towerStats, upgradeCost,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { boardPixels } from "../full-screen";
import { isTyping } from "../use-directions";
import { SeatChips, countText } from "../parts";
import { Aim, center, COLOR, Gone, GONE_MS, H, paintBoard, paintEnemy, paintFlow, paintGone, paintRange, paintRunner, paintServer, paintShot, paintTower, S, Shot, SHOT_MS, spot, W } from "./defense-art";
import { playSound, SoundName } from "../game-sound";
import classes from "../games.module.css";

const TOWER_NAMES: Record<TowerKind, [string, string]> = {
  firewall: ["Firewall", "Fast shots at one target"],
  fan: ["Case fan", "Slows down everything nearby"],
  scanner: ["Virus scanner", "Hits a whole group"],
  antenna: ["Antenna", "Long range, strong single shots"],
  psu: ["Power supply", "Lightning jumps to four targets"],
};
const ENEMY_NAMES: Record<EnemyKind, string> = { bug: "Bug", spam: "Spam", worm: "Worm", trojan: "Trojan", ransom: "Ransomware" };
const SHOT_SOUNDS: Record<TowerKind, SoundName> = { firewall: "shot", fan: "shot", scanner: "scan", antenna: "beam", psu: "zap" };
/** Dasselbe Bild wie auf der Platine, für Knöpfe und Vorschau */
function Picture({ kind, lv = 1, size }: { kind: TowerKind | EnemyKind; lv?: number; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const c = el.getContext("2d")!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, el.width, el.height);
    const k = el.width / (kind === "ransom" ? 74 : 48);
    c.setTransform(k, 0, 0, k, el.width / 2, el.height / 2);
    c.lineJoin = "round";
    c.lineCap = "round";
    if (kind in TOWERS) paintTower(c, kind as TowerKind, lv, 0, { angle: -0.6, at: -1e9 }, false);
    else {
      if (kind === "worm") c.translate(13, 0);
      paintEnemy(c, kind as EnemyKind, 0, 1, 0);
    }
  }, [kind, lv]);
  return <canvas ref={ref} width={size * 2} height={size * 2} style={{ width: size, height: size, display: "block" }} aria-hidden />;
}
interface Live {
  run: DefenseRun;
  /** Eingaben seit dem letzten Stand des Servers */
  acts: DefenseAct[];
  on: boolean;
  t0: number;
  /** wartet auf den Server */
  sent: boolean;
  effects: Shot[];
  gone: Gone[];
  /** wohin jedes Gerät zeigt */
  aims: Map<number, Aim>;
  /** wann es gebaut oder ausgebaut wurde */
  built: Map<number, number>;
  /** letzter Treffer am Server */
  hurt: number;
}
const fresh = (run: DefenseRun): Live => ({ run: structuredClone(run), acts: [], on: false, t0: 0, sent: false, effects: [], gone: [], aims: new Map(), built: new Map(), hurt: -1e9 });

export function DefenseBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const [, draw] = useReducer((x: number) => x + 1, 0);
  const own = seat === null ? null : view.seats[seat];
  const live = useRef<Live | null>(null);
  if (!live.current && own) live.current = fresh(own.run);
  const [kind, setKind] = useState<TowerKind | null>("firewall");
  const [at, setAt] = useState<number | null>(null);
  const [speed, setSpeed] = useState("1");
  const [paused, setPaused] = useState(false);
  const hover = useRef<number | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const map: string = own?.run.map ?? view.seats[0].run.map;
  const road = useMemo(() => defenseRoad(map), [map]);
  // Der Server hat die Welle nachgespielt (oder abgelehnt): ab hier gilt sein Stand
  useEffect(() => {
    const l = live.current;
    if (!l || !own || busy || !l.sent) return;
    // Laufende Effekte und Blickrichtungen bleiben
    live.current = { ...fresh(own.run), effects: l.effects, gone: l.gone, aims: l.aims, hurt: l.hurt };
    draw();
  }, [view, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  const state = useRef({ speed: 1, paused, kind, at, move, myTurn });
  state.current = { speed: Number(speed), paused, kind, at, move, myTurn };
  const act = (a: [string, number, TowerKind?]) => {
    const l = live.current;
    if (!l || !myTurn || l.sent || l.run.over) return false;
    const x = [l.on ? l.run.t : -1, ...a] as DefenseAct;
    if (!defenseAct(l.run, x)) return false;
    l.acts.push(x);
    playSound(a[0] === "b" ? "place" : a[0] === "u" ? "powerup" : "coin");
    if (a[0] !== "s") l.built.set(a[1], performance.now());
    draw();
    return true;
  };
  const begin = () => {
    const l = live.current;
    if (!l || l.on || l.sent || !myTurn || l.run.over) return;
    startDefenseWave(l.run);
    Object.assign(l, { on: true, t0: 0 });
    setPaused(false);
    draw();
  };
  useEffect(() => {
    if (!canvas.current) return;
    const el = canvas.current;
    const px = boardPixels(H);
    el.width = W * px;
    el.height = H * px;
    const c = el.getContext("2d")!;
    const base = document.createElement("canvas");
    base.width = el.width;
    base.height = el.height;
    const b = base.getContext("2d")!;
    b.setTransform(px, 0, 0, px, 0, 0);
    paintBoard(b, map, road);
    const goal = spot(defenseAt(map, Infinity));
    let id = 0;
    let last = 0;
    let shown = "";
    const loop = (time: number) => {
      id = requestAnimationFrame(loop);
      const l = live.current;
      if (!l) return;
      const { speed: fast, paused: stop, kind: k, at: chosen, move: send, myTurn: on } = state.current;
      const gone = Math.min(200, time - (last || time));
      last = time;
      if (l.on && !stop) {
        l.t0 += (gone * fast * DEFENSE_HZ) / 1000;
        while (l.t0 >= 1 && l.on) {
          l.t0--;
          const wave = l.run.wave;
          const falls = l.run.falls ?? 0;
          const shots: DefenseShot[] = [];
          const was = new Map(l.run.enemies.map((e) => [e.id, { k: e.k, at: spot(defenseAt(map, e.d)) }]));
          const lives = l.run.lives;
          const done = stepDefense(l.run, shots);
          for (const s of shots) {
            l.effects.push({ ...s, at: time });
            playSound(SHOT_SOUNDS[s.k], 1, 0.7);
            const [x, y] = center(s.c);
            const [tx, ty] = spot(s.to[0]);
            l.aims.set(s.c, { angle: Math.atan2(ty - y, tx - x), at: time });
          }
          if (l.run.lives < lives) {
            l.hurt = time;
            playSound("hurt");
          }
          const left = new Set(l.run.enemies.map((e) => e.id));
          for (const [e, { k: what, at: [x, y] }] of was) {
            if (left.has(e)) continue;
            // Wer beim Server ankommt, bringt kein Geld
            const near = Math.hypot(x - goal[0], y - goal[1]) < 6;
            if (!near) playSound(what === "ransom" ? "boom" : "pop");
            l.gone.push({ x, y, k: what, money: near ? 0 : ENEMIES[what].money, at: time });
          }
          if (done) {
            Object.assign(l, { on: false, sent: true });
            if ((l.run.falls ?? 0) > falls) playSound("boom");
            else if (!l.run.over) playSound("done");
            send({ t: "wave", wave, falls, acts: l.acts });
          }
        }
      }
      l.effects = l.effects.filter((e) => time - e.at < SHOT_MS);
      l.gone = l.gone.filter((e) => time - e.at < GONE_MS);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(base, 0, 0);
      c.setTransform(px, 0, 0, px, 0, 0);
      c.lineJoin = "round";
      c.lineCap = "round";
      paintFlow(c, map, time);
      const sel = l.run.towers.find((q) => q.c === chosen);
      const over = hover.current;
      if (sel) paintRange(c, ...center(sel.c), towerStats(sel.k, sel.lv).range * S, COLOR[sel.k], true, time);
      else if (on && k && over !== null && !l.run.towers.some((q) => q.c === over)) {
        const ok = !road.has(over) && l.run.money >= TOWERS[k].cost;
        paintRange(c, ...center(over), towerStats(k, 1).range * S, COLOR[k], ok, time);
        c.save();
        c.globalAlpha = ok ? 0.65 : 0.3;
        c.translate(...center(over));
        paintTower(c, k, 1, time, { angle: -0.6, at: -1e9 }, false);
        c.restore();
      }
      for (const q of l.run.towers) {
        const pop = Math.min(1, (time - (l.built.get(q.c) ?? -1e9)) / 260);
        c.save();
        c.translate(...center(q.c));
        // federt beim Bauen und Ausbauen kurz auf
        const k = pop < 1 ? 1 + Math.sin(pop * Math.PI) * 0.22 : 1;
        c.scale(k, k);
        paintTower(c, q.k, q.lv, time, l.aims.get(q.c) ?? { angle: -Math.PI / 2, at: -1e9 }, l.on && !stop);
        c.restore();
      }
      const part = l.on ? l.t0 : 0;
      // Hinten laufende zuerst, damit vordere oben liegen
      for (const e of [...l.run.enemies].sort((x, y) => x.d - y.d)) paintRunner(c, map, e, e.d + part * ENEMIES[e.k].speed * e.slow, time);
      paintServer(c, map, l.run.lives, time, Math.max(0, 1 - (time - l.hurt) / 450));
      for (const e of l.effects) paintShot(c, e, time);
      for (const e of l.gone) paintGone(c, e, time);
      const next = [l.run.money, l.run.lives, l.run.score, l.on, l.sent, l.run.over, l.run.enemies.length].join();
      if (next !== shown) draw();
      shown = next;
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [map, road, !own]); // eslint-disable-line react-hooks/exhaustive-deps
  const l = live.current;
  const run = l?.run;
  const chosen = run?.towers.find((q) => q.c === at) ?? null;
  const cell = (e: React.PointerEvent | React.MouseEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * DEFENSE_W);
    const y = Math.floor(((e.clientY - r.top) / r.height) * DEFENSE_H);
    return x < 0 || y < 0 || x >= DEFENSE_W || y >= DEFENSE_H ? null : y * DEFENSE_W + x;
  };
  const click = (c: number | null) => {
    if (c === null || !run) return;
    if (run.towers.some((q) => q.c === c)) setAt(at === c ? null : c);
    else if (at !== null) setAt(null);
    else if (kind) act(["b", c, kind]);
  };
  const keys = useRef({ begin });
  keys.current = { begin };
  useEffect(() => {
    if (!myTurn) return;
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (/^[1-5]$/.test(e.key)) {
        setKind(TOWER_KINDS[Number(e.key) - 1]);
        setAt(null);
      } else if (e.key === " " && (e.target as HTMLElement)?.tagName !== "BUTTON") {
        if (live.current?.on) setPaused((x) => !x);
        else keys.current.begin();
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [myTurn]);
  const coming = run && !run.over ? defenseWave(run.wave).reduce<Partial<Record<EnemyKind, number>>>((a, [, k]) => ({ ...a, [k]: (a[k] ?? 0) + 1 }), {}) : {};
  const up = chosen && chosen.lv < DEFENSE_LEVELS ? upgradeCost(chosen.k, chosen.lv) : null;
  return (
    <Stack gap="xs" align="center">
      {game.seats.length > 1 && <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => { const r = view.seats[i].run; return `${r.score} · ${t("Wave")} ${r.waves ? `${r.wave}/${r.waves}` : r.wave + 1}${view.seats[i].done ? " ✓" : ""}`; }} />}
      {run && (
        <>
          <Group gap="xs" justify="center">
            <Badge size="lg" variant="light" color="gray" tt="none">{countText(t, "Wave", run.wave + 1, run.waves)}</Badge>
            <Badge size="lg" variant="light" color="yellow" tt="none" data-money>🪙 {run.money}</Badge>
            <Badge size="lg" variant="light" color={run.lives < 8 ? "red" : "pink"} tt="none">♥ {run.lives}</Badge>
            {!!run.falls && <Badge size="lg" variant="light" color="red" tt="none" title={t("Restarts of the server")}>🔁 {run.falls}</Badge>}
            <Badge size="lg" variant="light" tt="none">{t("Points")}: {run.score}</Badge>
          </Group>
          <canvas
            ref={canvas} className={classes.defense} role="img" aria-label={`Hardware Defence: ${t("{{n}} devices", { n: run.towers.length })}`} data-ready={myTurn || undefined}
            onPointerMove={(e) => (hover.current = e.pointerType === "mouse" ? cell(e) : null)} onPointerLeave={() => (hover.current = null)} onClick={(e) => click(cell(e))}
          />
          {myTurn && !run.over && (
            <>
              <Group gap="xs" justify="center">
                {l!.on ? <Button size="sm" variant="default" onClick={(e) => { e.currentTarget.blur(); setPaused(!paused); }}>{paused ? t("Continue") : t("Pause")}</Button>
                  : <Button size="sm" loading={l!.sent} onClick={(e) => { e.currentTarget.blur(); begin(); }}>{t("Start wave {{n}}", { n: run.wave + 1 })}</Button>}
                <SegmentedControl size="xs" value={speed} onChange={(x) => setSpeed(String(x))} data={["1", "2", "4"].map((x) => ({ value: x, label: `${x}×` }))} aria-label={t("Speed")} />
                {!l!.on && (
                  <Group gap={8} wrap="nowrap">
                    <Text size="sm">{t("Coming up")}:</Text>
                    {Object.entries(coming).map(([k, n]) => <Group key={k} gap={2} wrap="nowrap" title={t(ENEMY_NAMES[k as EnemyKind])}><Text size="sm" fw={700}>{n}×</Text><Picture kind={k as EnemyKind} size={26} /></Group>)}
                  </Group>
                )}
              </Group>
              {chosen ? (
                <Group gap="xs" justify="center" className={classes.towerInfo}>
                  <Picture kind={chosen.k} lv={chosen.lv} size={44} />
                  <Text size="sm" fw={700}>{t(TOWER_NAMES[chosen.k][0])}, {t("level {{n}}", { n: chosen.lv })}</Text>
                  {up !== null ? <Button size="xs" disabled={run.money < up} onClick={() => act(["u", chosen.c])}>{t("Upgrade for {{n}}", { n: up })}</Button> : <Text size="sm">{t("Fully upgraded")}</Text>}
                  <Button size="xs" variant="default" onClick={() => { act(["s", chosen.c]); setAt(null); }}>{t("Sell for {{n}}", { n: sellValue(chosen) })}</Button>
                  <Button size="xs" variant="subtle" color="gray" onClick={() => setAt(null)}>{t("Close")}</Button>
                </Group>
              ) : (
                <div className={classes.towers}>
                  {TOWER_KINDS.map((k) => (
                    <button key={k} type="button" data-k={k} data-on={kind === k || undefined} data-poor={run.money < TOWERS[k].cost || undefined} aria-pressed={kind === k} onClick={(e) => { e.currentTarget.blur(); setKind(k); }}>
                      <Picture kind={k} size={40} /><b>{t(TOWER_NAMES[k][0])}</b><small>{t(TOWER_NAMES[k][1])}</small><i>🪙 {TOWERS[k].cost}</i>
                    </button>
                  ))}
                </div>
              )}
              <Text size="xs" c="dimmed" ta="center">{t("Choose a device and click a free place next to the track. Click a device to upgrade or sell it. You can also build during a wave.")}</Text>
            </>
          )}
          {game.status === "running" && !run.over && !run.waves && !!run.falls && !l!.on && <Text size="sm" ta="center">{t("If the server fails, it restarts and the wave comes again. That costs {{n}} points, your money stays.", { n: DEFENSE_FALL_POINTS })}</Text>}
          {run.over && <Text fw={700}>{run.lives ? t("The server is safe!") : t("The server has been taken over in wave {{n}}.", { n: run.wave + 1 })}</Text>}
        </>
      )}
    </Stack>
  );
}
