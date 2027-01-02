// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Paketpost": rechnet mit lib/arcade/post vor und schickt alle paar Sekunden die Handgriffe zum Nachspielen.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Button, Group, Paper, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  actPost, ipText, PostAct, postAnswer, postCount, PostEvent, PostGate, postGates, PostItem, postKind, postLife, postMult, postOffers, postPacket, postPlan, PostRun, PostUp, postUp, POST_HZ, POST_LIVES,
  POST_MAX_TICKS, stepPost,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { SeatChips } from "../parts";
import { playSound } from "../game-sound";
import { isTyping } from "../use-directions";
import { KINDS, UPS, usePlate, useSolution, useUpText } from "./post-names";
import classes from "./post.module.css";

const SEND_MS = 4000;
const COLORS = ["#ff8787", "#4dabf7", "#69db7c", "#ffd43b", "#da77f2", "#ffa94d"];

export function PostBoard(p: BoardProps) {
  const { view, game, myTurn, nameOf } = p;
  const { t } = useTranslation();
  return (
    <Stack gap="xs">
      {game.seats.length > 1 && (
        <SeatChips
          game={game} turn={null} nameOf={nameOf}
          info={(i) => `${view.seats[i].score} · ${t("Shift")} ${view.seats[i].shift + (view.seats[i].won ? 0 : 1)} · ♥ ${view.seats[i].lives}${view.seats[i].done ? " ✓" : ""}`}
        />
      )}
      {myTurn ? <Play {...p} /> : view.run && <Result run={view.run} />}
    </Stack>
  );
}

function Result({ run }: { run: PostRun }) {
  const { t } = useTranslation();
  const solution = useSolution();
  return (
    <Stack gap="sm" align="center" py="sm">
      <Text fw={700} size="lg" ta="center">{run.won ? t("All shifts done!") : t("Closing time in shift {{n}}", { n: run.shift + 1 })}</Text>
      <Text ta="center">{t("{{n}} points, {{m}} packets sorted, longest streak {{k}}", { n: run.score, m: run.sent, k: run.best })}</Text>
      {run.faults.length > 0 && (
        <Stack gap={6} w="100%" maw={620}>
          <Text size="sm" fw={600}>{t("Where these packets belonged")}</Text>
          {run.faults.map(({ s, n }) => {
            const gates = postGates(run.set, s);
            const x = postPacket(run.set, s, n, gates);
            return (
              <Paper key={`${s}-${n}`} withBorder px="sm" py={6} radius="md">
                <Text size="sm"><b className={classes.mono}>{ipText(x.ip)}:{x.port}{x.ttl === 0 ? " · TTL 0" : ""}</b> → {solution(gates[postAnswer(gates, x)])}</Text>
              </Paper>
            );
          })}
        </Stack>
      )}
    </Stack>
  );
}

interface Ghost { id: number; n: number; shift: number; x: number; y: number; dx: number; dy: number; good: boolean }
interface Local {
  r: PostRun;
  /** Handgriffe ab Nummer base, der Rest ist beim Server */
  acts: PostAct[];
  base: number;
  sent: number;
  tries: number;
  current: number | null;
  /** bis dahin gilt kein Tastendruck, z. B. weil das gewählte Paket gerade verschwunden ist */
  deaf: number;
  /** Weg der Bänder in Bruchteilen ihrer Länge */
  way: number;
}
const start = (run: PostRun): Local => ({ r: structuredClone(run), acts: [], base: run.acts, sent: 0, tries: 0, current: null, deaf: 0, way: 0 });

function Play({ view, seat, busy, move }: BoardProps) {
  const { t } = useTranslation();
  const plate = usePlate();
  const solution = useSolution();
  const [, draw] = useReducer((x: number) => x + 1, 0);
  const g = useRef<Local>(null as unknown as Local);
  if (!g.current) g.current = start(view.run);
  // Nach dem Wiederöffnen läuft nichts los, bevor man bereit ist
  const [paused, setPaused] = useState(view.run.phase === "run");
  const [note, setNote] = useState<{ id: number; ok: boolean; text: string } | null>(null);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  const hall = useRef<HTMLDivElement>(null);
  const boxes = useRef(new Map<number, HTMLElement>());
  const drag = useRef<{ n: number; x: number; y: number; moved: boolean } | null>(null);
  const held = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const ids = useRef(0);
  const live = useRef({ busy, move, server: view.run as PostRun, paused, onEvent: (_: PostEvent) => {} });
  Object.assign(live.current, { busy, move, server: view.run, paused });
  const { r } = g.current;
  const gates = useMemo(() => postGates(r.set, r.shift), [r.set.seed, r.shift]); // eslint-disable-line react-hooks/exhaustive-deps
  const packet = (n: number) => postPacket(r.set, r.shift, n, gates);

  /** Alles schicken, was der Server noch nicht hat */
  const send = useCallback(() => {
    const s = g.current;
    const { server } = live.current;
    const to = Math.min(s.r.tick, server.tick + POST_MAX_TICKS);
    const acts = s.acts.slice(server.acts - s.base).filter((a) => a[0] <= to).slice(0, 900);
    if (to === server.tick && !acts.length) return;
    s.sent = performance.now();
    s.tries++;
    live.current.move({ t: "run", from: server.acts, to, acts });
  }, []);
  useEffect(() => {
    const s = g.current;
    const run: PostRun = view.run;
    // In einem anderen Fenster weitergespielt, oder der Server nimmt unsere Schritte nicht an
    if (run.acts > s.r.acts || run.acts < s.base || run.tick > s.r.tick) {
      g.current = start(run);
      setPaused(run.phase === "run");
    } else {
      if (run.acts > s.base) Object.assign(s, { acts: s.acts.slice(run.acts - s.base), base: run.acts });
      s.tries = 0;
    }
    draw();
  }, [view]);

  const center = (el: Element) => {
    const [a, b] = [el.getBoundingClientRect(), hall.current!.getBoundingClientRect()];
    return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 };
  };
  const fly = (n: number, gate: number | null, good: boolean) => {
    const box = boxes.current.get(n);
    const goal = gate === null ? null : hall.current?.querySelector(`[data-gate="${gate}"] [data-mouth]`);
    if (!box || !hall.current) return;
    const from = center(drag.current?.moved && drag.current.n === n && held.current ? held.current : box);
    const to = goal ? center(goal) : { x: from.x + 20, y: from.y + 90 };
    setGhosts((x) => [...x.slice(-5), { id: ++ids.current, n, shift: r.shift, ...from, dx: to.x - from.x, dy: to.y - from.y, good }]);
  };
  live.current.onEvent = (e) => {
    const say = (ok: boolean, text: string) => setNote({ id: ++ids.current, ok, text });
    if (e.t === "right") {
      playSound("good", 1 + Math.min(g.current.r.combo, 12) * 0.03);
      fly(e.n, e.gate, true);
      say(true, `+${e.points}`);
    } else if (e.t === "robot") {
      playSound("tick");
      fly(e.n, e.gate, true);
    } else if (e.t === "wrong" || e.t === "missed") {
      playSound(e.t === "wrong" ? "error" : "hurt");
      fly(e.n, e.t === "wrong" ? e.gate : null, false);
      const x = packet(e.n);
      const address = `${ipText(x.ip)}:${x.port}`;
      say(false, t(e.t === "wrong" ? "{{packet}} belongs in {{gate}}" : "Too late! {{packet}} belonged in {{gate}}", { packet: address, gate: solution(gates[e.answer]) }));
      if (e.t === "missed" && g.current.current === e.n) g.current.deaf = performance.now() + 300;
    } else {
      g.current.deaf = performance.now() + 900;
      if (e.t === "shift") playSound("done");
    }
  };
  /** Ein Handgriff, sofort gültig */
  const act = useCallback((kind: PostAct[1], a?: number, b?: number): boolean => {
    const s = g.current;
    const entry = [s.r.tick, kind, ...(a === undefined ? [] : [a]), ...(b === undefined ? [] : [b])] as PostAct;
    const { shift, phase } = s.r;
    if (!actPost(s.r, entry, (e) => live.current.onEvent(e))) return false;
    s.acts.push(entry);
    if (s.r.shift !== shift || s.r.phase !== phase) send();
    draw();
    return true;
  }, [send]);
  const deliver = (gate: number, n = g.current.current) => {
    if (live.current.paused || n === null || performance.now() < g.current.deaf) return;
    act("g", n, gate);
  };
  const begin = (offer: number) => {
    if (performance.now() < g.current.deaf) return;
    if (act("s", offer)) {
      playSound("go");
      setNote(null);
      setPaused(false);
      // Am Handy ist die Schichtbeschreibung unter der Halle, die Punkte stehen darüber
      hall.current?.parentElement?.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  };
  const stop = () => {
    if (!live.current.paused && act("f")) playSound("zap");
  };
  /** Dringendstes Paket zuerst */
  const queue = () => g.current.r.items.filter((x) => !x.robot).sort((a, b) => a.life - a.at - (b.life - b.at));
  const cycle = (d: number) => {
    const list = queue();
    if (!list.length) return;
    const i = list.findIndex((x) => x.n === g.current.current);
    g.current.current = list[(i + d + list.length) % list.length].n;
    draw();
  };

  useEffect(() => {
    let id = 0;
    let last = performance.now();
    let rest = 0;
    let shown = "";
    const loop = (now: number) => {
      id = requestAnimationFrame(loop);
      const s = g.current;
      const still = live.current.paused || s.r.phase !== "run";
      rest = still ? 0 : Math.min(rest + (now - last) * (POST_HZ / 1000), 6);
      last = now;
      while (rest >= 1 && s.r.phase === "run") {
        rest--;
        const { n, shift } = s.r;
        if (!s.r.frozen) s.way += 1 / postLife(s.r);
        stepPost(s.r, (e) => live.current.onEvent(e));
        if (s.r.n > n && s.r.items.find((x) => x.n === n)?.express) playSound("ping");
        if (s.r.phase !== "run" || s.r.shift !== shift) send();
      }
      const list = queue();
      // Ein gewähltes Paket bleibt gewählt, auch wenn Eilpost kommt
      if (!list.some((x) => x.n === s.current)) s.current = list[0]?.n ?? null;
      const el = hall.current;
      if (el) {
        const part = s.r.frozen || still ? 0 : Math.min(rest, 1);
        const width = el.clientWidth;
        el.style.setProperty("--way", `${Math.round((s.way + part / postLife(s.r)) * width) % 4800}px`);
        for (const it of s.r.items) {
          const box = boxes.current.get(it.n);
          if (!box) continue;
          const k = Math.min(1, (it.at + part) / it.life);
          const w = box.offsetWidth;
          box.style.transform = `translate3d(${(-0.7 * w + (width - 0.45 * w) * k).toFixed(1)}px,0,0)`;
          box.toggleAttribute("data-hot", k > 0.72);
        }
      }
      const info = JSON.stringify([s.r.items.map((x) => x.n), s.current, s.r.score, s.r.lives, s.r.shift, s.r.phase, s.r.stops, s.r.shields, Math.ceil(s.r.frozen / POST_HZ), s.r.combo]);
      if (info !== shown) {
        shown = info;
        draw();
      }
    };
    id = requestAnimationFrame(loop);
    const timer = window.setInterval(() => {
      const s = g.current;
      if (live.current.busy || performance.now() - s.sent < (s.r.phase === "over" ? 1000 : SEND_MS)) return;
      if (s.tries > 4) {
        g.current = start(live.current.server);
        setPaused(g.current.r.phase === "run");
        draw();
      } else send();
    }, 500);
    const hide = () => document.hidden && setPaused(true);
    document.addEventListener("visibilitychange", hide);
    return () => {
      cancelAnimationFrame(id);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
      // Das Ende ist schon unterwegs
      if (g.current.r.phase !== "over") send();
    };
  }, [send]);
  useEffect(() => {
    if (!note) return;
    const id = window.setTimeout(() => setNote(null), note.ok ? 900 : 5000);
    return () => window.clearTimeout(id);
  }, [note]);
  useEffect(() => {
    if (!ghosts.length) return;
    const id = window.setTimeout(() => setGhosts([]), 700);
    return () => window.clearTimeout(id);
  }, [ghosts]);

  const offers = postOffers(r);
  const keys = useRef((_: KeyboardEvent): boolean => false);
  keys.current = (e) => {
    const k = e.key.toLowerCase();
    const button = (e.target as HTMLElement | null)?.tagName === "BUTTON";
    const digit = /^[1-9]$/.test(k) ? Number(k) - 1 : -1;
    if (r.phase === "break") {
      if (digit >= 0 && offers[digit]) begin(digit);
      else if (k === "enter" && !button && !offers.length) begin(-1);
      else return false;
    } else if (k === "p") setPaused((x) => !x);
    else if (digit >= 0 && gates[digit]) deliver(digit);
    else if (k === " " && !button) stop();
    else if (k === "arrowleft" || k === "arrowdown") cycle(1);
    else if (k === "arrowright" || k === "arrowup") cycle(-1);
    else return false;
    return true;
  };
  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (keys.current(e)) e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  const grab = (e: React.PointerEvent<HTMLElement>, n: number) => {
    if (paused) return;
    g.current.current = n;
    drag.current = { n, x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    draw();
  };
  const pull = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) {
      d.moved = true;
      setDragging(d.n);
    }
    const box = hall.current?.getBoundingClientRect();
    if (d.moved && held.current && box) held.current.style.transform = `translate(${e.clientX - box.left}px, ${e.clientY - box.top}px) translate(-50%, -50%)`;
  };
  const drop = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d?.moved && e.type === "pointerup") {
      const gate = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-gate]")?.getAttribute("data-gate");
      if (gate) deliver(Number(gate), d.n);
    }
    drag.current = null;
    setDragging(null);
  };

  const full = r.set.level === "easy" || postUp(r, "plates") > 0;
  const withTtl = gates.some((x) => x.ttl);
  const current = r.phase === "run" && !paused ? r.items.find((x) => x.n === g.current.current) : undefined;
  const lanes = r.shift >= 2 ? [3, 0, 1, 2] : [0, 1, 2];
  const label = (n: number) => {
    const x = packet(n);
    return <><b>{ipText(x.ip)}</b><span>:{x.port}{withTtl && <em data-zero={x.ttl === 0 || undefined}>TTL {x.ttl}</em>}</span></>;
  };
  const describe = (it: PostItem) => {
    const x = packet(it.n);
    return `${ipText(x.ip)}, ${t("Port")} ${x.port}${withTtl ? `, TTL ${x.ttl}` : ""}${it.express ? `, ${t("Express")}` : ""}`;
  };
  return (
    <Stack gap={8} className={classes.wrap}>
      <Group justify="center" gap="md">
        <Text size="sm">{t("Points")}: <b>{r.score}</b></Text>
        <Text size="sm">{t("Shift")}: <b>{r.shift + 1}{r.set.shifts ? `/${r.set.shifts}` : ""}</b></Text>
        <Text size="sm" c="pink" fw={700} aria-label={`${t("Lives")}: ${r.lives}`}>{"♥".repeat(r.lives)}{"♡".repeat(Math.max(0, POST_LIVES - r.lives))}{r.shields > 0 && ` 🛡️${r.shields}`}</Text>
        <Text size="sm" title={t("Streak")}>🔥 {r.combo} <b>×{postMult(r)}</b></Text>
        <Group gap={6}>
          <Button size="compact-sm" color="red" disabled={r.phase !== "run" || paused || !r.stops || r.frozen > 0} onClick={(e) => { e.currentTarget.blur(); stop(); }}>✋ {t("Emergency stop")} ({r.stops})</Button>
          <Button size="compact-sm" variant="default" disabled={r.phase !== "run"} onClick={(e) => { e.currentTarget.blur(); setPaused((x) => !x); }}>{paused ? t("Continue") : t("Pause")}</Button>
        </Group>
      </Group>
      <div ref={hall} className={classes.hall} data-frozen={r.frozen > 0 || undefined} data-paused={(paused && r.phase === "run") || undefined}>
        <div className={classes.belts} onPointerMove={pull} onPointerUp={drop} onPointerCancel={drop}>
          {lanes.map((lane) => (
            <div key={lane} className={classes.lane} data-air={lane === 3 || undefined}>
              {lane === 3 && <span className={classes.airText} aria-hidden>{t("Express")}</span>}
              {r.phase === "run" && !paused && r.items.filter((x) => (x.express ? 3 : x.n % 3) === lane).map((it) => (
                <button
                  key={`${r.shift}-${it.n}`} type="button" className={classes.packet} data-packet={it.n} data-on={it.n === g.current.current || undefined} data-express={it.express || undefined} data-robot={it.robot || undefined}
                  data-away={dragging === it.n || undefined} disabled={it.robot} aria-pressed={it.n === g.current.current} aria-label={describe(it)}
                  ref={(el) => { if (el) boxes.current.set(it.n, el); else boxes.current.delete(it.n); }}
                  onPointerDown={(e) => grab(e, it.n)} onClick={() => { g.current.current = it.n; draw(); }}
                >
                  {label(it.n)}
                  {it.robot && <i>🤖</i>}
                  {it.express && <i>⚡</i>}
                </button>
              ))}
            </div>
          ))}
          <span className={classes.edge} aria-hidden />
          {r.frozen > 0 && <span className={classes.frozen}>✋ {Math.ceil(r.frozen / POST_HZ)}</span>}
        </div>
        <div className={classes.desk}>
          {note && !note.ok ? <span key={note.id} className={classes.wrong} role="status">✗ {note.text}</span>
            : current ? <span className={classes.slip}>{label(current.n)}</span>
              : <span className={classes.dim}>{r.phase === "run" && !paused ? t("Waiting for the next packet …") : ""}</span>}
          {note?.ok && <span key={note.id} className={classes.plus} aria-hidden>{note.text}</span>}
          <span className={classes.count}>{r.phase === "run" ? `${r.good + r.bad}/${postCount(r.shift)}` : ""}</span>
        </div>
        <div className={classes.gates} data-n={gates.length}>
          {gates.map((x, i) => <Gate key={`${r.shift}-${i}`} gate={x} i={i} plate={plate(x, full)} disabled={r.phase !== "run" || paused} onClick={() => deliver(i)} />)}
        </div>
        {ghosts.map((x) => (
          <span key={x.id} className={`${classes.packet} ${classes.ghost}`} data-good={x.good || undefined} style={{ left: x.x, top: x.y, "--dx": `${x.dx}px`, "--dy": `${x.dy}px` } as React.CSSProperties} aria-hidden>
            <GhostLabel run={r} shift={x.shift} n={x.n} />
          </span>
        ))}
        {dragging !== null && <div ref={held} className={`${classes.packet} ${classes.held}`} aria-hidden>{label(dragging)}</div>}
        {paused && r.phase === "run" && (
          <div className={classes.over}><Paper p="md" radius="md" shadow="md"><Stack align="center" gap="xs">
            <Text fw={700}>{t("Paused game")}</Text>
            <Button onClick={() => setPaused(false)}>{t("Continue")}</Button>
          </Stack></Paper></div>
        )}
        {r.phase === "over" && <div className={classes.over}><Paper p="md" radius="md"><Text fw={600}>{t("The result is coming …")}</Text></Paper></div>}
      </div>
      {r.phase === "break" && <Break r={r} offers={offers} onStart={begin} />}
      {seat !== null && <Text size="xs" c="dimmed" ta="center" visibleFrom="sm">{t("Keys: 1 to {{n}} send the marked packet, arrows mark another one, space bar for the emergency stop, P for a break", { n: gates.length })}</Text>}
    </Stack>
  );
}

function GhostLabel({ run, shift, n }: { run: PostRun; shift: number; n: number }) {
  const x = useMemo(() => postPacket(run.set, shift, n), [run.set, shift, n]);
  return <><b>{ipText(x.ip)}</b><span>:{x.port}</span></>;
}

function Gate({ gate, i, plate, disabled, onClick }: { gate: PostGate; i: number; plate: { main: string[]; small: string[] }; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button" className={classes.gate} data-gate={i} data-ttl={gate.ttl || undefined} aria-disabled={disabled} style={{ "--tube": COLORS[i] } as React.CSSProperties}
      onClick={(e) => { if (e.detail) e.currentTarget.blur(); onClick(); }}
    >
      <span className={classes.mouth} data-mouth aria-hidden />
      <span className={classes.plate}>
        <kbd>{i + 1}</kbd>
        {plate.main.map((x) => <b key={x}>{x.includes("/") ? <>{x.split("/")[0]}<wbr />/{x.split("/")[1]}</> : x}</b>)}
        {plate.small.map((x) => <small key={x}>{x}</small>)}
      </span>
    </button>
  );
}

/** Vor jeder Schicht: worauf es ankommt, und eine Verbesserung aussuchen. Die Zeit steht. */
function Break({ r, offers, onStart }: { r: PostRun; offers: PostUp[]; onStart: (offer: number) => void }) {
  const { t } = useTranslation();
  const text = useUpText();
  const [name, tip] = KINDS[postKind(postPlan(r.set, r.shift))];
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  return (
    <Paper ref={box} withBorder p="md" radius="md" data-break>
      <Stack gap="sm">
        {r.shift > 0 && <Text size="sm" c="dimmed" ta="center">{t("Last shift: {{n}} right, {{m}} mistakes", { n: r.good, m: r.bad })}{!r.bad && ` · ${t("No mistakes: +{{n}} points", { n: 50 + (r.shift - 1) * 10 })}`}</Text>}
        <div>
          <Text fw={700} ta="center">{t("Shift {{n}}: {{name}}", { n: r.shift + 1, name: t(name) })}</Text>
          <Text size="sm" ta="center" maw={560} mx="auto">{t(tip)}{postPlan(r.set, r.shift).endsWith("t") && ` ${t("Packets with TTL 0 have expired: they go into the last tube, no matter where they were headed.")}`}</Text>
        </div>
        {offers.length ? (
          <>
            <Text size="sm" fw={600} ta="center">{t("Choose an improvement, then the shift begins:")}</Text>
            <div className={classes.offers}>
              {offers.map((k, i) => (
                <button key={k} type="button" className={classes.offer} data-offer={k} onClick={() => onStart(i)}>
                  <span aria-hidden>{UPS[k].icon}</span>
                  <b>{t(UPS[k].name)}</b>
                  <small>{text(r, k)}</small>
                </button>
              ))}
            </div>
          </>
        ) : <Button mx="auto" size="md" onClick={() => onStart(-1)}>{t("Start the shift")}</Button>}
      </Stack>
    </Paper>
  );
}
