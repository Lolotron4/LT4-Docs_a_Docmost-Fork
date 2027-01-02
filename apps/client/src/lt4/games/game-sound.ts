// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Soundeffekte der Mini-Games. Alle Klänge entstehen im Browser aus Tönen und Rauschen, es gibt keine Aufnahmen.
import { useEffect, useRef } from "react";
import { IGameState, isShared } from "./games-service";
import { noiseOf } from "./music-player";

/** Ton: Wellenform, Frequenz von–bis. Rauschen: Filter, Filterfrequenz von–bis. Dann Dauer, Lautstärke, Beginn (Sekunden) */
type Layer = [OscillatorType | BiquadFilterType, number, number, number, number, number?];
const SOUNDS = {
  // Bretter, Karten, Würfel
  place: [["sine", 210, 120, 0.09, 0.5], ["bandpass", 1900, 1300, 0.03, 0.5]],
  take: [["sine", 170, 85, 0.13, 0.6], ["bandpass", 1400, 700, 0.07, 0.6]],
  card: [["highpass", 2500, 5200, 0.09, 0.22], ["bandpass", 1500, 900, 0.035, 0.3, 0.07]],
  dice: [["bandpass", 2300, 1900, 0.03, 0.7], ["bandpass", 1700, 1500, 0.03, 0.6, 0.075], ["bandpass", 2600, 2100, 0.03, 0.55, 0.14], ["bandpass", 1900, 1500, 0.03, 0.4, 0.22], ["sine", 240, 170, 0.05, 0.35, 0.29]],
  coin: [["sine", 1320, 1320, 0.07, 0.22], ["sine", 1760, 1760, 0.22, 0.24, 0.06]],
  tick: [["triangle", 900, 700, 0.035, 0.28]],
  key: [["bandpass", 3200, 2600, 0.02, 0.35], ["sine", 320, 240, 0.02, 0.14]],
  // Meldungen
  turn: [["sine", 660, 660, 0.16, 0.24], ["sine", 880, 880, 0.3, 0.24, 0.13]],
  good: [["triangle", 660, 660, 0.09, 0.28], ["triangle", 990, 990, 0.2, 0.28, 0.08]],
  error: [["square", 190, 150, 0.18, 0.13], ["sine", 150, 110, 0.2, 0.3]],
  done: [["triangle", 523, 523, 0.12, 0.26], ["triangle", 659, 659, 0.12, 0.26, 0.09], ["triangle", 784, 784, 0.12, 0.26, 0.18], ["triangle", 1047, 1047, 0.4, 0.28, 0.27]],
  win: [["triangle", 523, 523, 0.16, 0.28], ["triangle", 523, 523, 0.1, 0.26, 0.17], ["triangle", 659, 659, 0.16, 0.28, 0.28], ["triangle", 784, 784, 0.2, 0.28, 0.42], ["triangle", 1047, 1047, 0.7, 0.3, 0.6], ["sine", 1319, 1319, 0.7, 0.14, 0.6], ["sine", 1568, 1568, 0.7, 0.1, 0.6]],
  lose: [["triangle", 392, 392, 0.22, 0.26], ["triangle", 349, 349, 0.22, 0.26, 0.2], ["triangle", 311, 311, 0.22, 0.26, 0.4], ["triangle", 262, 250, 0.7, 0.28, 0.6]],
  count: [["sine", 520, 520, 0.12, 0.3]],
  go: [["sine", 1040, 1040, 0.35, 0.3]],
  // Bewegung
  step: [["bandpass", 700, 500, 0.04, 0.9]],
  push: [["lowpass", 500, 260, 0.13, 0.8], ["sine", 95, 75, 0.1, 0.3]],
  slide: [["bandpass", 900, 1500, 0.09, 0.6]],
  rotate: [["triangle", 420, 620, 0.05, 0.25], ["bandpass", 2400, 1800, 0.02, 0.4, 0.04]],
  drop: [["sine", 190, 60, 0.13, 0.7], ["lowpass", 900, 300, 0.07, 0.6]],
  line: [["triangle", 520, 1040, 0.22, 0.28], ["highpass", 3000, 7000, 0.24, 0.12]],
  bounce: [["triangle", 380, 440, 0.06, 0.3]],
  engine: [["sawtooth", 75, 95, 0.2, 0.2], ["lowpass", 320, 420, 0.2, 0.4]],
  // Treffer
  brick: [["square", 620, 540, 0.06, 0.11], ["bandpass", 2600, 1600, 0.04, 0.4]],
  bumper: [["square", 290, 580, 0.08, 0.13], ["sine", 880, 1175, 0.14, 0.22]],
  ping: [["sine", 1250, 1180, 0.16, 0.2]],
  flipper: [["bandpass", 1100, 650, 0.035, 0.7], ["sine", 130, 90, 0.04, 0.4]],
  clack: [["bandpass", 2900, 2400, 0.022, 0.9], ["sine", 1150, 980, 0.03, 0.2]],
  pocket: [["sine", 220, 85, 0.17, 0.5], ["lowpass", 700, 260, 0.2, 0.5, 0.05]],
  golf: [["bandpass", 1900, 1300, 0.03, 0.9], ["sine", 480, 300, 0.05, 0.3]],
  hole: [["sine", 760, 330, 0.12, 0.3], ["sine", 620, 280, 0.12, 0.26, 0.11], ["triangle", 784, 784, 0.14, 0.24, 0.27], ["triangle", 1047, 1047, 0.35, 0.26, 0.38]],
  pop: [["sine", 420, 950, 0.07, 0.4], ["highpass", 3500, 2500, 0.025, 0.25]],
  stick: [["sine", 300, 210, 0.06, 0.35]],
  pour: [["sine", 340, 620, 0.12, 0.16], ["sine", 420, 780, 0.12, 0.16, 0.1], ["sine", 500, 930, 0.13, 0.16, 0.2], ["bandpass", 900, 1700, 0.32, 0.18]],
  splash: [["bandpass", 1800, 500, 0.35, 0.6], ["sine", 300, 620, 0.12, 0.18, 0.1]],
  eat: [["square", 330, 560, 0.05, 0.12], ["square", 480, 760, 0.06, 0.12, 0.05]],
  powerup: [["triangle", 440, 880, 0.12, 0.26], ["triangle", 660, 1320, 0.2, 0.26, 0.1]],
  claim: [["triangle", 392, 392, 0.08, 0.26], ["triangle", 587, 587, 0.18, 0.28, 0.07]],
  hurt: [["sawtooth", 260, 90, 0.28, 0.2], ["lowpass", 900, 250, 0.16, 0.5]],
  crash: [["lowpass", 2400, 250, 0.35, 0.8], ["square", 170, 55, 0.25, 0.14]],
  boom: [["lowpass", 1300, 90, 0.6, 1], ["sine", 110, 38, 0.45, 0.8]],
  // Schüsse
  launch: [["bandpass", 500, 2400, 0.2, 0.35], ["sine", 240, 520, 0.14, 0.2]],
  cannon: [["lowpass", 1000, 160, 0.25, 0.9], ["sine", 170, 50, 0.22, 0.7]],
  shot: [["bandpass", 2100, 900, 0.045, 0.35], ["square", 520, 210, 0.05, 0.06]],
  scratch: [["highpass", 3400, 4600, 0.08, 0.3], ["bandpass", 1900, 2500, 0.07, 0.25]],
  scan: [["sine", 700, 1400, 0.17, 0.13]],
  beam: [["sawtooth", 1500, 280, 0.2, 0.12], ["sine", 900, 200, 0.2, 0.18]],
  zap: [["highpass", 2600, 5200, 0.11, 0.25], ["sawtooth", 170, 120, 0.11, 0.12]],
} satisfies Record<string, Layer[]>;
export type SoundName = keyof typeof SOUNDS;
export const SOUND_NAMES = Object.keys(SOUNDS) as SoundName[];

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
/** 0 = aus. Gesetzt nur, solange ein Spielfenster offen ist */
let level = 0;
const last = new Map<string, number>();

const wake = () => {
  if (ctx?.state === "suspended" && !document.hidden) void ctx.resume().catch(() => {});
};
/** Schaltet die Klänge ein (Lautstärke 1–100) oder mit 0 aus */
export function setSoundLevel(volume: number) {
  const was = level;
  level = volume;
  if (typeof AudioContext === "undefined") return;
  if (volume && !ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -12;
    limit.ratio.value = 8;
    out.connect(limit).connect(ctx.destination);
  }
  // Das Ohr hört Lautstärke nicht linear
  if (ctx && out) out.gain.setTargetAtTime((volume / 100) ** 2, ctx.currentTime, 0.01);
  if (volume && !was) {
    wake();
    // Browser erlauben Ton erst nach einem Klick oder Tastendruck
    window.addEventListener("pointerdown", wake, true);
    window.addEventListener("keydown", wake, true);
  } else if (!volume && was) {
    window.removeEventListener("pointerdown", wake, true);
    window.removeEventListener("keydown", wake, true);
  }
}
/** Spielt die Schichten eines Klangs ab; auch zum Messen auf einem OfflineAudioContext */
export function renderSound(c: BaseAudioContext, to: AudioNode, name: SoundName, at: number, pitch = 1, gain = 1) {
  for (const [kind, from, till, time, loud, wait = 0] of SOUNDS[name] as Layer[]) {
    const t0 = at + wait;
    const env = c.createGain();
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(loud * gain * 0.7, t0 + Math.min(0.006, time / 4));
    env.gain.exponentialRampToValueAtTime(0.0008, t0 + time);
    env.connect(to);
    let src: AudioScheduledSourceNode;
    if (/pass$/.test(kind)) {
      const noise = c.createBufferSource();
      noise.buffer = noiseOf(c);
      noise.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = kind as BiquadFilterType;
      filter.frequency.setValueAtTime(from * pitch, t0);
      filter.frequency.exponentialRampToValueAtTime(till * pitch, t0 + time);
      noise.connect(filter).connect(env);
      src = noise;
      noise.start(t0, Math.random() * 0.8);
    } else {
      const osc = c.createOscillator();
      osc.type = kind as OscillatorType;
      osc.frequency.setValueAtTime(from * pitch, t0);
      osc.frequency.exponentialRampToValueAtTime(till * pitch, t0 + time);
      osc.connect(env);
      src = osc;
      osc.start(t0);
    }
    src.stop(t0 + time + 0.02);
  }
}
/** pitch 1 = normal, 2 = eine Oktave höher */
export function playSound(name: SoundName, pitch = 1, gain = 1) {
  if (!level || !ctx || !out || ctx.state !== "running" || document.hidden) return;
  const now = performance.now();
  // Viele gleiche Treffer auf einmal klingen sonst nur laut und schrill
  if (now - (last.get(name) ?? -1e9) < 40) return;
  last.set(name, now);
  renderSound(ctx, out, name, ctx.currentTime + 0.003, pitch, gain);
}
/** Spielt etwas, wenn sich value ändert (nicht beim Öffnen) */
export function useSoundOn<T>(value: T, sound: (now: T, before: T) => SoundName | "" | false | null) {
  const before = useRef(value);
  useEffect(() => {
    const old = before.current;
    before.current = value;
    if (old === value) return;
    const name = sound(value, old);
    if (name) playSound(name);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Klang zu einem Eintrag im Verlauf; der erste passende gilt */
const LOG_SOUNDS: [RegExp, SoundName][] = [
  [/: sunk|hits a mine|is bankrupt/, "boom"],
  [/: hit$/, "cannon"],
  [/: water$/, "splash"],
  [/: correct$|finds a pair|has guessed the word|solves the word|solved together|solves text/i, "good"],
  [/: wrong$|cannot move|has to |forgot to|does not crack|is not solved/, "error"],
  [/cracks code|closes a mill|completes|solves level|is solved|has solved|clears field|wins (the )?round|accepts the offer|conquers|summit/, "done"],
  [/takes a piece|hits a checker|sends a pawn|captures/, "take"],
  [/pays|buys|gets|chips|raises|calls$|builds|sells|trades/, "coin"],
  [/closes|has chosen/, "claim"],
];
const CARDS = ["poker", "colors", "stacks", "stages", "elevens", "solitaire", "blackjack", "pairs"];
const DICE = ["ludo", "barricade", "backgammon", "estate", "conquest", "fivedice"];
/** Diese Spiele machen beim Ziehen eigene Klänge */
const OWN = ["pinball", "blocks", "bitbattle", "snake", "bricks", "merge", "crates", "golf", "ports", "typing", "subnets", "cables", "codebreaker", "gaps", "water", "land", "defense", "bubbles", "cipher", "clicker", "planets", "craters", "drawing", "quizduel", "pool", "tycoon", "redphone", "outbreak", "sweep", "march", "runes", "dataworks", "scrap", "scratch", "patterns", "heap", "vault", "coldaisle", "firewall", "post", "starwatch", "dash", "duel", "feud"];
/** Hier spielt jede Person für sich; Meldungen der anderen bleiben still */
const ALONE = ["pinball", "blocks", "bitbattle", "bricks", "merge", "crates", "golf", "ports", "subnets", "cables", "codebreaker", "gaps", "water", "defense", "bubbles", "cipher", "clicker", "sweep", "dataworks", "scratch", "mines", "sudoku", "solitaire", "typing", "scrap", "patterns", "heap", "vault", "coldaisle", "post", "dash"];

/** Gemeinsame Klänge aller Spiele: Zug, Würfel, Verlauf, „Du bist dran“, Ende */
export function stateSounds(now: IGameState, before: IGameState): SoundName[] {
  const { game, seat, view } = now;
  const old = before.game;
  if (game.seq === old.seq && game.status === old.status) return [];
  // Nur andere Figuren ausgesucht, niemand hat gezogen
  if (game.status === old.status && game.seats.some((s, i) => s.look !== old.seats[i]?.look)) return [];
  if (old.status === "running" && game.status === "finished") {
    const won = game.result?.winners ?? [];
    if (game.seats.length === 1) return ["done"];
    if (isShared(game) && won.some((i) => !game.seats[i].bot)) return ["win"];
    return [seat === null || !won.length ? "done" : won.includes(seat) ? "win" : "lose"];
  }
  if (game.status !== "running") return [];
  const out: SoundName[] = [];
  const own = OWN.includes(game.game);
  const [a, b]: { s: number | null; k: string }[][] = [before.view?.log ?? [], view?.log ?? []];
  // Der Verlauf ist begrenzt: bei gleicher Länge zählt nur ein neuer letzter Eintrag
  const fresh = b.length > a.length ? b.slice(a.length) : JSON.stringify(b[b.length - 1]) !== JSON.stringify(a[a.length - 1]) ? b.slice(-1) : [];
  const heard = fresh.filter((e) => !ALONE.includes(game.game) || e.s === seat || e.s === null);
  const found = LOG_SOUNDS.find(([re]) => heard.some((e) => re.test(e.k)));
  const rolled = (v: any) => JSON.stringify([v?.dice, v?.shown, v?.rolls]);
  if (DICE.includes(game.game) && rolled(view) !== rolled(before.view) && (view.dice || view.shown)) out.push("dice");
  if (found) out.push(found[1]);
  else if (!out.length && !own && old.status === "running") out.push(CARDS.includes(game.game) ? "card" : ["mines", "sudoku", "hangman", "categories"].includes(game.game) ? "tick" : "place");
  const mine = (s: IGameState) => s.seat !== null && s.game.status === "running" && s.game.active.length === 1 && s.game.active[0] === s.seat;
  if (game.seats.length > 1 && !ALONE.includes(game.game) && mine(now) && !mine(before)) out.push("turn");
  return out;
}
export function useStateSounds(state: IGameState) {
  const before = useRef(state);
  useEffect(() => {
    const list = stateSounds(state, before.current);
    before.current = state;
    if (!list.length) return;
    const [first, ...rest] = list;
    playSound(first);
    // Läuft auch beim nächsten Zug weiter; nach dem Schließen sorgt setSoundLevel(0) für Stille
    rest.forEach((x, i) => window.setTimeout(() => playSound(x), 260 * (i + 1)));
  }, [state]);
}
