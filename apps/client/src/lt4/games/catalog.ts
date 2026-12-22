// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spieleliste: Namen, Symbole, Suchwörter und Einstellungen. Namen und Grafiken sind eigene.
export interface OptionDef {
  key: string;
  label: string;
  /** Reihenfolge = Anzeige; der erste Wert ist Standard */
  values?: { value: string | number | boolean; label: string }[];
  /** Freitext */
  text?: { placeholder: string; max: number };
}
export interface GameInfo {
  id: string;
  name: string;
  icon: string;
  about: string;
  players: [number, number];
  bots: boolean;
  /** zusätzliche Suchwörter, damit man das Spiel auch unter bekannten Namen findet */
  search: string;
  options?: OptionDef[];
}
const v = (value: string | number | boolean, label = String(value)) => ({ value, label });
const YES_NO = (yes: string, no: string) => [v(true, yes), v(false, no)];
const ROUNDS: OptionDef = { key: "rounds", label: "Rounds", values: [v(1), v(3), v(5)] };

export const GAMES: GameInfo[] = [
  { id: "chess", name: "Chess", icon: "♞", about: "Checkmate the king", players: [2, 2], bots: true, search: "schach chess" },
  { id: "checkers", name: "Checkers", icon: "⛂", about: "Jump over all enemy pieces", players: [2, 2], bots: true, search: "dame checkers draughts" },
  { id: "mill", name: "Nine Men's Morris", icon: "⊞", about: "Three in a row takes a piece", players: [2, 2], bots: true, search: "mühle muehle mill morris" },
  { id: "backgammon", name: "Backgammon", icon: "🎲", about: "Race your checkers home", players: [2, 2], bots: true, search: "backgammon" },
  { id: "barricade", name: "Barrier Peak", icon: "⛰️", about: "Climb the summit past the barriers", players: [2, 4], bots: true, search: "malefiz barricade sperrstein" },
  {
    id: "conquest", name: "World Realm", icon: "🗺️", about: "Conquer territories with armies", players: [2, 6], bots: true, search: "risiko risk weltenreich",
    options: [{ key: "goal", label: "Goal", values: [v(80, "80 % of the territories"), v(60, "60 % of the territories (short)"), v(100, "The whole world (long)")] }],
  },
  { id: "pool", name: "Pool billiards", icon: "🎱", about: "8-ball with real physics", players: [2, 2], bots: true, search: "pool billard billiard 8-ball" },
  { id: "connect4", name: "Four in a Row", icon: "🔴", about: "Drop discs, connect four", players: [2, 2], bots: true, search: "vier gewinnt connect four" },
  {
    id: "ludo", name: "Kicked Out!", icon: "🏠", about: "Bring all four pawns home", players: [2, 8], bots: true, search: "mensch ärgere dich nicht aergere ludo rausgeworfen",
    options: [{ key: "board", label: "Board size", values: [v("auto", "Fits the number of players"), v(4, "4 colors"), v(6, "6 colors"), v(8, "8 colors")] }],
  },
  {
    id: "battleship", name: "Battleships", icon: "🚢", about: "Find and sink the hidden fleet", players: [2, 2], bots: true, search: "schiffe versenken battleship",
    options: [
      { key: "fleet", label: "Fleet", values: [v("normal", "5 ships"), v("large", "10 ships")] },
      { key: "again", label: "After a hit", values: YES_NO("Shoot again", "The other side's turn") },
    ],
  },
  {
    id: "pairs", name: "Find the Pairs", icon: "🃏", about: "Turn over cards and remember them", players: [1, 8], bots: true, search: "memory paare finden",
    options: [{ key: "pairs", label: "Pairs", values: [v(18), v(12), v(24), v(32)] }],
  },
  {
    id: "poker", name: "Poker", icon: "♠️", about: "Texas Hold'em with play chips", players: [2, 8], bots: true, search: "poker texas holdem",
    options: [
      { key: "chips", label: "Starting chips", values: [v(1000), v(500), v(2000)] },
      { key: "hands", label: "Hands", values: [v(15), v(10), v(25), v(0, "Until one person has all chips")] },
    ],
  },
  {
    id: "colors", name: "Color Whirl", icon: "🌀", about: "Match color or number, get rid of your cards", players: [2, 8], bots: true, search: "uno mau mau farbwirbel",
    options: [ROUNDS, { key: "stack", label: "Penalty cards", values: YES_NO("Can be passed on", "Draw right away") }],
  },
  {
    id: "stacks", name: "Stack Run", icon: "📚", about: "Empty your stockpile first", players: [2, 6], bots: true, search: "skip-bo skipbo stapellauf",
    options: [{ key: "size", label: "Stockpile", values: [v(10), v(15), v(20), v(30)] }],
  },
  {
    id: "stages", name: "Ten Stages", icon: "🏁", about: "Complete stage after stage with sets and runs", players: [2, 6], bots: true, search: "phase 10 zehn etappen",
    options: [{ key: "stages", label: "Length", values: [v(5, "5 stages (short)"), v(10, "10 stages")] }],
  },
  {
    id: "solitaire", name: "Solitaire", icon: "♣️", about: "Alone or as a race with the same cards", players: [1, 8], bots: false, search: "solitär solitaer klondike patience",
    options: [{ key: "draw", label: "Cards per draw", values: [v(1, "1 card"), v(3, "3 cards")] }],
  },
  { id: "elevens", name: "Row of Elevens", icon: "1️⃣", about: "Build rows starting from the 11", players: [2, 6], bots: true, search: "elfer raus elferreihe" },
  {
    id: "categories", name: "City Country River", icon: "✍️", about: "Find words with one letter against the clock", players: [2, 8], bots: false, search: "stadt land fluss",
    options: [
      { key: "categories", label: "Categories (separated by commas)", text: { placeholder: "City, Country, River, Name, Animal, Profession", max: 300 } },
      { key: "rounds", label: "Rounds", values: [v(5), v(3), v(8), v(10)] },
      { key: "limit", label: "Time per round", values: [v(120, "2 minutes"), v(60, "1 minute"), v(90, "90 seconds"), v(180, "3 minutes"), v(0, "No limit")] },
    ],
  },
  {
    id: "hangman", name: "Hangman", icon: "🪢", about: "Guess the word letter by letter", players: [1, 8], bots: true, search: "galgenmännchen galgenmaennchen",
    options: [
      { key: "source", label: "Words", values: [v("players", "Players take turns choosing"), v("list", "From the word list")] },
      { key: "lang", label: "Language of the word list", values: [v("de", "German"), v("en", "English")] },
      { key: "rounds", label: "Rounds per person", values: [v(1), v(2), v(3)] },
    ],
  },
  {
    id: "sudoku", name: "Sudoku", icon: "🔢", about: "Alone, as a race or together", players: [1, 8], bots: false, search: "sudoku sudoko",
    options: [
      { key: "level", label: "Difficulty", values: [v("easy", "Easy"), v("medium", "Medium"), v("hard", "Hard")] },
      { key: "mode", label: "Game mode", values: [v("race", "Race: same puzzle for everyone"), v("coop", "Together on one board")] },
      { key: "help", label: "Mistakes", values: YES_NO("Show right away", "Do not show") },
    ],
  },
  { id: "tictactoe", name: "Tic-Tac-Toe", icon: "⭕", about: "Three in a row on nine fields", players: [2, 2], bots: true, search: "tictactoe tic tac toe drei gewinnt xo", options: [ROUNDS] },
];
const byId = new Map(GAMES.map((g) => [g.id, g]));
export const gameInfo = (id: string): GameInfo | undefined => byId.get(id);

/** Spielfarben der Plätze 0–7, gut unterscheidbar; dazu steht überall die Platznummer oder der Name. */
export const SEAT_COLORS = ["#e03131", "#1971c2", "#2f9e44", "#f08c00", "#9c36b5", "#0c8599", "#e64980", "#5c4033"];
