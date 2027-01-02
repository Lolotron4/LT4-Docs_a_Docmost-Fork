// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Sperrstunde": Verlauf der Seuche als gestapelte Flächen, alle zwei Sekunden ein Wert.
import { useState } from "react";
import { Group, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { formatClock } from "../parts";
import classes from "./outbreak.module.css";

const NAMES = ["Flown out", "Healthy people", "Bitten", "Zombies", "Dead"];
const [W, H, L, R, T, B] = [720, 210, 44, 10, 8, 22];

export function OutbreakChart({ history, people }: { history: number[][]; people: number }) {
  const { t } = useTranslation();
  const [at, setAt] = useState<number | null>(null);
  const n = history.length;
  if (n < 3) return <Text size="sm" c="dimmed">{t("The chart starts after a few seconds.")}</Text>;
  // Reihenfolge von unten: ausgeflogen, gesund, gebissen, Zombies. Der Rest der Einwohner ist tot
  const rows = history.map(([ok, sick, zombies, saved]) => [saved, ok, sick, zombies, Math.max(0, people - ok - sick - zombies - saved)]);
  const top = Math.max(people, ...rows.map((r) => r.reduce((a, b) => a + b, 0)));
  const x = (i: number) => L + (i / (n - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const sum = (r: number[], k: number) => r.slice(0, k).reduce((a, b) => a + b, 0);
  const area = (k: number) => `M${rows.map((r, i) => `${x(i)},${y(sum(r, k + 1))}`).join("L")}L${rows.map((r, i) => `${x(i)},${y(sum(r, k))}`).reverse().join("L")}Z`;
  const minutes = Math.max(1, Math.ceil((n * 2) / 60 / 6));
  const marks = Array.from({ length: Math.floor((n - 1) / (30 * minutes)) + 1 }, (_, i) => i * 30 * minutes);
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(n - 1, Math.round((((e.clientX - box.left) / box.width) * W - L) / (W - L - R) * (n - 1)))));
  };
  const shown = rows[at ?? n - 1];
  return (
    <div className={classes.chart}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("Course of the outbreak")} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)}>
        {NAMES.map((name, k) => <path key={name} d={area(k)} className={classes[`s${k}`]} stroke="var(--mantine-color-body)" strokeWidth={1.5} />)}
        {[0, 0.5, 1].map((p) => <g key={p}><line x1={L} x2={W - R} y1={y(people * p)} y2={y(people * p)} className={classes.grid} strokeOpacity={0.5} /><text x={L - 6} y={y(people * p) + 4} textAnchor="end">{people * p}</text></g>)}
        {marks.map((i) => <text key={i} x={x(i)} y={H - 5} textAnchor={i ? "middle" : "start"}>{formatClock(i * 2000)}</text>)}
        {at !== null && <line x1={x(at)} x2={x(at)} y1={T} y2={H - B} className={classes.cross} />}
      </svg>
      {at !== null && (
        <div className={classes.tip} style={x(at) > W / 2 ? { left: 60 } : { right: 16 }}>
          <b>{formatClock(at * 2000)}</b>
          {NAMES.map((name, k) => <div key={name}><span><i className={`${classes.key} ${classes[`s${k}`]}`} />{t(name)}</span><span>{shown[k]}</span></div>)}
        </div>
      )}
      <Group gap="md" justify="center" mt={4}>
        {NAMES.map((name, k) => <Text key={name} size="xs"><i className={`${classes.key} ${classes[`s${k}`]}`} />{t(name)}: {rows[n - 1][k]}</Text>)}
      </Group>
    </div>
  );
}
