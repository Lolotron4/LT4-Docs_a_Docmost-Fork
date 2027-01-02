// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Laufen im Rundgang von "Kaltgang", ohne Bild (kein WebGL in den Tests).
import { describe, expect, it } from "vitest";
import { caApply, caKindIndex, caLoad, newCaSave } from "@docmost/editor-ext";
import { ColdScene } from "./coldaisle-scene";

/** Garage 8 × 6 mit einer Reihe Racks bei y = 2, x = 2 bis 5 */
function walker(x: number, z: number, yaw = 0) {
  const world = caLoad(newCaSave(1));
  world.s.cash = 1e9;
  for (const at of [2, 3, 4, 5]) caApply(world, ["b", 0, caKindIndex("rack"), at, 2, 1]);
  const me = { x, z, yaw, pitch: 0 };
  return Object.assign(Object.create(ColdScene.prototype) as ColdScene, { world, me, speed: { x: 0, z: 0 }, spin: 0, stride: 0, sway: 0, calm: false } as object);
}
const run = (s: ColdScene, seconds: number, hz: number, forward: number, side = 0, fast = false) => {
  for (let i = 0; i < Math.round(seconds * hz); i++) s.walk(forward, side, 0, 1 / hz, fast);
};
/** Abstand zur ganzen Rackreihe */
const outside = (s: ColdScene) => Math.hypot(s.me.x - Math.max(2, Math.min(6, s.me.x)), s.me.z - Math.max(2, Math.min(3, s.me.z))) > 0.22;

describe("Kaltgang: Laufen", () => {
  it("läuft weich an und steht nach dem Loslassen gleich wieder", () => {
    const s = walker(1, 5.5);
    s.walk(1, 0, 0, 1 / 60, false);
    expect(5.5 - s.me.z).toBeLessThan(0.02);
    run(s, 0.5, 60, 1);
    const at = s.me.z;
    run(s, 1, 60, 0);
    expect(at - s.me.z).toBeGreaterThan(0.05);
    expect(at - s.me.z).toBeLessThan(0.35);
    const still = s.me.z;
    run(s, 0.2, 60, 0);
    expect(s.me.z).toBe(still);
  });

  it("ist mit 30 und 144 Bildern pro Sekunde gleich schnell, schräg nicht schneller", () => {
    const way = (hz: number, side: number) => {
      const s = walker(1, 5.5);
      run(s, 1, hz, 1, side);
      return Math.hypot(s.me.x - 1, s.me.z - 5.5);
    };
    expect(Math.abs(way(30, 0) - way(144, 0))).toBeLessThan(0.08);
    expect(way(60, 1)).toBeLessThan(way(60, 0) + 0.01);
  });

  it("gleitet an einer Rackreihe entlang und um die Ecke, ohne hängen zu bleiben oder hineinzulaufen", () => {
    // Schräg gegen die Front: Blick nach links oben
    const s = walker(5.5, 3.6, Math.PI / 4);
    for (let i = 0; i < 180; i++) {
      s.walk(1, 0, 0, 1 / 60, false);
      expect(outside(s)).toBe(true);
    }
    expect(s.me.x).toBeLessThan(1.8);
    expect(s.me.z).toBeLessThan(2);
  });

  it("läuft auch bei wenigen Bildern nicht durch Racks oder Wände", () => {
    const s = walker(4, 4.5);
    run(s, 3, 10, 1, 0, true);
    expect(s.me.z).toBeGreaterThan(3.2);
    run(s, 3, 10, -1, 0, true);
    expect(s.me.z).toBeLessThanOrEqual(6 - 0.23);
  });

  it("wer von einem Gerät überbaut wurde, kommt heraus", () => {
    const s = walker(3.5, 2.5);
    run(s, 1.5, 60, -1);
    expect(s.me.z).toBeGreaterThan(3.2);
  });
});
