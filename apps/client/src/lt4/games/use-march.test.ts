// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MarchOrder, MarchSetup, MarchWorld, newMarch, packMarch, runMarch } from "@docmost/editor-ext";
import { MarchView, useMarch } from "./use-march";

const set: MarchSetup = { seed: 11, kind: "continent", size: "small", humans: 2, nations: 3, tribes: 5, level: "hard", mode: "ffa", goal: 95, minutes: 10, rockets: true, homes: [40 * 150 + 50, 55 * 150 + 95] };
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["Date", "performance"] });
  vi.setSystemTime(0);
});
afterEach(() => void vi.useRealTimers());

it("bleibt trotz verspäteter Befehle und neuer Grundstände beim Stand des Servers", async () => {
  const server = newMarch(set);
  const all: MarchOrder[] = [];
  let base: { text: string; w: MarchWorld } | null = null;
  const view = (): MarchView => ({
    set, id: "x", started: true, tick: 0, at: 0, rate: 1, base: base?.text ?? null, baseAt: base?.w.t ?? 0, orders: all.filter((o) => o.n > (base?.w.done ?? 0)), count: all.length, ready: [], gone: [], out: [], until: null, end: null,
  });
  let hook!: ReturnType<typeof useMarch>;
  let shown = view();
  const Probe = () => {
    hook = useMarch(shown, 0);
    return null;
  };
  const root = createRoot(document.createElement("div"));
  const draw = () => act(async () => root.render(createElement(Probe)));
  await draw();
  let checks = 0;
  for (let t = 1; t <= 700; t++) {
    vi.setSystemTime(t * 100);
    if (t % 40 === 7) all.push({ n: all.length + 1, k: t + 2, s: t % 3 ? 0 : 1, t: "go", c: set.homes[t % 2], p: 45 });
    if (t % 90 === 30) all.push({ n: all.length + 1, k: t + 2, s: 0, t: "build", b: "city", c: set.homes[0] });
    runMarch(server, all, t);
    if (t % 200 === 0) base = { text: packMarch(server), w: { ...server } };
    // Neuigkeiten kommen im Browser erst sieben Schritte später an, einmal fällt die Verbindung länger aus
    if ((t % 40 === 14 || t % 90 === 37 || t % 200 === 7) && !(t > 340 && t < 460)) {
      shown = view();
      await draw();
    }
    hook.advance();
    if (t % 40 === 30 && t % 10 === 0 && !(t > 340 && t < 480)) {
      checks++;
      expect(packMarch(hook.world.current)).toBe(packMarch(server));
    }
  }
  expect(checks).toBeGreaterThan(10);
  await act(async () => root.unmount());
});
