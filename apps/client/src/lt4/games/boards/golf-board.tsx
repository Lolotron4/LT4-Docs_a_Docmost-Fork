// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Minigolf: zielen durch Ziehen oder mit den Pfeiltasten. Der Weg des Balls steht mit dem Schlag fest
// (lib/arcade/golf), hier wird er nur abgespielt.
import { useEffect, useRef, useState } from "react";
import { Badge, Button, Group, Slider, Stack, Table, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { GOLF_BALL, GOLF_CUP, GOLF_H, GOLF_HOLES, GOLF_HZ, GOLF_MAX_STROKES, GOLF_W, GolfHole, golfMover, GolfResult, golfShot } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { SEAT_COLORS } from "../catalog";
import { SeatDot } from "../parts";
import { isTyping } from "../use-directions";
import { playSound } from "../game-sound";
import classes from "../games.module.css";

/** So weit ziehen ergibt volle Stärke */
const PULL = 170;
const HOLD_MS = 1100;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const box = ([x, y, width, height]: [number, number, number, number]) => ({ x, y, width, height });

function Course({ hole }: { hole: GolfHole }) {
  return (
    <>
      <defs>
        <pattern id="lt4golf" width={40} height={40} patternUnits="userSpaceOnUse"><rect width={40} height={40} fill="#40a060" /><rect width={20} height={40} fill="#3b9759" /></pattern>
      </defs>
      <rect width={GOLF_W} height={GOLF_H} rx={12} fill="#23462f" />
      <polygon points={hole.edge.map((p) => p.join(",")).join(" ")} fill="url(#lt4golf)" />
      {hole.slopes.map((s, i) => {
        const angle = (Math.atan2(s.ay, s.ax) * 180) / Math.PI;
        const [x, y, w, h] = s.box;
        return (
          <g key={i}>
            <rect {...box(s.box)} fill="#ffffff" opacity={0.13} />
            {range(Math.floor(w / 45)).flatMap((a) => range(Math.floor(h / 45)).map((b) => (
              <path key={`${a}${b}`} transform={`translate(${x + 22 + a * 45},${y + 22 + b * 45}) rotate(${angle})`} d="M-8 -7L2 0L-8 7" fill="none" stroke="#ffffff" strokeWidth={3} opacity={0.4} />
            )))}
          </g>
        );
      })}
      {hole.sand.map((b, i) => <rect key={i} {...box(b)} rx={14} fill="#f0d9a0" stroke="#d9bd78" strokeWidth={2} />)}
      {hole.water.map((b, i) => (
        <g key={i}>
          <rect {...box(b)} rx={4} fill="#339af0" stroke="#1971c2" strokeWidth={2} />
          {range(Math.floor(b[3] / 24)).map((k) => <path key={k} d={`M${b[0] + 14} ${b[1] + 14 + k * 24}q8 -7 16 0${"t16 0".repeat(Math.max(0, Math.floor((b[2] - 28) / 16) - 1))}`} fill="none" stroke="#fff" strokeWidth={2} opacity={0.5} />)}
        </g>
      ))}
      <g stroke="#8a5a34" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" fill="none">
        {/* Bande liegt außen an der Fläche */}
        <polygon points={hole.edge.map((p) => p.join(",")).join(" ")} />
        {hole.walls.map(([a, b, c, d], i) => <line key={i} x1={a} y1={b} x2={c} y2={d} />)}
      </g>
      {hole.blocks.map((b, i) => <rect key={i} {...box(b)} fill="#a8703f" stroke="#8a5a34" strokeWidth={3} />)}
      {hole.bumpers.map(([x, y, r], i) => (
        <g key={i}><circle cx={x} cy={y} r={r} fill="#f783ac" stroke="#c2255c" strokeWidth={4} /><circle cx={x} cy={y} r={r / 2.4} fill="#fff" opacity={0.6} /></g>
      ))}
      <circle cx={hole.cup[0]} cy={hole.cup[1]} r={GOLF_CUP} fill="#12251a" />
      <g pointerEvents="none"><path d={`M${hole.cup[0]} ${hole.cup[1]}v-46`} stroke="#f8f9fa" strokeWidth={3} /><path d={`M${hole.cup[0]} ${hole.cup[1] - 46}l24 9l-24 9z`} fill="#fa5252" /></g>
    </>
  );
}

interface Shown {
  hole: number;
  ball: [number, number];
  strokes: number;
}
export function GolfBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const own = seat === null ? null : view.seats[seat];
  const stand = (): Shown => ({ hole: Math.min(own?.card.length ?? 0, view.holes - 1), ball: own?.ball ?? GOLF_HOLES[0].tee, strokes: own?.strokes ?? 0 });
  const [shown, setShown] = useState<Shown>(stand);
  const [note, setNote] = useState("");
  const [aim, setAim] = useState({ angle: 0, p: 40 });
  const [drag, setDrag] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const ball = useRef<SVGGElement>(null);
  const movers = useRef<(SVGRectElement | null)[]>([]);
  const anim = useRef<{ r: GolfResult; t0: number; heard: number; ended: boolean } | null>(null);
  const [rolling, setRolling] = useState(false);
  const hole = GOLF_HOLES[shown.hole];
  // Neuer Stand vom Server, sobald der Ball liegt; eine Ablehnung setzt ihn zurück
  useEffect(() => {
    if (!rolling && !busy) setShown(stand());
  }, [view, rolling, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  // Bei neuer Bahn Richtung Loch zielen
  useEffect(() => setAim((a) => ({ ...a, angle: Math.atan2(hole.cup[1] - hole.tee[1], hole.cup[0] - hole.tee[0]) })), [hole]);
  useEffect(() => {
    const first = shown.ball;
    ball.current?.setAttribute("transform", `translate(${first[0]},${first[1]})`);
    if (!rolling && !hole.movers.length) return;
    let id = 0;
    const frame = (time: number) => {
      const tick = Math.floor((time * GOLF_HZ) / 1000);
      const a = anim.current;
      if (a) {
        const k = tick - a.t0;
        const end = a.r.path.length - 1;
        const [x, y] = a.r.path[Math.max(0, Math.min(k, end))];
        // Knick in der Bahn: Bande getroffen
        for (; a.heard < Math.min(k, end); a.heard++) {
          const [p, q, r] = [a.heard - 1, a.heard, a.heard + 1].map((i) => a.r.path[Math.max(0, i)]);
          if ((q[0] - p[0]) * (r[0] - q[0]) < -0.05 || (q[1] - p[1]) * (r[1] - q[1]) < -0.05) playSound("stick");
        }
        if (k >= end && !a.ended) {
          a.ended = true;
          if (a.r.holed) playSound("hole");
          else if (a.r.wet) playSound("splash");
        }
        ball.current?.setAttribute("transform", `translate(${x},${y})${k >= end && a.r.holed ? " scale(0.7)" : ""}`);
        if (k >= end) {
          setNote(a.r.holed ? t("In the hole!") : a.r.wet ? t("Splash! One penalty stroke.") : "");
          if (k >= end + (a.r.holed || a.r.wet ? (HOLD_MS * GOLF_HZ) / 1000 : 0)) {
            anim.current = null;
            setNote("");
            setRolling(false);
            return;
          }
        }
      }
      hole.movers.forEach((m, i) => {
        const [x, y] = golfMover(m, tick);
        movers.current[i]?.setAttribute("x", String(x));
        movers.current[i]?.setAttribute("y", String(y));
      });
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [rolling, hole, shown.ball]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = myTurn && !rolling && !busy;
  const shoot = (a = aim) => {
    if (!ready || a.p < 1) return;
    const k = Math.floor((performance.now() * GOLF_HZ) / 1000) % 1_000_000;
    const shot = { dx: Math.round(Math.cos(a.angle) * 1000), dy: Math.round(Math.sin(a.angle) * 1000), p: Math.round(a.p) };
    anim.current = { r: golfShot(hole, shown.ball, { ...shot, t: k }), t0: k, heard: 1, ended: false };
    playSound("golf");
    setRolling(true);
    setShown((s) => ({ ...s, strokes: s.strokes + 1 }));
    move({ t: "shot", hole: shown.hole, n: shown.strokes, ...shot, k });
  };
  const live = useRef({ ready, shoot });
  live.current = { ready, shoot };
  useEffect(() => {
    if (!myTurn) return;
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || (e.target as HTMLElement)?.getAttribute?.("role") === "slider") return;
      const turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      const power = { ArrowUp: 2, ArrowDown: -2 }[e.key];
      if (turn) setAim((a) => ({ ...a, angle: a.angle + (turn * (e.shiftKey ? 0.3 : 1.5) * Math.PI) / 180 }));
      else if (power) setAim((a) => ({ ...a, p: Math.max(1, Math.min(100, a.p + power)) }));
      else if (e.key === " " && (e.target as HTMLElement)?.tagName !== "BUTTON") live.current.shoot();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [myTurn]);
  // Wie eine Schleuder: vom Ball weg nach hinten ziehen
  const pull = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const k = GOLF_W / r.width;
    const [dx, dy] = [shown.ball[0] - (e.clientX - r.left) * k, shown.ball[1] - (e.clientY - r.top) * k];
    const len = Math.hypot(dx, dy);
    return { angle: Math.atan2(dy, dx), p: len < 12 ? 0 : Math.max(1, Math.min(100, ((len - 12) / PULL) * 100)) };
  };
  const reach = 30 + aim.p * 1.3;
  const [bx, by] = shown.ball;
  return (
    <Stack gap="xs" align="center">
      {myTurn && (
        <Group gap="md" justify="center">
          <Badge size="lg" variant="light">{t("Hole {{n}} of {{m}}", { n: shown.hole + 1, m: view.holes })}: {t(hole.name)}</Badge>
          <Badge size="lg" variant="light" color="gray">Par {hole.par}</Badge>
          <Badge size="lg" variant="light" color={shown.strokes > GOLF_MAX_STROKES - 3 ? "red" : "blue"}>{t("Strokes: {{n}}", { n: shown.strokes })}</Badge>
        </Group>
      )}
      {myTurn && (
        <div className={classes.golf}>
          <svg
            ref={svg} viewBox={`0 0 ${GOLF_W} ${GOLF_H}`} role="img" aria-label={`${t("Minigolf")}: ${t(hole.name)}`} data-ready={ready || undefined}
            onPointerDown={(e) => {
              if (!ready) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag(true);
              setAim((a) => ({ angle: a.angle, p: 0 }));
            }}
            onPointerMove={(e) => drag && setAim(pull(e))}
            onPointerUp={(e) => {
              if (!drag) return;
              setDrag(false);
              const a = pull(e);
              // Nur angetippt: nichts tun
              if (a.p) {
                setAim(a);
                shoot(a);
              } else setAim((x) => ({ ...x, p: 40 }));
            }}
            onPointerCancel={() => { setDrag(false); setAim((x) => ({ ...x, p: 40 })); }}
          >
            <Course hole={hole} />
            {hole.movers.map((m, i) => <rect key={i} ref={(el) => { movers.current[i] = el; }} {...box(m.box)} rx={4} fill="#fcc419" stroke="#e67700" strokeWidth={3} />)}
            {ready && aim.p > 0 && (
              <g transform={`translate(${bx},${by}) rotate(${(aim.angle * 180) / Math.PI})`} pointerEvents="none">
                <line x1={14} x2={reach} y1={0} y2={0} stroke="#fff" strokeWidth={4} strokeDasharray="2 9" strokeLinecap="round" />
                <path d={`M${reach} -8l13 8l-13 8z`} fill={aim.p > 75 ? "#ff6b6b" : aim.p > 40 ? "#ffd43b" : "#fff"} />
              </g>
            )}
            <g ref={ball} transform={`translate(${bx},${by})`}>
              <circle cx={1.5} cy={2.5} r={GOLF_BALL} fill="#00000050" />
              <circle r={GOLF_BALL} fill="#fff" stroke={SEAT_COLORS[seat!]} strokeWidth={2} />
            </g>
          </svg>
          {note && <Text className={classes.golfNote} fw={800} aria-live="polite">{note}</Text>}
        </div>
      )}
      {myTurn && (
        <Group gap="sm" justify="center" wrap="nowrap" w="100%" maw={460}>
          <Text size="sm">{t("Shot strength")}</Text>
          <Slider flex={1} min={1} max={100} value={Math.round(aim.p)} onChange={(p) => setAim((a) => ({ ...a, p }))} label={null} disabled={!ready} thumbLabel={t("Shot strength")} />
          <Button size="sm" disabled={!ready} onClick={() => shoot()}>{t("Hit the ball")}</Button>
        </Group>
      )}
      {myTurn && <Text size="xs" c="dimmed" ta="center">{t("Pull back from the ball and let go. Or aim with the left and right arrow keys, set the power with up and down, and hit with the space bar.")}</Text>}
      <Table.ScrollContainer minWidth={300} w="100%" maw={620}>
        <Table className={classes.diceSheet} withTableBorder withColumnBorders verticalSpacing={3} aria-label={t("Score sheet")}>
          <Table.Thead>
            <Table.Tr><Table.Th /><>{range(view.holes).map((i) => <Table.Th key={i}>{i + 1}</Table.Th>)}</><Table.Th>{t("Total")}</Table.Th></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Th>Par</Table.Th><>{range(view.holes).map((i) => <Table.Td key={i}>{GOLF_HOLES[i].par}</Table.Td>)}</><Table.Td>{range(view.holes).reduce((a, i) => a + GOLF_HOLES[i].par, 0)}</Table.Td></Table.Tr>
            {game.seats.map((_, i) => {
              // Die eigene Bahn erst eintragen, wenn der Ball im Loch zu sehen war
              const card: number[] = rolling && i === seat ? view.seats[i].card.slice(0, shown.hole) : view.seats[i].card;
              return (
                <Table.Tr key={i}>
                  <Table.Th><Group gap={4} wrap="nowrap"><SeatDot seat={i} /><Text size="xs" fw={600} truncate maw={110}>{nameOf(i)}{view.seats[i].out ? " 🏳️" : ""}</Text></Group></Table.Th>
                  {range(view.holes).map((k) => <Table.Td key={k} data-good={card[k] < GOLF_HOLES[k].par || undefined}>{card[k] ?? ""}</Table.Td>)}
                  <Table.Td><b>{card.reduce((a, b) => a + b, 0)}</b></Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Stack>
  );
}
