// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { useEffect, useRef } from "react";
import { drawBase, prepareCanvas } from "./nb-draw";

/** Kleines Bild der Unterlage eines Instruments */
export default function NbTile({ instrument, size = 18 }: { instrument: number; size?: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const c = prepareCanvas(ref.current, size, size);
    if (!c) return;
    c.clearRect(0, 0, size, size);
    drawBase(c, 0, 0, size, size, instrument);
  }, [instrument, size]);
  return <canvas ref={ref} style={{ flexShrink: 0 }} aria-hidden />;
}
