// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hardware Defence": Die Welle läuft im Browser. Danach gehen die Eingaben an den Server, der sie mit
// denselben Regeln (lib/arcade/defense) nachspielt.
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Badge, Button, Group, SegmentedControl, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  defenseAct, DefenseAct, defenseAt, DEFENSE_H, DEFENSE_HZ, DEFENSE_LEVELS, DEFENSE_MAPS, defenseRoad, DefenseRun, DefenseShot, DEFENSE_W, defenseWave, EnemyKind, sellValue,
  startDefenseWave, stepDefense, Tower, TowerKind, TOWER_KINDS, TOWERS, towerStats, upgradeCost,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { isTyping } from "../use-directions";
import { SeatChips } from "../parts";
import classes from "../games.module.css";

const S = 50;
const W = DEFENSE_W * S;
const H = DEFENSE_H * S;
type C = CanvasRenderingContext2D;
const TOWER_NAMES: Record<TowerKind, [string, string, string]> = {
  firewall: ["🧱", "Firewall", "Fast shots at one target"],
  fan: ["🌀", "Case fan", "Slows down everything nearby"],
  scanner: ["🔍", "Virus scanner", "Hits a whole group"],
  antenna: ["📡", "Antenna", "Long range, strong single shots"],
  psu: ["⚡", "Power supply", "Lightning jumps to four targets"],
};
const ENEMY: Record<EnemyKind, [string, string, number]> = { bug: ["🐞", "Bug", 24], spam: ["✉️", "Spam", 21], worm: ["🐛", "Worm", 27], trojan: ["🐴", "Trojan", 31], ransom: ["👾", "Ransomware", 42] };
const COLOR: Record<TowerKind, string> = { firewall: "#ff922b", fan: "#66d9e8", scanner: "#b197fc", antenna: "#ff6b6b", psu: "#ffe066" };
const center = (c: number): [number, number] => [(c % DEFENSE_W) * S + S / 2, Math.floor(c / DEFENSE_W) * S + S / 2];

function board(c: C, map: string, road: Set<number>) {
  c.fillStyle = "#0b3d2e";
  c.fillRect(0, 0, W, H);
  // Leiterbahnen und Bohrungen als Muster
  c.strokeStyle = "#14614a";
  c.lineWidth = 2;
  for (let i = 0; i < DEFENSE_W * DEFENSE_H; i++) {
    const [x, y] = center(i);
    if (road.has(i)) continue;
    c.beginPath();
    c.moveTo(x - 25, y + ((i * 7) % 30) - 15);
    c.lineTo(x + ((i * 11) % 20) - 10, y + ((i * 7) % 30) - 15);
    c.lineTo(x + 25, y + ((i * 13) % 30) - 15);
    c.stroke();
    c.fillStyle = "#1b7a5d";
    c.beginPath();
    c.arc(x + ((i * 11) % 20) - 10, y + ((i * 7) % 30) - 15, 3, 0, 7);
    c.fill();
  }
  const line = DEFENSE_MAPS[map];
  for (const [w, col] of [[44, "#07281e"], [38, "#c08a3e"], [30, "#d9a656"]] as const) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.lineJoin = "round";
    c.beginPath();
    line.forEach(([x, y]) => c.lineTo(x * S + S / 2, y * S + S / 2));
    c.stroke();
  }
  const [ex, ey] = line[line.length - 1];
  c.font = "44px sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("🗄️", ex * S + S / 2, ey * S + S / 2);
}
function tower(c: C, t: Tower, time: number, busy: boolean) {
  const [x, y] = center(t.c);
  c.fillStyle = "#212529";
  c.beginPath();
  c.roundRect(x - 21, y - 21, 42, 42, 8);
  c.fill();
  c.strokeStyle = COLOR[t.k];
  c.lineWidth = 3;
  c.stroke();
  c.save();
  c.translate(x, y - 2);
  if (t.k === "fan" && busy) c.rotate(time / 150);
  c.font = "24px sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(TOWER_NAMES[t.k][0], 0, 1);
  c.restore();
  c.fillStyle = COLOR[t.k];
  for (let i = 0; i < t.lv; i++) c.fillRect(x - 13 + i * 10, y + 14, 7, 4);
}
interface Effect extends DefenseShot {
  at: number;
}
interface Live {
  run: DefenseRun;
  /** Eingaben seit dem letzten Stand des Servers */
  acts: DefenseAct[];
  on: boolean;
  t0: number;
  /** wartet auf den Server */
  sent: boolean;
  effects: Effect[];
  deaths: { x: number; y: number; at: number }[];
}
const fresh = (run: DefenseRun): Live => ({ run: structuredClone(run), acts: [], on: false, t0: 0, sent: false, effects: [], deaths: [] });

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
    live.current = fresh(own.run);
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
    const px = Math.min(2, window.devicePixelRatio || 1);
    el.width = W * px;
    el.height = H * px;
    const c = el.getContext("2d")!;
    const base = document.createElement("canvas");
    base.width = el.width;
    base.height = el.height;
    const b = base.getContext("2d")!;
    b.setTransform(px, 0, 0, px, 0, 0);
    board(b, map, road);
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
          const shots: DefenseShot[] = [];
          const was = new Map(l.run.enemies.map((e) => [e.id, defenseAt(map, e.d)]));
          const done = stepDefense(l.run, shots);
          l.effects.push(...shots.map((s) => ({ ...s, at: time })));
          const left = new Set(l.run.enemies.map((e) => e.id));
          if (!done) for (const [e, [x, y]] of was) if (!left.has(e)) l.deaths.push({ x: x * S + S / 2, y: y * S + S / 2, at: time });
          if (done) {
            Object.assign(l, { on: false, sent: true });
            send({ t: "wave", wave, acts: l.acts });
          }
        }
      }
      l.effects = l.effects.filter((e) => time - e.at < 180);
      l.deaths = l.deaths.filter((e) => time - e.at < 300);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(base, 0, 0);
      c.setTransform(px, 0, 0, px, 0, 0);
      // Reichweite
      const ring = (cell: number, what: TowerKind, lv: number, ok = true) => {
        c.fillStyle = ok ? "#ffffff28" : "#ff6b6b40";
        c.strokeStyle = ok ? "#ffffff90" : "#ff6b6b";
        c.lineWidth = 2;
        c.beginPath();
        c.arc(...center(cell), towerStats(what, lv).range * S, 0, 7);
        c.fill();
        c.stroke();
      };
      const sel = l.run.towers.find((q) => q.c === chosen);
      if (sel) ring(sel.c, sel.k, sel.lv);
      else if (on && k && hover.current !== null && !l.run.towers.some((q) => q.c === hover.current)) ring(hover.current, k, 1, !road.has(hover.current) && l.run.money >= TOWERS[k].cost);
      l.run.towers.forEach((q) => tower(c, q, time, l.on));
      const part = l.on ? l.t0 : 0;
      // Hinten laufende zuerst, damit vordere oben liegen
      for (const e of [...l.run.enemies].sort((x, y) => x.d - y.d)) {
        const [gx, gy] = defenseAt(map, e.d + part * 0.04 * e.slow);
        const [x, y] = [gx * S + S / 2, gy * S + S / 2];
        const size = ENEMY[e.k][2];
        c.font = `${size}px sans-serif`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillStyle = "#000";
        c.fillText(ENEMY[e.k][0], x, y + Math.sin(time / 90 + e.id) * 1.5);
        if (e.slow < 1) {
          c.strokeStyle = "#66d9e8";
          c.lineWidth = 2;
          c.beginPath();
          c.arc(x, y, size * 0.6, 0, 7);
          c.stroke();
        }
        if (e.hp < e.max) {
          c.fillStyle = "#000a";
          c.fillRect(x - 16, y - size / 2 - 9, 32, 5);
          c.fillStyle = e.hp / e.max > 0.5 ? "#51cf66" : e.hp / e.max > 0.25 ? "#fcc419" : "#ff6b6b";
          c.fillRect(x - 16, y - size / 2 - 9, (32 * e.hp) / e.max, 5);
        }
      }
      for (const e of l.effects) {
        const f = 1 - (time - e.at) / 180;
        const [x, y] = center(e.c);
        c.globalAlpha = f;
        c.strokeStyle = COLOR[e.k];
        c.lineWidth = e.k === "antenna" ? 5 : 3;
        if (e.k === "scanner") {
          c.fillStyle = "#b197fc80";
          c.beginPath();
          c.arc(e.to[0][0] * S + S / 2, e.to[0][1] * S + S / 2, 55 * (1.2 - f * 0.6), 0, 7);
          c.fill();
        }
        let [ax, ay] = [x, y];
        for (const [tx, ty] of e.to) {
          const [bx, by] = [tx * S + S / 2, ty * S + S / 2];
          c.beginPath();
          c.moveTo(ax, ay);
          if (e.k === "psu") c.lineTo((ax + bx) / 2 + 9, (ay + by) / 2 - 9);
          c.lineTo(bx, by);
          c.stroke();
          if (e.k === "psu") [ax, ay] = [bx, by];
        }
        c.globalAlpha = 1;
      }
      for (const e of l.deaths) {
        const f = (time - e.at) / 300;
        c.globalAlpha = 1 - f;
        c.strokeStyle = "#fff";
        c.lineWidth = 3;
        c.beginPath();
        c.arc(e.x, e.y, 8 + f * 20, 0, 7);
        c.stroke();
        c.globalAlpha = 1;
      }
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
      {game.seats.length > 1 && <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => { const r = view.seats[i].run; return `${r.score} · ${t("Wave")} ${r.wave}/${r.waves}${view.seats[i].done ? " ✓" : ""}`; }} />}
      {run && (
        <>
          <Group gap="xs" justify="center">
            <Badge size="lg" variant="light" color="gray" tt="none">{t("Wave {{n}} of {{m}}", { n: Math.min(run.wave + 1, run.waves), m: run.waves })}</Badge>
            <Badge size="lg" variant="light" color="yellow" tt="none" data-money>🪙 {run.money}</Badge>
            <Badge size="lg" variant="light" color={run.lives < 8 ? "red" : "pink"} tt="none">♥ {run.lives}</Badge>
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
                {!l!.on && <Text size="sm">{t("Coming up")}: {Object.entries(coming).map(([k, n]) => `${n} ${ENEMY[k as EnemyKind][0]}`).join("  ")}</Text>}
              </Group>
              {chosen ? (
                <Group gap="xs" justify="center" className={classes.towerInfo}>
                  <Text size="sm" fw={700}>{TOWER_NAMES[chosen.k][0]} {t(TOWER_NAMES[chosen.k][1])}, {t("level {{n}}", { n: chosen.lv })}</Text>
                  {up !== null ? <Button size="xs" disabled={run.money < up} onClick={() => act(["u", chosen.c])}>{t("Upgrade for {{n}}", { n: up })}</Button> : <Text size="sm">{t("Fully upgraded")}</Text>}
                  <Button size="xs" variant="default" onClick={() => { act(["s", chosen.c]); setAt(null); }}>{t("Sell for {{n}}", { n: sellValue(chosen) })}</Button>
                  <Button size="xs" variant="subtle" color="gray" onClick={() => setAt(null)}>{t("Close")}</Button>
                </Group>
              ) : (
                <div className={classes.towers}>
                  {TOWER_KINDS.map((k) => (
                    <button key={k} type="button" data-k={k} data-on={kind === k || undefined} data-poor={run.money < TOWERS[k].cost || undefined} aria-pressed={kind === k} onClick={(e) => { e.currentTarget.blur(); setKind(k); }}>
                      <span aria-hidden>{TOWER_NAMES[k][0]}</span><b>{t(TOWER_NAMES[k][1])}</b><small>{t(TOWER_NAMES[k][2])}</small><i>🪙 {TOWERS[k].cost}</i>
                    </button>
                  ))}
                </div>
              )}
              <Text size="xs" c="dimmed" ta="center">{t("Choose a device and click a free place next to the track. Click a device to upgrade or sell it. You can also build during a wave.")}</Text>
            </>
          )}
          {run.over && <Text fw={700}>{run.lives ? t("The server is safe!") : t("The server has been taken over in wave {{n}}.", { n: run.wave + 1 })}</Text>}
        </>
      )}
    </Stack>
  );
}
