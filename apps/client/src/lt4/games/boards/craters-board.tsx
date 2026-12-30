// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Kraterschlacht": Der Schuss kommt fertig vom Server; hier wird er aus dem Stand davor noch einmal
// gerechnet (lib/arcade/craters) und abgespielt.
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, Group, Slider, Stack, Text } from "@mantine/core";
import { IconArrowLeft, IconArrowRight } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { copyCraters, CRATER_H, CRATER_HP, CRATER_HZ, CRATER_KEYS, craterMuzzle, CraterResult, craterShot, CRATER_STEP, CRATER_W, CraterWeapon, CraterWorld } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { boardPixels } from "../full-screen";
import { SEAT_COLORS } from "../catalog";
import { isTyping } from "../use-directions";
import { PauseBar, SeatChips } from "../parts";
import { playSound } from "../game-sound";
import classes from "../games.module.css";

type C = CanvasRenderingContext2D;
const NAMES: Record<CraterWeapon, [string, string]> = {
  shell: ["🔸", "Shell"], heavy: ["💥", "Heavy shell"], triple: ["🔱", "Triple shot"], bouncer: ["🏀", "Bouncer"], drill: ["🪛", "Drill"], dirt: ["🟤", "Load of dirt"],
};
/** So weit ziehen ergibt volle Stärke */
const PULL = 260;
const STEP = 15;

const stars = Array.from({ length: 60 }, (_, i) => [(i * 397) % CRATER_W, (i * 211) % 330, (i % 3) + 1]);
function scene(c: C, ground: number[]) {
  const sky = c.createLinearGradient(0, 0, 0, CRATER_H);
  sky.addColorStop(0, "#1a1b41");
  sky.addColorStop(0.55, "#6a4c93");
  sky.addColorStop(1, "#ff9e6d");
  c.fillStyle = sky;
  c.fillRect(0, 0, CRATER_W, CRATER_H);
  c.fillStyle = "#ffffffb0";
  for (const [x, y, r] of stars) c.fillRect(x, y, r * 0.8, r * 0.8);
  c.fillStyle = "#ffe8a3";
  c.beginPath();
  c.arc(840, 90, 34, 0, 7);
  c.fill();
  c.beginPath();
  c.moveTo(0, CRATER_H);
  ground.forEach((y, i) => c.lineTo(i * CRATER_STEP, y));
  c.lineTo(CRATER_W, CRATER_H);
  c.closePath();
  const earth = c.createLinearGradient(0, 200, 0, CRATER_H);
  earth.addColorStop(0, "#5c8d3a");
  earth.addColorStop(0.35, "#6b5033");
  earth.addColorStop(1, "#33241a");
  c.fillStyle = earth;
  c.fill();
  c.strokeStyle = "#a9d46b";
  c.lineWidth = 4;
  c.lineJoin = "round";
  c.beginPath();
  ground.forEach((y, i) => c.lineTo(i * CRATER_STEP, y));
  c.stroke();
}
function tank(c: C, x: number, y: number, hp: number, seat: number, name: string, dir: [number, number], turn: boolean) {
  if (hp <= 0) {
    c.font = "24px sans-serif";
    c.textAlign = "center";
    c.fillText("🪦", x, y);
    return;
  }
  const color = SEAT_COLORS[seat];
  c.strokeStyle = "#212529";
  c.lineWidth = 7;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(x, y - 14);
  c.lineTo(x + dir[0] * 24, y - 14 + dir[1] * 24);
  c.stroke();
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y - 13, 10, Math.PI, 0);
  c.fill();
  c.beginPath();
  c.roundRect(x - 17, y - 14, 34, 10, 4);
  c.fill();
  c.strokeStyle = "#fff";
  c.lineWidth = 1.5;
  c.stroke();
  c.fillStyle = "#212529";
  for (const d of [-11, 0, 11]) {
    c.beginPath();
    c.arc(x + d, y - 3, 5, 0, 7);
    c.fill();
  }
  c.fillStyle = "#0008";
  c.fillRect(x - 24, y - 54, 48, 7);
  c.fillStyle = hp > 50 ? "#51cf66" : hp > 25 ? "#fcc419" : "#ff6b6b";
  c.fillRect(x - 23, y - 53, (46 * hp) / CRATER_HP, 5);
  c.font = `${turn ? 700 : 500} 13px sans-serif`;
  c.textAlign = "center";
  c.lineWidth = 3;
  c.strokeStyle = "#000a";
  const left = Math.max(50, Math.min(CRATER_W - 50, x));
  c.strokeText(name, left, y - 60);
  c.fillStyle = turn ? "#ffe066" : "#fff";
  c.fillText(name, left, y - 60);
}

export function CratersBoard(p: BoardProps) {
  const { view, game, seat, myTurn, busy, move, nameOf } = p;
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [aim, setAim] = useState<{ angle: number; p: number }>(() => {
    const me = seat === null ? null : view.world.tanks[seat];
    return { angle: me && me.x > CRATER_W / 2 ? -Math.PI * 0.72 : -Math.PI * 0.28, p: 60 };
  });
  const [weapon, setWeapon] = useState<CraterWeapon>("shell");
  const [drag, setDrag] = useState(false);
  // Beim Öffnen des Fensters den letzten Schuss nicht noch einmal zeigen
  const [seen, setSeen] = useState<number | null>(view.last?.id ?? null);
  const showing = !!view.last && view.last.id !== seen;
  const shot = useMemo(() => {
    if (!showing) return null;
    const before: CraterWorld = view.last.before;
    return { before, r: craterShot(copyCraters(before), view.last.shot) as CraterResult, s: view.last.shot.s, dx: view.last.shot.dx, dy: view.last.shot.dy };
  }, [showing, view.last?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const world: CraterWorld = view.world;
  const ready = myTurn && !view.pause && !showing && !busy;
  const ammo = (k: CraterWeapon): number => view.ammo?.[CRATER_KEYS.indexOf(k)] ?? 0;
  const armed: CraterWeapon = ammo(weapon) ? weapon : "shell";
  const dir: [number, number] = [Math.cos(aim.angle), Math.sin(aim.angle)];
  const live = useRef({ view, aim: dir, ready, power: aim.p, shot, seat, nameOf });
  live.current = { view, aim: dir, ready, power: aim.p, shot, seat, nameOf };

  useEffect(() => {
    const el = canvas.current!;
    const px = boardPixels(CRATER_H);
    el.width = CRATER_W * px;
    el.height = CRATER_H * px;
    const c = el.getContext("2d")!;
    let id = 0;
    let t0 = 0;
    let old = "";
    /** 0 = noch nichts, sonst Schuss und gehörte Einschläge */
    let heard = 0;
    const loop = (time: number) => {
      id = requestAnimationFrame(loop);
      const { view: v, shot: a, aim: d, ready: on, power, seat: me, nameOf: name } = live.current;
      // Ohne Animation nur zeichnen, wenn sich etwas geändert hat
      const key = a ? "" : JSON.stringify([v.world, v.turn, on, on && d, on && power]);
      if (!a && key === old) return;
      old = key;
      c.setTransform(px, 0, 0, px, 0, 0);
      if (!a) t0 = 0;
      else t0 ||= time;
      const k = a ? ((time - t0) * CRATER_HZ) / 1000 : 0;
      if (!a) heard = 0;
      else if (!heard) {
        heard = 1;
        playSound("cannon");
      }
      const hits = a ? a.r.blasts.filter((b) => b.t <= k).length : 0;
      for (; a && heard <= hits; heard++) {
        const b = a.r.blasts[heard - 1];
        playSound(b.dirt ? "push" : "boom", Math.max(0.6, 1.5 - b.r / 80));
      }
      const w: CraterWorld = a ? a.before : v.world;
      scene(c, a && hits ? a.r.grounds[hits - 1] : w.ground);
      const last = a ? Math.max(0, ...a.r.paths.map((x) => x.length)) : 0;
      const after = a && k > last ? Math.min(1, (k - last) / 24) : 0;
      w.tanks.forEach((q, i) => {
        // Nach dem Einschlag Schaden und Fallen zeigen
        const to = v.pause || v.world.tanks[i] === undefined ? q : v.world.tanks[i];
        const y = a ? q.y + (to.x === q.x ? to.y - q.y : 0) * after : q.y;
        const hp = a ? q.hp - a.r.hurt[i] * after : q.hp;
        const toward: [number, number] = a && a.s === i ? [a.dx / Math.hypot(a.dx, a.dy), a.dy / Math.hypot(a.dx, a.dy)] : i === me && !a ? d : [q.x > CRATER_W / 2 ? -0.7 : 0.7, -0.7];
        tank(c, q.x, y, hp, i, name(i), toward, !a && v.turn === i);
        if (a && after && a.r.hurt[i]) {
          c.font = "800 22px sans-serif";
          c.fillStyle = "#ff8787";
          c.fillText(`−${a.r.hurt[i]}`, q.x, q.y - 76 - after * 14);
        }
      });
      if (a) {
        a.r.paths.forEach((path) => {
          const n = Math.min(Math.floor(k), path.length - 1);
          for (let j = Math.max(0, n - 18); j <= n; j++) {
            if (n === path.length - 1 && k > path.length + 3) break;
            c.fillStyle = `rgba(255,${200 + (j % 2) * 40},120,${(j - n + 19) / 26})`;
            c.beginPath();
            c.arc(path[j][0], path[j][1], j === n ? 5 : 2.5, 0, 7);
            c.fill();
          }
          // Über dem Bild: Pfeil am oberen Rand
          if (path[n][1] < 0 && n < path.length - 1) {
            c.fillStyle = "#fff";
            c.beginPath();
            c.moveTo(path[n][0], 4);
            c.lineTo(path[n][0] - 8, 18);
            c.lineTo(path[n][0] + 8, 18);
            c.fill();
          }
        });
        for (const b of a.r.blasts) {
          const f = (k - b.t) / 26;
          if (f < 0 || f > 1) continue;
          c.globalAlpha = 1 - f;
          for (const [r, col] of b.dirt ? [[1, "#8a6a45"]] as const : [[1.15, "#ff6b35"], [0.75, "#ffd43b"], [0.4, "#fff"]] as const) {
            c.fillStyle = col;
            c.beginPath();
            c.arc(b.x, b.y, b.r * r * Math.min(1, 0.35 + f * 1.6), 0, 7);
            c.fill();
          }
          c.globalAlpha = 1;
        }
        if (k > last + 48) setSeen(v.last.id);
      } else if (on && me !== null) {
        const [mx, my] = craterMuzzle(w.tanks[me], d[0], d[1]);
        const len = 30 + power * 1.1;
        c.strokeStyle = power > 75 ? "#ff8787" : power > 40 ? "#ffe066" : "#fff";
        c.lineWidth = 4;
        c.setLineDash([3, 9]);
        c.beginPath();
        c.moveTo(mx, my);
        c.lineTo(mx + d[0] * len, my + d[1] * len);
        c.stroke();
        c.setLineDash([]);
      }
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);

  const fire = (a = aim) => {
    if (!ready || a.p < 1) return;
    move({ t: "shot", w: armed, dx: Math.round(Math.cos(a.angle) * 1000), dy: Math.round(Math.sin(a.angle) * 1000), p: Math.round(a.p) });
  };
  const drive = (d: number) => {
    const by = Math.min(STEP, view.fuel);
    if (!ready || by <= 0) return;
    move({ t: "drive", by: d * by });
    playSound("engine");
  };
  const keys = useRef({ ready, fire, drive });
  keys.current = { ready, fire, drive };
  useEffect(() => {
    if (!myTurn) return;
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.getAttribute?.("role") === "slider") return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const turn = { ArrowLeft: -1, ArrowRight: 1 }[k];
      const power = { ArrowUp: 1, ArrowDown: -1 }[k];
      if (turn) setAim((a) => ({ ...a, angle: a.angle + (turn * (e.shiftKey ? 0.25 : 1) * Math.PI) / 180 }));
      else if (power) setAim((a) => ({ ...a, p: Math.max(1, Math.min(100, a.p + power)) }));
      else if (k === "a" || k === "d") keys.current.drive(k === "a" ? -1 : 1);
      else if (k === " " && (e.target as HTMLElement)?.tagName !== "BUTTON") !e.repeat && keys.current.fire();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [myTurn]);
  /** Vom Fahrzeug in Schussrichtung ziehen */
  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    const k = CRATER_W / r.width;
    const me = world.tanks[seat!];
    const [dx, dy] = [(e.clientX - r.left) * k - me.x, (e.clientY - r.top) * k - (me.y - 14)];
    const len = Math.hypot(dx, dy);
    if (len > 14) setAim({ angle: Math.atan2(dy, dx), p: Math.max(1, Math.min(100, Math.round(((len - 14) / PULL) * 100))) });
  };
  const wind = shot ? shot.before.wind : world.wind;
  // Winkel über der Waagerechten, 0–90 in jede Richtung
  const degrees = Math.round((Math.asin(-Math.sin(aim.angle)) * 180) / Math.PI);
  return (
    <Stack gap="xs" align="center">
      <SeatChips game={game} turn={showing ? null : view.turn} nameOf={nameOf} info={(i) => `${view.score[i]}${!showing && world.tanks[i].hp <= 0 ? " 🪦" : ""}`} />
      <Group gap="md" justify="center">
        {view.rounds > 1 && <Badge size="lg" variant="light">{t("Round {{n}} of {{m}}", { n: Math.min(view.round + (view.pause || game.status !== "running" ? 0 : 1), view.rounds), m: view.rounds })}</Badge>}
        <Badge size="lg" variant="light" color="gray" tt="none">{wind ? `${t("Wind")}: ${wind < 0 ? "←" : "→"} ${Math.abs(wind)}` : t("No wind")}</Badge>
        {view.boost > 100 && <Badge size="lg" variant="light" color="red">{t("Damage")}: {view.boost} %</Badge>}
      </Group>
      <canvas
        ref={canvas} className={classes.craters} role="img" aria-label={t("Crater Clash")} data-ready={ready || undefined}
        onPointerDown={(e) => { if (!ready) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag(true); point(e); }}
        onPointerMove={(e) => drag && ready && point(e)} onPointerUp={() => setDrag(false)} onPointerCancel={() => setDrag(false)}
      />
      {!showing && view.pause && (
        <PauseBar {...p}><Text fw={600}>{view.won?.length ? t("{{name}} wins the round", { name: view.won.map(nameOf).join(", ") }) : t("Nobody is left")}</Text></PauseBar>
      )}
      {myTurn && !view.pause && (
        <Stack gap={8} align="center" w="100%" maw={620} style={{ opacity: ready ? 1 : 0.55 }}>
          <div className={classes.weapons}>
            {CRATER_KEYS.map((k) => (
              <button key={k} type="button" data-w={k} data-on={armed === k || undefined} aria-pressed={armed === k} disabled={!ready || !ammo(k)} onClick={(e) => { e.currentTarget.blur(); setWeapon(k); }}>
                <span aria-hidden>{NAMES[k][0]}</span>{t(NAMES[k][1])}<small>{ammo(k) < 0 ? "∞" : ammo(k)}</small>
              </button>
            ))}
          </div>
          <Group gap="sm" w="100%" wrap="nowrap">
            <Text size="sm" miw={76}>{t("Angle")}: {degrees}°</Text>
            <Slider flex={1} min={-200} max={20} step={0.5} value={((aim.angle * 180) / Math.PI + 920) % 360 - 200} onChange={(v) => setAim((a) => ({ ...a, angle: (v * Math.PI) / 180 }))} label={null} disabled={!ready} thumbLabel={t("Angle")} />
          </Group>
          <Group gap="sm" w="100%" wrap="nowrap">
            <Text size="sm" miw={76}>{t("Firing power")}: {Math.round(aim.p)}</Text>
            <Slider flex={1} min={1} max={100} value={Math.round(aim.p)} onChange={(v) => setAim((a) => ({ ...a, p: v }))} label={null} disabled={!ready} thumbLabel={t("Shot strength")} />
          </Group>
          <Group gap="xs" justify="center">
            <Button size="sm" variant="default" disabled={!ready || view.fuel < 1} onClick={() => drive(-1)} aria-label={t("Drive left")}><IconArrowLeft size={18} /></Button>
            <Text size="xs">⛽ {view.fuel}</Text>
            <Button size="sm" variant="default" disabled={!ready || view.fuel < 1} onClick={() => drive(1)} aria-label={t("Drive right")}><IconArrowRight size={18} /></Button>
            <Button size="sm" color="red" disabled={!ready} onClick={() => fire()}>{t("Fire")}</Button>
          </Group>
          <Text size="xs" c="dimmed" ta="center">{t("Drag from your vehicle in the direction of the shot, or use the arrow keys. A and D drive, the space bar fires.")}</Text>
        </Stack>
      )}
    </Stack>
  );
}
