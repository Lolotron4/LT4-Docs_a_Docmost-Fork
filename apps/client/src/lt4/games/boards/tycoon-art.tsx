// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bilder für "Hardware-Tycoon": Geräte je Zeitalter, Firmengelände, Verlaufskurve. Alles selbst gezeichnet.
import { ReactNode, useMemo, useState } from "react";
import { Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import type { TycoonBuilding, TycoonCat } from "@docmost/editor-ext";
import classes from "./tycoon.module.css";

const DARK = "#2b3035";
/** Farbe heller (k > 0) oder dunkler (k < 0) */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${[16, 8, 0].map((s) => Math.round(((n >> s) & 255) + (k > 0 ? 255 - ((n >> s) & 255) : (n >> s) & 255) * k)).join(",")})`;
}
const Glass = ({ x, y, w, h, on = "#74c0fc", r = 2 }: { x: number; y: number; w: number; h: number; on?: string; r?: number }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={r} fill="#14202b" />
    <rect x={x + w * 0.1} y={y + h * 0.16} width={w * 0.5} height={Math.max(1.4, h * 0.07)} fill={on} opacity={0.9} />
    <rect x={x + w * 0.1} y={y + h * 0.36} width={w * 0.7} height={Math.max(1.4, h * 0.07)} fill={on} opacity={0.6} />
    <rect x={x + w * 0.1} y={y + h * 0.56} width={w * 0.38} height={Math.max(1.4, h * 0.07)} fill={on} opacity={0.6} />
    <path d={`M${x + w * 0.62},${y} L${x + w * 0.86},${y} L${x + w * 0.5},${y + h} L${x + w * 0.3},${y + h}Z`} fill="#fff" opacity={0.08} />
  </g>
);
const Keys = ({ x, y, w, rows, c }: { x: number; y: number; w: number; rows: number; c: string }) => (
  <g fill={c}>
    {Array.from({ length: rows }, (_, r) => Array.from({ length: 11 }, (_, i) => <rect key={`${r}-${i}`} x={x + (i * w) / 11} y={y + r * 4.6} width={w / 11 - 1.1} height={3.5} rx={0.7} />))}
  </g>
);

function drawing(cat: TycoonCat, year: number, c: string): ReactNode {
  const lo = shade(c, -0.28);
  const hi = shade(c, 0.35);
  switch (cat) {
    case "desktop":
      if (year < 1977) return (
        <g>
          <rect x={18} y={26} width={84} height={42} rx={3} fill={c} /><rect x={18} y={26} width={84} height={9} rx={3} fill={hi} />
          {Array.from({ length: 12 }, (_, i) => <circle key={i} cx={27 + i * 6} cy={44} r={1.9} fill={i % 3 ? "#ff6b6b" : "#5c1a1a"} />)}
          {Array.from({ length: 12 }, (_, i) => <rect key={i} x={25.8 + i * 6} y={52 - (i % 2) * 2} width={2.4} height={8} rx={1} fill={DARK} />)}
        </g>
      );
      if (year < 1986) return (
        <g>
          <rect x={33} y={8} width={54} height={40} rx={5} fill={lo} /><Glass x={38} y={13} w={44} h={29} on="#69db7c" r={5} />
          <path d="M16,56 H104 L110,78 Q110,81 106,81 H14 Q10,81 10,78Z" fill={c} /><path d="M16,56 H104 L105,60 H15Z" fill={hi} /><Keys x={20} y={62} w={80} rows={3} c={DARK} />
        </g>
      );
      if (year < 2002) return (
        <g>
          <rect x={14} y={8} width={60} height={48} rx={5} fill={c} /><Glass x={20} y={14} w={48} h={34} r={4} /><path d="M32,56 H56 L60,63 H28Z" fill={lo} />
          <rect x={80} y={10} width={27} height={56} rx={3} fill={c} /><rect x={84} y={16} width={19} height={4} fill={lo} /><rect x={84} y={24} width={19} height={4} fill={lo} />
          <circle cx={93.5} cy={50} r={3} fill={hi} stroke={lo} /><rect x={10} y={68} width={72} height={13} rx={3} fill={hi} /><Keys x={14} y={70} w={64} rows={2} c={lo} />
        </g>
      );
      return (
        <g>
          <rect x={8} y={14} width={70} height={42} rx={2.5} fill={DARK} /><Glass x={10} y={16} w={66} h={38} /><rect x={39} y={56} width={8} height={13} fill={lo} /><rect x={27} y={68} width={32} height={4} rx={2} fill={c} />
          <rect x={84} y={10} width={28} height={62} rx={3} fill={c} /><rect x={87} y={14} width={22} height={54} rx={2} fill="#14202b" opacity={0.85} />
          {[25, 42, 58].map((y) => <circle key={y} cx={98} cy={y} r={7} fill="none" stroke={hi} strokeWidth={1.8} />)}
        </g>
      );
    case "console":
      return year < 1994 ? (
        <g>
          <path d="M14,34 H88 L94,62 H8Z" fill={c} /><rect x={8} y={62} width={86} height={9} rx={2} fill={lo} /><rect x={32} y={39} width={38} height={7} rx={1.5} fill={DARK} /><rect x={36} y={24} width={30} height={18} rx={2} fill={lo} />
          <rect x={18} y={52} width={8} height={4} fill="#ff6b6b" /><path d="M92,66 Q104,66 102,54" fill="none" stroke={DARK} strokeWidth={2} /><rect x={94} y={42} width={18} height={14} rx={3} fill={DARK} /><rect x={101} y={28} width={4} height={15} rx={2} fill="#ff6b6b" />
        </g>
      ) : (
        <g>
          <rect x={12} y={28} width={74} height={24} rx={4} fill={c} /><rect x={12} y={38} width={74} height={3} fill={DARK} /><circle cx={77} cy={33.5} r={2} fill="#69db7c" />
          <path d="M44,60 Q52,55 60,58 H80 Q88,55 96,60 Q104,72 100,80 Q94,84 88,74 H52 Q46,84 40,80 Q36,72 44,60Z" fill={lo} stroke={hi} strokeWidth={1.2} />
          <circle cx={52} cy={66} r={3.4} fill={DARK} /><circle cx={88} cy={66} r={1.7} fill="#ffd43b" /><circle cx={92} cy={62.5} r={1.7} fill="#ff6b6b" /><circle cx={84} cy={62.5} r={1.7} fill="#4dabf7" />
        </g>
      );
    case "laptop":
      return (
        <g>
          <rect x={24} y={year < 1998 ? 14 : 10} width={72} height={year < 1998 ? 44 : 48} rx={3} fill={c} /><Glass x={year < 2015 ? 30 : 26.5} y={year < 1998 ? 21 : year < 2015 ? 15 : 12.5} w={year < 2015 ? 60 : 67} h={year < 1998 ? 30 : year < 2015 ? 37 : 42} on={year < 1990 ? "#c0eb75" : "#74c0fc"} />
          <path d={`M22,58 H98 L112,${year < 1998 ? 76 : 74} H8Z`} fill={hi} /><path d={`M8,${year < 1998 ? 76 : 74} H112 V${year < 1998 ? 83 : 77} H8Z`} fill={lo} /><Keys x={28} y={61} w={64} rows={2} c={DARK} />
        </g>
      );
    case "server":
      return (
        <g>
          <rect x={36} y={4} width={48} height={82} rx={3} fill={lo} /><rect x={40} y={8} width={40} height={74} fill="#14202b" />
          {Array.from({ length: 8 }, (_, i) => (
            <g key={i}><rect x={42} y={10 + i * 9} width={36} height={7} rx={1} fill={c} /><circle cx={46} cy={13.5 + i * 9} r={1.3} fill="#69db7c" /><circle cx={50} cy={13.5 + i * 9} r={1.3} fill={i % 3 ? "#69db7c" : "#ffd43b"} /><rect x={56} y={12.4 + i * 9} width={18} height={2} fill={lo} /></g>
          ))}
        </g>
      );
    case "cpu":
      return (
        <g>
          {Array.from({ length: 9 }, (_, i) => <g key={i} fill="#d4a72c"><rect x={32 + i * 6.5} y={8} width={3} height={74} /><rect x={23} y={17 + i * 6.5} width={74} height={3} /></g>)}
          <rect x={28} y={13} width={64} height={64} rx={4} fill={DARK} /><rect x={38} y={23} width={44} height={44} rx={2} fill={c} /><path d="M38,25 Q38,23 40,23 H66 L46,67 H40 Q38,67 38,65Z" fill={hi} opacity={0.6} /><circle cx={34} cy={19} r={2} fill="#ffd43b" />
        </g>
      );
    case "gpu":
      return year < 2000 ? (
        <g><rect x={12} y={20} width={96} height={44} rx={2} fill="#2b8a3e" /><rect x={30} y={64} width={56} height={6} fill="#d4a72c" /><rect x={46} y={28} width={26} height={26} fill={DARK} /><rect x={51} y={33} width={16} height={16} fill={c} />{[20, 29, 80, 89, 98].map((x) => <rect key={x} x={x} y={28} width={6} height={14} fill={DARK} />)}</g>
      ) : (
        <g>
          <rect x={8} y={22} width={104} height={44} rx={5} fill={c} /><rect x={8} y={22} width={104} height={6} rx={3} fill={hi} /><rect x={28} y={66} width={52} height={5} fill="#d4a72c" />
          {(year < 2012 ? [60] : year < 2020 ? [36, 84] : [28, 60, 92]).map((x) => <g key={x}><circle cx={x} cy={46} r={14.5} fill={DARK} />{[0, 60, 120].map((a) => <ellipse key={a} cx={x} cy={46} rx={13} ry={3} fill={lo} transform={`rotate(${a + 15} ${x} 46)`} />)}<circle cx={x} cy={46} r={3.5} fill={hi} /></g>)}
        </g>
      );
    case "phone":
      if (year < 1998) return <g><rect x={36} y={6} width={48} height={78} rx={5} fill={c} /><Glass x={41} y={12} w={38} h={50} on="#c0eb75" /><circle cx={60} cy={73} r={5} fill={lo} /><path d="M92,14 l5,56 l-3,8 l-3,-8Z" fill={lo} /></g>;
      if (year < 2007) return <g><rect x={41} y={8} width={38} height={76} rx={8} fill={c} /><rect x={72} y={2} width={4} height={9} fill={lo} /><Glass x={46} y={15} w={28} h={24} on="#c0eb75" />{Array.from({ length: 12 }, (_, i) => <rect key={i} x={47 + (i % 3) * 9.4} y={46 + Math.floor(i / 3) * 8.4} width={7.4} height={5.6} rx={2} fill={hi} />)}</g>;
      return (
        <g>
          <rect x={24} y={6} width={38} height={78} rx={7} fill={c} /><rect x={28} y={11} width={year < 2017 ? 9 : 15} height={year < 2017 ? 9 : 22} rx={4} fill={lo} />{(year < 2017 ? [15.5] : [17, 27]).map((y) => <circle key={y} cx={32.5} cy={y} r={3} fill={DARK} />)}
          <rect x={58} y={6} width={38} height={78} rx={7} fill={DARK} /><Glass x={60} y={year < 2017 ? 13 : 8} w={34} h={year < 2017 ? 58 : 74} r={year < 2017 ? 1 : 5} />{year < 2017 && <circle cx={77} cy={77.5} r={3.3} fill="none" stroke={hi} />}
        </g>
      );
    case "tablet":
      return <g><rect x={12} y={12} width={96} height={66} rx={6} fill={c} /><Glass x={year < 2015 ? 19 : 15} y={year < 2015 ? 17 : 15} w={year < 2015 ? 82 : 90} h={year < 2015 ? 56 : 60} r={3} />{[0, 1, 2, 3].map((i) => <rect key={i} x={28 + i * 17} y={56} width={11} height={11} rx={2.5} fill={["#ff8787", "#ffd43b", "#69db7c", "#da77f2"][i]} />)}</g>;
    case "watch":
      return <g><path d="M46,4 H74 L78,28 H42Z M42,62 H78 L74,86 H46Z" fill={c} /><rect x={36} y={24} width={48} height={42} rx={11} fill={lo} /><rect x={40} y={28} width={40} height={34} rx={8} fill="#14202b" /><text x={60} y={50} fontSize={13} fontWeight={700} fill="#fff" textAnchor="middle">20:28</text><rect x={84} y={40} width={4} height={9} rx={2} fill={hi} /></g>;
  }
}
export function DevicePicture({ cat, year, color, size = 72 }: { cat: TycoonCat; year: number; color: string; size?: number }) {
  return <svg viewBox="0 0 120 90" width={size} height={size * 0.75} aria-hidden style={{ flexShrink: 0 }}>{drawing(cat, year, color)}</svg>;
}

// ----------------------------------------------------------- Firmengelände

const SKY = [["#a5c8e4", "#e7f1f8"], ["#8fd0f5", "#e3f6ff"], ["#f2b98a", "#fdeedd"], ["#8ba3bd", "#e4e9ef"]];
const GRASS = ["#8fbf72", "#69b053", "#b59a4d", "#eef3f7"];
const windows = (x: number, y: number, cols: number, rows: number, lit: number) =>
  Array.from({ length: cols * rows }, (_, i) => <rect key={i} x={x + (i % cols) * 12} y={y + Math.floor(i / cols) * 14} width={8} height={8} rx={0.8} fill={(i * 7 + lit) % 5 ? "#ffe8a3" : "#54708a"} />);
export type Site = Record<TycoonBuilding, number>;

/** Gelände mit allen Gebäuden; ein Klick öffnet den Ausbau */
export function Campus({ site, name, color, q, busy, onOpen }: { site: Site; name: string; color: string; q: number; busy: { lab: boolean; studio: boolean }; onOpen: () => void }) {
  const { t } = useTranslation();
  const season = q % 4;
  const year = q / 4;
  const small = site.lab + site.studio + site.factory + site.service <= 2;
  const floors = Math.min(6, 1 + site.studio);
  const top = 118 - floors * 14 - 12;
  return (
    <button type="button" className={classes.campus} onClick={onOpen} aria-label={t("Company grounds: enlarge buildings")}>
      <svg viewBox="0 0 760 150" preserveAspectRatio="xMidYMax slice" aria-hidden>
        <defs><linearGradient id="lt4TycoonSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={SKY[season][0]} /><stop offset="1" stopColor={SKY[season][1]} /></linearGradient></defs>
        <rect width={760} height={150} fill="url(#lt4TycoonSky)" />
        <circle cx={690} cy={30} r={14} fill="#fff3bf" opacity={season === 3 ? 0.5 : 1} />
        <path d="M0,112 Q120,76 250,104 T520,96 T760,106 V150 H0Z" fill={GRASS[season]} opacity={0.55} />
        <rect y={118} width={760} height={32} fill={GRASS[season]} /><rect y={132} width={760} height={13} fill="#5c636a" />
        {Array.from({ length: 16 }, (_, i) => <rect key={i} x={12 + i * 48} y={138} width={20} height={1.6} fill="#f1f3f5" />)}
        {[24, 196, 356, 566, 736].map((x, i) => <g key={x}><rect x={x - 2} y={104} width={4} height={15} fill="#7a5230" /><circle cx={x} cy={98} r={11 + (i % 2) * 2} fill={["#7cc46a", "#4d9a3d", "#d9822b", "#dfe7ee"][season]} /></g>)}
        {small ? (
          // Angefangen hat alles in einer Garage
          <g>
            <path d="M262,84 L322,56 L382,84Z" fill="#8f4a34" /><rect x={270} y={84} width={104} height={36} fill="#e9d8b8" /><rect x={282} y={92} width={56} height={28} fill="#6b7680" />
            {[97, 103, 109].map((y) => <rect key={y} x={282} y={y} width={56} height={1.2} fill="#4c565f" />)}<rect x={288} y={105} width={44} height={15} fill="#ffe8a3" /><rect x={350} y={94} width={14} height={26} fill={color} />
            <rect x={270} y={76} width={104} height={13} rx={2} fill={color} /><text x={322} y={86} fontSize={10} fontWeight={800} textAnchor="middle" fill="#fff">{name}</text>
          </g>
        ) : (
          <g>
            <rect x={258} y={top + 12} width={128} height={118 - top - 12} fill="#dfe4ea" /><rect x={258} y={top + 12} width={8} height={118 - top - 12} fill={color} />{windows(273, top + 19, 9, floors, q)}
            <rect x={310} y={106} width={24} height={13} fill="#54708a" /><rect x={252} y={top - 4} width={140} height={17} rx={3} fill={color} /><text x={322} y={top + 9} fontSize={12} fontWeight={800} textAnchor="middle" fill="#fff">{name}</text>
            {busy.studio && <circle cx={322} cy={top - 11} r={4} fill="#ffd43b" className={classes.blink} />}
          </g>
        )}
        {!small && (
          <g>
            <rect x={416} y={118 - 22 - site.lab * 7} width={64 + site.lab * 9} height={22 + site.lab * 7} rx={3} fill="#f1f6fa" /><rect x={416} y={118 - 22 - site.lab * 7} width={64 + site.lab * 9} height={5} fill="#3bc9db" />{windows(424, 106 - site.lab * 7, 4 + Math.floor(site.lab * 0.75), 1 + Math.floor(site.lab / 2), q + 2)}
            <path d={`M428,${96 - site.lab * 7} a16,16 0 0 1 32,0Z`} fill="#b9c7d3" /><rect x={443} y={68 - site.lab * 7} width={2} height={14} fill="#868e96" />{busy.lab && <circle cx={444} cy={67 - site.lab * 7} r={3.4} fill="#ff6b6b" className={classes.blink} />}
          </g>
        )}
        {site.factory > 0 && (
          <g>
            {Array.from({ length: Math.ceil(site.factory / 2) }, (_, i) => <g key={i}><rect x={594 + i * 34} y={52} width={11} height={50} fill="#a05a44" /><rect x={594 + i * 34} y={56} width={11} height={5} fill="#f1f3f5" />{[0, 1].map((k) => <circle key={k} cx={602 + i * 34 + k * 8} cy={42 - k * 11} r={6 + k * 3} fill="#fff" opacity={0.6 - k * 0.2} />)}</g>)}
            <path d={`M584,118 V92 ${Array.from({ length: 2 + site.factory }, (_, i) => `L${584 + i * 18 + 18},80 V92`).join(" ")} V118Z`} fill="#c0675a" />{Array.from({ length: 2 + site.factory }, (_, i) => <rect key={i} x={588 + i * 18} y={98} width={10} height={8} fill="#ffe8a3" />)}
          </g>
        )}
        {site.service > 0 && (
          <g>
            <rect x={70} y={92 - site.service * 4} width={92} height={26 + site.service * 4} fill="#fff" /><rect x={70} y={92 - site.service * 4} width={92} height={7} fill="#ff922b" />{windows(77, 104 - site.service * 4, 7, site.service > 3 ? 2 : 1, q + 4)}
            <text x={116} y={88 - site.service * 4} fontSize={13} textAnchor="middle">🎧</text>
          </g>
        )}
        <g transform="translate(560,126)">
          <rect y={2} width={30} height={9} rx={year < 1990 ? 1.5 : 4} fill={color} /><path d={year < 1990 ? "M6,2 L9,-5 H22 L25,2Z" : "M4,2 Q12,-7 25,2Z"} fill={shade(color, -0.25)} /><circle cx={7} cy={11.5} r={3.4} fill="#212529" /><circle cx={23} cy={11.5} r={3.4} fill="#212529" />
        </g>
        {season === 3 && Array.from({ length: 34 }, (_, i) => <circle key={i} cx={(i * 137) % 760} cy={(i * 53) % 118} r={1.6} fill="#fff" />)}
      </svg>
    </button>
  );
}

// ------------------------------------------------------------------- Kurve

export interface Series {
  key: string;
  name: string;
  /** ein Wert pro Jahr, der letzte ist der jüngste */
  values: number[];
  mine?: boolean;
}
/** Firmenwert im Lauf der Jahre: eigene Firma hervorgehoben, Verfolger grau und am Ende beschriftet. Logarithmisch, weil alles wächst. */
export function ValueChart({ series, end, money }: { series: Series[]; end: number; money: (n: number) => string }) {
  const { t } = useTranslation();
  const [at, setAt] = useState<number | null>(null);
  const [W, H, L, R, T, B] = [720, 230, 62, 118, 10, 24];
  const years = Math.max(...series.map((s) => s.values.length));
  const plot = useMemo(() => {
    const all = series.flatMap((s) => s.values).filter((v) => v > 0);
    const lo = Math.floor(Math.log10(Math.max(1000, Math.min(...all))));
    const hi = Math.max(lo + 1, Math.log10(Math.max(1000, ...all)) + 0.1);
    return { lo, hi };
  }, [series]);
  const x = (year: number) => L + ((year - (end - years + 1)) / Math.max(1, years - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (Math.log10(Math.max(v, 10 ** plot.lo)) - plot.lo) / (plot.hi - plot.lo)) * (H - T - B);
  const yearOf = (s: Series, i: number) => end - s.values.length + 1 + i;
  if (years < 2) return <Text size="sm" c="dimmed">{t("The chart starts after two years.")}</Text>;
  const step = Math.ceil((plot.hi - plot.lo) / 5);
  const ticks = Array.from({ length: Math.floor((plot.hi - plot.lo) / step) + 1 }, (_, i) => 10 ** (plot.lo + i * step));
  // Beschriftungen am Ende auseinanderrücken
  const ends = series.map((s) => ({ s, y: y(s.values[s.values.length - 1]) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 13);
  const over = Math.max(0, (ends[ends.length - 1]?.y ?? 0) - (H - B));
  if (over) for (let i = ends.length - 1, limit = H - B; i >= 0; i--, limit -= 13) ends[i].y = Math.min(ends[i].y, limit);
  const first = end - years + 1;
  const pick = (cx: number, box: DOMRect) => setAt(Math.max(first, Math.min(end, Math.round(first + (((cx - box.left) / box.width) * W - L) / (W - L - R) * (years - 1)))));
  const shown = at === null ? [] : series.map((s) => ({ s, v: s.values[at - yearOf(s, 0)] })).filter((o) => o.v !== undefined).sort((a, b) => b.v - a.v);
  return (
    <div className={classes.chart}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("Company value over the years")} onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())} onPointerDown={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())} onPointerLeave={() => setAt(null)}>
        {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className={classes.grid} /><text x={L - 6} y={y(v) + 4} textAnchor="end" className={classes.axis}>{money(v)}</text></g>)}
        {Array.from({ length: years }, (_, i) => first + i).filter((v) => v % (years > 24 ? 10 : years > 8 ? 5 : 1) === 0).map((v) => <text key={v} x={x(v)} y={H - 6} textAnchor="middle" className={classes.axis}>{v}</text>)}
        {at !== null && <line x1={x(at)} x2={x(at)} y1={T} y2={H - B} className={classes.cross} />}
        {[...series].sort((a, b) => Number(!!a.mine) - Number(!!b.mine)).map((s) => (
          <g key={s.key} className={s.mine ? classes.mine : classes.rival}>
            <polyline fill="none" points={s.values.map((v, i) => `${x(yearOf(s, i))},${y(v)}`).join(" ")} />
            {s.mine && at !== null && s.values[at - yearOf(s, 0)] !== undefined && <circle cx={x(at)} cy={y(s.values[at - yearOf(s, 0)])} r={4.5} />}
          </g>
        ))}
        {ends.map(({ s, y: ly }) => <text key={s.key} x={W - R + 8} y={ly + 4} className={classes.axis} fontWeight={s.mine ? 700 : 400}>{s.name}</text>)}
      </svg>
      {at !== null && shown.length > 0 && (
        <div className={classes.tip} style={x(at) > W / 2 ? { left: 60 } : { right: 120 }}>
          <b>{at}</b>
          {shown.map(({ s, v }) => <div key={s.key} style={{ fontWeight: s.mine ? 700 : 400 }}><span>{s.name}</span><span>{money(v)}</span></div>)}
        </div>
      )}
    </div>
  );
}
