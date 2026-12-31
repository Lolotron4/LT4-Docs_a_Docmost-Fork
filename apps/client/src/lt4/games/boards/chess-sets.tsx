// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Figuren-Designs fürs Schach. Alle Figuren sind selbst gezeichnet, jede liegt in einem Feld von 50 × 50.
// Neues Design: hier zeichnen, in CHESS_SETS eintragen und die Kennung in engines/chess.ts (looks) ergänzen.
import { ReactNode } from "react";

export type PieceKind = "k" | "q" | "r" | "b" | "n" | "p";
export const PIECE_KINDS: PieceKind[] = ["k", "q", "r", "b", "n", "p"];
type Draw = (kind: PieceKind, white: boolean, german: boolean) => ReactNode;

const P = (d: string, fill: string, extra: object = {}) => <path d={d} fill={fill} {...extra} />;
const L = (d: string, stroke: string, strokeWidth = 1.4) => <path d={d} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" />;
const dot = (cx: number, cy: number, r: number, fill: string, stroke?: string) => <circle cx={cx} cy={cy} r={r} fill={fill} {...(stroke ? { stroke } : { strokeWidth: 0 })} />;

/** Klassisch: die Figuren, mit denen das Spiel angefangen hat (45 × 45) */
const CLASSIC: Record<PieceKind, string> = {
  p: "M22.5 9a6 6 0 0 0-3.8 10.6C15.5 21.5 14 25 14.5 29H12v0c-1 3-2 5-2 8h25c0-3-1-5-2-8h-2.5c.5-4-1-7.5-4.2-9.4A6 6 0 0 0 22.5 9z",
  r: "M10 8h6v4h4V8h5v4h4V8h6v9l-4 3v11l4 3v4H10v-4l4-3V20l-4-3z",
  n: "M14 38c0-9 6-11 7-17-4 1-6 4-9 4-3-1-4-4-3-6l6-7 1-5 4 3c10 0 16 7 16 17 0 5-1 8-1 11z",
  b: "M22.5 6a3 3 0 0 0-1.8 5.4C16 15 13 19 14 24c.5 2.5 2 4 3.5 5L15 33h-4v5h23v-5h-4l-2.5-4c1.5-1 3-2.5 3.5-5 1-5-2-9-6.7-12.6A3 3 0 0 0 22.5 6z",
  q: "M8 12l5 9 3-12 6.5 11L29 9l3 12 5-9-3 19v7H11v-7z",
  k: "M21 5h3v3h3v3h-3v4c7-3 14 0 13 7-.5 4-4 7-5 9v7H13v-7c-1-2-4.5-5-5-9-1-7 6-10 13-7v-4h-3V8h3z",
};
const classic: Draw = (k, w) => (
  <path d={CLASSIC[k]} transform="scale(1.11)" fill={w ? "#fffdf7" : "#2b2b33"} stroke={w ? "#2b2b33" : "#e9ecef"} strokeWidth={1.4} />
);

/** Gedrechselt: Holzfiguren mit Ringen, Glanzkante links und Schatten rechts */
const wood: Draw = (k, w) => {
  const c = w ? { f: "#f0cf94", s: "#cf9a55", h: "#fff0cf", l: "#5f3a17" } : { f: "#6d3d22", s: "#452311", h: "#b0744a", l: "#210f06" };
  const foot = (
    <>
      {P("M11.5 45.5h27v-2.5c0-2.3-2-3.5-4.5-3.5H16c-2.5 0-4.5 1.2-4.5 3.5z", c.f)}
      {P("M29 45.5h9.5v-2.5c0-2.3-2-3.5-4.5-3.5h-5z", c.s, { stroke: "none" })}
      {P("M15.5 39.5h19c0-2-1.5-3-3-3.5h-13c-1.5.5-3 1.5-3 3.5z", c.f)}
    </>
  );
  // Schaft: oben bei y, halbe Breite oben a, unten b
  const shaft = (y: number, a: number, b: number) => (
    <>
      {P(`M${25 - b} 36C${25 - a} 31 ${25 - a} ${y + 6} ${25 - a} ${y}h${2 * a}c0 6 0 ${30 - y} ${b - a} ${36 - y}z`, c.f)}
      {P(`M27 36V${y}h${a - 2}c0 6 0 ${30 - y} ${b - a} ${36 - y}z`, c.s, { stroke: "none" })}
      {L(`M${25 - a + 1.7} ${y + 2}c0 5 0 ${26 - y}-1.5 ${32 - y}`, c.h, 1.3)}
    </>
  );
  const ring = (y: number, r: number) => <rect x={25 - r} y={y - 1.5} width={2 * r} height={3} rx={1.5} fill={c.f} />;
  const parts: Record<PieceKind, ReactNode> = {
    p: <>{shaft(24, 3, 7)}{ring(23.5, 6)}{dot(25, 16.5, 6, c.f, c.l)}{L("M20.8 15.5c.4-1.7 1.5-2.8 3-3.3", c.h)}</>,
    r: <>{shaft(19, 6, 8.5)}{P("M15 8h5v3.5h3V8h4v3.5h3V8h5v8.5c0 1.5-1 2.5-2.5 2.5h-15C16 19 15 18 15 16.5z", c.f)}{P("M29 11.5h1V8h5v8.5c0 1.5-1 2.5-2.5 2.5H29z", c.s, { stroke: "none" })}{L("M17 10.5V16", c.h)}{ring(20.5, 9)}</>,
    n: (
      <>
        {P("M16.5 36c0-7.5 7-9 7.5-15.5-2.5 1.2-4 3.7-7 4.3-3 .4-5-3-3.5-5.3l5.5-7.5c.2-2.5.5-4.5 2-6.5l3.5 3.5c7.5.5 11.5 7 11.5 15 0 5-2 8-2 12z", c.f)}
        {P("M27 9.5C33 11 36 17 36 24c0 5-2 8-2 12h-4c.5-9 2.5-18-3-26.5z", c.s, { stroke: "none" })}
        {L("M27.5 11.5c5 5.5 5 14.5 3.5 24", c.l, 1)}{dot(20.8, 14.8, 1.2, c.l)}{L("M15.3 21.3l1.2-.8", c.l, 1.2)}
      </>
    ),
    b: <>{shaft(23, 3.5, 7.5)}{ring(23, 7)}{P("M25 7.5c4.5 3.5 6.5 7 5.7 10.5-.6 2.3-3 3.5-5.7 3.5s-5.1-1.2-5.7-3.5C18.5 14.5 20.5 11 25 7.5z", c.f)}{L("M29.3 10.8l-4 5.7", c.l, 1.5)}{L("M21 17.5c-.3-2 .4-3.8 1.7-5.2", c.h, 1.2)}{dot(25, 6.3, 2, c.f, c.l)}</>,
    q: <>{shaft(22, 4, 8.5)}{ring(22, 8)}{P("M14.5 8.5l4 4.5 2.3-6L25 12l4.2-5 2.3 6 4-4.5-3.5 12H18z", c.f)}{P("M27 10l2.2-3 2.3 6 4-4.5-3.5 12h-5z", c.s, { stroke: "none" })}{dot(25, 6.5, 2, c.f, c.l)}</>,
    k: <>{shaft(22, 4.5, 9)}{ring(22, 8.5)}{P("M16.5 11.5c3-1.5 5.5-1.5 8.5 0 3-1.5 5.5-1.5 8.5 0l-2.5 9H19z", c.f)}{P("M27 10.8c2.2-.6 4.3-.4 6.5.7l-2.5 9h-4z", c.s, { stroke: "none" })}{P("M23.7 11.5V8.3h-3V5.7h3V3h2.6v2.7h3v2.6h-3v3.2z", c.f)}</>,
  };
  return <g stroke={c.l} strokeWidth={1.2}>{parts[k]}{foot}</g>;
};

/** Minimal: wenige glatte Flächen, ein Farbstreifen am Fuß */
const minimal: Draw = (k, w) => {
  const c = w ? { f: "#ffffff", l: "#1f2937", a: "#ff6b4a" } : { f: "#1f2937", l: "#f8fafc", a: "#22c3b5" };
  const parts: Record<PieceKind, ReactNode> = {
    p: <>{P("M14 41a11 13 0 0 1 22 0z", c.f)}{dot(25, 20, 6.5, c.f, c.l)}</>,
    r: P("M14 41V11h6v5h10v-5h6v30z", c.f),
    n: <>{P("M15 41L22 26 12 28V19L24 8h3L37 20V41z", c.f)}{dot(23.5, 17, 1.8, c.a)}</>,
    b: <>{P("M25 6L36 27 32 41H18L14 27z", c.f)}{L("M30 17l-7 8", c.a, 2.4)}</>,
    q: <>{P("M16 41L10 14l9 9 6-15 6 15 9-9-6 27z", c.f)}{dot(25, 7.5, 2.3, c.a)}{dot(10, 13, 2.3, c.a)}{dot(40, 13, 2.3, c.a)}</>,
    k: <>{P("M15 41L12 18h26l-3 23z", c.f)}{P("M22.7 18v-4.7H18V8.7h4.7V4h4.6v4.7H32v4.6h-4.7V18z", c.a, { stroke: "none" })}</>,
  };
  return <g stroke={c.l} strokeWidth={1.5}>{parts[k]}<rect x={11.5} y={41} width={27} height={4.5} rx={1.5} fill={c.a} /></g>;
};

/** Buchstaben: Spielsteine mit dem Anfangsbuchstaben in der eigenen Sprache, gut zum Lernen */
const letters: Draw = (k, w, german) => {
  const c = w ? { f: "#fffaf0", r: "#c9a66b", l: "#3b2a14" } : { f: "#2a2f45", r: "#8390c4", l: "#f3f5ff" };
  return (
    <g>
      {dot(25, 26.5, 19, "#00000040")}
      <circle cx={25} cy={25} r={19} fill={c.f} stroke={w ? "#3b2a14" : "#dfe4ff"} strokeWidth={1.3} />
      <circle cx={25} cy={25} r={15.5} fill="none" stroke={c.r} strokeWidth={1.5} strokeDasharray={k === "p" ? undefined : "2 2.4"} />
      <text x={25} y={k === "p" ? 31 : 33} textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontWeight={700} fontSize={k === "p" ? 17 : 23} fill={c.l}>
        {(german ? { k: "K", q: "D", r: "T", b: "L", n: "S", p: "B" } : { k: "K", q: "Q", r: "R", b: "B", n: "N", p: "P" })[k]}
      </text>
    </g>
  );
};

/** Pixel: 16 × 16 Punkte. # Umriss, o Fläche, s Schatten, h Glanz, a Farbtupfer */
const PIXELS: Record<PieceKind, string[]> = {
  p: ["", "", "", "      ####", "     #hoos#", "     #ooos#", "     #ooos#", "      ####", "     #ooos#", "      #os#", "      #os#", "     #hoos#", "    #hoooss#", "   ##########", "   #hoooooss#", "   ##########"],
  r: ["", "  ### #### ###", "  #h# #oo# #s#", "  #h###oo###s#", "  #hoooooooss#", "   ##########", "    #hooos#", "    #hooos#", "    #haaos#", "    #haaos#", "    #hooos#", "    #hooos#", "   #hoooooss#", "  ############", "  #hoooooooss#", "  ############"],
  n: ["", "      # ##", "     #h#oo##", "    #hooooos#", "   #hoaoooos#", "  #hooooooos#s#", "  #hooooooos#s#", "  #oo###ooos#s#", "   ##  #ooos#s#", "      #hooos#s#", "     #hoooss##", "    #hoooooss#", "    #hoooooss#", "   ############", "   #hoooooooss#", "   ############"],
  b: ["       ##", "      #aa#", "       ##", "      #oo#", "     #hoa##", "    #hoa#os#", "    #hoooos#", "    #hoooos#", "     #oooo#", "      ####", "      #os#", "      #os#", "    #hoooss#", "   ##########", "   #hoooooss#", "   ##########"],
  q: ["  #    ##    #", " #a#  #aa#  #a#", "  #    ##    #", "  ##  #oo#  ##", "  #o# #oo# #s#", "  #ho#hoos#os#", "  #hooooooos##", "   #hooooos#", "   #hoaaoos#", "    #hooos#", "    #hooos#", "    #hooos#", "   #hoooooss#", "  ############", "  #hoooooooss#", "  ############"],
  k: ["       ##", "     ##aa##", "     #aaaa#", "     ##aa##", "  ###  ##  ###", " #hoo##oo##oos#", " #hoooooooooss#", " #hoooooooooss#", "  #hooaaaaoss#", "   #hoooooss#", "    #hooos#", "    #hooos#", "   #hoooooss#", "  ############", "  #hoooooooss#", "  ############"],
};
const pixel: Draw = (k, w) => {
  const c: Record<string, string> = w
    ? { "#": "#33324a", o: "#f4f1e6", s: "#b9b3c9", h: "#ffffff", a: "#f2a516" }
    : { "#": "#0f0e1a", o: "#4b4a78", s: "#2f2d52", h: "#8f8ed0", a: "#e8475f" };
  const runs: ReactNode[] = [];
  PIXELS[k].forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      let n = 1;
      while (row[x + n] === row[x]) n++;
      if (row[x] !== " ") runs.push(<rect key={`${x}-${y}`} x={x} y={y} width={n + 0.03} height={1.03} fill={c[row[x]]} />);
      x += n;
    }
  });
  return <g transform="translate(1.5,1) scale(2.94)" shapeRendering="crispEdges" strokeWidth={0}>{runs}</g>;
};

/** Hardware: LED, Serverschrank, Platinen-Pferd, Funkmast, Prozessor, Rechner mit Krone */
const hardware: Draw = (k, w) => {
  const c = w ? { f: "#eef2f6", s: "#c3ccd6", l: "#27313b", a: "#12a150", g: "#e0a100" } : { f: "#2c3440", s: "#171c24", l: "#dbe4ee", a: "#38e07b", g: "#ffb938" };
  const crown = (y: number) => P(`M17 ${y}l-1.5-8 5 3.5L25 ${y - 10}l4.5 5.5 5-3.5-1.5 8z`, c.g);
  const parts: Record<PieceKind, ReactNode> = {
    p: <>{L("M21.5 35v9.5M28.5 35v7", c.l, 2.2)}{P("M17 32V21a8 8 0 0 1 16 0v11z", w ? "#ffd8d2" : "#c92a3a")}{P("M15 31.5h20v4H15z", c.f)}{L("M20.5 21c.3-2 1.5-3.4 3.3-3.9", "#fff", 1.7)}</>,
    r: (
      <>
        {P("M13 6h24v37H13z", c.f)}{P("M14.5 43h5v2.5h-5zM30.5 43h5v2.5h-5z", c.s)}
        {[9, 17, 25, 33].map((y) => <g key={y}><rect x={15.5} y={y} width={19} height={6} rx={1} fill={c.s} strokeWidth={0.9} />{L(`M24.5 ${y + 2}h7.5M24.5 ${y + 4}h7.5`, c.l, 0.8)}{dot(18.5, y + 3, 1.2, c.a)}{dot(21.7, y + 3, 1.2, c.g)}</g>)}
      </>
    ),
    n: (
      <>
        {P("M15 41c0-8 8-10 9-17l-7 4c-3 1-6-2-4.5-5l6.5-9 1-7 5 4c8 .5 12 8 12 16 0 6-1 9-1 14z", w ? "#8fd6a8" : "#0f5a35")}
        {L("M32 40V29l-4-4v-6l-3-3M27.5 40v-7l3-3M20 40v-3l4-4", c.g, 1.3)}{dot(24.5, 15.5, 1.5, c.g)}{dot(24.3, 32.7, 1.4, c.g)}{dot(20, 17.5, 1.6, c.l)}
        {P("M12 41h26v4.5H12z", c.s)}{L("M15.5 41.5v3.5M19.3 41.5v3.5M23.1 41.5v3.5M26.9 41.5v3.5M30.7 41.5v3.5M34.5 41.5v3.5", c.g, 1.8)}
      </>
    ),
    b: <>{P("M17 41l6.5-25h3L33 41z", c.f)}{L("M20.8 27.5h8.4M19.3 33.5h11.5M21.5 27.5l9 6M28.5 27.5l-9 6", c.l, 1)}{L("M18.5 17.5a9 9 0 0 1 0-11M31.5 17.5a9 9 0 0 0 0-11M14 20.5a14.5 14.5 0 0 1 0-17M36 20.5a14.5 14.5 0 0 0 0-17", c.l, 3.6)}{L("M18.5 17.5a9 9 0 0 1 0-11M31.5 17.5a9 9 0 0 0 0-11M14 20.5a14.5 14.5 0 0 1 0-17M36 20.5a14.5 14.5 0 0 0 0-17", c.a, 1.9)}{dot(25, 12, 3.2, c.a, c.l)}{P("M13 41h24v4.5H13z", c.s)}</>,
    q: (
      <>
        {crown(16)}
        {L("M16.5 45.5v-3M22.2 45.5v-3M27.8 45.5v-3M33.5 45.5v-3M8.5 21.5h3M8.5 27h3M8.5 32.5h3M8.5 38h3M38.5 21.5h3M38.5 27h3M38.5 32.5h3M38.5 38h3", c.g, 2)}
        <rect x={11.5} y={16.5} width={27} height={26.5} rx={2.5} fill={c.f} /><rect x={16.5} y={21.5} width={17} height={16.5} rx={1.5} fill={c.s} />
        {L("M20 26h10M20 29.7h10M20 33.4h6", c.l, 1.3)}{dot(14.3, 19.3, 1, c.a)}
      </>
    ),
    k: <>{crown(14.5)}<rect x={8.5} y={14.5} width={33} height={23} rx={2.5} fill={c.f} /><rect x={11.5} y={17.5} width={27} height={17} rx={1} fill={w ? "#14532d" : "#06140c"} />{L("M21.5 22.7a5.2 5.2 0 1 0 7 0M25 20.3v5.5", c.a === "#12a150" ? "#7dffb0" : c.a, 2)}{P("M22 37.5h6v4h-6zM15 41.5h20v4H15z", c.s)}</>,
  };
  return <g stroke={c.l} strokeWidth={1.3}>{parts[k]}</g>;
};

/** Tiere: Löwe, Bienenkönigin, Elefant, Hase, Pferd, Küken */
const animals: Draw = (k, w) => {
  const c = w ? { f: "#fff6e3", s: "#ecd0a0", l: "#4a3420", a: "#f59f1a", p: "#ffb3ab" } : { f: "#4a4f63", s: "#2e3243", l: "#14161f", a: "#f0a020", p: "#d9808a" };
  const eye = w ? "#2a1c10" : "#ffffff";
  const rim = w ? c.l : "#e6e9f5";
  const crown = (x: number, y: number) => P(`M${x - 7} ${y}l-1.2-7 4.2 3L${x} ${y - 8.5}l4 4.5 4.2-3-1.2 7z`, "#ffc93c");
  const eyes = (y: number, d: number, r = 1.7) => <>{dot(25 - d, y, r, eye)}{dot(25 + d, y, r, eye)}</>;
  const parts: Record<PieceKind, ReactNode> = {
    p: <>{L("M21 41v4M29 41v4M19 45.3h4M27 45.3h4", c.a, 1.9)}{dot(25, 32, 10, c.f, rim)}{dot(25, 20.5, 8, c.f, rim)}{P("M17 29c-3 2-3 6 0 8 3-1 4-5 3-8zM33 29c3 2 3 6 0 8-3-1-4-5-3-8z", c.s)}{eyes(19.5, 3.3, 1.5)}{P("M22.5 21.8h5L25 25.5z", c.a, { strokeWidth: 0.8 })}{L("M25 12.5c0-2-1-3-2.5-3.5M25 12.5c.5-2 1.5-2.5 3-2.5", rim, 1.5)}</>,
    r: (
      <>
        {P("M20 14C11 7 4 13 5.5 23c1 7 6 10 12 7zM30 14c9-7 16-1 14.5 9-1 7-6 10-12 7z", c.s)}
        {P("M10.5 17c-2 3-1.5 8 1.5 10 2 .5 3.5 0 5-1V15.5c-2.5-1-5-.8-6.5 1.5zM39.5 17c2 3 1.5 8-1.5 10-2 .5-3.5 0-5-1V15.5c2.5-1 5-.8 6.5 1.5z", c.p, { stroke: "none" })}
        {P("M25 9c7 0 11 5 11 12 0 6-3 9-6.5 11 0 5 0 8 1.5 9.5 1 1 2.5.5 3-1l2.5.8c-.7 3-3.2 4.7-6 4.2-5-1-6-5.5-6-9.5-6-1-10.5-7-10.5-15C14 14 18 9 25 9z", c.f)}
        {P("M19 29.5c-1.5 3-3 5-6 6 4 1.5 8-.5 9.5-4z", "#fff")}{L("M25.5 31.5c1.5.6 3 .6 4.3 0M25.5 35.5c1.5.4 3 .4 4.2 0", rim, 0.9)}{eyes(21, 5.5)}
      </>
    ),
    n: (
      <>
        {P("M15 45.5c0-10 7-12 8.5-19-3 .5-5 4.5-8.5 5-4 .3-6-4-4-7.5l6-9c0-4 .7-7 2.5-9.5l4 4.5c9 .5 13 8.5 13 18 0 7-1.5 11-1.5 17.5z", c.f)}
        {P("M23.5 10c3-3.5 8-3 10 .5 4 1 6 5.5 5 9 2.5 3 2.5 7.5 0 10 1.5 4 .5 8-2 10-.5-5 .5-8 0-12-.7-8-4-15.5-13-17.5z", c.a)}
        {P("M10.5 25.5c-.7 3.5 1.3 6.3 4.5 6 1.5-.2 2.7-1 3.8-1.9-2.3-1.4-4.5-3.6-5.3-7.1z", c.p, { stroke: "none" })}{dot(19.8, 18, 1.7, eye)}{dot(13.3, 26, 0.9, c.l)}
      </>
    ),
    b: (
      <>
        {P("M20 21C13.5 13 13.5 4 17.5 3.5c4-.3 6.5 8 6 16zM30 21c6.5-8 6.5-17 2.5-17.5-4-.3-6.5 8-6 16z", c.f)}
        {P("M20 18c-3-5-3.5-10-2-11 1.5-.4 3.5 5 3.6 10.5zM30 18c3-5 3.5-10 2-11-1.5-.4-3.5 5-3.6 10.5z", c.p, { stroke: "none" })}
        {P("M14 45.5c0-7 4-11 11-11s11 4 11 11z", c.f)}{dot(25, 27, 10, c.f, rim)}{P("M20 45.5c0-4 2-6 5-6s5 2 5 6z", c.s, { stroke: "none" })}
        {eyes(25.5, 4.2)}{P("M23.2 28.8h3.6L25 31z", c.p, { strokeWidth: 0.7 })}{P("M23.5 32.5h3v2.8h-3z", "#fff", { strokeWidth: 0.7 })}{L("M17 28.5l-4-1M17 31l-3.5 1M33 28.5l4-1M33 31l3.5 1", rim, 0.9)}
      </>
    ),
    q: (
      <>
        {P("M18 26C8 17 2.5 22 5 28c2 5 9 6 14 3zM32 26c10-9 15.5-4 13 2-2 5-9 6-14 3z", w ? "#dff3ff" : "#a9c4e4", { opacity: 0.95 })}
        {P("M25 46.5c-6-3-9-8.5-9-13.5 0-5 4-8 9-8s9 3 9 8c0 5-3 10.5-9 13.5z", c.a)}{P("M16.3 30.5c5 1.8 12.4 1.8 17.4 0l.3 4c-5 1.8-13 1.8-18 0zM17.5 38c4.5 1.5 10.5 1.5 15 0l-2.3 3.5c-3 .8-7.4.8-10.4 0z", c.s === "#ecd0a0" ? "#5b4024" : "#14161f", { stroke: "none" })}
        {dot(25, 20, 8.3, c.f, rim)}{eyes(19.5, 3.8)}{L("M22.5 23.7c1.5 1.3 3.5 1.3 5 0", eye, 1.2)}{crown(25, 13)}{L("M18.5 14c-3-1-5-3-5.5-5.5M31.5 14c3-1 5-3 5.5-5.5", rim, 1.4)}
      </>
    ),
    k: (
      <>
        {P("M25 10l5 2 5.5-.5 2 5 4.5 3-1 5.3 2.5 5-4 4-.5 5.5-5.5 1.2-3.5 4.5-5-2-5 2-3.5-4.5-5.5-1.2-.5-5.5-4-4 2.5-5L8 19.5l4.5-3 2-5 5.5.5z", w ? "#e58a1f" : "#a3530f")}
        {dot(25, 28, 11, c.f, rim)}{dot(17, 19.5, 2.8, c.f, rim)}{dot(33, 19.5, 2.8, c.f, rim)}{eyes(26, 4.3)}
        {P("M22.5 29.5h5L25 32.5z", w ? "#7a4320" : "#f2b9a8", { strokeWidth: 0.7 })}{L("M25 32.5v2M25 34.5c-1.3 1.8-3.3 1.8-4.3.5M25 34.5c1.3 1.8 3.3 1.8 4.3.5", rim, 1.2)}{crown(25, 13)}
      </>
    ),
  };
  return <g stroke={rim} strokeWidth={1.2}>{parts[k]}</g>;
};

/** Weltraum: Sonne, Ringplanet, Raumstation, Rakete, Ufo, Raumfahrer */
const space: Draw = (k, w) => {
  const c = w ? { f: "#f6f8ff", s: "#c2cbe6", l: "#26305c", a: "#ff7a45", g: "#8fdcff" } : { f: "#39336e", s: "#231d4b", l: "#d9d4ff", a: "#ff5fa2", g: "#66f0d2" };
  const gold = w ? "#ffd65a" : "#8b5cf6";
  const parts: Record<PieceKind, ReactNode> = {
    p: <>{P("M14.5 45.5c0-8 4-11 10.5-11s10.5 3 10.5 11z", c.f)}<rect x={21} y={38.5} width={8} height={4.5} rx={1} fill={c.s} strokeWidth={0.9} />{dot(23.3, 40.8, 0.9, c.a)}{dot(26.7, 40.8, 0.9, c.g)}{dot(25, 24.5, 11, c.f, c.l)}<rect x={17.5} y={18.5} width={15} height={11.5} rx={5.5} fill={w ? "#26305c" : c.g} />{L("M20.5 23c.4-1.2 1.2-1.8 2.5-2", "#fff", 1.5)}</>,
    r: (
      <>
        {P("M19 17h12v20H19z", c.f)}{P("M8 22h9v11H8zM33 22h9v11h-9z", w ? "#3b6fd8" : "#5b46c9")}{L("M12.5 22v11M8 27.5h9M37.5 22v11M33 27.5h9M17 27.5h2M31 27.5h2", c.l, 1)}
        {P("M16 17V9h4.5v3h2.5V9h4v3h2.5V9H34v8z", c.f)}{dot(25, 23, 2.6, c.g, c.l)}{dot(25, 31, 2.6, c.g, c.l)}{L("M25 9V4.5", c.l)}{dot(25, 4.5, 1.7, c.a)}{P("M16 37h18l3 8.5H13z", c.s)}
      </>
    ),
    n: (
      <>
        {P("M18 33l-6 12.5h26L32 33z", w ? "#ffe98a" : "#66f0d2", { opacity: 0.7, stroke: "none" })}
        {P("M15 24c0-8 4-13 10-13s10 5 10 13z", c.g)}{P("M21 24c-1.5-5 0-8.5 4-8.5s5.5 3.5 4 8.5z", w ? "#58b368" : "#1d5f4d", { strokeWidth: 0.9 })}{dot(23.2, 19.8, 1.2, w ? "#111" : "#fff")}{dot(26.8, 19.8, 1.2, w ? "#111" : "#fff")}
        <ellipse cx={25} cy={28} rx={19} ry={6.5} fill={c.f} />{L("M8 29.5c8 4 26 4 34 0", c.s, 1.7)}{dot(13, 27, 1.5, c.a)}{dot(21, 28.7, 1.5, c.a)}{dot(29, 28.7, 1.5, c.a)}{dot(37, 27, 1.5, c.a)}{L("M20 12l-3-5M30 12l3-5", c.l)}{dot(16.7, 6.5, 1.7, c.a)}{dot(33.3, 6.5, 1.7, c.a)}
      </>
    ),
    b: (
      <>
        {P("M21 38l4 9 4-9z", "#ffb020", { stroke: w ? "#d9480f" : "#ff5f5f" })}{P("M18 25l-7 9v7l8-4zM32 25l7 9v7l-8-4z", c.a)}
        {P("M25 3c6 5.5 8.5 13 8.5 20 0 6-1.5 11-3.5 15H20c-2-4-3.5-9-3.5-15C16.5 16 19 8.5 25 3z", c.f)}{P("M25 3c2.7 2.5 4.7 5.3 6 8.5H19C20.3 8.3 22.3 5.5 25 3z", c.a)}{dot(25, 20, 4, c.g, c.l)}{L("M25 29v8", c.l)}
      </>
    ),
    q: (
      <>
        {L("M9 33.5C3 40 17 38 29 30.5S47 14.5 40 17", c.l, 5.5)}{dot(25, 26.5, 13, w ? "#ffb88a" : "#7a4fd0", c.l)}{P("M12.5 23.5c6 2 14 1 22-4.5l1.7 2.5c-8 6-17 7.5-24 5.5zM15 35c7 1 15-2 21.5-7l-.7 5c-5 3.5-12 5.5-18 5z", w ? "#ff8a5c" : "#5a33ac", { stroke: "none" })}
        {L("M9 33.5C5 39 17 37 29 30.5S45 15 40 17", gold, 3)}
        {P("M18 12.5l-1.3-7.5 4.5 3.2L25 3.5l3.8 4.7 4.5-3.2-1.3 7.5c-4.5 1.5-9.5 1.5-14 0z", "#ffd43b")}
      </>
    ),
    k: (
      <>
        {P("M25 4l3.7 6.4 6.7-3-.6 7.3 7.2 1.5-4.8 5.6L42 27.5l-6.8 2.7 1.2 7.2-7.2-1.7L25 41.8l-4.2-6.1-7.2 1.7 1.2-7.2L8 27.5l4.8-5.7L8 16.2l7.2-1.5-.6-7.3 6.7 3z", w ? "#ffc93c" : "#7c4dff")}
        {dot(25, 23, 10, w ? "#fff1b8" : "#2a1a66", c.l)}{P("M23.5 17.5h3v4h4v3h-4v5h-3v-5h-4v-3h4z", c.a, { stroke: "none" })}{P("M16 45.5c0-3 4-4 9-4s9 1 9 4z", c.s)}
      </>
    ),
  };
  return <g stroke={c.l} strokeWidth={1.2}>{parts[k]}</g>;
};

/** Kristall: geschliffene Flächen, Weiß als Eis, Schwarz als dunkler Amethyst. Ziffer = Helligkeit der Fläche */
const FACETS: Record<PieceKind, [string, number][]> = {
  p: [["25 11 18 18 25 21", 1], ["25 11 32 18 25 21", 2], ["18 18 20 27 25 21", 2], ["32 18 30 27 25 21", 3], ["20 27 25 21 30 27", 1], ["20 27 14 41 25 41 25 27", 1], ["30 27 36 41 25 41 25 27", 3]],
  r: [["13 8 19 8 19 13 25 13 25 20 16 20", 1], ["37 8 31 8 31 13 25 13 25 20 34 20", 3], ["16 20 25 20 25 41 14 41", 0], ["34 20 25 20 25 41 36 41", 2], ["16 20 20 20 18 41 14 41", 2]],
  n: [["22 6 28 11 20 16", 0], ["20 16 11 25 14 30 23 25", 1], ["20 16 28 11 23 25", 2], ["28 11 37 22 23 25", 1], ["23 25 37 22 30 41", 3], ["23 25 14 41 30 41", 0], ["37 22 36 41 30 41", 2]],
  b: [["25 4 16 21 25 25", 0], ["25 4 34 21 25 25", 2], ["16 21 20 31 25 25", 2], ["34 21 30 31 25 25", 3], ["20 31 25 25 30 31", 1], ["20 31 15 41 25 41 25 31", 0], ["30 31 35 41 25 41 25 31", 3]],
  q: [["9 12 15 30 20 22", 1], ["41 12 35 30 30 22", 3], ["25 6 20 22 25 30", 0], ["25 6 30 22 25 30", 2], ["15 30 20 22 25 30", 2], ["35 30 30 22 25 30", 1], ["15 30 25 30 25 41 16 41", 0], ["35 30 25 30 25 41 34 41", 3]],
  k: [["25 2 20 8 25 14", 0], ["25 2 30 8 25 14", 2], ["12 17 25 14 25 24", 1], ["38 17 25 14 25 24", 2], ["12 17 17 31 25 24", 2], ["38 17 33 31 25 24", 3], ["17 31 25 24 33 31", 1], ["17 31 14 41 25 41 25 31", 0], ["33 31 36 41 25 41 25 31", 3]],
};
const crystal: Draw = (k, w) => {
  const tone = w ? ["#ffffff", "#e3f4ff", "#b9ddf5", "#8dbfe2"] : ["#8b66c9", "#6641a8", "#472a80", "#2c1758"];
  const line = w ? "#27577d" : "#e4d6ff";
  return (
    <g stroke={line} strokeWidth={0.9}>
      {FACETS[k].map(([points, n]) => <polygon key={points} points={points} fill={tone[n]} />)}
      <polygon points="14 41 25 41 25 46 11 46" fill={tone[1]} /><polygon points="36 41 25 41 25 46 39 46" fill={tone[3]} />
    </g>
  );
};

export interface ChessSet {
  id: string;
  /** Übersetzungsschlüssel */
  name: string;
  draw: Draw;
}
/** Das erste Design gilt, solange jemand nichts gewählt hat. */
export const CHESS_SETS: ChessSet[] = [
  { id: "classic", name: "Classic figures", draw: classic },
  { id: "wood", name: "Turned wood", draw: wood },
  { id: "minimal", name: "Minimal figures", draw: minimal },
  { id: "crystal", name: "Crystal", draw: crystal },
  { id: "pixel", name: "Pixel art", draw: pixel },
  { id: "hardware", name: "Computer hardware", draw: hardware },
  { id: "animals", name: "Animal kingdom", draw: animals },
  { id: "space", name: "Outer space", draw: space },
  { id: "letters", name: "Letter tokens", draw: letters },
];
export const chessSet = (id: string | null | undefined) => CHESS_SETS.find((s) => s.id === id) ?? CHESS_SETS[0];

/** Eine Figur im Feld 50 × 50. p wie im Spielstand: groß = Weiß, klein = Schwarz */
export function ChessPiece({ p, set, german, x = 0, y = 0 }: { p: string; set?: string | null; german: boolean; x?: number; y?: number }) {
  return (
    <g transform={`translate(${x},${y})`} strokeLinejoin="round" pointerEvents="none">
      {chessSet(set).draw(p.toLowerCase() as PieceKind, p < "a", german)}
    </g>
  );
}
