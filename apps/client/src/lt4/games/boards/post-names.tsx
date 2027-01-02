// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Paketpost": Texte und Schilder. Namen sind Übersetzungsschlüssel.
import { useTranslation } from "react-i18next";
import { ipText, netLast, PostGate, postRobotEvery, PostRun, postUp, PostUp } from "@docmost/editor-ext";

/** Aufgabe der Schicht: Überschrift und Tipp */
export const KINDS: Record<string, [string, string]> = {
  nets: ["Sort by network", "Compare the start of the address with the signs. With /24 the first three numbers must match."],
  ports: ["Sort by service", "Only the port counts now. The address does not matter."],
  both: ["Network and service", "First find the network, then the port. Both must fit."],
  split: ["Split networks", "The networks are smaller than /24. Now the last number decides: /25 is 128 addresses in size, /26 is 64, /27 is 32 and /28 is 16."],
  half: ["Half networks and services", "The last number decides on the half: up to 127 or from 128. Then the port counts."],
  ranges: ["Port ranges", "Well-known ports end at 1023, registered ones at 49151. Everything above is dynamic."],
  private: ["Private or Internet?", "Private are 10.x.x.x, 172.16.x.x to 172.31.x.x and 192.168.x.x. Everything else goes to the Internet."],
  route: ["The smallest network wins", "Several signs fit one address. As in a router, the longest prefix counts. What fits nowhere takes the default route."],
};
export const UPS: Record<PostUp, { icon: string; name: string; text: string; n?: (stage: number) => number }> = {
  brake: { icon: "🐢", name: "Slower belts", text: "Packets arrive more slowly and stay on the belt longer." },
  robot: { icon: "🤖", name: "Sorting robot", text: "The robot sorts one in {{n}} packets for you.", n: postRobotEvery },
  shield: { icon: "🛡️", name: "Insurance", text: "Mistakes per shift that cost no life: {{n}}.", n: (k) => k },
  plates: { icon: "🔎", name: "Clear signs", text: "The signs also show address ranges and port numbers." },
  streak: { icon: "🎟️", name: "Bonus stamps", text: "A long streak multiplies your points by up to {{n}}.", n: (k) => 3 + k },
  tips: { icon: "⚡", name: "Express tips", text: "Express packets come more often and count {{n}} times.", n: (k) => 2 + k },
  stop: { icon: "✋", name: "Second lever", text: "Emergency stops per shift: {{n}}.", n: (k) => 1 + k },
  heart: { icon: "❤️", name: "Extra life", text: "One more life, right away." },
  bonus: { icon: "🪙", name: "Tip jar", text: "100 points, right away." },
};
export function useUpText() {
  const { t } = useTranslation();
  return (r: PostRun, k: PostUp) => t(UPS[k].text, { n: UPS[k].n?.(postUp(r, k) + 1) });
}

/** Adressbereich; hinten nur die Zahlen, die sich ändern: 10.4.5.64 – .127 */
export function rangeText(net: number, len: number): string {
  const [a, b] = [ipText(net), ipText(netLast(net, len))].map((x) => x.split("."));
  const same = a.findIndex((x, i) => x !== b[i]);
  return `${a.join(".")} – ${same > 0 ? "." : ""}${b.slice(Math.max(0, same)).join(".")}`;
}
export interface Plate {
  /** große Zeilen und kleine Zeilen */
  main: string[];
  small: string[];
}
/** Beschriftung eines Rohrs. full = mit Adressbereich und Portnummer */
export function usePlate() {
  const { t } = useTranslation();
  return (g: PostGate, full: boolean): Plate => {
    if (g.ttl) return { main: ["TTL 0"], small: [t("Expired: discard")] };
    const out: Plate = { main: [], small: [] };
    if (g.len === 0) {
      out.main.push(t("Everything else"));
      out.small.push("0.0.0.0/0");
    } else if (g.len !== undefined) {
      out.main.push(`${ipText(g.net!)}/${g.len}`);
      if (full) out.small.push(rangeText(g.net!, g.len));
    }
    if (g.ports) {
      const [from, to] = g.ports;
      const name = from === to ? g.name! : t(g.name!);
      out.main.push(name);
      if (full) out.small.push(from === to ? `${t("Port")} ${from}` : `${from} – ${to}`);
    }
    return out;
  };
}
/** Kurz in einer Zeile, immer mit Portnummer und Bereich, für die Lösung */
export function useSolution() {
  const plate = usePlate();
  return (g: PostGate) => {
    const { main, small } = plate(g, true);
    return `${main.join(" + ")} (${small.join(", ")})`;
  };
}
