// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Ein Los auf dem Tisch: Felder mit Symbolen, darüber die Rubbelschicht.
import { useMemo } from "react";
import { Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { scratchCurrent, scratchGold, scratchLines, ScratchNow, scratchOver, ScratchRun, SCRATCH_TICKETS, SCRATCH_TOOLS, scratchUnit } from "@docmost/editor-ext";
import { Die } from "../parts";
import { ScratchSymbol, TICKET_THEMES } from "./scratch-art";
import { ScratchFoil, ScratchHand } from "./scratch-foil";
import { TICKETS } from "./scratch-names";
import classes from "./scratch.module.css";

const GAP = 0.08;
/** Plätze der Felder: Spalte und Zeile. Glückszahlen und Backofen stehen abgesetzt. */
function places(i: number): [number, number][] {
  const { rule, cells, cols } = SCRATCH_TICKETS[i];
  if (rule === "match") return Array.from({ length: cells }, (_, c) => (c < 2 ? [c + 0.5, 0] : [(c - 2) % 3, Math.floor((c - 2) / 3) + 1]));
  if (rule === "oven") return Array.from({ length: cells }, (_, c) => (c < 6 ? [c % 3, Math.floor(c / 3)] : [3, 0.5]));
  return Array.from({ length: cells }, (_, c) => [c % cols, Math.floor(c / cols)]);
}
function layout(i: number) {
  const spots = places(i);
  const cols = Math.ceil(Math.max(...spots.map((p) => p[0]))) + 1;
  const rows = Math.ceil(Math.max(...spots.map((p) => p[1]))) + 1;
  const [w, h] = [cols + (cols - 1) * GAP, rows + (rows - 1) * GAP];
  return { w, h, cols, boxes: spots.map(([x, y]) => ({ x: ((x * (1 + GAP)) / w) * 100, y: ((y * (1 + GAP)) / h) * 100, w: 100 / w, h: 100 / h })) };
}
/** Offene Felder, die gerade etwas gewinnen (nur zum Hervorheben) */
function winners(i: number, cells: ReturnType<typeof scratchCurrent>["cells"], open: number[]): number[] {
  switch (SCRATCH_TICKETS[i].rule) {
    case "three": return open.filter((c) => open.filter((x) => cells[x].k === cells[c].k).length >= 3);
    case "match": return open.filter((c) => open.some((x) => x < 2 !== c < 2 && cells[x].n === cells[c].n));
    case "duel": return open.filter((c) => c >= 3 && open.includes(c - 3) && cells[c].n! > cells[c - 3].n!);
    case "bingo": return scratchLines(cells, open).flat();
    case "vault": return open.filter((c) => cells[c].k);
    default: return open.filter((c) => cells[c].v > 0);
  }
}

export function ScratchCard({ r, now, seed, can, big, hand, zoomed, onZoom, onOpen }: { r: ScratchRun; now: ScratchNow; seed: number; can: boolean; big: (n: number, small?: number) => string; hand: (h: ScratchHand | null) => void; zoomed: boolean; onZoom: () => void; onOpen: (c: number) => boolean }) {
  const { t } = useTranslation();
  const { i, no, open } = now;
  const ticket = scratchCurrent(seed, now);
  const { cells } = ticket;
  const { rule } = SCRATCH_TICKETS[i];
  const theme = TICKET_THEMES[i];
  const { w, h, cols, boxes } = useMemo(() => layout(i), [i]);
  const over = scratchOver(i, cells, open);
  const hits = winners(i, cells, open);
  const unit = scratchUnit(r, i);
  const tool = SCRATCH_TOOLS[r.tool];
  const instant = rule === "cave" || rule === "pick";
  return (
    <div
      className={classes.ticket} data-gold={ticket.gold || undefined} data-ticket={SCRATCH_TICKETS[i].id} data-cols={cols}
      style={{ background: `linear-gradient(160deg, ${theme.from}, ${theme.to})`, color: theme.ink, "--cell": theme.cell, maxWidth: cols * 104 + 40 } as React.CSSProperties}
    >
      <div className={classes.head}>
        <button type="button" className={classes.title} onClick={onZoom} aria-pressed={zoomed} title={zoomed ? t("Make ticket smaller") : t("Enlarge ticket")}>{t(TICKETS[i][0])}</button>
        {ticket.gold ? <span className={classes.gold}><span className={classes.long}>{t("Golden ticket")} </span>× {scratchGold(r)}</span> : <Text size="10px" opacity={0.75} className={classes.long}>Nr. {String(no + 1).padStart(6, "0")}</Text>}
      </div>
      <Text size="xs" lh={1.3} mb={8} className={classes.long}>{t(TICKETS[i][1])}</Text>
      <div className={classes.field} style={{ aspectRatio: `${w} / ${h}` }}>
        {cells.map((cell, c) => {
          const seen = open.includes(c);
          const b = boxes[c];
          const amount = cell.v && rule !== "cave" && rule !== "bingo" ? `${cell.v < 0 ? "−" : ""}${big(Math.abs(cell.v) * unit, 1)}` : "";
          return (
            <button
              key={c} type="button" className={classes.cell} style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%` }}
              data-cell={c} data-open={seen || undefined} data-hit={(seen && hits.includes(c)) || undefined} data-bad={(seen && ((rule === "storm" || rule === "comet" || rule === "cave") && cell.k === 2)) || undefined}
              data-lucky={(rule === "match" && c < 2) || undefined}
              disabled={!can || seen || over} onClick={() => onOpen(c)}
              aria-label={seen ? `${t("Field {{n}}", { n: c + 1 })}: ${amount || (cell.n ?? (cell.k ? "✓" : t("Blank")))}` : t("Field {{n}}, still covered", { n: c + 1 })}
            >
              <span aria-hidden className={classes.inner}>
                {rule === "match" ? <b className={classes.number}>{cell.n}</b> : rule === "duel" ? <span className={classes.die}><Die n={cell.n!} color={c < 3 ? "#e03131" : "#1971c2"} size={64} /></span> : <ScratchSymbol i={i} k={cell.k} />}
                {rule === "oven" && cell.k === 4 && <b className={classes.times}>× {cell.n}</b>}
                {amount && <span className={classes.amount}>{amount.replace(/\u00a0/g, " ")}</span>}
              </span>
            </button>
          );
        })}
        <ScratchFoil boxes={boxes} open={open} over={over} disabled={!can} size={tool.size} need={tool.need} instant={instant} colors={ticket.gold ? ["#ffe066", "#e6a100"] : theme.foil} hand={hand} onOpen={onOpen} />
      </div>
    </div>
  );
}
