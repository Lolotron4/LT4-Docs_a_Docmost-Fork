// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bilder für den Hardware-Klicker, alle selbst gezeichnet (Feld 48 × 48).
import { ReactNode } from "react";

const DARK = "#343a40";
const STEEL = "#adb5bd";
const LIGHT = "#e9ecef";
const PICTURES: ReactNode[] = [
  // Lötkolben
  <>
    <path d="M9 39 18 30l4 4-9 9z" fill="#e8590c" /><path d="m18 30 4 4L37 17l-4-4z" fill="#ffa94d" />
    <path d="m33 13 4 4 3-4-3-3z" fill={STEEL} /><path d="m38 11 5-5-3 7z" fill="#f03e3e" />
    <path d="M42 17q-3 3 0 6t0 6" fill="none" stroke={STEEL} strokeWidth="1.8" strokeLinecap="round" />
  </>,
  // Werkbank
  <>
    <rect x="5" y="25" width="38" height="5" rx="1.5" fill="#c77d3f" /><path d="M8 30h4v13H8zM36 30h4v13h-4z" fill="#8a5426" /><path d="M12 36h24v3H12z" fill="#8a5426" />
    <rect x="9" y="18" width="13" height="7" rx="1" fill="#2f9e44" /><path d="M12 20h3v3h-3zM17 20h3v1.6h-3z" fill={DARK} />
    <path d="M30 25V12l8-5" fill="none" stroke={STEEL} strokeWidth="2.4" strokeLinecap="round" /><path d="m34 5 8 1-3 7z" fill="#ffd43b" />
  </>,
  // 3D-Drucker
  <>
    <path d="M8 6h32v36H8z" fill={DARK} /><path d="M12 10h24v24H12z" fill="#dee2e6" /><path d="M12 16h24v2.5H12z" fill={STEEL} /><path d="M20 14h8v7l-4 4-4-4z" fill="#1c7ed6" />
    <path d="M18 34v-4h12v4zM20 30v-3h8v3z" fill="#f76707" /><circle cx="34" cy="38" r="1.7" fill="#51cf66" /><path d="M12 37h12v2H12z" fill="#868e96" />
  </>,
  // Arbeits-PC
  <>
    <rect x="4" y="9" width="27" height="20" rx="2" fill={DARK} /><rect x="6.5" y="11.5" width="22" height="15" fill="#228be6" /><path d="M9 15h9M9 18.5h13M9 22h6" stroke="#d0ebff" strokeWidth="1.7" />
    <path d="M15 29h5v5h5v2.5H10V34h5z" fill="#868e96" /><rect x="33" y="8" width="11" height="29" rx="1.6" fill="#495057" /><path d="M35.5 12h6M35.5 15.5h6" stroke={STEEL} strokeWidth="1.6" />
    <circle cx="38.5" cy="24" r="3.4" fill="#7048e8" /><circle cx="38.5" cy="24" r="1.2" fill="#fff" /><path d="M6 39h24l2 4H4z" fill={STEEL} />
  </>,
  // Bestückungsautomat
  <>
    <rect x="4" y="33" width="40" height="8" rx="2" fill="#495057" />{[10, 19, 29, 38].map((x) => <circle key={x} cx={x} cy="37" r="2" fill={STEEL} />)}
    <rect x="7" y="28" width="15" height="5" fill="#2f9e44" /><rect x="28" y="28" width="13" height="5" fill="#2f9e44" /><path d="M10 26h4v2h-4z" fill={DARK} />
    <path d="M4 7h40v6H4z" fill="#f59f00" /><path d="M31 13h7v7h-2v4h-3v-4h-2z" fill={STEEL} /><path d="M32 24h5v3h-5z" fill={DARK} />
  </>,
  // Serverschrank
  <>
    <rect x="10" y="4" width="28" height="40" rx="2" fill={DARK} />{[8, 16, 24, 32].map((y, i) => (
      <g key={y}><rect x="13" y={y} width="22" height="6.5" rx="1" fill="#5c636a" /><path d={`M15.5 ${y + 3.2}h9`} stroke={STEEL} strokeWidth="1.5" strokeDasharray="1.5 1.5" /><circle cx="29" cy={y + 3.2} r="1.2" fill={i % 2 ? "#ffd43b" : "#51cf66"} /><circle cx="32.5" cy={y + 3.2} r="1.2" fill="#4dabf7" /></g>
    ))}
  </>,
  // Reinraum
  <>
    <circle cx="24" cy="15" r="10" fill="#f8f9fa" stroke={STEEL} strokeWidth="1.5" /><rect x="16.5" y="11.5" width="15" height="7" rx="3.5" fill="#4dabf7" /><path d="M19 13.500h5" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M9 44c0-11 5-18 15-18s15 7 15 18z" fill="#f8f9fa" stroke={STEEL} strokeWidth="1.5" /><path d="M24 26v18" stroke={STEEL} strokeWidth="1.3" /><circle cx="31" cy="35" r="5" fill="#9775fa" /><path d="M28.5 32.500h5M27 35h8M28.5 37.500h5M31 30v10" stroke="#e5dbff" strokeWidth=".8" />
  </>,
  // Chipfabrik
  <>
    <path d="M4 43V22l10-6v6l10-6v6l10-6h2V6h6v37z" fill="#4c6ef5" /><path d="M36 9h6v3h-6z" fill="#fff" /><path d="M9 28h6v5H9zM20 28h6v5h-6zM31 28h6v5h-6z" fill="#fff3bf" /><path d="M20 37h8v6h-8z" fill={DARK} />
    <path d="M37 4c-3-3 4-3 1-6" fill="none" stroke={STEEL} strokeWidth="2" transform="translate(1 3)" />
  </>,
  // Rechenzentrum
  <>
    <path d="M4 18 24 7l20 11v25H4z" fill="#1098ad" /><path d="M4 18 24 7l20 11v2H4z" fill="#0b7285" />{[9, 19, 29].map((x) => (
      <g key={x}><rect x={x} y="24" width="9" height="19" fill={DARK} />{[27, 31, 35, 39].map((y) => <path key={y} d={`M${x + 1.5} ${y}h6`} stroke={y % 3 ? "#63e6be" : "#ffd43b"} strokeWidth="1.5" />)}</g>
    ))}
  </>,
  // KI-Cluster
  <>
    {[[24, 9, 9, 20], [24, 9, 39, 20], [9, 20, 14, 38], [39, 20, 34, 38], [14, 38, 34, 38], [24, 9, 14, 38], [24, 9, 34, 38], [9, 20, 39, 20], [9, 20, 34, 38], [39, 20, 14, 38]].map((p) => <path key={p.join()} d={`M${p[0]} ${p[1]} ${p[2]} ${p[3]}`} stroke="#da77f2" strokeWidth="1.3" />)}
    {[[24, 9], [9, 20], [39, 20], [14, 38], [34, 38]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="4.5" fill="#9c36b5" stroke="#f3d9fa" strokeWidth="1.2" />)}<circle cx="24" cy="25" r="5.5" fill="#ffd43b" />
  </>,
  // Quantencomputer
  <>
    <path d="M12 4h24v4H12z" fill="#e67700" /><path d="M15 14h18v3.500H15zM18 23h12v3.500H18zM20.5 32h7v3h-7z" fill="#fab005" /><path d="M16 8v6M24 8v6M32 8v6M19.5 17.500V23M28.5 17.500V23M24 17.500V32M22 26.500V32M26 26.500V32" stroke="#f08c00" strokeWidth="1.7" />
    <circle cx="24" cy="40" r="4" fill="#15aabf" /><ellipse cx="24" cy="40" rx="11" ry="3" fill="none" stroke="#66d9e8" strokeWidth="1.5" />
  </>,
  // Orbitalfabrik
  <>
    <path d="M2 46a22 14 0 0 1 44 0z" fill="#1971c2" /><path d="M12 38q6-4 10 0t10 1l3 7H12z" fill="#2f9e44" /><path d="M3 14h14v9H3zM31 14h14v9H31z" fill="#364fc7" /><path d="M7.7 14v9M12.3 14v9M35.7 14v9M40.3 14v9M3 18.500h14M31 18.500h14" stroke="#91a7ff" strokeWidth=".9" />
    <rect x="17" y="10" width="14" height="17" rx="3" fill={LIGHT} stroke={STEEL} /><circle cx="24" cy="18" r="3.5" fill="#ffd43b" /><path d="M24 10V4" stroke={STEEL} strokeWidth="1.6" /><circle cx="24" cy="4" r="1.8" fill="#fa5252" />
  </>,
];
export const DevicePicture = ({ i, size, hidden }: { i: number; size: number; hidden?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden style={{ display: "block", flexShrink: 0, ...(hidden ? { filter: "grayscale(1)", opacity: 0.35 } : {}) }}>{PICTURES[i]}</svg>
);

/** Farben des Prozessors, jede Generation eine andere */
const CHIPS = [["#2b8a3e", "#8ce99a"], ["#1864ab", "#74c0fc"], ["#862e9c", "#e599f7"], ["#c92a2a", "#ffa8a8"], ["#e67700", "#ffe066"], ["#0b7285", "#66d9e8"], ["#343a40", "#ffd43b"]];
const PINS = [58, 74, 90, 106, 122, 138];
/** Der große Prozessor zum Anklicken */
export function Processor({ gen, node }: { gen: number; node: string }) {
  const [base, line] = CHIPS[gen % CHIPS.length];
  return (
    <svg viewBox="0 0 200 200" aria-hidden style={{ display: "block", width: "100%" }}>
      {PINS.map((x) => <path key={x} d={`M${x} 12v176M12 ${x}h176`} stroke="#f0c36d" strokeWidth="6" strokeLinecap="round" />)}
      <rect x="28" y="28" width="144" height="144" rx="12" fill={base} />
      <rect x="28" y="28" width="144" height="144" rx="12" fill="none" stroke="#000" strokeOpacity=".25" strokeWidth="3" />
      <path d="M40 60h18v-14h14M160 60h-18v-14h-14M40 140h18v14h14M160 140h-18v14h-14M40 100h16M160 100h-16" fill="none" stroke={line} strokeWidth="2.5" opacity=".75" />
      <circle cx="42" cy="42" r="4" fill={line} />
      <rect x="58" y="58" width="84" height="84" rx="8" fill="#ced4da" /><path d="M58 66a8 8 0 0 1 8-8h68a8 8 0 0 1 8 8l-84 60z" fill="#fff" opacity=".45" />
      <rect x="58" y="58" width="84" height="84" rx="8" fill="none" stroke="#868e96" strokeWidth="2" />
      <text x="100" y="94" textAnchor="middle" fontSize="21" fontWeight="800" fill="#343a40">LT4</text>
      <text x="100" y="116" textAnchor="middle" fontSize="16" fontWeight="600" fill="#495057">{node}</text>
      <text x="100" y="132" textAnchor="middle" fontSize="10" fill="#495057">GEN {gen + 1}</text>
    </svg>
  );
}
