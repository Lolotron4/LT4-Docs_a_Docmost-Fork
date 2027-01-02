// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bilder für "Karten-Wesen": Jedes Wesen besteht aus einem gezeichneten Körper, Farben und Zubehör, jeder Zauber
// aus einem Zeichen. Alles sind eigene SVG-Formen, es gibt keine Bilddateien.
import { memo, ReactNode } from "react";
import { duelCard, DuelSchool } from "@docmost/editor-ext";

type P = [number, number];
interface Look {
  /** Hauptfarbe, dunkel, hell */
  c: string;
  d: string;
  l: string;
}

// ------------------------------------------------------------- Zubehör
const Eye = ({ x, y, r = 3.4 }: { x: number; y: number; r?: number }) => (
  <g>
    <circle cx={x} cy={y} r={r} fill="#fff" stroke="#1b1b22" strokeWidth="0.8" />
    <circle cx={x - r * 0.25} cy={y + r * 0.1} r={r * 0.58} fill="#1b1b22" />
    <circle cx={x - r * 0.45} cy={y - r * 0.25} r={r * 0.2} fill="#fff" />
  </g>
);
const flame = ([x, y]: P, s = 1) => (
  <g key={`f${x}${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 6C-7 6-8-1-4-6-3-3-1-4-1-12 6-8 8 0 5 4 4 6 2 6 0 6Z" fill="#ff7b1c" />
    <path d="M0 6C-3.5 5-3.5 1-1-3 3-1 4 4 0 6Z" fill="#ffd84a" />
  </g>
);
const bolt = ([x, y]: P, s = 1, fill = "#ffe14d") => <path key={`b${x}${y}`} transform={`translate(${x} ${y}) scale(${s})`} d="M2-9-6 2H-1L-3 10 6-2H1Z" fill={fill} stroke="#8a6a00" strokeWidth="0.8" strokeLinejoin="round" />;
const leaf = ([x, y]: P, s = 1, turn = 0, fill = "#6cc24a") => (
  <g key={`l${x}${y}`} transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`}>
    <path d="M0 0C-6-4-5-11 0-15 5-11 6-4 0 0Z" fill={fill} stroke="#2f6b26" strokeWidth="0.7" />
    <path d="M0 0V-11" stroke="#2f6b26" strokeWidth="0.7" />
  </g>
);
const drop = ([x, y]: P, s = 1, fill = "#8fdcff") => <path key={`d${x}${y}`} transform={`translate(${x} ${y}) scale(${s})`} d="M0-8C5-1 6 2 4 5 2 8-2 8-4 5-6 2-5-1 0-8Z" fill={fill} stroke="#2a7fb0" strokeWidth="0.7" />;
const flake = ([x, y]: P, s = 1) => (
  <g key={`s${x}${y}`} transform={`translate(${x} ${y}) scale(${s})`} stroke="#eafaff" strokeWidth="1.8" strokeLinecap="round">
    {[0, 60, 120].map((a) => <path key={a} transform={`rotate(${a})`} d="M0-9V9M-3-6 0-3 3-6M-3 6 0 3 3 6" fill="none" />)}
  </g>
);
const star = ([x, y]: P, s = 1, fill = "#fff6c9") => <path key={`t${x}${y}`} transform={`translate(${x} ${y}) scale(${s})`} d="M0-5 1.2-1.2 5 0 1.2 1.2 0 5-1.2 1.2-5 0-1.2-1.2Z" fill={fill} />;
const moon = ([x, y]: P, s = 1) => <path key={`m${x}${y}`} transform={`translate(${x} ${y}) scale(${s})`} d="M3-9A10 10 0 1 0 9 5 8 8 0 0 1 3-9Z" fill="#fff3b8" />;
const spikes = (list: P[], fill: string) => list.map(([x, y], i) => <path key={`p${i}`} d={`M${x - 4} ${y + 3}L${x + (i - (list.length - 1) / 2) * 1.5} ${y - 9}L${x + 4} ${y + 3}Z`} fill={fill} stroke="#1b1b22" strokeWidth="0.6" />);
const plate = ([x, y]: P, s = 1) => <path key={`q${x}`} transform={`translate(${x} ${y}) scale(${s})`} d="M0-9 8-6V1C8 6 4 9 0 11-4 9-8 6-8 1V-6Z" fill="#c3ccd8" stroke="#4d5866" strokeWidth="1.3" />;

// ------------------------------------------------------------- Körper (Zeichenfläche 100 × 80)
const LINE = { stroke: "#1b1b22", strokeWidth: 1.2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const BODIES: Record<string, (k: Look, x: Record<string, number>) => ReactNode> = {
  blob: ({ c, d, l }, { ears = 1 }) => (
    <>
      <path d="M34 68q-7 1-6 5h15v-6zM66 68q7 1 6 5H57v-6z" fill={d} {...LINE} />
      {ears > 0 && <path d="M34 34 27 12q11 1 17 15zM66 34l7-22q-11 1-17 15z" fill={c} {...LINE} />}
      <ellipse cx="50" cy="49" rx="25" ry="23" fill={c} {...LINE} />
      <ellipse cx="50" cy="58" rx="15" ry="12" fill={l} />
      <Eye x={41} y={43} r={4.6} />
      <Eye x={59} y={43} r={4.6} />
      <path d="M45 53q5 4 10 0" fill="none" {...LINE} />
    </>
  ),
  quad: ({ c, d, l }, { neck = 0, tail = 1, ears = 1, paws = 1 }) => (
    <>
      {tail > 0 && <path d="M72 44q18-2 15-22-3 9-8 9-9 0-11 9z" fill={d} {...LINE} />}
      {tail > 1 && <path d="M72 46q22 4 23-12-6 5-11 3-7-1-12 3z" fill={c} {...LINE} />}
      <path d="M44 52v20h6l1-16zM66 52l3 20h6V50z" fill={d} {...LINE} />
      <ellipse cx="57" cy="47" rx="21" ry="13" fill={c} {...LINE} />
      <path d="M38 52v20h7V54zM60 54v18h7V54z" fill={c} {...LINE} />
      {paws > 0 && <path d="M38 69h7v3h-7zM60 69h7v3h-7z" fill={d} />}
      {neck > 0 && <path d={`M46 52 ${36} ${36 - neck}l-10 4 14 22z`} fill={c} {...LINE} />}
      <g transform={`translate(0 ${-neck})`}>
        {ears > 0 && <path d={ears > 1 ? "M24 28q-8-16 1-20 7 6 6 18zM36 27q0-17 9-18 3 10-3 20z" : "M23 28l-2-13 11 7zM35 25l8-11 2 14z"} fill={d} {...LINE} />}
        <ellipse cx="33" cy="36" rx="13" ry="12" fill={c} {...LINE} />
        <ellipse cx="25" cy="41" rx="7" ry="5" fill={l} {...LINE} strokeWidth={0.8} />
        <circle cx="19.5" cy="39.5" r="2" fill="#1b1b22" />
        <Eye x={30} y={33} />
        <Eye x={38} y={33} r={3} />
      </g>
    </>
  ),
  bug: ({ c, d, l }, { dots = 1 }) => (
    <>
      <path d="M38 58 30 72M50 60v13M62 58l8 14M34 54l-12 8M68 54l12 8" fill="none" {...LINE} strokeWidth={2.4} />
      <path d="M30 32Q24 16 14 15M38 29Q38 14 46 10" fill="none" {...LINE} strokeWidth={1.8} />
      <circle cx="14" cy="15" r="2.6" fill={l} {...LINE} />
      <circle cx="46" cy="10" r="2.6" fill={l} {...LINE} />
      <path d="M32 60Q30 26 60 26 88 28 86 60Z" fill={c} {...LINE} />
      <path d="M60 26Q56 42 59 60" fill="none" {...LINE} />
      {dots > 0 && [[46, 42], [70, 38], [76, 51], [50, 54], [66, 52]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.4" fill={d} />)}
      <circle cx="31" cy="44" r="13" fill={d} {...LINE} />
      <Eye x={26} y={41} r={4} />
      <Eye x={36} y={41} r={4} />
      <path d="M27 50q4 3 8 0" fill="none" stroke={l} strokeWidth="1.4" strokeLinecap="round" />
    </>
  ),
  bird: ({ c, d, l }, { owl = 0 }) => owl ? (
    <>
      <path d="M42 70v5M58 70v5" {...LINE} strokeWidth={2.5} />
      <path d="M30 24 26 9l14 8h20l14-8-4 15q8 14 4 30-8 17-24 17T26 54q-4-16 4-30z" fill={c} {...LINE} />
      <path d="M27 38q-9 14 2 26 5-10 5-24zM73 38q9 14-2 26-5-10-5-24z" fill={d} {...LINE} />
      <path d="M38 48q12-6 24 0 1 14-12 19-13-5-12-19z" fill={l} />
      <circle cx="40" cy="32" r="9" fill={l} {...LINE} />
      <circle cx="60" cy="32" r="9" fill={l} {...LINE} />
      <Eye x={41} y={32} r={5} />
      <Eye x={60} y={32} r={5} />
      <path d="M50 35l-4 5 4 5 4-5z" fill="#ffb02e" {...LINE} />
    </>
  ) : (
    <>
      <path d="M52 40Q60 10 94 8 86 18 90 22 80 24 82 32 72 32 70 44Z" fill={d} {...LINE} />
      <path d="M46 44Q30 16 8 20q8 6 5 11 9 0 8 8 9 1 12 9z" fill={d} {...LINE} />
      <path d="M62 56q16 2 24 14-12 0-16 3-2-6-14-10z" fill={d} {...LINE} />
      <path d="M32 40q2-14 16-12 12 4 18 20 0 14-14 16-16-2-20-24z" fill={c} {...LINE} />
      <path d="M40 52q8-2 16 6-4 5-8 4-6-4-8-10z" fill={l} />
      <path d="M33 34 20 38l12 5z" fill="#ffb02e" {...LINE} />
      <Eye x={41} y={36} r={4} />
    </>
  ),
  fish: ({ c, d, l }, { whale = 0 }) => (
    <>
      <path d={whale ? "M76 42q10-4 10-20 4 6 12 6-2 16-16 24z" : "M74 42 94 24q-4 16 0 34z"} fill={d} {...LINE} />
      <path d="M12 46Q14 20 44 20q28 2 38 24-12 24-40 24Q14 66 12 46Z" fill={c} {...LINE} />
      <path d="M13 50q24 8 56 6-10 12-28 12Q16 66 13 50Z" fill={l} />
      <path d="M22 56v6M30 58v7M38 59v8M46 59v8" stroke={d} strokeWidth="1.2" />
      <path d="M48 52q4 18 18 18-2-12-6-18z" fill={d} {...LINE} />
      <Eye x={30} y={42} r={4.4} />
      <path d="M14 50q8 5 14 2" fill="none" {...LINE} />
    </>
  ),
  snake: ({ c, d, l }, { crest = 0 }) => (
    <>
      <path d="M90 62Q80 78 62 68 48 58 60 48 74 38 62 26 52 18 40 26" fill="none" stroke="#1b1b22" strokeWidth="19" strokeLinecap="round" />
      <path d="M90 62Q80 78 62 68 48 58 60 48 74 38 62 26 52 18 40 26" fill="none" stroke={c} strokeWidth="16.5" strokeLinecap="round" />
      <path d="M86 67Q76 75 63 64 54 57 62 51 80 38 65 24" fill="none" stroke={l} strokeWidth="4" strokeLinecap="round" strokeDasharray="1 7" />
      {crest > 0 && <path d="M46 16 52 2l4 10 9-7-1 12 10 0-8 9z" fill={d} {...LINE} />}
      <path d="M48 14q12 4 10 16-3 12-20 13-20 0-24-7 4-6 14-9 4-13 20-13z" fill={c} {...LINE} />
      <path d="M15 37q14 3 28-1" fill="none" {...LINE} />
      <path d="M22 37l2 5 2-5zM31 37l2 5 2-5z" fill="#fff" />
      <Eye x={39} y={25} r={4.2} />
    </>
  ),
  tree: ({ c, d, l }, { crown = 1 }) => (
    <>
      {crown > 0 && [[28, 26, 16], [50, 17, 18], [73, 26, 16]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill={l} {...LINE} />)}
      {crown > 0 && <ellipse cx="50" cy="28" rx="26" ry="11" fill={l} />}
      <path d="M36 32q-4 8-16 6 2 10 16 10l-2 14-10 12h52L66 62l-2-14q14 0 16-10-12 2-16-6-14 4-28 0z" fill={c} {...LINE} />
      <path d="M40 60v10M50 64v8M60 60v10" stroke={d} strokeWidth="1.6" strokeLinecap="round" />
      <Eye x={43} y={44} r={3.8} />
      <Eye x={57} y={44} r={3.8} />
      <path d="M42 54q8 5 16 0" fill="none" {...LINE} strokeWidth={1.8} />
    </>
  ),
  golem: ({ c, d, l }, { arms = 1 }) => (
    <>
      <path d="M34 58h13v16H31zM53 58h13l3 16H53z" fill={d} {...LINE} />
      {arms > 0 && <path d="M28 30 13 36l-3 24 6 6 9-3 2-20zM72 30l15 6 3 24-6 6-9-3-2-20z" fill={c} {...LINE} />}
      <path d="M28 26 40 20h20l12 6 2 28-8 9H34l-8-9z" fill={c} {...LINE} />
      <path d="M38 48h24l-4 11H42z" fill={l} opacity="0.8" />
      <path d="M36 8 50 4l14 4 3 17-6 7H39l-6-7z" fill={d} {...LINE} />
      <Eye x={43} y={18} r={3.8} />
      <Eye x={57} y={18} r={3.8} />
      <path d="M43 26h14" {...LINE} strokeWidth={1.8} />
      <path d="M31 34l7 4M69 46l-6-5" stroke={d} strokeWidth="1.5" />
    </>
  ),
  ghost: ({ c, d, l }) => (
    <>
      <path d="M26 74Q20 14 50 12t24 62q-6-7-12 0-6-7-12 0-6-7-12 0-6-7-12 0z" fill={c} {...LINE} />
      <path d="M33 60Q30 24 48 18" fill="none" stroke={l} strokeWidth="4" strokeLinecap="round" />
      <path d="M26 44 12 40q-2 8 14 14zM74 44l14-4q2 8-14 14z" fill={d} {...LINE} />
      <Eye x={42} y={36} r={5} />
      <Eye x={58} y={36} r={5} />
      <ellipse cx="50" cy="48" rx="4" ry="5" fill="#1b1b22" />
    </>
  ),
  mush: ({ c, d, l }, { crown = 0 }) => (
    <>
      <path d="M38 40q-6 20-4 32h32q2-12-4-32z" fill={l} {...LINE} />
      <path d="M12 42Q16 10 50 10t38 32q-38 10-76 0z" fill={c} {...LINE} />
      {[[30, 26, 5], [50, 19, 6], [70, 28, 5], [42, 36, 3.5], [60, 38, 3.5]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill={d} />)}
      {crown > 0 && <path d="M38 12 36-1l8 6 6-8 6 8 8-6-2 13z" fill="#ffd23f" {...LINE} />}
      <Eye x={43} y={54} r={4} />
      <Eye x={57} y={54} r={4} />
      <path d="M45 63q5 4 10 0" fill="none" {...LINE} />
    </>
  ),
  jelly: ({ c, d, l }) => (
    <>
      <path d="M32 42q-8 14 0 32M44 44q6 14-2 30M56 44q-6 14 2 30M68 42q8 14 0 32" fill="none" stroke={d} strokeWidth="4" strokeLinecap="round" />
      <path d="M20 44Q22 8 50 8t30 36q-8 6-15 0-7 6-15 0-7 6-15 0-7 6-15 0z" fill={c} opacity="0.92" {...LINE} />
      <path d="M30 30q4-14 16-15" fill="none" stroke={l} strokeWidth="4" strokeLinecap="round" />
      <Eye x={41} y={32} r={4.6} />
      <Eye x={59} y={32} r={4.6} />
    </>
  ),
  octo: ({ c, d, l }) => (
    <>
      <path d="M32 48Q8 46 10 66M38 52Q24 62 26 74M50 54v20M62 52q14 10 12 22M68 48q24-2 22 18" fill="none" stroke="#1b1b22" strokeWidth="10" strokeLinecap="round" />
      <path d="M32 48Q8 46 10 66M38 52Q24 62 26 74M50 54v20M62 52q14 10 12 22M68 48q24-2 22 18" fill="none" stroke={d} strokeWidth="7.5" strokeLinecap="round" />
      <path d="M26 42Q20 6 50 6t24 36q-4 16-24 16T26 42z" fill={c} {...LINE} />
      <circle cx="38" cy="17" r="3.5" fill={l} opacity="0.6" />
      <circle cx="60" cy="14" r="2.5" fill={l} opacity="0.6" />
      <Eye x={41} y={36} r={5.4} />
      <Eye x={59} y={36} r={5.4} />
      <path d="M44 49q6 4 12 0" fill="none" {...LINE} />
    </>
  ),
  moth: ({ c, d, l }) => (
    <>
      <path d="M48 38Q30 4 6 10q-2 26 34 36zM52 38Q70 4 94 10q2 26-34 36z" fill={c} {...LINE} />
      <path d="M46 46q-28-2-30 18 20 12 32-10zM54 46q28-2 30 18-20 12-32-10z" fill={d} {...LINE} />
      <circle cx="22" cy="21" r="6" fill={l} {...LINE} />
      <circle cx="78" cy="21" r="6" fill={l} {...LINE} />
      <path d="M46 24Q42 8 34 6M54 24Q58 8 66 6" fill="none" {...LINE} strokeWidth={1.8} />
      <ellipse cx="50" cy="50" rx="7" ry="20" fill={l} {...LINE} />
      <path d="M44 50h12M44 57h12M46 64h8" stroke={d} strokeWidth="2" />
      <circle cx="50" cy="31" r="9" fill={d} {...LINE} />
      <Eye x={46} y={30} r={3.6} />
      <Eye x={54} y={30} r={3.6} />
    </>
  ),
  toad: ({ c, d, l }) => (
    <>
      <path d="M22 60Q8 66 12 74h20zM78 60q14 6 10 14H68z" fill={d} {...LINE} />
      <path d="M16 54Q18 30 50 30t34 24q0 18-34 18T16 54z" fill={c} {...LINE} />
      <path d="M26 58q24 10 48 0-2 12-24 12T26 58z" fill={l} />
      <circle cx="33" cy="28" r="9" fill={c} {...LINE} />
      <circle cx="67" cy="28" r="9" fill={c} {...LINE} />
      <Eye x={33} y={27} r={5.6} />
      <Eye x={67} y={27} r={5.6} />
      <path d="M24 52q26 14 52 0" fill="none" {...LINE} strokeWidth={1.8} />
      {[[44, 38], [56, 41], [74, 46], [27, 44]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.5" fill={d} />)}
    </>
  ),
  snail: ({ c, d, l }) => (
    <>
      <path d="M22 40 18 22M30 40l2-19" {...LINE} strokeWidth={3} />
      <Eye x={18} y={20} r={4.4} />
      <Eye x={33} y={19} r={4.4} />
      <path d="M14 46q2-10 14-10 10 2 12 16l48 12q6 6-2 9H32Q10 70 14 46z" fill={l} {...LINE} />
      <circle cx="60" cy="42" r="24" fill={c} {...LINE} />
      <path d="M60 42q5-5 8 1 1 9-9 9-13-2-12-13 3-13 17-11 14 4 12 19" fill="none" stroke={d} strokeWidth="4" strokeLinecap="round" />
      <path d="M17 54q5 4 10 1" fill="none" {...LINE} />
    </>
  ),
  worm: ({ c, d, l }) => (
    <>
      <path d="M62 74q-2-30 12-30t12 30z" fill={d} {...LINE} />
      <path d="M14 74Q8 14 36 12q26 2 22 62z" fill={c} {...LINE} />
      {[34, 45, 56, 67].map((y) => <path key={y} d={`M14 ${y}q20 8 43 0`} fill="none" stroke={d} strokeWidth="2" />)}
      <ellipse cx="34" cy="26" rx="14" ry="10" fill="#4a1524" {...LINE} />
      {[22, 28, 34, 40, 46].map((x) => <path key={x} d={`M${x - 2.5} ${18 + Math.abs(x - 34) * 0.25}h5l-2.5 6z`} fill="#fff" />)}
      <Eye x={27} y={10} r={3.8} />
      <Eye x={42} y={10} r={3.8} />
      <path d="M4 76q46-8 92 0" stroke={l} strokeWidth="5" fill="none" strokeLinecap="round" />
    </>
  ),
};

interface Spec extends Look {
  body: keyof typeof BODIES;
  o?: Record<string, number>;
  /** Hintergrund */
  sky?: [string, string];
  back?: ReactNode[];
  front?: ReactNode[];
}
const spec = (body: string, c: string, d: string, l: string, x: Partial<Spec> = {}): Spec => ({ body, c, d, l, ...x });
const antlers = <path key="a" d="M27 14Q18 4 20-6M22 2l-8-4M40 13q8-10 6-20M45 2l8-5" transform="translate(0 6)" fill="none" stroke="#f1e2b6" strokeWidth="2.8" strokeLinecap="round" />;
const mane = [flame([44, 22], 0.9), flame([52, 28], 0.9), flame([88, 32], 1.1)];

const CREATURES: Record<string, Spec> = {
  pebble: spec("blob", "#a8b0ba", "#6d7682", "#d5dbe2", { o: { ears: 0 } }),
  dartmouse: spec("quad", "#c9a27c", "#8d6748", "#f2dcc4", { o: { ears: 2 }, back: [<path key="v" d="M92 50h-8M96 58H80M92 66h-6" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.8" />] }),
  hedgehog: spec("quad", "#b98a5e", "#6b4a30", "#f0d5b3", { o: { tail: 0 }, back: spikes([[44, 36], [52, 32], [60, 31], [68, 34], [75, 40]], "#5a3b26") }),
  woodlouse: spec("bug", "#7d8896", "#4b5461", "#c9d2dc", { o: { dots: 0 }, front: [<path key="p" d="M44 29q-3 14 0 31M71 29q5 14 3 31" fill="none" stroke="#4b5461" strokeWidth="2.4" />, plate([60, 44], 0.8)] }),
  lantern: spec("bug", "#574b90", "#362d63", "#ffe98a", { o: { dots: 0 }, sky: ["#27214d", "#6b5aa8"], front: [<circle key="g" cx="76" cy="48" r="11" fill="#ffe14d" opacity="0.5" />, <circle key="h" cx="76" cy="48" r="6.5" fill="#fff7c2" />] }),
  mushling: spec("mush", "#d9534f", "#fff1e6", "#f3dfc6"),
  snail: spec("snail", "#5b9bd5", "#2d5f91", "#f2d7b0"),
  prowler: spec("quad", "#3d3a56", "#23213a", "#8c86b5", { sky: ["#14132a", "#3b3966"], back: [moon([82, 14], 0.8), star([14, 14]), star([58, 10], 0.7)] }),
  newt: spec("snake", "#5dc9a5", "#2b8a6c", "#d6fbe9", { front: [<path key="k" d="M78 14h6v6h6v6h-6v6h-6v-6h-6v-6h6z" fill="#fff" stroke="#d64a5a" strokeWidth="1.6" />] }),
  toad: spec("toad", "#8bbf3f", "#527a1c", "#e3f0b5", { front: [<circle key="x" cx="14" cy="20" r="4" fill="#b45be0" opacity="0.8" />, <circle key="y" cx="88" cy="16" r="5.5" fill="#b45be0" opacity="0.8" />, <circle key="z" cx="50" cy="12" r="3" fill="#b45be0" opacity="0.8" />] }),
  leech: spec("worm", "#7a3550", "#4f1d32", "#4d3b57", { sky: ["#1d1530", "#6b4668"], back: [moon([84, 16], 0.9)] }),
  packfox: spec("quad", "#e8873a", "#a8521a", "#fff0dc", { o: { tail: 2 } }),
  owl: spec("bird", "#8a6fc4", "#5a4192", "#efe5ff", { o: { owl: 1 }, back: [star([14, 20], 1.3, "#c9f"), star([86, 26], 1.3, "#c9f")] }),
  grumbler: spec("golem", "#9b8f7d", "#6a5f50", "#cfc4b0", { front: [plate([50, 48], 1)] }),
  thrower: spec("golem", "#b5835a", "#7a5232", "#e5c29e", { front: [<path key="r" d="M4 22l6-12 12 0 6 9-5 10H9z" fill="#8f98a3" {...LINE} />] }),
  twintail: spec("quad", "#e0b64a", "#9c7415", "#fff3cd", { o: { tail: 2, ears: 2 } }),
  sandworm: spec("worm", "#d8a35c", "#a06d2c", "#f0d9a4", { sky: ["#f2b35e", "#fbe2ae"] }),
  mirrorcat: spec("quad", "#cfd8ea", "#8a99b8", "#ffffff", { back: [<path key="m" d="M64 8h26v44H64z" fill="#dff3ff" stroke="#c9a23a" strokeWidth="3" />, <path key="n" d="M70 40 84 16" stroke="#fff" strokeWidth="3" />] }),
  cloudwhale: spec("fish", "#9ec9ee", "#5f93c4", "#eef8ff", { o: { whale: 1 }, back: [<path key="w" d="M8 74q0-9 10-9 4-7 13-4 10-6 17 3 14-4 16 10z" fill="#fff" opacity="0.9" />, <path key="u" d="M62 16q2-9 12-7 8-6 14 2 9 0 8 7H62z" fill="#fff" opacity="0.8" />] }),
  moondeer: spec("quad", "#8fa7e0", "#5468a8", "#eef2ff", { o: { neck: 4 }, sky: ["#141a3c", "#5262a8"], back: [moon([80, 14], 1.1), star([60, 10]), star([10, 60], 0.8)], front: [antlers] }),
  summit: spec("golem", "#8793a3", "#566172", "#e9f1fa", { back: [<path key="g" d="M-4 74 20 26l14 20L58 6l26 44 8-10 16 34z" fill="#c6d2e0" opacity="0.6" />], front: [<path key="s" d="M34 9 50 3l16 6-5 5-6-3-5 4-6-4-5 4z" fill="#fff" />] }),
  timeeater: spec("octo", "#6f5bb5", "#43357c", "#d8ccff", { sky: ["#0f0d24", "#4b3f8c"], front: [<g key="c" transform="translate(50 20)"><circle r="9" fill="#fff6d8" stroke="#c9a23a" strokeWidth="2.2" /><path d="M0-6V0l4 3" stroke="#1b1b22" strokeWidth="1.6" fill="none" strokeLinecap="round" /></g>] }),
  sparkimp: spec("ghost", "#ff9a3c", "#e2591a", "#ffe28a", { back: [flame([50, 10], 1.3)] }),
  ashpup: spec("quad", "#7b7078", "#4a4047", "#d9cdd2", { front: [flame([84, 26], 1), flame([28, 18], 0.6)] }),
  coalhound: spec("quad", "#46404a", "#26222a", "#ff9a3c", { back: [flame([50, 32]), flame([60, 30], 1.1), flame([70, 34])] }),
  smith: spec("ghost", "#8fa3b8", "#5b6d82", "#e3edf7", { front: [<path key="h" d="M80 30h16v10H80zM86 40h4v24h-4z" fill="#5a4a3c" {...LINE} />, flame([16, 66], 1.2)] }),
  lavatoad: spec("toad", "#c8452c", "#7c1f12", "#ffb347", { front: [flame([20, 28], 0.9), flame([50, 26], 1.1), flame([80, 28], 0.9)] }),
  steed: spec("quad", "#d9602b", "#8f3210", "#ffd9a0", { o: { neck: 8, paws: 1 }, back: mane }),
  vulkan: spec("golem", "#5a4148", "#33242a", "#ff7b1c", { back: [flame([28, 20], 1.5), flame([72, 20], 1.5), flame([50, 6], 1.2)], front: [<path key="h" d="M50 58C38 49 40 40 46 41c3 0 4 3 4 3s1-3 4-3c6-1 8 8-4 17Z" fill="#ffd84a" />] }),
  seedling: spec("blob", "#c79a5b", "#8a6330", "#f3dfb5", { o: { ears: 0 }, front: [leaf([50, 28], 1.2, -25), leaf([50, 28], 1.2, 25)] }),
  shepherd: spec("mush", "#79a83f", "#cfe58a", "#e9d9b0", { front: [<path key="s" d="M84 76V28q0-10 8-9" fill="none" stroke="#7a5232" strokeWidth="3.5" strokeLinecap="round" />, leaf([16, 74], 0.9)] }),
  barkguard: spec("tree", "#8a6239", "#5a3c1e", "#5f9e3c", { front: [plate([50, 64], 0.7)] }),
  fungusqueen: spec("mush", "#9b4fa8", "#f7d9ff", "#f0e0f3", { o: { crown: 1 } }),
  mosscolossus: spec("golem", "#6d8f4a", "#46632a", "#a9cf6b", { front: [leaf([30, 28], 0.9, -30), leaf([70, 28], 0.9, 30), leaf([50, 8], 0.8)] }),
  worldtree: spec("tree", "#8d6a43", "#5c4122", "#7cc552", { sky: ["#78c7f0", "#fdf3c4"], front: [[24, 24], [44, 12], [62, 20], [76, 28]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.4" fill="#ffcf40" stroke="#a87a00" strokeWidth="0.8" />) }),
  dripling: spec("blob", "#6cc7f2", "#2f8fc4", "#d8f3ff", { o: { ears: 0 }, back: [<path key="t" d="M36 32Q48 24 50 8q2 16 14 24z" fill="#6cc7f2" {...LINE} />] }),
  pearl: spec("toad", "#4f9fae", "#2a6673", "#cdeef2", { front: [<circle key="p" cx="50" cy="61" r="7" fill="#fff" stroke="#c4b6d8" strokeWidth="1.5" />, <circle key="q" cx="47.5" cy="58.5" r="2" fill="#fff0fa" />] }),
  icejelly: spec("jelly", "#a9e4fa", "#66b4dd", "#ffffff", { front: [flake([14, 22], 0.8), flake([88, 30], 0.7)] }),
  coralguard: spec("golem", "#f08a8a", "#b94f5e", "#ffd6cf", { back: [<path key="k" d="M14 30V8M14 20 6 12M14 22l8-9M86 30V8M86 20l8-8M86 22l-8-9" stroke="#ff9f8f" strokeWidth="4.5" strokeLinecap="round" />], front: [plate([50, 48], 0.9)] }),
  ray: spec("moth", "#4d7fd1", "#2b539a", "#cfe0ff", { sky: ["#0d3556", "#3f97b8"], front: [bolt([18, 60], 0.7, "#9ff")] }),
  kraken: spec("octo", "#c85a7c", "#8f3353", "#ffd0de", { sky: ["#0a2740", "#2f7f9f"] }),
  leviathan: spec("snake", "#3f8fb5", "#1d5877", "#d1f4ff", { o: { crest: 1 }, sky: ["#0b1c3a", "#3f6fa5"], back: [moon([88, 14], 0.8)] }),
  jitterbug: spec("bug", "#f0c93a", "#8a6a00", "#fff7cc", { back: [bolt([92, 24], 0.8), bolt([8, 40], 0.7)] }),
  wireling: spec("ghost", "#7fd0c0", "#3d8a7b", "#e4fff9", { front: [<path key="w" d="M28 74q10-12 22 0t24-2" fill="none" stroke="#c2703a" strokeWidth="3" />, bolt([88, 24], 0.9)] }),
  rod: spec("golem", "#a5b1c2", "#6c7889", "#ffe98a", { o: { arms: 0 }, front: [<path key="r" d="M50 6V-6" stroke="#c9a23a" strokeWidth="3" />, bolt([22, 34], 1.4), bolt([80, 34], 1.4)] }),
  coil: spec("quad", "#5d86c9", "#34548d", "#dbe7ff", { o: { tail: 0 }, back: [44, 52, 60, 68, 76].map((x) => <circle key={x} cx={x} cy={35 + Math.abs(x - 60) * 0.25} r="6" fill="none" stroke="#d68a3a" strokeWidth="3" />) }),
  magnet: spec("golem", "#cf4b4b", "#8d2a2a", "#f0f3f7", { front: [<path key="m" d="M40 44v8a10 10 0 0 0 20 0v-8h-6v8a4 4 0 0 1-8 0v-8z" fill="#f0f3f7" stroke="#1b1b22" strokeWidth="1.2" />] }),
  falcon: spec("bird", "#4b5f8f", "#2b3a63", "#ffe98a", { sky: ["#2c2f4f", "#8791b5"], back: [bolt([80, 62], 1.1), bolt([14, 62], 0.9)] }),
  titan: spec("golem", "#5b5fa8", "#363978", "#ffe14d", { sky: ["#191a36", "#5e5f9b"], back: [bolt([10, 22], 1.7), bolt([90, 22], 1.7)], front: [bolt([50, 46], 1.2)] }),
  sprout: spec("blob", "#a4d65e", "#5f8f28", "#e6f7c0", { o: { ears: 0 }, front: [leaf([50, 28], 1.1, -40), leaf([50, 28], 1.1, 40)] }),
  spore: spec("mush", "#d3a6e8", "#8b5aa6", "#f6eafc"),
  sparkling: spec("moth", "#ffe98a", "#e0b22e", "#fffbe6", { sky: ["#3b3560", "#8a7fc0"] }),
  // Leitwesen
  ember: spec("snake", "#e4572e", "#8f2410", "#ffd08a", { o: { crest: 1 }, sky: ["#3a0f0a", "#d6602a"], back: [flame([86, 34], 1.6), flame([14, 66], 1.5)] }),
  root: spec("quad", "#8a6239", "#573a1c", "#d9b98c", { o: { tail: 0 }, sky: ["#1f3d1c", "#8fbf5e"], front: [leaf([46, 34], 1, -20), leaf([58, 34], 1.2), leaf([70, 36], 1, 20)] }),
  tide: spec("snake", "#2f7fae", "#154a6b", "#a9e8ff", { o: { crest: 1 }, sky: ["#05213a", "#2b8bab"], back: [drop([86, 26], 1.2), drop([12, 62], 1.3)] }),
  volt: spec("moth", "#8d6be0", "#5a3da8", "#ffe14d", { sky: ["#1d1640", "#6a5bb0"], back: [bolt([8, 60], 1.3), bolt([92, 60], 1.3)] }),
};

const orb = (fill: string, ring: string) => <circle key="o" cx="50" cy="40" r="25" fill={fill} stroke={ring} strokeWidth="3" />;
const SPELLS: Record<string, { sky: [string, string]; art: ReactNode }> = {
  trade: { sky: ["#3c4a63", "#9fb2cf"], art: <>{[[-14, 32], [12, 58]].map(([a, x]) => <g key={x} transform={`rotate(${a} ${x} 40)`}><rect x={x - 13} y="18" width="28" height="42" rx="4" fill="#fffaf0" {...LINE} />{star([x + 1, 39], 2, "#e0a22e")}</g>)}</> },
  net: { sky: ["#35506b", "#8fb7d3"], art: <><path d="M50 10Q86 24 84 66 50 78 16 66 14 24 50 10Z" fill="#fff" fillOpacity="0.15" stroke="#f1e2b6" strokeWidth="3" /><path d="M50 10v62M33 18q-4 26 4 53M67 18q4 26-4 53M22 32q28 12 56 0M17 48q33 14 66 0" fill="none" stroke="#f1e2b6" strokeWidth="2" /></> },
  cheer: { sky: ["#7a4f12", "#f2c14e"], art: <><path d="M20 34v14l12 1 30 16V17L32 33z" fill="#e8534f" {...LINE} /><path d="M34 49l4 18h8l-4-15z" fill="#a8322e" {...LINE} /><path d="M70 28l12-8M73 41h15M70 54l12 8" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" /></> },
  glimmer: { sky: ["#3b2f63", "#a48be0"], art: <>{orb("#ffe98a", "#fff")}{star([50, 40], 4, "#fff")}{star([18, 20], 1.5)}{star([82, 60], 1.5)}</> },
  dart: { sky: ["#4a140c", "#e2702e"], art: <g transform="rotate(-35 50 40)"><path d="M10 40h54" stroke="#ffd84a" strokeWidth="6" strokeLinecap="round" /><path d="M58 24 90 40 58 56l8-16z" fill="#ff7b1c" {...LINE} />{flame([18, 40], 1.1)}</g> },
  fury: { sky: ["#5a1010", "#f08a3c"], art: <>{flame([50, 46], 3.2)}<path d="M36 40l10 5M64 40l-10 5" {...LINE} strokeWidth={3} /><path d="M42 58q8-6 16 0" fill="none" {...LINE} strokeWidth={3} /></> },
  fireball: { sky: ["#2c0b10", "#b8391e"], art: <>{orb("#ff7b1c", "#ffd84a")}<circle cx="46" cy="36" r="13" fill="#ffd84a" /><circle cx="43" cy="33" r="6" fill="#fff6c9" />{flame([76, 18], 1.4)}{flame([22, 18], 1.2)}{flame([80, 62], 1.1)}</> },
  firerain: { sky: ["#2a1220", "#c4522c"], art: <>{([[18, 20], [38, 44], [56, 18], [74, 48], [90, 22], [20, 62], [54, 66]] as P[]).map((p, i) => flame(p, 1 + (i % 3) * 0.3))}</> },
  bloom: { sky: ["#1f4a2c", "#a8d86b"], art: <>{[0, 60, 120, 180, 240, 300].map((a) => <ellipse key={a} cx="50" cy="20" rx="9" ry="14" fill="#ff9ecb" {...LINE} transform={`rotate(${a} 50 40)`} />)}<circle cx="50" cy="40" r="10" fill="#ffe14d" {...LINE} />{bolt([50, 40], 0.9, "#fff")}</> },
  overgrow: { sky: ["#163a1d", "#6fae48"], art: <><path d="M14 78Q30 50 50 52T86 8" fill="none" stroke="#7a5232" strokeWidth="6" strokeLinecap="round" />{([[24, 60, -60], [40, 52, 0], [54, 50, 60], [66, 40, -40], [76, 28, 60], [84, 14, -20]] as number[][]).map(([x, y, a]) => leaf([x, y], 1.4, a))}</> },
  spring: { sky: ["#1b5148", "#9be3c2"], art: <>{drop([50, 40], 3.2, "#a8ecff")}<path d="M46 36h8v7h7v8h-7v7h-8v-7h-7v-8h7z" fill="#fff" />{leaf([22, 74], 1.3, -20)}{leaf([80, 74], 1.3, 20)}</> },
  thorns: { sky: ["#20351a", "#8a9a4a"], art: <><path d="M4 60Q30 10 50 42T96 20" fill="none" stroke="#5f9e3c" strokeWidth="8" strokeLinecap="round" />{([[18, 38, -30], [32, 24, 10], [46, 34, 150], [60, 52, 170], [74, 46, 20], [86, 28, -20]] as number[][]).map(([x, y, a]) => <path key={x} transform={`translate(${x} ${y}) rotate(${a})`} d="M-5 2 0-14 5 2Z" fill="#c9d977" {...LINE} />)}</> },
  blessing: { sky: ["#2a5a2a", "#f4f0a0"], art: <><circle cx="50" cy="40" r="17" fill="#fff6b0" />{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <g key={a} transform={`rotate(${a} 50 40)`}>{leaf([50, 21], 1.05)}</g>)}</> },
  frostbreath: { sky: ["#123a5c", "#a8dcf2"], art: <><path d="M6 30q26-12 44 2t42-6M6 46q30-8 46 4t40-4M14 62q24-8 38 2t32-2" fill="none" stroke="#eafaff" strokeWidth="4.5" strokeLinecap="round" opacity="0.7" />{flake([50, 40], 2.2)}</> },
  springtide: { sky: ["#0e3350", "#69b9d8"], art: <><path d="M0 80V46Q14 14 40 22q18 8 10 24-6-10-14-4-2 14 18 14 26-2 46-22v46z" fill="#3fa0d0" {...LINE} /><path d="M12 48q8-18 24-18" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />{flake([78, 22], 1.2)}</> },
  bottle: { sky: ["#1b4f6e", "#f4dfae"], art: <g transform="rotate(28 50 40)"><path d="M43 2h14v14q12 6 12 18v36q0 6-6 6H37q-6 0-6-6V34q0-12 12-18z" fill="#a8e0c8" fillOpacity="0.75" {...LINE} /><path d="M42-3h16v8H42z" fill="#a0713f" {...LINE} /><rect x="38" y="34" width="24" height="32" rx="3" fill="#fff6dc" {...LINE} /><path d="M42 42h16M42 49h16M42 56h10" stroke="#9c7b4a" strokeWidth="2" /></g> },
  maelstrom: { sky: ["#041a30", "#1f6d92"], art: <path d="M50 40q4-6 9 0 3 12-10 13-18-2-17-17 5-18 24-15 21 6 18 28-7 24-32 21Q12 64 14 36 22 8 50 8" fill="none" stroke="#9fe4ff" strokeWidth="5" strokeLinecap="round" /> },
  short: { sky: ["#241d47", "#8f7fd6"], art: <><path d="M0 40h30M70 40h30" stroke="#c2703a" strokeWidth="7" /><path d="M50 10l6 18 18-8-10 16 20 6-20 6 8 18-18-10-6 18-6-18-16 8 8-18-18-6 18-6-8-16 16 8z" fill="#ffe14d" {...LINE} /></> },
  swarm: { sky: ["#2a2350", "#8f7fd6"], art: <>{([[26, 26, 0.45], [72, 24, 0.5], [50, 56, 0.6]] as number[][]).map(([x, y, s]) => <g key={x} transform={`translate(${x - 50 * s} ${y - 40 * s}) scale(${s})`}>{BODIES.moth({ c: "#ffe98a", d: "#e0b22e", l: "#fffbe6" }, {})}</g>)}</> },
  surge: { sky: ["#1f1a44", "#6f8fe0"], art: <>{orb("#4a6fd0", "#ffe14d")}{bolt([50, 40], 2.2)}{bolt([14, 24], 1)}{bolt([88, 58], 1)}</> },
  chain: { sky: ["#141030", "#5a4fb0"], art: <><path d="M4 14 30 30 22 40 52 46 44 56 96 70" fill="none" stroke="#ffe14d" strokeWidth="6" strokeLinejoin="round" /><path d="M4 14 30 30 22 40 52 46 44 56 96 70" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />{bolt([76, 22], 1.5)}</> },
};

export const SCHOOL_COLOR: Record<DuelSchool | "all", string> = { ember: "#d9480f", root: "#2f8f3a", tide: "#1c7ab0", volt: "#7048c8", all: "#6b7280" };
const SKY: Record<DuelSchool | "all", [string, string]> = {
  ember: ["#7a2b1a", "#f4b06a"], root: ["#3f7a3a", "#d3eba0"], tide: ["#1f5f86", "#a9dff0"], volt: ["#443a86", "#bdb2f0"], all: ["#7fa3b8", "#e6eedd"],
};

/** Bild einer Karte oder (mit der Kennung der Schule) eines Leitwesens */
export const DuelArt = memo(function DuelArt({ id, className }: { id: string; className?: string }) {
  const card = duelCard(id);
  const creature = CREATURES[id];
  const spell = SPELLS[id];
  const [top, bottom] = creature?.sky ?? spell?.sky ?? SKY[card?.school ?? "all"];
  return (
    <svg viewBox="0 0 100 80" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <defs>
        <linearGradient id={`duel-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect x="-20" y="-20" width="140" height="120" fill={`url(#duel-${id})`} />
      {creature && (
        <>
          <ellipse cx="50" cy="75" rx="40" ry="6" fill="#000" opacity="0.18" />
          <g transform="translate(8 9) scale(0.84)">
            {creature.back}
            {BODIES[creature.body](creature, creature.o ?? {})}
            {creature.front}
          </g>
        </>
      )}
      {spell?.art}
    </svg>
  );
});
export const DUEL_ART_IDS = [...Object.keys(CREATURES), ...Object.keys(SPELLS)];
