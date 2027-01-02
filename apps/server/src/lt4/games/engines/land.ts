// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Grenzgänger": Gebiet umrunden und dazugewinnen. Schritte rechnet lib/arcade/land.
import { copyLand, landCounts, landGone, landOver, landPercent, landTicks, landTime, LandTurn, LandWorld, newLandWorld, runLand } from '@docmost/editor-ext';
import { index } from '../types';
import { roundsEngine } from './rounds';

export const land = roundsEngine<LandWorld, LandTurn>({
  id: 'land',
  max: 8,
  options: { computers: [3, 0, 1, 2, 5], minutes: [2, 1, 3, 5], speed: ['normal', 'slow', 'fast'], rounds: [1, 3, 0] },
  world: (seed, players, computers, o) => newLandWorld(seed, players, computers, String(o.speed), Number(o.minutes) * 60),
  copy: copyLand,
  run: runLand,
  over: landOver,
  ticks: (_w, ms, o) => landTicks(String(o.speed), ms),
  time: (w, tick) => landTime(w.speed, tick),
  leave: landGone,
  can: (w, seat) => !w.runners[seat].gone,
  input: (m) => ({ d: index(m.d, 4) }),
  single: true,
  points: (w, players) => landCounts(w).slice(0, players).map(landPercent),
});
