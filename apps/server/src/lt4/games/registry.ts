// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Alle Mini-Games. Neues Spiel: Regel-Datei in engines/ schreiben und hier eintragen,
// dazu Brett und Regeltext im Client (apps/client/src/lt4/games).
import { GameEngine, GameError, GameOptions } from './types';
import { chess } from './engines/chess';
import { checkers } from './engines/checkers';
import { mill } from './engines/mill';
import { backgammon } from './engines/backgammon';
import { barricade } from './engines/barricade';
import { conquest } from './engines/conquest';
import { pool } from './engines/pool';
import { connect4 } from './engines/connect4';
import { ludo } from './engines/ludo';
import { battleship } from './engines/battleship';
import { pairs } from './engines/pairs';
import { poker } from './engines/poker';
import { colors } from './engines/colors';
import { stacks } from './engines/stacks';
import { stages } from './engines/stages';
import { solitaire } from './engines/solitaire';
import { elevens } from './engines/elevens';
import { categories } from './engines/categories';
import { hangman } from './engines/hangman';
import { tictactoe } from './engines/tictactoe';
import { sudoku } from './engines/sudoku';
import { estate } from './engines/estate';
import { mines } from './engines/mines';
import { pinball } from './engines/pinball';
import { blocks } from './engines/blocks';
import { bitbattle } from './engines/bitbattle';
import { drawing } from './engines/drawing';
import { snake } from './engines/snake';
import { bricks } from './engines/bricks';
import { quizduel } from './engines/quizduel';
import { cables } from './engines/cables';
import { merge } from './engines/merge';
import { crates } from './engines/crates';
import { codebreaker } from './engines/codebreaker';
import { fivedice } from './engines/fivedice';
import { reversi } from './engines/reversi';
import { dots } from './engines/dots';
import { golf } from './engines/golf';
import { subnets } from './engines/subnets';
import { ports } from './engines/ports';
import { typing } from './engines/typing';
import { blackjack } from './engines/blackjack';
import { craters } from './engines/craters';
import { gaps } from './engines/gaps';
import { water } from './engines/water';
import { land } from './engines/land';
import { defense } from './engines/defense';
import { bubbles } from './engines/bubbles';
import { cipher } from './engines/cipher';
import { planets } from './engines/planets';
import { clicker } from './engines/clicker';
import { dataworks } from './engines/dataworks';
import { tycoon } from './engines/tycoon';
import { redphone } from './engines/redphone';
import { outbreak } from './engines/outbreak';
import { sweep } from './engines/sweep';
import { dash } from './engines/dash';
import { march } from './engines/march';
import { runes } from './engines/runes';
import { scrap } from './engines/scrap';
import { scratch } from './engines/scratch';
import { vault } from './engines/vault';
import { patterns } from './engines/patterns';
import { heap } from './engines/heap';
import { coldaisle } from './engines/coldaisle';
import { firewall } from './engines/firewall';
import { post } from './engines/post';
import { starwatch } from './engines/starwatch';
import { duel } from './engines/duel';
import { feud } from './engines/feud';

export const GAMES: GameEngine[] = [
  chess, checkers, mill, backgammon, barricade, conquest, pool, connect4, ludo, battleship,
  pairs, poker, colors, stacks, stages, solitaire, elevens, categories, hangman, sudoku,
  tictactoe, estate, mines, pinball, blocks, bitbattle, drawing, snake, bricks, quizduel, cables,
  merge, crates, codebreaker, fivedice, reversi, dots, golf, subnets, ports, typing,
  blackjack, craters, gaps, water, land, defense, bubbles, cipher, planets, clicker, tycoon, redphone, outbreak, sweep, march, runes, dataworks, scrap, scratch, patterns, heap, vault, coldaisle, firewall, post, starwatch, dash, duel, feud,
];
const byId = new Map(GAMES.map((g) => [g.id, g]));
export const GAME_IDS = GAMES.map((g) => g.id);

/** Test-Images hatten Spiele, die diese Version nicht kennt. Ihre Zeilen bleiben liegen und werden übergangen. */
export const hasEngine = (id: string) => byId.has(id);

export function engineOf(id: string): GameEngine {
  const e = byId.get(id);
  if (!e) throw new GameError('Unknown game');
  return e;
}

/** Nur bekannte Optionen mit erlaubten Werten; alles andere wird Standard. */
export function cleanOptions(e: GameEngine, raw: unknown): GameOptions {
  const input = (raw ?? {}) as Record<string, unknown>;
  const out: GameOptions = {};
  for (const [k, values] of Object.entries(e.options ?? {})) {
    out[k] = values.find((v) => v === input[k]) ?? values[0];
  }
  for (const [k, max] of Object.entries(e.textOptions ?? {})) {
    out[k] = typeof input[k] === 'string' ? (input[k] as string).trim().slice(0, max) : '';
  }
  return out;
}
