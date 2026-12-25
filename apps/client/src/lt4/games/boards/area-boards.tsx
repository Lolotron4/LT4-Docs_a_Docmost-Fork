// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bretter für Reversi und Käsekästchen.
import { Group, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { SEAT_COLORS } from "../catalog";
import { SeatChips } from "../parts";
import classes from "../games.module.css";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const press = (fn: () => void) => ({
  onClick: fn, tabIndex: 0, role: "button",
  onKeyDown: (e: React.KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    fn();
  },
});

export function ReversiBoard({ view, game, myTurn, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const S = 50;
  return (
    <Stack gap="xs">
      <SeatChips game={game} turn={game.status === "running" ? view.turn : null} nameOf={nameOf} info={(i) => `${i ? "○" : "●"} ${view.count[i]}`} />
      {view.passed !== null && <Text ta="center" size="sm" fw={600}>{t("{{name}} cannot move and is skipped.", { name: nameOf(view.passed) })}</Text>}
      <svg viewBox="-16 -16 432 432" className={classes.svg} aria-label="Reversi">
        <rect x={-16} y={-16} width={432} height={432} rx={10} fill="#5c3d2e" />
        {range(8).map((i) => (
          <g key={i} fontSize={11} fill="#f3d9c0" textAnchor="middle">
            <text x={i * S + 25} y={-4}>{"ABCDEFGH"[i]}</text>
            <text x={-8} y={i * S + 29}>{i + 1}</text>
          </g>
        ))}
        {(view.board as number[]).map((v, i) => {
          const [x, y] = [(i % 8) * S, Math.floor(i / 8) * S];
          const can = myTurn && view.moves.includes(i);
          const name = `${"ABCDEFGH"[i % 8]}${Math.floor(i / 8) + 1}`;
          return (
            <g key={i} transform={`translate(${x},${y})`} data-i={i} {...(can ? press(() => move({ i })) : {})} className={can ? classes.hit : undefined} aria-label={v < 0 ? name : `${name}: ${v ? t("White") : t("Black")}`}>
              <rect width={S} height={S} fill="#2b8a3e" stroke="#1b5e2a" strokeWidth={1.5} />
              {v >= 0 && (
                <g key={v} className={view.flipped.includes(i) ? classes.flip : undefined} style={{ transformOrigin: "25px 25px" }}>
                  <circle cx={25} cy={27} r={20} fill="#00000040" />
                  <circle cx={25} cy={25} r={20} fill={v ? "#f8f9fa" : "#212529"} stroke={v ? "#ced4da" : "#495057"} strokeWidth={2} />
                </g>
              )}
              {view.last === i && <circle cx={25} cy={25} r={5} fill="#fa5252" />}
              {can && <circle cx={25} cy={25} r={7} fill="#fff" opacity={0.45} />}
            </g>
          );
        })}
      </svg>
    </Stack>
  );
}

export function DotsBoard({ view, game, myTurn, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const n: number = view.n;
  const S = 60;
  const h = (n + 1) * n;
  const running = game.status === "running";
  return (
    <Stack gap="xs">
      <SeatChips game={game} turn={running ? view.turn : null} nameOf={nameOf} info={(i) => view.score[i]} />
      <svg viewBox={`-16 -16 ${n * S + 32} ${n * S + 32}`} className={classes.svg} aria-label={t("Dots and Boxes")}>
        <rect x={-16} y={-16} width={n * S + 32} height={n * S + 32} rx={10} fill="#fffdf5" />
        {(view.boxes as number[]).map((o, b) => o >= 0 && (
          <g key={b} transform={`translate(${(b % n) * S},${Math.floor(b / n) * S})`} className={classes.boxIn}>
            <rect x={4} y={4} width={S - 8} height={S - 8} rx={6} fill={SEAT_COLORS[o]} opacity={0.3} />
            <text x={S / 2} y={S / 2 + 8} textAnchor="middle" fontSize={22} fontWeight={700} fill={SEAT_COLORS[o]}>{o + 1}</text>
          </g>
        ))}
        {(view.edges as number[]).map((o, e) => {
          const flat = e < h;
          const [x, y] = flat ? [(e % n) * S, Math.floor(e / n) * S] : [((e - h) % (n + 1)) * S, Math.floor((e - h) / (n + 1)) * S];
          const [x2, y2] = flat ? [x + S, y] : [x, y + S];
          const can = myTurn && o < 0;
          return (
            <g key={e} className={classes.dotEdge} data-e={e} data-can={can || undefined} {...(can ? press(() => move({ e })) : {})} aria-label={`${flat ? t("Horizontal line") : t("Vertical line")} ${Math.round(y / S) + 1}/${Math.round(x / S) + 1}${o >= 0 ? `: ${nameOf(o)}` : ""}`}>
              {/* Raute als große Klickfläche */}
              <path d={flat ? `M${x} ${y}l${S / 2} -20l${S / 2} 20l${-S / 2} 20z` : `M${x} ${y}l20 ${S / 2}l-20 ${S / 2}l-20 ${-S / 2}z`} fill="transparent" />
              <line x1={x} y1={y} x2={x2} y2={y2} strokeWidth={o >= 0 ? 7 : 4} strokeLinecap="round" stroke={o >= 0 ? SEAT_COLORS[o] : "#dee2e6"} />
              {view.last === e && <line x1={x} y1={y} x2={x2} y2={y2} strokeWidth={2} stroke="#fff" strokeDasharray="4 5" />}
            </g>
          );
        })}
        {range((n + 1) ** 2).map((i) => <circle key={i} cx={(i % (n + 1)) * S} cy={Math.floor(i / (n + 1)) * S} r={6} fill="#343a40" pointerEvents="none" />)}
      </svg>
      {running && myTurn && <Group justify="center"><Text size="xs" c="dimmed">{t("Draw a line between two dots. If you close a box, you go again.")}</Text></Group>}
    </Stack>
  );
}
