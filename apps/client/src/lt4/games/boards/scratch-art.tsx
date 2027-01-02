// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bilder für den Rubbelkiosk, alle selbst gezeichnet (Feld 48 × 48).
import { ReactNode } from "react";
import { SCRATCH_TICKETS } from "@docmost/editor-ext";

const STEEL = "#adb5bd";
const star = (cx: number, cy: number, r: number, points = 5, inner = 0.45) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const a = (Math.PI * i) / points - Math.PI / 2;
    const q = i % 2 ? r * inner : r;
    return `${(cx + q * Math.cos(a)).toFixed(1)},${(cy + q * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
const cap = (rim: string, face: string) => (
  <><polygon points={star(24, 24, 21, 21, 0.9)} fill={rim} /><circle cx="24" cy="24" r="15" fill={face} /><path d="M15 21a10 10 0 0 1 9-7" fill="none" stroke="#fff9" strokeWidth="2.6" strokeLinecap="round" /></>
);
/** Zackiger Kronkorken, die Währung im Spiel */
export function CapPicture({ size = 22 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden style={{ flexShrink: 0 }}>{cap("#c92a2a", "#fa5252")}<polygon points={star(24, 24.5, 8)} fill="#ffe066" /></svg>;
}
const leaf = (angle: number) => <path key={angle} d="M24 24c-9-3-10-15-3.5-15 2.4 0 3.5 2.4 3.5 2.4S25.1 9 27.5 9C34 9 33 21 24 24" transform={`rotate(${angle} 24 24)`} />;
const clover = (n: number, fill: string) => <><path d="M24 24q1 11 7 18" fill="none" stroke={fill} strokeWidth="2.8" strokeLinecap="round" /><g fill={fill}>{Array.from({ length: n }, (_, i) => leaf((i * 360) / n))}</g></>;
const fish = (body: string, fin: string) => (
  <><path d="M35 24 45 14v20z" fill={fin} /><ellipse cx="22" cy="24" rx="17" ry="11" fill={body} /><path d="M20 13q8-7 11 2zM19 35q7 6 10-1z" fill={fin} /><path d="M24 15q6 9 0 18" fill="none" stroke="#fff8" strokeWidth="3" /><circle cx="13" cy="21.5" r="2.8" fill="#fff" /><circle cx="12.5" cy="21.5" r="1.4" fill="#212529" /></>
);
const cloud = (fill: string) => <path d="M13 34a8 8 0 0 1 0-16 11 11 0 0 1 21-2 9 9 0 0 1 2 18z" fill={fill} />;
const dots = (list: number[][], fill: string) => list.map(([x, y, q]) => <circle key={`${x}${y}`} cx={x} cy={y} r={q} fill={fill} />);

/** Je Los: Bild der Niete und der Symbole ab 1 */
const SYMBOLS: Record<string, ReactNode[]> = {
  trial: [<circle key="0" cx="24" cy="24" r="13" fill="none" stroke="#dee2e6" strokeWidth="3" strokeDasharray="5 5" />, cap("#868e96", "#adb5bd"), cap("#e67700", "#ffd43b")],
  clover: [<path key="0" d="M14 38q2-14-3-20M22 38q1-17 1-24M30 38q-1-14 5-21" fill="none" stroke="#b2dfb8" strokeWidth="3.2" strokeLinecap="round" />, clover(3, "#51a351"), clover(4, "#1f8a3b")],
  fruit: [
    null,
    <><path d="M17 31q2-16 14-23M33 32q0-15-2-24" fill="none" stroke="#5c940d" strokeWidth="2.4" /><circle cx="16" cy="34" r="8.5" fill="#e03131" /><circle cx="33" cy="35" r="8.5" fill="#c92a2a" /><path d="M31 8q9-4 12 3-8 4-12-3" fill="#74b816" /></>,
    <><path d="M24 14V6" stroke="#7f5539" strokeWidth="3" /><ellipse cx="24" cy="27" rx="14" ry="15" fill="#7048e8" /><path d="M24 13q-6 13 0 28" fill="none" stroke="#5f3dc4" strokeWidth="2.4" /></>,
    <><path d="M24 12q0-5 4-7" fill="none" stroke="#7f5539" strokeWidth="3" /><path d="M24 10c6 0 6 8 8 13 7 16-3 20-8 20s-15-4-8-20c2-5 2-13 8-13" fill="#a9c934" /><path d="M18 28q-3 5 0 9" fill="none" stroke="#fff9" strokeWidth="2.6" strokeLinecap="round" /></>,
    <><circle cx="24" cy="26" r="16" fill="#fd7e14" /><circle cx="24" cy="26" r="12" fill="#ffc078" />{[0, 60, 120].map((a) => <path key={a} d="M12 26h24" stroke="#fd7e14" strokeWidth="2.4" transform={`rotate(${a} 24 26)`} />)}<path d="M24 10q7-7 12-2-6 6-12 2" fill="#5c940d" /></>,
    <><path d="M24 12V5" stroke="#7f5539" strokeWidth="3" />{dots([[16, 18, 6], [27, 17, 6], [35, 21, 5.5], [21, 27, 6], [31, 29, 6], [25, 37, 6]], "#ae3ec9")}<path d="M24 11q9-7 14 0-7 5-14 0" fill="#5c940d" /></>,
    <><path d="m24 17-9-11 7 3 2-7 2 7 7-3z" fill="#2b8a3e" /><ellipse cx="24" cy="31" rx="12" ry="15" fill="#fab005" /><path d="m14 24 17 18M13 33l11 12M17 19l18 18M34 24 17 42M35 33 24 45M31 19 13 37" stroke="#e67700" strokeWidth="1.7" /></>,
  ],
  weather: [
    cloud("#ced4da"),
    <><g stroke="#f59f00" strokeWidth="4" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M24 4v5" transform={`rotate(${a} 24 24)`} />)}</g><circle cx="24" cy="24" r="11" fill="#ffd43b" /></>,
    <>{cloud("#495057")}<path d="m26 24-9 12h6l-3 10 11-14h-6l4-8z" fill="#ffe066" stroke="#f08c00" strokeWidth="1.2" /></>,
  ],
  cave: [null, <><path d="M24 4 36 17 24 44 12 17z" fill="#22b8cf" /><path d="M24 4 12 17h24zM24 17v27" fill="#99e9f2" stroke="#0b7285" strokeWidth="1" /><path d="m18 17 6-13 6 13-6 27z" fill="#66d9e8" /></>,
    <><path d="M8 33 13 17l12-7 13 7 4 15-9 9H15z" fill="#868e96" /><path d="m13 17 9 6 3-13M22 23l-6 18M22 23l16-6" stroke="#495057" strokeWidth="2" fill="none" /><path d="M5 9v7M43 6v7" stroke="#e03131" strokeWidth="3" strokeLinecap="round" /></>],
  wishes: [
    <path key="0" d="M22 42q-12-7-2-15t2-19M31 40q-8-7 0-13t1-15" fill="none" stroke="#d0bfff" strokeWidth="3.6" strokeLinecap="round" />,
    <><path d="M9 20h26v8a13 12 0 0 1-26 0z" fill="#4dabf7" /><path d="M35 22q9-1 7 6t-9 5" fill="none" stroke="#4dabf7" strokeWidth="3" /><path d="M7 41h30" stroke="#1971c2" strokeWidth="3" strokeLinecap="round" /><path d="M16 15q-3-4 0-8M25 15q-3-4 0-8" fill="none" stroke={STEEL} strokeWidth="2.4" strokeLinecap="round" /></>,
    <><path d="M3 21q11 0 13 5h17q8-1 10-7 4 15-15 17H19Q8 35 3 21" fill="#fab005" /><path d="M16 36h16l3 6H13z" fill="#e67700" /><path d="M17 25q7-10 14 0z" fill="#ffd43b" /><circle cx="24" cy="17" r="3" fill="#e67700" /></>,
    <><path d="m6 15 9 9 9-15 9 15 9-9-4 24H10z" fill="#ffd43b" stroke="#e67700" strokeWidth="1.8" strokeLinejoin="round" /><path d="M10 35h28v5H10z" fill="#e67700" />{dots([[17, 30, 2.6], [31, 30, 2.6]], "#e03131")}<circle cx="24" cy="29" r="3.4" fill="#1c7ed6" /></>,
  ],
  bakery: [
    dots([[14, 28, 2], [22, 33, 2.4], [31, 27, 1.8], [26, 21, 1.6], [35, 35, 2], [17, 19, 1.6]], "#e6c9a8"),
    <path key="1" d="M24 27C14 8 4 18 11 28t26 0c7-10-3-20-13-1L13 40M24 27l11 13" fill="none" stroke="#a0522d" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />,
    <><path d="M5 33q3-20 19-20t19 20q-7 3-10-3-9-7-18 0-3 6-10 3" fill="#e8a04c" /><path d="m16 15 3 13M32 15l-3 13M9 22l7 7M39 22l-7 7" stroke="#b86b1d" strokeWidth="2.2" /></>,
    <><path d="M12 26h24l-4 17H16z" fill="#4dabf7" /><path d="m19 26 2 17M29 26l-2 17" stroke="#1971c2" strokeWidth="2" /><path d="M9 26q-2-7 6-8 1-9 9-9t9 9q8 1 6 8z" fill="#8a4b2a" />{dots([[18, 21, 1.6], [25, 15, 1.6], [31, 21, 1.6]], "#ffe8cc")}</>,
    <><rect x="5" y="6" width="38" height="37" rx="4" fill="#495057" /><rect x="10" y="17" width="28" height="21" rx="2" fill="#e8590c" />{dots([[13, 11.5, 2], [20, 11.5, 2], [35, 11.5, 2]], "#dee2e6")}</>,
  ],
  aquarium: [<g key="0" fill="none" stroke="#74c0fc" strokeWidth="2.2">{[[17, 30, 6], [30, 21, 4.5], [28, 36, 3]].map(([x, y, q]) => <circle key={x} cx={x} cy={y} r={q} />)}</g>, fish("#fd7e14", "#e8590c"), fish("#7950f2", "#5f3dc4"), fish("#ffd43b", "#f08c00")],
  stars: [
    dots([[13, 15, 1.6], [34, 12, 1.2], [26, 28, 1.6], [14, 36, 1.2], [37, 36, 1.8]], "#748ffc"),
    <><path d="M6 8q14 4 20 14M4 19q10 1 16 9M17 4q9 6 13 13" fill="none" stroke="#91a7ff" strokeWidth="2.4" strokeLinecap="round" /><polygon points={star(31, 31, 13)} fill="#ffe066" /></>,
    <><path d="M44 4Q26 6 15 23l11 10Q42 22 44 4" fill="#ff8787" /><path d="M36 9Q26 14 20 26l5 4Q34 21 36 9" fill="#ffc9c9" /><circle cx="17" cy="32" r="11" fill="#7f5539" />{dots([[13, 30, 2.4], [20, 36, 2], [20, 28, 1.6]], "#5c3d28")}</>,
    <><polygon points={star(24, 24, 22, 8, 0.5)} fill="#ff922b" /><circle cx="24" cy="24" r="12" fill="#fff3bf" /></>,
  ],
  vault: [<><circle key="0" cx="24" cy="24" r="16" fill="#495057" /><circle cx="24" cy="20" r="4.5" fill="#212529" /><path d="m21 34 2-13h2l2 13z" fill="#212529" /></>,
    <><circle cx="16" cy="16" r="10" fill="none" stroke="#fab005" strokeWidth="6" /><path d="m23 23 18 18M33 33l5-5M38 38l4-4" stroke="#fab005" strokeWidth="6" strokeLinecap="round" /></>],
};
/** Bild auf einem Feld; Zahlen und Würfel zeichnet das Los selbst */
export function ScratchSymbol({ i, k }: { i: number; k: number }) {
  return <svg viewBox="0 0 48 48" aria-hidden>{SYMBOLS[SCRATCH_TICKETS[i].id]?.[k]}</svg>;
}

export interface TicketTheme {
  /** Hintergrund oben und unten, Schrift, Rubbelschicht hell und dunkel, Feld */
  from: string;
  to: string;
  ink: string;
  foil: [string, string];
  cell: string;
  /** Symbol auf dem Knopf in der Liste */
  icon: number;
}
export const TICKET_THEMES: TicketTheme[] = [
  { from: "#f1f3f5", to: "#ced4da", ink: "#343a40", foil: ["#ced4da", "#868e96"], cell: "#fff", icon: 1 },
  { from: "#d3f9d8", to: "#69db7c", ink: "#134e23", foil: ["#c3e6b8", "#5c9e62"], cell: "#f4fcf5", icon: 2 },
  { from: "#ffe3e3", to: "#ff8787", ink: "#7a1420", foil: ["#ffd8a8", "#e08e4f"], cell: "#fff9f5", icon: 1 },
  { from: "#d0ebff", to: "#4dabf7", ink: "#0b3d6b", foil: ["#d9e4ee", "#7d9bb5"], cell: "#f5fbff", icon: 0 },
  { from: "#e3f2ff", to: "#91a7ff", ink: "#24336e", foil: ["#dee2e6", "#8d98b5"], cell: "#f8faff", icon: 1 },
  { from: "#fff3bf", to: "#ffa94d", ink: "#6b2f04", foil: ["#ffe8cc", "#c98544"], cell: "#fffaf0", icon: 0 },
  { from: "#5b4a42", to: "#2b2320", ink: "#ffe8cc", foil: ["#a89488", "#5e4d43"], cell: "#fdf6f0", icon: 1 },
  { from: "#e5dbff", to: "#9775fa", ink: "#3b1f7a", foil: ["#e2d3ff", "#8566c9"], cell: "#fbf9ff", icon: 2 },
  { from: "#ffe8cc", to: "#e8a04c", ink: "#5c2f0a", foil: ["#f3d9b8", "#b98348"], cell: "#fffaf3", icon: 3 },
  { from: "#99e9f2", to: "#1098ad", ink: "#04333c", foil: ["#c5f6fa", "#4c9aa6"], cell: "#f0fcfe", icon: 1 },
  { from: "#364fc7", to: "#141a45", ink: "#e5ebff", foil: ["#a5b4f5", "#4a5aa8"], cell: "#1f2a66", icon: 1 },
  { from: "#868e96", to: "#343a40", ink: "#fff9db", foil: ["#ffe066", "#c99a16"], cell: "#f8f9fa", icon: 1 },
];
/** Kleines Los für Listen und Roboter */
export function TicketPicture({ i, size = 40 }: { i: number; size?: number }) {
  const th = TICKET_THEMES[i];
  const { id } = SCRATCH_TICKETS[i];
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden style={{ flexShrink: 0 }}>
      <rect x="5" y="2" width="38" height="44" rx="5" fill={th.to} /><rect x="8" y="5" width="32" height="30" rx="3" fill={th.cell} />
      <g transform="translate(12 8) scale(.5)">
        {id === "numbers" ? <text x="24" y="38" textAnchor="middle" fontSize="40" fontWeight="800" fill={th.ink}>7</text> : id === "dice" ? (
          <><rect x="4" y="4" width="40" height="40" rx="9" fill="#e8590c" />{dots([[14, 14, 4.5], [34, 14, 4.5], [24, 24, 4.5], [14, 34, 4.5], [34, 34, 4.5]], "#fff")}</>
        ) : SYMBOLS[id][th.icon]}
      </g>
      <rect x="10" y="38" width="28" height="4" rx="2" fill={th.foil[0]} />
    </svg>
  );
}

const TOOL_ART: ReactNode[] = [
  // Fingernagel, Kronkorken, Spielchip, Karte, Eiskratzer, Spachtel, Kelle, Schneeschieber
  <><path d="M14 46V22q0-14 10-14t10 14v24z" fill="#ffc9a8" /><path d="M17 21q0-11 7-11t7 11q-7 4-14 0" fill="#ffe8dc" stroke="#e8a583" strokeWidth="1.5" /></>,
  cap("#c92a2a", "#fa5252"),
  <><circle cx="24" cy="24" r="19" fill="#1971c2" /><circle cx="24" cy="24" r="19" fill="none" stroke="#fff" strokeWidth="6" strokeDasharray="10 10" /><circle cx="24" cy="24" r="10" fill="#4dabf7" /></>,
  <g key="3" transform="rotate(-14 24 24)"><rect x="4" y="12" width="40" height="26" rx="4" fill="#12b886" /><path d="M4 18h40v5H4z" fill="#087f5b" /><path d="M9 31h13" stroke="#fff" strokeWidth="3" /></g>,
  <><path d="M7 5h34v12l-9 7H16l-9-7z" fill="#74c0fc" /><path d="M19 24h10v18a5 5 0 0 1-10 0z" fill="#1864ab" /></>,
  <><path d="M8 4h32v15L29 30H19L8 19z" fill={STEEL} /><path d="M8 4h32v4H8z" fill="#dee2e6" /><rect x="19" y="29" width="10" height="17" rx="4" fill="#c77d3f" /></>,
  <><path d="M24 2 40 27H8z" fill={STEEL} /><path d="M24 2v25H8z" fill="#dee2e6" /><path d="M24 26v7" stroke="#495057" strokeWidth="4" /><rect x="19" y="32" width="10" height="14" rx="4" fill="#e8590c" /></>,
  <><path d="M4 3h40v17q-20 9-40 0z" fill="#e03131" /><path d="M4 3h40v4H4z" fill={STEEL} /><path d="M24 22v23M17 45h14" stroke="#7f5539" strokeWidth="4.5" strokeLinecap="round" /></>,
];
export function ToolPicture({ n, size = 38 }: { n: number; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden style={{ flexShrink: 0 }}>{TOOL_ART[n]}</svg>;
}
const UPGRADES: Record<string, ReactNode> = {
  table: <><rect x="4" y="13" width="40" height="17" rx="3" fill="#a0602f" /><path d="M9 30v12M39 30v12" stroke="#7f4a22" strokeWidth="4" strokeLinecap="round" /><rect x="8" y="16" width="9" height="11" rx="1.5" fill="#ffd43b" /><rect x="19.5" y="16" width="9" height="11" rx="1.5" fill="#74c0fc" /><rect x="31" y="16" width="9" height="11" rx="1.5" fill="#8ce99a" /></>,
  luck: <><path d="M9 6v18a15 15 0 0 0 30 0V6h-9v18a6 6 0 0 1-12 0V6z" fill="#868e96" />{dots([[13.5, 12, 1.7], [34.5, 12, 1.7], [14, 24, 1.7], [34, 24, 1.7], [24, 34.5, 1.7]], "#343a40")}</>,
  plan: <><path d="M8 4h32v40H8z" fill="#fff3bf" stroke="#f08c00" strokeWidth="2.4" /><path d="M14 13h12M14 21h9M14 29h12" stroke="#e67700" strokeWidth="3" strokeLinecap="round" /><path d="m33 36V14m-5 6 5-6 5 6" fill="none" stroke="#2f9e44" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" /></>,
  motor: <><polygon points={star(24, 24, 21, 10, 0.78)} fill="#495057" /><circle cx="24" cy="24" r="8" fill="#ffd43b" /></>,
  blower: <><path d="M4 18q0-9 11-9h8q9 0 9 9l13-3v14l-13-3q-1 8-9 8h-8Q4 34 4 26z" fill="#f76707" /><circle cx="17" cy="22" r="7" fill="#343a40" /><path d="M12 34q-1 9 6 9h7" fill="none" stroke="#343a40" strokeWidth="4" strokeLinecap="round" /></>,
};
export function UpgradePicture({ id, size = 38 }: { id: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden style={{ flexShrink: 0 }}>{UPGRADES[id]}</svg>;
}

/** Rubbelroboter mit einem Los seiner Sorte; still = er steht, weil sein Los nichts abwirft */
export function RobotPicture({ i, size = 46, still }: { i: number; size?: number; still?: boolean }) {
  const th = TICKET_THEMES[i];
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden data-still={still || undefined} data-robot>
      <path d="M24 9V4" stroke="#868e96" strokeWidth="2" /><circle cx="24" cy="3.5" r="2.5" fill={still ? "#868e96" : "#ff6b6b"} />
      <rect x="11" y="8" width="26" height="17" rx="5" fill="#dee2e6" stroke="#868e96" strokeWidth="1.5" /><rect x="15" y="12" width="18" height="8" rx="4" fill="#343a40" />
      <circle cx="20" cy="16" r="2" fill={still ? "#868e96" : "#69db7c"} /><circle cx="28" cy="16" r="2" fill={still ? "#868e96" : "#69db7c"} />
      <rect x="14" y="26" width="20" height="9" rx="3" fill="#adb5bd" /><rect x="6" y="36" width="36" height="10" rx="2" fill={th.to} /><rect x="9" y="38" width="30" height="6" rx="1" fill={th.foil[0]} />
      <g data-arm><path d="M33 28q9 0 5 9" fill="none" stroke="#868e96" strokeWidth="3.5" strokeLinecap="round" /><circle cx="37.5" cy="38" r="2.5" fill="#495057" /></g>
    </svg>
  );
}

/** Sammelalbum: vier Serien zu je sechs Stickern */
const face = (fill: string, more: ReactNode) => <><circle cx="24" cy="25" r="16" fill={fill} />{more}{dots([[18, 23, 2.2], [30, 23, 2.2]], "#212529")}</>;
const smile = <path d="M18 31q6 5 12 0" fill="none" stroke="#212529" strokeWidth="2" strokeLinecap="round" />;
const box = (fill: string, inside: ReactNode) => <><rect x="7" y="9" width="34" height="30" rx="4" fill={fill} />{inside}</>;
const ball = (fill: string, inside?: ReactNode) => <><circle cx="24" cy="24" r="17" fill={fill} />{inside}</>;
const STICKER_ART: ReactNode[] = [
  // Tiere vom Hof
  face("#f59f00", <><path d="m10 17 1-12 9 5zM38 17 37 5l-9 5z" fill="#f59f00" /><path d="M22 28h4l-2 2.5z" fill="#e03131" /><path d="M6 27h8M34 27h8" stroke="#7f5539" strokeWidth="1.5" /></>),
  face("#c9a27a", <><ellipse cx="9" cy="24" rx="5" ry="10" fill="#8a5a36" /><ellipse cx="39" cy="24" rx="5" ry="10" fill="#8a5a36" /><ellipse cx="24" cy="30" rx="4" ry="3" fill="#343a40" /></>),
  face("#69db7c", <>{dots([[16, 11, 5], [32, 11, 5]], "#69db7c")}{smile}</>),
  face("#ffa8b8", <><path d="m11 15 0-9 8 5zM37 15V6l-8 5z" fill="#f783ac" /><ellipse cx="24" cy="30" rx="6" ry="4.5" fill="#f783ac" />{dots([[22, 30, 1.2], [26, 30, 1.2]], "#a61e4d")}</>),
  face("#ffe066", <><path d="m20 28 4 6 4-6z" fill="#fd7e14" /><path d="M21 10q3-7 6 0" fill="none" stroke="#f59f00" strokeWidth="3" /></>),
  face("#f1f3f5", <><ellipse cx="17" cy="9" rx="4" ry="9" fill="#f1f3f5" /><ellipse cx="31" cy="9" rx="4" ry="9" fill="#f1f3f5" /><path d="M22 28h4l-2 3z" fill="#f783ac" />{smile}</>),
  // Technik
  box("#343a40", <><path d="M11 13h26v18H11z" fill="#69db7c" /><path d="M15 18h9M15 23h14" stroke="#2b8a3e" strokeWidth="2.4" /><path d="M15 43h18" stroke="#868e96" strokeWidth="4" /></>),
  box("#1971c2", <><rect x="14" y="9" width="18" height="11" fill="#dee2e6" /><rect x="25" y="11" width="4" height="7" fill="#495057" /><rect x="13" y="25" width="22" height="14" fill="#fff" /></>),
  box("#2f9e44", <><rect x="16" y="16" width="16" height="16" rx="2" fill="#212529" /><path d="M20 9v6M28 9v6M20 33v6M28 33v6" stroke="#ffd43b" strokeWidth="2.4" /></>),
  <><path d="M5 21q0-9 9-9h20q9 0 9 9v9q0 8-7 6l-5-6H17l-5 6q-7 2-7-6z" fill="#7048e8" /><path d="M14 17v8M10 21h8" stroke="#fff" strokeWidth="3" />{dots([[31, 18, 2.4], [36, 23, 2.4]], "#ffd43b")}</>,
  <><path d="M9 28v-4a15 15 0 0 1 30 0v4" fill="none" stroke="#343a40" strokeWidth="4" /><rect x="5" y="26" width="10" height="15" rx="4" fill="#e03131" /><rect x="33" y="26" width="10" height="15" rx="4" fill="#e03131" /></>,
  <><rect x="14" y="3" width="20" height="42" rx="4" fill="#212529" /><rect x="16.5" y="8" width="15" height="30" fill="#4dabf7" /><circle cx="24" cy="41.5" r="1.5" fill="#fff" /></>,
  // Leckereien
  <><path d="M14 20h20l-9 26z" fill="#e8a04c" /><circle cx="24" cy="14" r="11" fill="#ffa8b8" /><circle cx="24" cy="4.5" r="2.5" fill="#e03131" /></>,
  ball("#f783ac", <><circle cx="24" cy="24" r="6" fill="#fff" />{dots([[14, 17, 1.6], [30, 12, 1.6], [35, 26, 1.6], [20, 36, 1.6], [12, 28, 1.6]], "#ffe066")}</>),
  <><path d="M24 45 5 13q19-10 38 0z" fill="#ffd43b" /><path d="M5 13q19-10 38 0l-2 4q-17-8-34 0z" fill="#c77d3f" />{dots([[18, 21, 3], [30, 21, 3], [24, 31, 3]], "#e03131")}</>,
  <><circle cx="24" cy="17" r="13" fill="#e03131" /><path d="M24 17a5 5 0 1 1 5 5 10 10 0 0 1-12-9" fill="none" stroke="#fff" strokeWidth="2.6" /><path d="M24 30v16" stroke="#ced4da" strokeWidth="3.5" strokeLinecap="round" /></>,
  <><path d="M8 24q0-15 16-15t16 15z" fill="#e8a04c" /><path d="M6 24h36v4q-9 6-18 1t-18 0z" fill="#51cf66" /><path d="M8 31h32v3q0 6-7 6H15q-7 0-7-6z" fill="#8a4b2a" /></>,
  <><path d="M12 11h24l-3 34H15z" fill="#ffd8a8" /><path d="M10 8h28v5H10z" fill="#fff" /><path d="M13 24h22l-1 9H14z" fill="#a0522d" /><path d="m27 8 4-7" stroke="#e03131" strokeWidth="2.6" /></>,
  // Weltraum
  <><path d="M24 2q11 12 7 31H17Q13 14 24 2" fill="#f1f3f5" /><circle cx="24" cy="18" r="4.5" fill="#4dabf7" /><path d="m17 24-8 12 9-3M31 24l8 12-9-3" fill="#e03131" /><path d="m19 35 5 11 5-11z" fill="#ffa94d" /></>,
  <><circle cx="24" cy="24" r="12" fill="#ffc078" /><ellipse cx="24" cy="25" rx="22" ry="6" fill="none" stroke="#e8590c" strokeWidth="3.2" transform="rotate(-18 24 25)" /></>,
  ball("#dee2e6", dots([[17, 18, 4], [30, 28, 5], [31, 14, 2.5], [17, 33, 2.5]], "#adb5bd")),
  ball("#1c7ed6", <path d="M13 13q9-4 10 4t-7 9-9-3 6-10M29 26q9-3 10 3-3 8-9 9-4-6-1-12" fill="#40c057" />),
  <><path d="M13 23q0-14 11-14t11 14z" fill="#99e9f2" /><ellipse cx="24" cy="26" rx="21" ry="8" fill="#7950f2" />{dots([[12, 26, 2], [24, 29, 2], [36, 26, 2]], "#ffe066")}<path d="m16 34-4 9M32 34l4 9" stroke="#69db7c" strokeWidth="2.6" /></>,
  face("#94d82d", <><path d="m15 13-5-9M33 13l5-9" stroke="#66a80f" strokeWidth="2.4" />{dots([[10, 4, 2.6], [38, 4, 2.6]], "#66a80f")}<ellipse cx="18" cy="23" rx="4.5" ry="6" fill="#fff" /><ellipse cx="30" cy="23" rx="4.5" ry="6" fill="#fff" />{smile}</>),
];
export function StickerPicture({ n, size = 44, hidden }: { n: number; size?: number; hidden?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden style={hidden ? { filter: "grayscale(1) opacity(.2)" } : undefined}>{STICKER_ART[n]}</svg>;
}
