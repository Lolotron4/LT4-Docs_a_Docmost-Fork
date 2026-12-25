// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Kabelsalat": Kabelstücke drehen. Der Klick gilt sofort, der Server bestätigt ihn danach.
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Group, Stack, Switch, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { cableEnds, cableLit, cablesMissing, cableTurn } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { formatClock, SeatChips, useNow } from "../parts";
import { playSound, useSoundOn } from "../game-sound";
import classes from "../games.module.css";

const S = 60;
const DEVICES = ["💻", "🖥️", "🖨️", "📱", "🗄️", "📷"];
const ENDS: [number, number, number][] = [[1, 0, -30], [2, 30, 0], [4, 0, 30], [8, -30, 0]];
const turned = (mask: number, quarter: number) => {
  let v = mask;
  for (let k = ((quarter % 4) + 4) % 4; k > 0; k--) v = cableTurn(v);
  return v;
};

export function CablesBoard({ view, game, seat, myTurn, busy, move, nameOf, clockOffset }: BoardProps) {
  const { t } = useTranslation();
  const now = useNow(myTurn, clockOffset, 1000);
  // Gezeichnet wird die Anfangslage, gedreht um so viele Viertel; so läuft die Drehung weich weiter
  const [first] = useState<number[]>(() => [...view.field]);
  const [quarters, setQuarters] = useState<number[]>(() => view.field.map(() => 0));
  const [locked, setLocked] = useState<Set<number>>(new Set());
  const [locking, setLocking] = useState(false);
  const clicks = useRef(seat === null ? 0 : view.clicks[seat]);
  const press = useRef<{ timer: number; long: boolean }>({ timer: 0, long: false });
  // Stand des Servers übernehmen, sobald alle eigenen Klicks dort angekommen sind
  useEffect(() => {
    if (busy && seat !== null && view.clicks[seat] < clicks.current) return;
    if (seat !== null) clicks.current = view.clicks[seat];
    setQuarters((q) =>
      q.map((k, i) => {
        for (const d of [0, 1, -1, 2]) if (turned(first[i], k + d) === view.field[i]) return k + d;
        return k;
      }),
    );
  }, [view, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  const field = useMemo(() => first.map((m, i) => turned(m, quarters[i])), [first, quarters]);
  const lit = useMemo(() => cableLit(field, view.w, view.router), [field, view.w, view.router]);
  const missing = cablesMissing(field, view.w, view.router);
  useSoundOn(missing, (n) => !n && "done");
  const lock = (i: number) =>
    setLocked((x) => {
      const n = new Set(x);
      if (!n.delete(i)) n.add(i);
      return n;
    });
  const click = (i: number, back = false) => {
    if (press.current.long) {
      press.current.long = false;
      return;
    }
    if (!myTurn) return;
    if (locking) return lock(i);
    if (locked.has(i)) return;
    clicks.current++;
    playSound("rotate");
    setQuarters((q) => q.map((k, j) => (j === i ? k + (back ? -1 : 1) : k)));
    move({ t: "turn", i, back });
  };
  const w: number = view.w;
  const mine = seat === null ? null : view.done[seat];
  return (
    <Stack gap="xs">
      {game.seats.length > 1 && (
        <SeatChips
          game={game} turn={null} nameOf={nameOf}
          info={(i) => (view.done[i] === null ? (view.coop ? "" : t("{{n}} missing", { n: view.missing[i] })) : view.done[i] < 0 ? t("out") : `✓ ${formatClock(view.done[i])}`)}
        />
      )}
      <Group justify="center" gap="lg">
        <Badge size="lg" variant="light" color={missing ? "orange" : "green"}>{t("{{n}} devices offline", { n: missing })}</Badge>
        <Badge size="lg" variant="light">{formatClock(mine !== null && mine >= 0 ? mine : now - view.started)}</Badge>
        <Text size="sm" c="dimmed">{t("{{n}} turns, {{m}} are enough", { n: (view.clicks as number[]).reduce((a, b, i) => a + (view.coop || i === seat ? b : 0), 0), m: view.par })}</Text>
        <Switch size="sm" checked={locking} onChange={(e) => setLocking(e.currentTarget.checked)} label={`🔒 ${t("Lock pieces")}`} disabled={!myTurn} />
      </Group>
      <svg viewBox={`0 0 ${w * S} ${w * S}`} className={`${classes.svg} ${classes.cables}`} role="grid" aria-label={t("Cable Clutter")}>
        {field.map((m, i) => {
          const [x, y] = [(i % w) * S, Math.floor(i / w) * S];
          const ends = cableEnds(m);
          const on = lit[i];
          const kind = i === view.router ? t("Router") : ends === 1 ? t("Device") : ends === 3 ? "Switch" : t("Cable");
          return (
            <g
              key={i} transform={`translate(${x + S / 2},${y + S / 2})`} role="button" tabIndex={myTurn ? 0 : -1} className={myTurn ? classes.hit : undefined} data-i={i}
              aria-label={`${Math.floor(i / w) + 1}/${(i % w) + 1}: ${kind}, ${on ? t("connected") : t("not connected")}`}
              onClick={() => click(i)} onContextMenu={(e) => { e.preventDefault(); if (!press.current.long) click(i, true); }}
              onKeyDown={(e) => {
                const step = { ArrowUp: -w, ArrowDown: w, ArrowLeft: -1, ArrowRight: 1 }[e.key];
                if (step) (e.currentTarget.parentElement?.children[i + step] as SVGElement | undefined)?.focus();
                else if (e.key === "Enter" || e.key === " ") click(i, e.shiftKey);
                else if (e.key === "l") lock(i);
                else return;
                e.preventDefault();
              }}
              onPointerDown={(e) => {
                press.current.long = false;
                if (e.pointerType === "mouse") return;
                press.current.timer = window.setTimeout(() => { press.current.long = true; lock(i); }, 450);
              }}
              onPointerUp={() => window.clearTimeout(press.current.timer)} onPointerLeave={() => window.clearTimeout(press.current.timer)}
            >
              <rect x={-S / 2 + 1} y={-S / 2 + 1} width={S - 2} height={S - 2} rx={8} className={classes.cableCell} data-locked={locked.has(i) || undefined} />
              <g className={classes.cableTurn} style={{ transform: `rotate(${quarters[i] * 90}deg)` }}>
                {[12, 7].map((width) => (
                  <path
                    key={width} strokeWidth={width} strokeLinecap="round" className={classes.cable} data-on={on || undefined} data-edge={width === 12 || undefined}
                    d={ENDS.filter(([bit]) => first[i] & bit).map(([, a, b]) => `M0 0L${a} ${b}`).join("")}
                  />
                ))}
              </g>
              {i === view.router ? (
                <g>
                  <rect x={-19} y={-10} width={38} height={22} rx={5} fill="#1971c2" stroke="#fff" strokeWidth={1.5} />
                  <path d="M-11 -10V-21M11 -10V-21" stroke="#1971c2" strokeWidth={4} strokeLinecap="round" />
                  {[-10, 0, 10].map((a) => <circle key={a} cx={a} cy={1} r={2.6} fill="#b2f2bb" />)}
                </g>
              ) : ends === 1 ? (
                <g>
                  <circle r={17} className={classes.cableDevice} data-on={on || undefined} />
                  <text textAnchor="middle" y={7} fontSize={20} opacity={on ? 1 : 0.55}>{DEVICES[(i * 7 + view.par) % DEVICES.length]}</text>
                </g>
              ) : ends === 3 ? (
                <g>
                  <rect x={-13} y={-8} width={26} height={16} rx={3} className={classes.cableSwitch} data-on={on || undefined} />
                  {[-7, 0, 7].map((a) => <rect key={a} x={a - 2} y={-2} width={4} height={4} fill={on ? "#b2f2bb" : "#ced4da"} />)}
                </g>
              ) : null}
              {locked.has(i) && <text x={16} y={-14} fontSize={11} textAnchor="middle">🔒</text>}
            </g>
          );
        })}
      </svg>
      {myTurn && <Text size="xs" c="dimmed" ta="center">{t("A click turns a piece to the right, a right-click to the left. Press longer to lock a piece.")}</Text>}
    </Stack>
  );
}
