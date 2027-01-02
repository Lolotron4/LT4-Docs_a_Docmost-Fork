// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Planetenschwarm": Schiffe schicken und Planeten erobern. Schritte rechnet lib/arcade/planets.
import {
  copyPlanets, newPlanetWorld, PLANET_SHARES, PLANET_TICK, planetAlive, PlanetOrder, planetsBest, planetsGone, planetsOver, planetTicks, PlanetWorld, runPlanets,
} from '@docmost/editor-ext';
import { fail, index } from '../types';
import { roundsEngine } from './rounds';

export const planets = roundsEngine<PlanetWorld, PlanetOrder>({
  id: 'planets',
  max: 6,
  options: { computers: [1, 0, 2, 3], level: ['medium', 'easy', 'hard'], size: ['medium', 'small', 'large'], rounds: [1, 3, 0] },
  // Allein braucht es mindestens einen Gegner
  world: (seed, players, computers, o) => newPlanetWorld(seed, players, players === 1 ? Math.max(1, computers) : computers, String(o.size), String(o.level)),
  copy: copyPlanets,
  run: runPlanets,
  over: planetsOver,
  ticks: (_w, ms) => planetTicks(ms),
  time: (_w, tick) => tick * PLANET_TICK,
  leave: planetsGone,
  can: planetAlive,
  input(m, w) {
    if (!Array.isArray(m.from) || !m.from.length || m.from.length > w.planets.length || !PLANET_SHARES.includes(m.p)) fail();
    return { from: m.from.map((i: unknown) => index(i, w.planets.length)), to: index(m.to, w.planets.length), p: m.p };
  },
  single: false,
  points(w, players) {
    const top = planetsBest(w);
    return Array.from({ length: players }, (_, i) => (top.includes(i) ? 1 : 0));
  },
});
