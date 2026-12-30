// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spiele in Echtzeit: "Blocksturz", "Bit-Battle" und die Minensuche. Der Browser rechnet mit denselben Regeln
// vor wie der Server (@docmost/editor-ext, lib/arcade) und schickt ihm nur die Eingaben.
import { CSSProperties, ReactNode, useCallback, useEffect, useReducer, useRef, useState } from "react";
import { ActionIcon, Badge, Button, Group, Progress, Stack, Switch, Text, TextInput } from "@mantine/core";
import { IconArrowDown, IconArrowLeft, IconArrowRight, IconCheck, IconChevronsDown, IconRotateClockwise } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  advanceBits, BitRun, BitTask, bitInterval, bitLevel, bitTask, blockAt, blockCells, blockFits, BLOCKS_H, BLOCKS_START_X, BLOCKS_W,
  BlocksField, blocksLevel, blocksSpeed, lockBlock, solveBits,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { formatClock, SeatChips, useNow } from "../parts";
import { playSound } from "../game-sound";
import classes from "../games.module.css";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

export function StartScreen({ onStart, busy, children }: { onStart: () => void; busy: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Stack align="center" gap="md" py="xl">
      <Text size="sm" ta="center" maw={440}>{children}</Text>
      <Button size="lg" loading={busy} onClick={onStart} data-autofocus>{t("Start")}</Button>
    </Stack>
  );
}

// ------------------------------------------------------------- Blocksturz

const BLOCK_COLORS = ["", "#f59f00", "#4263eb", "#0ca678", "#d6336c", "#7048e8", "#e8590c", "#74b816", "#1098ad", "#868e96"];
interface Falling {
  rot: number;
  x: number;
  y: number;
}
function Cell({ x, y, kind, dim }: { x: number; y: number; kind: number; dim?: boolean }) {
  return (
    <g transform={`translate(${x * 20},${y * 20})`} opacity={dim ? 0.55 : 1}>
      <rect x={1} y={1} width={18} height={18} rx={5} fill={BLOCK_COLORS[kind]} />
      <circle cx={10} cy={10} r={4} fill="#fff" opacity={0.35} />
    </g>
  );
}
function Well({ field, children, className }: { field: number[] | string; children?: ReactNode; className?: string }) {
  return (
    <svg viewBox={`-3 -3 ${BLOCKS_W * 20 + 6} ${BLOCKS_H * 20 + 6}`} className={className}>
      <rect x={-3} y={-3} width={BLOCKS_W * 20 + 6} height={BLOCKS_H * 20 + 6} rx={8} fill="#212529" stroke="#868e96" strokeWidth={2} />
      {range(BLOCKS_W * BLOCKS_H).map((i) => Number(field[i]) > 0 && <Cell key={i} x={i % BLOCKS_W} y={Math.floor(i / BLOCKS_W)} kind={Number(field[i])} />)}
      {children}
    </svg>
  );
}

export function BlocksBoard(p: BoardProps) {
  const { view, game, seat, myTurn, busy, move, nameOf } = p;
  const { t } = useTranslation();
  const me = seat === null ? null : view.seats[seat];
  const others = game.seats.map((_, i) => i).filter((i) => i !== seat);
  return (
    <Stack gap="xs">
      {game.seats.length > 1 && <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.seats[i].score}${view.seats[i].done ? " ✓" : ""}`} />}
      {myTurn && me.started === null ? (
        <StartScreen busy={busy} onStart={() => move({ t: "start" })}>
          {t("Arrow keys move the block, up turns it, the space bar drops it. On a phone use the buttons below the field.")}
          {view.limit > 0 && ` ${t("You have {{n}} minutes.", { n: view.limit / 60_000 })}`}
        </StartScreen>
      ) : myTurn ? (
        <BlocksPlay {...p} />
      ) : me ? (
        <Stack align="center" gap={4}>
          <Text fw={700}>{t("{{n}} points, {{m}} rows", { n: me.score, m: me.lines })}</Text>
          <Well field={me.field} className={classes.well} />
        </Stack>
      ) : null}
      {others.length > 0 && (
        <Group justify="center" gap="sm">
          {others.map((i) => (
            <Stack key={i} gap={2} align="center">
              <Text size="xs">{nameOf(i)}</Text>
              <Well field={view.seats[i].field} className={classes.wellSmall} />
            </Stack>
          ))}
        </Group>
      )}
    </Stack>
  );
}

const LOCK_MS = 450;
const SEND_MS = 4000;
function BlocksPlay({ view, seat, busy, move, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const [, draw] = useReducer((x: number) => x + 1, 0);
  const server = view.seats[seat!];
  const seed: number = view.seed;
  const [paused, setPaused] = useState(false);
  const g = useRef<{ f: BlocksField; b: Falling; fell: number; rest: number | null; base: number; put: [number, number, number][]; sent: number; ended: boolean } | null>(null);
  if (!g.current) {
    g.current = {
      f: { cells: [...server.field].map(Number), n: server.n, lines: server.lines, score: server.score, over: false },
      b: { rot: 0, x: BLOCKS_START_X, y: 0 }, fell: performance.now(), rest: null, base: server.n, put: [], sent: 0, ended: false,
    };
  }
  const live = useRef({ busy, n: server.n, move, paused });
  live.current = { busy, n: server.n, move, paused };
  // Alles ab dem Stein schicken, den der Server als nächstes erwartet
  const send = useCallback(() => {
    const s = g.current!;
    const p = s.put.slice(live.current.n - s.base, live.current.n - s.base + 200);
    if (!p.length) return;
    s.sent = s.put.length;
    live.current.move({ t: "put", from: live.current.n, p });
  }, []);
  const left = view.limit ? server.started + view.limit - (Date.now() + clockOffset) : null;

  const lock = useCallback(() => {
    const s = g.current!;
    const { rot, x, y } = s.b;
    const { lines } = s.f;
    if (!lockBlock(s.f, seed, rot, x, y)) return;
    if (s.f.lines > lines) playSound("line", 0.85 + (s.f.lines - lines) * 0.15);
    else playSound("place", 0.8);
    s.put.push([rot, x, y]);
    s.b = { rot: 0, x: BLOCKS_START_X, y: 0 };
    s.fell = performance.now();
    s.rest = null;
    if (s.f.over) {
      s.ended = true;
      send();
    }
  }, [seed, send]);
  const shift = useCallback((dx: number, dy: number, turn = 0) => {
    const s = g.current!;
    if (s.ended || live.current.paused) return false;
    const kind = blockAt(seed, s.f.n);
    const rot = (s.b.rot + turn + 4) % 4;
    // Beim Drehen an der Wand ein Stück ausweichen
    for (const [kx, ky] of turn ? [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0]] : [[0, 0]]) {
      const next = { rot, x: s.b.x + dx + kx, y: s.b.y + dy + ky };
      if (!blockFits(s.f, kind, next.rot, next.x, next.y)) continue;
      s.b = next;
      s.rest = null;
      if (dy) s.fell = performance.now();
      if (turn) playSound("rotate");
      draw();
      return true;
    }
    return false;
  }, [seed]);
  const drop = useCallback(() => {
    if (g.current!.ended || live.current.paused) return;
    while (shift(0, 1));
    playSound("drop");
    lock();
    draw();
  }, [lock, shift]);

  useEffect(() => {
    let id = 0;
    const loop = (now: number) => {
      id = requestAnimationFrame(loop);
      const s = g.current!;
      if (s.ended) return;
      if (live.current.paused) {
        s.fell = now;
        s.rest = null;
        return;
      }
      if (view.limit && Date.now() + clockOffset >= server.started + view.limit) {
        s.ended = true;
        send();
        draw();
        return;
      }
      const kind = blockAt(seed, s.f.n);
      if (blockFits(s.f, kind, s.b.rot, s.b.x, s.b.y + 1)) {
        if (now - s.fell < blocksSpeed(blocksLevel(s.f.lines))) return;
        s.b = { ...s.b, y: s.b.y + 1 };
        s.fell = now;
        s.rest = null;
        draw();
      } else if (s.rest === null) s.rest = now;
      else if (now - s.rest > LOCK_MS) {
        lock();
        draw();
      }
    };
    id = requestAnimationFrame(loop);
    const timer = window.setInterval(() => !live.current.busy && send(), SEND_MS);
    const hide = () => document.hidden && !view.limit && setPaused(true);
    document.addEventListener("visibilitychange", hide);
    return () => {
      cancelAnimationFrame(id);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
      // Fenster zu: gelegte Steine noch sichern
      if (g.current!.sent < g.current!.put.length) send();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? "")) return;
      const run: Record<string, () => void> = {
        ArrowLeft: () => shift(-1, 0), ArrowRight: () => shift(1, 0), ArrowDown: () => shift(0, 1), ArrowUp: () => !e.repeat && shift(0, 0, 1),
        " ": () => !e.repeat && drop(), y: () => shift(0, 0, -1), z: () => shift(0, 0, -1), x: () => shift(0, 0, 1),
        p: () => !view.limit && setPaused((x) => !x),
      };
      const fn = run[e.key];
      if (!fn) return;
      e.preventDefault();
      fn();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [shift, drop, view.limit]);

  const { f, b, ended } = g.current;
  const kind = blockAt(seed, f.n);
  const cells = ended ? [] : blockCells(kind, b.rot);
  const columns = new Set(cells.map(([x]) => x + b.x));
  const button = (label: string, icon: ReactNode, fn: () => void) => (
    <ActionIcon size={52} variant="default" radius="md" aria-label={label} onPointerDown={(e) => { e.preventDefault(); fn(); }}>{icon}</ActionIcon>
  );
  return (
    <Stack gap="xs" align="center">
      <Group gap="lg" justify="center">
        <Text size="sm">{t("Points")}: <b>{f.score}</b></Text>
        <Text size="sm">{t("Rows")}: <b>{f.lines}</b></Text>
        <Text size="sm">{t("Game level")}: <b>{blocksLevel(f.lines)}</b></Text>
        {left !== null && <Badge size="lg" color={left < 20_000 ? "red" : "blue"}>{formatClock(left)}</Badge>}
        <Group gap={6}>
          <Text size="sm">{t("Next block")}:</Text>
          <svg viewBox="0 0 80 40" width={64} height={32} aria-hidden>{blockCells(blockAt(seed, f.n + 1), 0).map(([x, y]) => <Cell key={`${x}${y}`} x={x} y={y} kind={blockAt(seed, f.n + 1) + 1} />)}</svg>
        </Group>
        {!view.limit && <Button size="compact-sm" variant="default" onClick={() => setPaused((x) => !x)}>{paused ? t("Continue") : t("Pause")}</Button>}
      </Group>
      <Well field={f.cells} className={classes.well}>
        {cells.map(([x, y]) => b.y + y >= 0 && <Cell key={`${x},${y}`} x={b.x + x} y={b.y + y} kind={kind + 1} />)}
        {/* Leiste unten zeigt, über welchen Spalten der Stein steht */}
        {[...columns].map((x) => <rect key={x} x={x * 20 + 2} y={BLOCKS_H * 20 - 1} width={16} height={3} fill="#ffd43b" />)}
        {paused && <text x={BLOCKS_W * 10} y={BLOCKS_H * 10} fontSize={26} fontWeight={800} textAnchor="middle" fill="#fff">{t("Paused game")}</text>}
      </Well>
      <Group gap="xs" justify="center" className={classes.touch}>
        {button(t("Left"), <IconArrowLeft />, () => shift(-1, 0))}
        {button(t("Right"), <IconArrowRight />, () => shift(1, 0))}
        {button(t("Turn block"), <IconRotateClockwise />, () => shift(0, 0, 1))}
        {button(t("Soft drop"), <IconArrowDown />, () => shift(0, 1))}
        {button(t("Drop block"), <IconChevronsDown />, drop)}
      </Group>
    </Stack>
  );
}

// ------------------------------------------------------------- Bit-Battle

export function BitBattleBoard(p: BoardProps) {
  const { view, game, seat, myTurn, busy, move, nameOf } = p;
  const { t } = useTranslation();
  const run: BitRun | null = seat === null ? null : view.runs[seat];
  return (
    <Stack gap="xs">
      {game.seats.length > 1 && <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.runs[i]?.score ?? 0}${view.done[i] ? " ✓" : ""}`} />}
      {myTurn && !run ? (
        <StartScreen busy={busy} onStart={() => move({ t: "start" })}>
          {t("Solve the rows before {{n}} of them pile up. Click the bits until they match the number, or type the number and press Enter.", { n: view.max + 1 })}
        </StartScreen>
      ) : myTurn ? (
        <BitPlay {...p} />
      ) : run ? (
        <Text ta="center" fw={700}>{t("{{n}} points, {{m}} tasks solved", { n: run.score, m: run.solved })}</Text>
      ) : null}
    </Stack>
  );
}
function BitPlay({ view, seat, move, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const now = useNow(true, clockOffset, 100);
  const { seed, mode, level } = view;
  const solved = useRef<Map<number, number>>(new Map());
  const [run, setRun] = useState<BitRun>(view.runs[seat!]);
  const box = useRef<HTMLDivElement>(null);
  // Neuer Stand vom Server: noch nicht bestätigte eigene Lösungen wieder anwenden
  useEffect(() => {
    const r: BitRun = { ...view.runs[seat!], rows: [...view.runs[seat!].rows] };
    for (const [id, a] of solved.current) if (r.rows.includes(id)) solveBits(r, id, a, Date.now() + clockOffset, seed, mode, level);
    setRun(r);
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown: BitRun = { ...run, rows: [...run.rows] };
  advanceBits(shown, now, mode, level);
  const solve = (id: number, a: number) => {
    const r: BitRun = { ...shown, rows: [...shown.rows] };
    if (!solveBits(r, id, a, Date.now() + clockOffset, seed, mode, level)) return false;
    solved.current.set(id, a);
    setRun(r);
    playSound("good");
    move({ t: "solve", id, a });
    // Weiter mit der nächsten Zahl zum Eintippen
    window.setTimeout(() => box.current?.querySelector<HTMLInputElement>("input")?.focus(), 30);
    return true;
  };
  const wait = bitInterval(shown.solved, mode, level);
  return (
    <Stack gap="xs" maw={600} mx="auto" w="100%">
      <Group justify="center" gap="lg">
        <Text size="sm">{t("Points")}: <b>{shown.score}</b></Text>
        <Text size="sm">{t("Game level")}: <b>{bitLevel(shown.solved)}</b></Text>
        <Badge size="lg" color={shown.rows.length > view.max - 2 ? "red" : "blue"}>{t("{{n}} of {{m}} rows", { n: shown.rows.length, m: view.max })}</Badge>
      </Group>
      <Progress value={shown.end === null ? Math.max(0, Math.min(100, 100 - ((shown.next - now) / wait) * 100)) : 100} color={shown.rows.length >= view.max ? "red" : "blue"} transitionDuration={100} aria-label={t("Time until the next row")} />
      <div className={classes.bitStack} ref={box} style={{ minHeight: view.max * 46 + (view.help ? 20 : 0) }}>
        {[...shown.rows].reverse().map((id) => <BitRow key={id} task={bitTask(seed, id, mode, level)} onSolve={(a) => solve(id, a)} />)}
        {view.help && (
          <div className={classes.bitHead} aria-hidden>
            {range(8).map((k) => <span key={k}>{128 >> k}</span>)}
            <span />
          </div>
        )}
      </div>
      {shown.end !== null && <Text ta="center" fw={600}>{t("Too many rows. The result is coming …")}</Text>}
    </Stack>
  );
}
function BitRow({ task, onSolve }: { task: BitTask; onSolve: (a: number) => boolean }) {
  const { t } = useTranslation();
  const [bits, setBits] = useState(0);
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState(false);
  const toggle = (k: number) => {
    const v = bits ^ (128 >> k);
    setBits(v);
    if (v === task.answer) onSolve(v);
  };
  const submit = () => {
    if (text.trim() && !onSolve(Number(text))) {
      setWrong(true);
      playSound("error");
    }
  };
  const question: Record<string, string> = {
    mask: t("Mask"), network: t("Network address, last octet"), broadcast: t("Broadcast address, last octet"), hosts: t("Usable hosts"),
  };
  return (
    <div className={classes.bitRow}>
      {task.kind === "bits" || task.kind === "decimal" ? (
        range(8).map((k) => {
          const on = task.kind === "bits" ? !!(bits & (128 >> k)) : task.text[k] === "1";
          return task.kind === "bits" ? (
            <button key={k} type="button" className={classes.bit} data-on={on || undefined} aria-pressed={on} aria-label={String(128 >> k)} onClick={() => toggle(k)}>{on ? 1 : 0}</button>
          ) : (
            <span key={k} className={classes.bit} data-on={on || undefined} data-fixed>{on ? 1 : 0}</span>
          );
        })
      ) : (
        <div className={classes.bitText}>
          <Text size="10px" c="dimmed" lh={1.2}>{question[task.kind]}</Text>
          <Text size="sm" fw={700} lh={1.2}>{task.text}</Text>
        </div>
      )}
      {task.kind === "bits" ? (
        <Text fw={800} size="lg" ta="center">{task.text}</Text>
      ) : (
        <TextInput
          size="xs" inputMode="numeric" value={text} error={wrong} maxLength={3} aria-label={t("Answer")} placeholder="?"
          onChange={(e) => { setText(e.currentTarget.value.replace(/\D/g, "")); setWrong(false); }} onKeyDown={(e) => e.key === "Enter" && submit()}
          rightSection={<ActionIcon size="sm" variant="subtle" aria-label={t("Check")} onClick={submit}><IconCheck size={14} /></ActionIcon>}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------- Minensuche

const NUMBER_COLORS = ["", "#1c7ed6", "#2f9e44", "#e03131", "#5f3dc4", "#a61e4d", "#0c8599", "#495057", "#868e96"];
export function MinesBoard({ view, game, seat, myTurn, move, nameOf, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const [flagging, setFlagging] = useState(false);
  const now = useNow(myTurn, clockOffset, 1000);
  const press = useRef<{ timer: number; long: boolean }>({ timer: 0, long: false });
  const mine = seat === null ? null : view.done[seat];
  const shown: number[] = view.shown;
  const flag = (i: number) => myTurn && shown[i] < 0 && move({ t: "flag", i });
  const click = (i: number) => {
    if (press.current.long) {
      press.current.long = false;
      return;
    }
    if (!myTurn) return;
    if (shown[i] >= 0) {
      if (shown[i] > 0 && shown[i] < 9) move({ t: "open", i });
    } else if (flagging) flag(i);
    else if (shown[i] === -1) move({ t: "open", i });
  };
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const d = { ArrowUp: -view.w, ArrowDown: view.w, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) {
      e.preventDefault();
      (e.currentTarget.parentElement?.children[i + d] as HTMLElement | undefined)?.focus();
    } else if (e.key === "f") flag(i);
  };
  const flags = shown.filter((x) => x === -2).length;
  const lost = seat === null ? 0 : view.lost[seat];
  return (
    <Stack gap="xs">
      {(game.seats.length > 1 || !myTurn) && (
        <SeatChips
          game={game} turn={null} nameOf={nameOf}
          info={(i) => `${view.coop ? "" : `${view.progress[i]}/${view.open} `}${view.done[i] === null ? "" : view.done[i] < 0 ? t("out") : `✓ ${formatClock(view.done[i])}`}`}
        />
      )}
      <Group justify="center" gap="lg">
        <Badge size="lg" variant="light" color="red">💣 {view.mines - flags - lost}</Badge>
        {view.lives > 1 && <Badge size="lg" variant="light" color="pink">❤️ {view.lives - lost}</Badge>}
        <Badge size="lg" variant="light">{formatClock(mine !== null && mine >= 0 ? mine : now - view.started)}</Badge>
        <Switch size="sm" checked={flagging} onChange={(e) => setFlagging(e.currentTarget.checked)} label={`🚩 ${t("Set flags")}`} disabled={!myTurn} />
      </Group>
      <div style={{ overflowX: "auto" }}>
        <div className={classes.mines} style={{ gridTemplateColumns: `repeat(${view.w}, minmax(${view.w > 16 ? 25 : 18}px, 1fr))`, "--w": view.w, "--h": view.h } as CSSProperties} role="grid" aria-label={t("Mine Search")}>
          {shown.map((v, i) => {
            const bomb = v === 9 || view.answer?.includes(i);
            return (
              <button
                key={i} type="button" className={classes.mine} data-open={v >= 0 || undefined} data-hit={v === 9 || undefined}
                data-wrong={(view.answer && v === -2 && !bomb) || undefined} style={v > 0 && v < 9 ? { color: NUMBER_COLORS[v] } : undefined}
                aria-label={`${Math.floor(i / view.w) + 1}/${(i % view.w) + 1}: ${v === -2 ? t("Flag") : v < 0 ? t("covered") : v === 9 ? t("Mine field") : v}`}
                onClick={() => click(i)} onKeyDown={(e) => onKey(e, i)}
                onContextMenu={(e) => { e.preventDefault(); if (!press.current.long) flag(i); }}
                onPointerDown={(e) => {
                  press.current.long = false;
                  if (e.pointerType === "mouse") return;
                  press.current.timer = window.setTimeout(() => { press.current.long = true; flag(i); }, 450);
                }}
                onPointerUp={() => window.clearTimeout(press.current.timer)} onPointerLeave={() => window.clearTimeout(press.current.timer)}
              >
                {v === -2 ? "🚩" : bomb ? "💣" : v > 0 ? v : ""}
              </button>
            );
          })}
        </div>
      </div>
      {myTurn && <Text size="xs" c="dimmed" ta="center">{t("Right-click or press longer to set a flag. Click a number to uncover its other neighbors.")}</Text>}
    </Stack>
  );
}
