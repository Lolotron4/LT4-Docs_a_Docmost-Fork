// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bretter für Schach, Dame, Mühle, Vier in einer Reihe und Tic-Tac-Toe.
import { useEffect, useState } from "react";
import { Button, Group, Stack, Switch, Text } from "@mantine/core";
import { useAtom, useAtomValue } from "jotai";
import { atomWithStorage } from "jotai/utils";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { SEAT_COLORS } from "../catalog";
import { isShared } from "../games-service";
import { PauseBar } from "../parts";
import { ChessPiece } from "./chess-sets";
import { ChessSetBar } from "./chess-set-picker";
import classes from "../games.module.css";

const LIGHT = "#f1dcb8";
const DARK = "#b07f55";
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const key = (fn: () => void) => ({
  onClick: fn,
  tabIndex: 0,
  role: "button",
  className: classes.hit,
  onKeyDown: (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fn();
    }
  },
});
const square = (i: number) => "abcdefgh"[i % 8] + (8 - (i >> 3));

/** Schwarz sieht das Brett gedreht. Am gemeinsamen Gerät lässt sich das abschalten, wenn man sich gegenüber sitzt. */
const turnBoardAtom = atomWithStorage("lt4TurnBoard", true, undefined, { getOnInit: true });
function useFlip({ game, seat }: BoardProps) {
  const turn = useAtomValue(turnBoardAtom);
  return seat === 1 && (turn || !isShared(game));
}
function TurnBoard({ game }: BoardProps) {
  const { t } = useTranslation();
  const [turn, setTurn] = useAtom(turnBoardAtom);
  if (!isShared(game) || game.status !== "running") return null;
  return <Switch size="xs" mx="auto" checked={turn} onChange={(e) => setTurn(e.currentTarget.checked)} label={t("Turn the board to whoever has to move")} />;
}

function DrawOffer({ view, seat, myTurn, move, busy }: BoardProps) {
  const { t } = useTranslation();
  if (!myTurn) {
    return view.offer !== null && view.offer === seat ? <Text size="sm" ta="center" c="dimmed">{t("You have offered a draw.")}</Text> : null;
  }
  return (
    <Group justify="center">
      {view.offer !== null && view.offer !== seat ? (
        <>
          <Text size="sm">{t("The other side offers a draw.")}</Text>
          <Button size="xs" loading={busy} onClick={() => move({ t: "accept" })}>{t("Accept draw")}</Button>
        </>
      ) : (
        <Button size="xs" variant="subtle" color="gray" disabled={busy || view.offer === seat} onClick={() => move({ t: "offer" })}>
          {view.offer === seat ? t("Draw offered") : t("Offer a draw")}
        </Button>
      )}
    </Group>
  );
}

function Squares({ flip, last, children, onSquare, marks, selected, check, label }: {
  flip: boolean;
  last: number[] | null;
  marks: number[];
  selected: number | null;
  check?: number | null;
  onSquare: (i: number) => void;
  label: (i: number) => string;
  children: (pos: (i: number) => [number, number]) => React.ReactNode;
}) {
  const pos = (i: number): [number, number] => {
    const j = flip ? 63 - i : i;
    return [(j % 8) * 50, (j >> 3) * 50];
  };
  return (
    <svg viewBox="-14 -2 416 416" className={classes.svg}>
      {range(64).map((i) => {
        const [x, y] = pos(i);
        const dark = ((i >> 3) + i) % 2 === 1;
        return (
          <g key={i} {...key(() => onSquare(i))} aria-label={label(i)}>
            <rect x={x} y={y} width={50} height={50} fill={dark ? DARK : LIGHT} />
            {last?.includes(i) && <rect x={x} y={y} width={50} height={50} fill="#ffd43b" opacity={0.45} />}
            {check === i && <rect x={x} y={y} width={50} height={50} fill="#fa5252" opacity={0.6} />}
            {selected === i && <rect x={x + 2} y={y + 2} width={46} height={46} fill="none" stroke="#1c7ed6" strokeWidth={4} />}
          </g>
        );
      })}
      {children(pos)}
      {marks.map((i) => {
        const [x, y] = pos(i);
        return <circle key={i} cx={x + 25} cy={y + 25} r={9} fill="#1c7ed6" opacity={0.75} pointerEvents="none" />;
      })}
      {range(8).map((i) => (
        <g key={i} fontSize={10} fill="currentColor" textAnchor="middle">
          <text x={-7} y={i * 50 + 29}>{flip ? i + 1 : 8 - i}</text>
          <text x={i * 50 + 25} y={411}>{"abcdefgh"[flip ? 7 - i : i]}</text>
        </g>
      ))}
    </svg>
  );
}

export function ChessBoard(p: BoardProps) {
  const { view, seat, move, game } = p;
  const flip = useFlip(p);
  const { t, i18n } = useTranslation();
  const german = !!i18n.language?.startsWith("de");
  const lookOf = (piece: string) => game.seats[piece < "a" ? 0 : 1]?.look;
  const [from, setFrom] = useState<number | null>(null);
  const [promo, setPromo] = useState<{ from: number; to: number } | null>(null);
  useEffect(() => {
    setFrom(null);
    setPromo(null);
  }, [view.board]);
  const legal: { from: number; to: number; promo?: string }[] = view.legal;
  const targets = from === null ? [] : [...new Set(legal.filter((m) => m.from === from).map((m) => m.to))];
  const click = (i: number) => {
    if (from !== null && targets.includes(i)) {
      if (legal.some((m) => m.from === from && m.to === i && m.promo)) setPromo({ from, to: i });
      else move({ from, to: i });
      setFrom(null);
    } else setFrom(legal.some((m) => m.from === i) ? i : null);
  };
  return (
    <Stack gap="xs">
      <ChessSetBar {...p} />
      <Squares
        flip={flip} last={view.last} marks={targets} selected={from} check={view.check} onSquare={click}
        label={(i) => `${square(i)} ${view.board[i] === "." ? "" : view.board[i]}`}
      >
        {(pos) => range(64).filter((i) => view.board[i] !== ".").map((i) => <ChessPiece key={i} p={view.board[i]} set={lookOf(view.board[i])} german={german} x={pos(i)[0]} y={pos(i)[1]} />)}
      </Squares>
      {promo && (
        <Group justify="center">
          <Text size="sm">{t("Promote to")}</Text>
          {["q", "r", "b", "n"].map((k) => {
            const piece = seat === 0 ? k.toUpperCase() : k;
            return (
              <Button key={k} variant="default" px={6} h={48} onClick={() => move({ ...promo, promo: k })} aria-label={k}>
                <svg width={40} height={40} viewBox="0 0 50 50"><ChessPiece p={piece} set={lookOf(piece)} german={german} /></svg>
              </Button>
            );
          })}
        </Group>
      )}
      <DrawOffer {...p} />
      <TurnBoard {...p} />
    </Stack>
  );
}

export function CheckersBoard(p: BoardProps) {
  const { view, move } = p;
  const flip = useFlip(p);
  const [path, setPath] = useState<number[]>([]);
  useEffect(() => setPath([]), [view.board]);
  const legal: { path: number[]; takes: number[] }[] = view.legal;
  const startsWith = (m: { path: number[] }, pre: number[]) => pre.every((x, k) => m.path[k] === x);
  const open = path.length ? legal.filter((m) => startsWith(m, path)) : [];
  const marks = path.length ? [...new Set(open.map((m) => m.path[path.length]).filter((x) => x !== undefined))] : [];
  const click = (i: number) => {
    if (marks.includes(i)) {
      const next = [...path, i];
      const rest = legal.filter((m) => startsWith(m, next));
      // Eindeutig: gleich ausführen, sonst weiter Feld für Feld
      if (rest.length === 1) move({ path: rest[0].path });
      else setPath(next);
    } else setPath(legal.some((m) => m.path[0] === i) ? [i] : []);
  };
  const movable = path.length ? [] : [...new Set(legal.map((m) => m.path[0]))];
  return (
    <Stack gap="xs">
      <Squares flip={flip} last={view.last} marks={marks} selected={path.length ? path[path.length - 1] : null} onSquare={click} label={(i) => `${square(i)} ${view.board[i]}`}>
        {(pos) =>
          range(64).filter((i) => view.board[i] !== ".").map((i) => {
            const c = view.board[i];
            const white = c.toLowerCase() === "w";
            const [x, y] = pos(i);
            return (
              <g key={i} pointerEvents="none" opacity={path.length && path[0] === i ? 0.6 : 1}>
                <circle cx={x + 25} cy={y + 25} r={19} fill={white ? "#fffdf7" : "#2b2b33"} stroke={movable.includes(i) ? "#1c7ed6" : white ? "#868e96" : "#ced4da"} strokeWidth={movable.includes(i) ? 4 : 2} />
                <circle cx={x + 25} cy={y + 25} r={12} fill="none" stroke={white ? "#adb5bd" : "#868e96"} strokeWidth={1.5} />
                {c !== c.toLowerCase() && <path d={`M${x + 14} ${y + 32}l-1-14 6 6 6-9 6 9 6-6-1 14z`} fill="#fab005" stroke="#7a5200" />}
              </g>
            );
          })
        }
      </Squares>
      <DrawOffer {...p} />
      <TurnBoard {...p} />
    </Stack>
  );
}

const millPos = (i: number): [number, number] => {
  const ring = i >> 3;
  const k = i & 7;
  const d = 3 - ring;
  const [x, y] = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]][k];
  return [200 + x * d * 58, 200 + y * d * 58];
};
export function MillBoard({ view, myTurn, move }: BoardProps) {
  const { t } = useTranslation();
  const [from, setFrom] = useState<number | null>(null);
  useEffect(() => setFrom(null), [view.board]);
  const legal: { from: number | null; to: number }[] = view.legal;
  const placing = legal.some((m) => m.from === null);
  const targets = placing ? legal.map((m) => m.to) : from === null ? [] : legal.filter((m) => m.from === from).map((m) => m.to);
  const click = (i: number) => {
    if (view.takeable.includes(i)) move({ take: i });
    else if (targets.includes(i)) move({ from: placing ? null : from, to: i });
    else setFrom(legal.some((m) => m.from === i) ? i : null);
  };
  return (
    <Stack gap="xs">
      <svg viewBox="0 0 400 400" className={classes.svg}>
        <rect width={400} height={400} rx={12} fill={LIGHT} />
        {[0, 1, 2].map((r) => {
          const d = (3 - r) * 58;
          return <rect key={r} x={200 - d} y={200 - d} width={2 * d} height={2 * d} fill="none" stroke="#5c4033" strokeWidth={4} />;
        })}
        {[1, 3, 5, 7].map((k) => {
          const [a, b] = [millPos(k), millPos(k + 16)];
          return <line key={k} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#5c4033" strokeWidth={4} />;
        })}
        {range(24).map((i) => {
          const [x, y] = millPos(i);
          const o = view.board[i];
          const take = view.takeable.includes(i);
          return (
            <g key={i} {...key(() => click(i))} aria-label={`${i + 1} ${o < 0 ? "" : o === 0 ? t("White") : t("Black")}`}>
              <circle cx={x} cy={y} r={22} fill="transparent" />
              {o < 0 ? (
                <circle cx={x} cy={y} r={targets.includes(i) ? 11 : 7} fill={targets.includes(i) ? "#1c7ed6" : "#5c4033"} />
              ) : (
                <circle cx={x} cy={y} r={19} fill={o === 0 ? "#fffdf7" : "#2b2b33"} stroke={take ? "#fa5252" : from === i ? "#1c7ed6" : view.last?.includes(i) ? "#f59f00" : "#868e96"} strokeWidth={take || from === i || view.last?.includes(i) ? 5 : 2} />
              )}
            </g>
          );
        })}
      </svg>
      <Text size="sm" ta="center">
        {t("In hand")}: ⚪ {view.hand[0]} · ⚫ {view.hand[1]}
        {myTurn && view.take ? ` · ${t("Mill! Take a piece.")}` : ""}
      </Text>
    </Stack>
  );
}

export function Connect4Board({ view, myTurn, move, seat }: BoardProps) {
  const { t } = useTranslation();
  const [hover, setHover] = useState<number | null>(null);
  return (
    <svg viewBox="0 0 364 366" className={classes.svg} onMouseLeave={() => setHover(null)}>
      <rect y={52} width={364} height={314} rx={14} fill="#1864ab" />
      {range(42).map((i) => {
        const o = view.board[i];
        return (
          <circle
            key={i} cx={(i % 7) * 52 + 26} cy={Math.floor(i / 7) * 52 + 79} r={21}
            fill={o < 0 ? "#e7f5ff" : o === 0 ? "#fa5252" : "#fcc419"}
            stroke={view.line.includes(i) ? "#fff" : view.last === i ? "#dee2e6" : "#0b4a82"} strokeWidth={view.line.includes(i) ? 6 : 3}
          />
        );
      })}
      {range(42).filter((i) => view.board[i] >= 0).map((i) => (
        <text key={i} x={(i % 7) * 52 + 26} y={Math.floor(i / 7) * 52 + 86} fontSize={20} textAnchor="middle" fill="#00000066" pointerEvents="none">
          {view.board[i] === 0 ? "●" : "▲"}
        </text>
      ))}
      {myTurn && range(7).filter((c) => view.board[c] < 0).map((c) => (
        <g key={c} {...key(() => move({ col: c }))} onMouseEnter={() => setHover(c)} onFocus={() => setHover(c)} aria-label={t("Column {{n}}", { n: c + 1 })}>
          <rect x={c * 52} y={0} width={52} height={366} fill="#fff" opacity={hover === c ? 0.12 : 0} />
          <path d={`M${c * 52 + 14} 14h24l-12 20z`} fill={hover === c ? (seat === 0 ? "#fa5252" : "#fcc419") : "#adb5bd"} />
        </g>
      ))}
    </svg>
  );
}

export function TicTacToeBoard(p: BoardProps) {
  const { view, myTurn, move } = p;
  return (
    <Stack gap="xs">
      <svg viewBox="0 0 312 312" className={classes.svg} style={{ maxWidth: 460 }}>
        {range(9).map((i) => {
          const x = (i % 3) * 104 + 2;
          const y = Math.floor(i / 3) * 104 + 2;
          const o = view.board[i];
          const free = myTurn && o < 0;
          return (
            <g key={i} {...(free ? key(() => move({ cell: i })) : {})} aria-label={`${i + 1} ${o < 0 ? "" : "XO"[o]}`}>
              <rect x={x} y={y} width={100} height={100} rx={12} fill={view.line.includes(i) ? "#ffec99" : "var(--mantine-color-default)"} stroke="var(--mantine-color-default-border)" strokeWidth={2} />
              {o === 0 && <path d={`M${x + 25} ${y + 25}l50 50m0-50l-50 50`} stroke={SEAT_COLORS[0]} strokeWidth={13} strokeLinecap="round" />}
              {o === 1 && <circle cx={x + 50} cy={y + 50} r={27} fill="none" stroke={SEAT_COLORS[1]} strokeWidth={13} />}
            </g>
          );
        })}
      </svg>
      {view.rounds > 1 && <Text ta="center" fw={600}>✕ {view.score[0]} : {view.score[1]} ◯</Text>}
      <PauseBar {...p} />
    </Stack>
  );
}
