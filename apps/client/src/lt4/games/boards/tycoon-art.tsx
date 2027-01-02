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

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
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
    case "ram":
      return year < 1986 ? (
        <g>
          {[20, 50].map((y) => <g key={y}><rect x={22} y={y} width={76} height={20} rx={2} fill={DARK} /><path d={`M22,${y + 6} a4,4 0 0 1 0,8Z`} fill={hi} /><rect x={34} y={y + 6} width={40} height={8} rx={1} fill={c} />{Array.from({ length: 8 }, (_, i) => <g key={i} fill="#adb5bd"><rect x={27 + i * 9} y={y - 5} width={3.4} height={5} /><rect x={27 + i * 9} y={y + 20} width={3.4} height={5} /></g>)}</g>)}
        </g>
      ) : (
        <g>
          <rect x={8} y={28} width={104} height={34} rx={2} fill="#2b8a3e" /><rect x={8} y={62} width={48} height={6} fill="#d4a72c" /><rect x={60} y={62} width={52} height={6} fill="#d4a72c" />
          {year < 2006 ? Array.from({ length: 8 }, (_, i) => <rect key={i} x={12 + i * 12.4} y={35} width={9} height={18} rx={1} fill={i % 4 === 1 ? c : DARK} />) : <g><path d="M8,24 H112 V56 H64 L58,50 H8Z" fill={c} /><path d="M8,24 H112 V30 H8Z" fill={hi} /><path d="M20,36 H60 M20,42 H48" stroke={lo} strokeWidth={2.4} /></g>}
        </g>
      );
    case "storage":
      if (year < 1986) return <g><rect x={24} y={8} width={72} height={74} rx={2} fill={c} /><rect x={34} y={14} width={52} height={15} fill={hi} /><circle cx={60} cy={50} r={11} fill={DARK} /><circle cx={60} cy={50} r={6} fill={lo} /><rect x={56} y={66} width={8} height={16} rx={4} fill={DARK} /></g>;
      if (year < 2011) return (
        <g>
          <rect x={26} y={4} width={68} height={82} rx={4} fill={c} /><circle cx={60} cy={38} r={27} fill="#dee2e6" /><circle cx={60} cy={38} r={27} fill="none" stroke={lo} strokeWidth={1.5} /><circle cx={60} cy={38} r={7} fill={lo} />
          <path d="M84,76 L62,48" stroke={DARK} strokeWidth={5} strokeLinecap="round" /><circle cx={84} cy={76} r={6} fill={DARK} /><rect x={32} y={72} width={28} height={9} rx={1} fill="#2b8a3e" />
        </g>
      );
      if (year < 2019) return <g><rect x={24} y={12} width={72} height={66} rx={5} fill={DARK} /><rect x={30} y={18} width={60} height={30} rx={2} fill={c} /><text x={60} y={39} fontSize={16} fontWeight={800} textAnchor="middle" fill="#fff">SSD</text><rect x={30} y={56} width={36} height={3} fill={lo} /><rect x={30} y={63} width={24} height={3} fill={lo} /></g>;
      return <g><rect x={6} y={32} width={108} height={28} rx={2} fill="#1b4332" /><rect x={6} y={34} width={5} height={24} fill="#d4a72c" /><rect x={18} y={36} width={34} height={20} rx={1} fill={c} /><rect x={56} y={36} width={18} height={20} rx={1} fill={DARK} /><rect x={78} y={36} width={26} height={20} rx={1} fill={c} /><circle cx={112} cy={46} r={4} fill="#dee2e6" /></g>;
    case "display":
      return year < 2002 ? (
        <g><path d="M22,8 H98 Q104,8 104,14 V60 Q104,66 98,66 H22 Q16,66 16,60 V14 Q16,8 22,8Z" fill={c} /><Glass x={24} y={14} w={72} h={44} on={year < 1981 ? "#69db7c" : "#74c0fc"} r={7} /><path d="M42,66 H78 L86,80 H34Z" fill={lo} /><circle cx={96} cy={62} r={1.8} fill="#69db7c" /></g>
      ) : (
        <g><rect x={year < 2006 ? 22 : 6} y={8} width={year < 2006 ? 76 : 108} height={56} rx={3} fill={DARK} /><Glass x={year < 2006 ? 26 : 8.5} y={year < 2006 ? 12 : 10.5} w={year < 2006 ? 68 : 103} h={year < 2006 ? 48 : 50} /><rect x={54} y={64} width={12} height={13} fill={lo} /><rect x={34} y={76} width={52} height={5} rx={2.5} fill={c} /></g>
      );
    case "case":
      return year < 1992 ? (
        <g><rect x={8} y={26} width={104} height={40} rx={3} fill={c} /><rect x={8} y={26} width={104} height={6} rx={3} fill={hi} />{[40, 52].map((y) => <rect key={y} x={66} y={y} width={36} height={8} rx={1} fill={lo} />)}{[42, 47, 52, 57].map((y) => <rect key={y} x={16} y={y} width={32} height={2} fill={lo} />)}</g>
      ) : (
        <g>
          <path d="M34,8 L78,4 V86 L34,80Z" fill={c} /><path d="M78,4 L94,10 V80 L78,86Z" fill={lo} />
          {year < 2009 ? <g fill={hi}><path d="M40,15 L72,12 V20 L40,22Z M40,27 L72,25 V33 L40,34Z" /><circle cx={56} cy={56} r={4} /></g> : <g><path d="M39,14 L73,10 V79 L39,75Z" fill="#14202b" />{[28, 46, 64].map((y, i) => <ellipse key={y} cx={56} cy={y} rx={9} ry={8} fill="none" stroke={["#4dabf7", "#da77f2", "#ff8787"][i]} strokeWidth={2.2} />)}</g>}
        </g>
      );
    case "os":
      return (
        <g>
          <rect x={14} y={10} width={92} height={70} rx={4} fill={DARK} />
          {year < 1985 ? <g fill="#69db7c"><text x={21} y={27} fontSize={11} fontFamily="monospace">READY.</text><text x={21} y={42} fontSize={11} fontFamily="monospace">&gt; RUN</text><rect x={21} y={49} width={7} height={10} /></g> : (
            <g><rect x={17} y={13} width={86} height={64} rx={2} fill={c} /><rect x={26} y={20} width={50} height={36} rx={2} fill="#f8f9fa" /><rect x={26} y={20} width={50} height={7} rx={2} fill={lo} /><circle cx={71} cy={23.5} r={1.8} fill="#ff8787" /><rect x={50} y={34} width={46} height={30} rx={2} fill="#fff" stroke={lo} /><rect x={50} y={34} width={46} height={7} rx={2} fill={hi} />{[47, 52, 57].map((y) => <rect key={y} x={55} y={y} width={y === 57 ? 18 : 32} height={2} fill="#adb5bd" />)}<rect x={17} y={70} width={86} height={7} fill={DARK} opacity={0.75} />{[0, 1, 2, 3].map((i) => <rect key={i} x={20 + i * 8} y={71.5} width={5} height={4} rx={1} fill={["#4dabf7", "#ffd43b", "#69db7c", "#ff8787"][i]} />)}</g>
          )}
        </g>
      );
    case "psu":
      return (
        <g>
          <rect x={14} y={16} width={72} height={58} rx={3} fill={c} /><rect x={14} y={16} width={72} height={6} rx={3} fill={hi} />
          <circle cx={44} cy={48} r={21} fill={DARK} />{[0, 45, 90, 135].map((a) => <ellipse key={a} cx={44} cy={48} rx={18} ry={3.4} fill={lo} transform={`rotate(${a + 10} 44 48)`} />)}<circle cx={44} cy={48} r={5} fill={hi} />
          <rect x={72} y={30} width={9} height={14} rx={1.5} fill={DARK} /><path d="M77,31.5 L73.5,38 H76.5 L75.5,42.5 L79.5,36 H76.5Z" fill="#ffd43b" />
          {[["#ff8787", 0], ["#ffd43b", 5], ["#dee2e6", 10]].map(([x, d]) => <path key={x} d={`M86,${52 + Number(d)} Q100,${50 + Number(d)} 104,${64 + Number(d)}`} fill="none" stroke={String(x)} strokeWidth={3} />)}<rect x={99} y={66} width={13} height={14} rx={1.5} fill={DARK} />
        </g>
      );
    case "periphery":
      return (
        <g>
          <path d="M8,42 H82 L86,72 H4Z" fill={c} /><path d="M8,42 H82 L82.7,46 H7.4Z" fill={hi} /><Keys x={12} y={50} w={67} rows={4} c={DARK} />
          {year >= 2014 && <path d="M4,72 H86" stroke="#da77f2" strokeWidth={3} />}
          {year < 1984 ? <g><rect x={92} y={56} width={22} height={16} rx={3} fill={DARK} /><rect x={101} y={36} width={4} height={21} fill={lo} /><circle cx={103} cy={34} r={5} fill="#ff6b6b" /></g> : <g><path d="M103,50 Q103,30 88,30 H70" fill="none" stroke={DARK} strokeWidth={year < 2004 ? 2 : 0} /><rect x={93} y={48} width={20} height={31} rx={year < 1996 ? 4 : 10} fill={lo} /><path d="M103,48 V60 M93,60 H113" stroke={hi} strokeWidth={1.2} />{year >= 1996 && <rect x={101} y={52} width={4} height={7} rx={2} fill={DARK} />}</g>}
        </g>
      );
    case "software":
      return year < 2012 ? (
        <g>
          <path d="M22,12 L70,6 V80 L22,84Z" fill={c} /><path d="M22,12 L14,18 V78 L22,84Z" fill={lo} /><path d="M30,20 L62,16 V26 L30,29Z" fill="#fff" opacity={0.9} /><path d="M30,36 L62,33 V62 L30,65Z" fill={hi} />
          {[40, 47, 54].map((y) => <path key={y} d={`M35,${y + 1} L${y === 54 ? 48 : 57},${y - 1}`} stroke={lo} strokeWidth={2.4} />)}
          {year < 1994 ? <g><rect x={74} y={42} width={36} height={36} rx={2} fill={DARK} /><rect x={81} y={42} width={20} height={12} fill="#ced4da" /><rect x={94} y={44} width={4} height={8} fill={DARK} /><rect x={79} y={59} width={26} height={19} fill="#f1f3f5" /><path d="M83,65 H101 M83,71 H96" stroke="#868e96" strokeWidth={1.6} /></g>
            : <g><circle cx={90} cy={58} r={22} fill="#dee2e6" /><path d="M90,58 L108,45 A22,22 0 0 1 112,58Z" fill="#a5d8ff" /><path d="M90,58 L72,71 A22,22 0 0 1 68,58Z" fill="#eebefa" /><circle cx={90} cy={58} r={7} fill={c} /><circle cx={90} cy={58} r={3} fill="#fff" /></g>}
        </g>
      ) : (
        <g>
          <path d="M34,74 a19,19 0 0 1 -2,-38 a27,27 0 0 1 51,-6 a22,22 0 0 1 5,44Z" fill={hi} /><rect x={42} y={32} width={36} height={36} rx={9} fill={c} />
          <path d="M55,42 L47,50 L55,58 M65,42 L73,50 L65,58" fill="none" stroke="#fff" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    case "game": {
      const scene = (x: number, y: number) => <g transform={`translate(${x} ${y})`}><rect width={40} height={28} fill="#14202b" /><circle cx={31} cy={7} r={3.4} fill="#ffd43b" /><path d="M0,28 V21 H12 V17 H22 V23 H40 V28Z" fill="#69db7c" /><rect x={14} y={9} width={5} height={8} fill={hi} /><path d="M26,14 H34" stroke="#ff8787" strokeWidth={2.4} /></g>;
      return year < 1996 ? (
        <g>
          <path d="M24,8 H96 V70 H88 V82 H32 V70 H24Z" fill={c} /><path d="M24,8 H96 V14 H24Z" fill={hi} /><rect x={36} y={20} width={48} height={40} rx={2} fill="#f8f9fa" />{scene(40, 24)}
          <rect x={42} y={55} width={36} height={2.4} fill={lo} />{range(7).map((i) => <rect key={i} x={38 + i * 6.6} y={74} width={3.6} height={8} fill="#ffd43b" />)}
        </g>
      ) : year < 2012 ? (
        <g>
          <rect x={12} y={6} width={62} height={78} rx={3} fill={DARK} /><rect x={18} y={9} width={53} height={72} rx={1.5} fill={c} />{scene(24.5, 24)}<rect x={24.5} y={14} width={34} height={5} fill="#fff" opacity={0.9} /><rect x={24.5} y={60} width={26} height={3} fill={hi} />
          <circle cx={90} cy={54} r={22} fill="#dee2e6" /><path d="M90,54 L108,41 A22,22 0 0 1 112,54Z" fill="#a5d8ff" /><circle cx={90} cy={54} r={7} fill={c} /><circle cx={90} cy={54} r={3} fill="#fff" />
        </g>
      ) : (
        <g>
          <rect x={26} y={2} width={68} height={52} rx={6} fill={DARK} /><g transform="translate(-24 -18) scale(1.42)">{scene(39, 18)}</g>
          <path d="M38,52 H82 Q96,52 100,74 Q101,86 92,85 Q86,84 79,73 H41 Q34,84 28,85 Q19,86 20,74 Q24,52 38,52Z" fill={c} /><path d="M40,58 V68 M35,63 H45" stroke="#fff" strokeWidth={3.4} /><circle cx={77} cy={67} r={2.6} fill="#ff8787" /><circle cx={84} cy={61} r={2.6} fill="#69db7c" />
        </g>
      );
    }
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
export function Campus({ site: real, name, color, q, busy, onOpen }: { site: Site; name: string; color: string; q: number; busy: { lab: boolean; studio: boolean }; onOpen: () => void }) {
  const { t } = useTranslation();
  const season = q % 4;
  const year = q / 4;
  // Ab Stufe 6 wächst das Bild nicht mehr mit
  const site = Object.fromEntries(Object.entries(real).map(([k, n]) => [k, typeof n === "number" ? Math.min(6, n) : n])) as Site;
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
