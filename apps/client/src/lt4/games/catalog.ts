// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spieleliste: Namen, Symbole, Suchwörter und Einstellungen. Namen und Grafiken sind eigene.
import { ONE_DEVICE } from "./place";

export interface OptionDef {
  key: string;
  label: string;
  /** Reihenfolge = Anzeige; der erste Wert ist Standard */
  values?: { value: string | number | boolean; label: string }[];
  /** Freitext */
  text?: { placeholder: string; max: number };
  /** Seiten aussuchen (Kennungen mit Komma getrennt), höchstens so viele */
  pages?: number;
  /** nur zeigen, wenn eine andere Einstellung passt */
  when?: (options: Record<string, string | number | boolean>) => boolean;
}
export interface GameInfo {
  id: string;
  name: string;
  icon: string;
  about: string;
  players: [number, number];
  bots: boolean;
  /** Zu mehreren an einem Gerät spielbar; "hidden" = verdeckte Karten, vor dem Weitergeben wird abgedeckt. Wie im Server (engines/*) */
  local?: "open" | "hidden";
  /** Farben der beiden Seiten, wenn sie nicht den Platzfarben entsprechen */
  sides?: [string, string];
  /** zusätzliche Suchwörter, damit man das Spiel auch unter bekannten Namen findet */
  search: string;
  /** Spielstände lassen sich speichern und laden */
  saves?: boolean;
  /** Läuft auch bei geschlossenem Fenster weiter und jede Person für sich: kein „Du bist dran“, keine Bedenkzeit */
  idle?: boolean;
  /** Vollbild, das wirklich mehr zeigt: "wide" braucht die ganze Breite, bei "tall" bleibt neben dem Brett Platz */
  full?: "wide" | "tall";
  options?: OptionDef[];
}
const v = (value: string | number | boolean, label = String(value)) => ({ value, label });
const YES_NO = (yes: string, no: string) => [v(true, yes), v(false, no)];
/** Echte Würfel auf dem Tisch: Das Ergebnis wird eingetippt */
const DICE: OptionDef = { key: "dice", label: "Dice", values: [v("app", "The app rolls"), v("own", "Real dice (enter the result)")] };
/** Endlos-Modus: überall der Wert 0, es geht weiter, bis man selbst aufhört */
const ENDLESS = v(0, "Endless");
/** Für Spiele, bei denen eine Partie sonst aus genau einem Rätsel besteht */
const SERIES: OptionDef = { key: "series", label: "Length", values: [v(1, "One game"), v(0, "Endless: one after the other")] };
const LEVELS = [v("easy", "Easy"), v("medium", "Medium"), v("hard", "Hard")];
const ROUNDS: OptionDef = { key: "rounds", label: "Rounds", values: [v(1), v(3), v(5)] };

export const GAMES: GameInfo[] = [
  { id: "chess", sides: ["White", "Black"], full: "tall", name: "Chess", icon: "♞", about: "Checkmate the king", players: [2, 2], bots: true, local: "open", search: "schach chess" },
  { id: "checkers", sides: ["White", "Black"], full: "tall", name: "Checkers", icon: "⛂", about: "Jump over all enemy pieces", players: [2, 2], bots: true, local: "open", search: "dame checkers draughts" },
  { id: "mill", full: "tall", name: "Nine Men's Morris", icon: "⊞", about: "Three in a row takes a piece", players: [2, 2], bots: true, local: "open", search: "mühle muehle mill morris" },
  { id: "backgammon", full: "wide", name: "Backgammon", icon: "🎲", about: "Race your checkers home", players: [2, 2], bots: true, local: "open", search: "backgammon", options: [DICE] },
  {
    id: "barricade", full: "wide", name: "Summit Storm", icon: "⛰️", about: "Climb the summit past the barriers", players: [2, 4], bots: true, local: "open", search: "malefiz barricade sperrstein gipfelsturm",
    options: [{ key: "pawns", label: "Pawns needed on the summit", values: [v(1, "1 pawn"), v(2, "2 pawns"), v(3, "3 pawns"), v(5, "All 5 pawns (long)")] }, DICE],
  },
  {
    id: "conquest", full: "wide", name: "World Realm", icon: "🗺️", about: "Conquer territories with armies", players: [2, 6], bots: true, local: "open", search: "risiko risk weltenreich",
    options: [
      {
        key: "map", label: "World map",
        values: [
          v("classic", "Five Realms (24 territories)"), v("valley", "Small Valley (15, quick)"), v("ring", "Ring World (26)"),
          v("islands", "Island Realm (30, many sea routes)"), v("continent", "Great Continent (42, long)"),
        ],
      },
      { key: "goal", label: "Goal", values: [v(80, "80 % of the territories"), v(60, "60 % of the territories (short)"), v(100, "The whole world (long)")] },
      DICE,
    ],
  },
  { id: "pool", full: "wide", name: "Pool billiards", icon: "🎱", about: "8-ball with real physics", players: [2, 2], bots: true, search: "pool billard billiard 8-ball" },
  { id: "connect4", full: "tall", name: "Four in a Row", icon: "🔴", about: "Drop discs, connect four", players: [2, 2], bots: true, local: "open", search: "vier gewinnt connect four" },
  {
    id: "ludo", full: "tall", name: "Ludo", icon: "🏠", about: "Bring all four pawns home", players: [2, 8], bots: true, local: "open", search: "mensch ärgere dich nicht aergere ludo rausgeworfen",
    options: [{ key: "board", label: "Board size", values: [v("auto", "Fits the number of players"), v(4, "4 colors"), v(6, "6 colors"), v(8, "8 colors")] }, DICE],
  },
  {
    id: "battleship", full: "wide", name: "Battleships", icon: "🚢", about: "Find and sink the hidden fleet", players: [2, 2], bots: true, local: "hidden", search: "schiffe versenken battleship",
    options: [
      { key: "fleet", label: "Fleet", values: [v("normal", "5 ships"), v("large", "10 ships")] },
      { key: "again", label: "After a hit", values: YES_NO("Shoot again", "The other side's turn") },
    ],
  },
  {
    id: "pairs", full: "wide", name: "Find the Pairs", icon: "🃏", about: "Turn over cards and remember them", players: [1, 8], bots: true, local: "open", search: "memory paare finden",
    options: [{ key: "pairs", label: "Pairs", values: [v(18), v(12), v(24), v(32)] }],
  },
  {
    id: "poker", full: "wide", name: "Poker", icon: "♠️", about: "Texas Hold'em with play chips", players: [2, 8], bots: true, local: "hidden", search: "poker texas holdem",
    options: [
      { key: "chips", label: "Starting chips", values: [v(1000), v(500), v(2000)] },
      { key: "hands", label: "Hands", values: [v(15), v(10), v(25), v(0, "Until one person has all chips")] },
    ],
  },
  {
    id: "colors", full: "wide", name: "Colorful Crazy Eights", icon: "🌀", about: "Match color or number, get rid of your cards", players: [2, 8], bots: true, local: "hidden", search: "uno mau mau mau-mau farbwirbel letzte karte",
    options: [ROUNDS, { key: "stack", label: "Penalty cards", values: YES_NO("Can be passed on", "Draw right away") }],
  },
  {
    id: "stacks", full: "wide", name: "Empty Stack!", icon: "📚", about: "Empty your stockpile first", players: [2, 6], bots: true, local: "hidden", search: "skip-bo skipbo stapellauf stapel leer",
    options: [
      { key: "size", label: "Stockpile", values: [v(10), v(15), v(20), v(30)] },
      { key: "piles", label: "Shared piles", values: [v("up", "4 piles from 1 to 12"), v("mixed", "2 piles from 1 to 12, 2 from 12 to 1"), v("down", "4 piles from 12 to 1")] },
    ],
  },
  {
    id: "stages", full: "wide", name: "Ten Stages", icon: "🏁", about: "Complete stage after stage with sets and runs", players: [2, 6], bots: true, local: "hidden", search: "phase 10 zehn etappen",
    options: [{ key: "stages", label: "Length", values: [v(5, "5 stages (short)"), v(10, "10 stages")] }],
  },
  {
    id: "solitaire", full: "tall", name: "Solitaire", icon: "♣️", about: "Alone or as a race with the same cards", players: [1, 8], bots: false, search: "solitär solitaer klondike patience",
    options: [{ key: "draw", label: "Cards per draw", values: [v(1, "1 card"), v(3, "3 cards")] }, SERIES],
  },
  { id: "elevens", full: "wide", name: "Row of Elevens", icon: "1️⃣", about: "Build rows starting from the 11", players: [2, 6], bots: true, local: "hidden", search: "elfer raus elferreihe" },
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
      { key: "source", label: "Words", values: ONE_DEVICE ? [v("list", "From the word list")] : [v("players", "Players take turns choosing"), v("list", "From the word list")] },
      { key: "lang", label: "Language of the word list", values: [v("de", "German"), v("en", "English")] },
      { key: "rounds", label: "Rounds per person", values: [v(1), v(2), v(3), ENDLESS] },
    ],
  },
  {
    id: "sudoku", full: "tall", name: "Sudoku", icon: "🔢", about: "Alone, as a race or together", players: [1, 8], bots: false, search: "sudoku sudoko",
    options: [
      { key: "size", label: "Board size", values: [v(9, "9 × 9"), v(4, "4 × 4 (for beginners)"), v(6, "6 × 6"), v(12, "12 × 12"), v(16, "16 × 16")] },
      { key: "level", label: "Difficulty", values: LEVELS },
      { key: "mode", label: "Game mode", values: [v("race", "Race: same puzzle for everyone"), v("coop", "Together on one board")] },
      { key: "help", label: "Mistakes", values: YES_NO("Show right away", "Do not show") },
      SERIES,
    ],
  },
  { id: "tictactoe", name: "Tic-Tac-Toe", icon: "⭕", about: "Three in a row on nine fields", players: [2, 2], bots: true, local: "open", search: "tictactoe tic tac toe drei gewinnt xo", options: [ROUNDS] },
  {
    id: "estate", full: "tall", name: "Sea of Houses", icon: "🏘️", about: "Buy plots, build houses and collect rent", players: [2, 6], bots: true, local: "open", search: "monopoly häusermeer haeusermeer immobilien straßen",
    options: [{ key: "rounds", label: "Length", values: [v(30, "30 rounds"), v(15, "15 rounds (short)"), v(50, "50 rounds"), v(0, "Until all others are bankrupt (at most 150 rounds)")] }, DICE],
  },
  {
    id: "mines", full: "wide", name: "Mine Search", icon: "💣", about: "Uncover all fields without hitting a mine", players: [1, 8], bots: false, search: "minesweeper minensuche minen",
    options: [
      { key: "size", label: "Board size", values: [v("small", "9 × 9, 10 mines"), v("medium", "16 × 14, 36 mines"), v("large", "24 × 16, 75 mines")] },
      { key: "mode", label: "Game mode", values: [v("race", "Race: same field for everyone"), v("coop", "Together on one board")] },
      { key: "lives", label: "Mines hit until the end", values: [v(1), v(3)] },
      SERIES,
    ],
  },
  {
    id: "pinball", full: "tall", name: "Pinball", icon: "🕹️", about: "Keep the ball in play and collect points", players: [1, 8], bots: false, search: "flipper pinball",
    options: [
      { key: "table", label: "Pinball table", values: [v("space", "Outer space"), v("jungle", "Jungle temple"), v("neon", "Neon city"), v("volcano", "Volcano"), v("ocean", "Deep sea"), v("polar", "Polar station")] },
      { key: "balls", label: "Balls per person", values: [v(3), v(5), v(1), ENDLESS] },
    ],
  },
  {
    id: "blocks", full: "tall", name: "Block Rush", icon: "🧱", about: "Stack falling blocks into full rows", players: [1, 8], bots: false, search: "tetris blocksturz bloecke blöcke",
    options: [{ key: "minutes", label: "Playing time", values: [v(0, "Until the field is full"), v(3, "3 minutes"), v(5, "5 minutes")] }],
  },
  {
    id: "drawing", full: "wide", name: "Draw and Guess", icon: "🎨", about: "One person draws, the others guess the word", players: [2, 8], bots: false, search: "malen und raten montagsmaler skribbl pictionary zeichnen",
    options: [
      { key: "words", label: "Words to draw", values: [v("mixed", "Mixed"), v("it", "IT and technology")] },
      { key: "rounds", label: "Pictures per person", values: [v(2), v(1), v(3)] },
      { key: "limit", label: "Time per picture", values: [v(80, "80 seconds"), v(60, "1 minute"), v(120, "2 minutes")] },
      { key: "lang", label: "Language", values: [v("de", "German"), v("en", "English")] },
    ],
  },
  {
    id: "snake", full: "wide", name: "Snake", icon: "🐍", about: "Eat, grow and do not crash, all on one field", players: [1, 8], bots: false, search: "schlange snake slither tron",
    options: [
      { key: "computers", label: "Computer snakes", values: [v(0, "None"), v(1), v(2), v(3)] },
      { key: "field", label: "Obstacles", values: [v("empty", "None"), v("stones", "Stones"), v("rooms", "Four rooms"), v("maze", "Hedges")] },
      { key: "walls", label: "Edge of the field", values: YES_NO("Walls: touching them ends the round", "Open: you come back in on the other side") },
      { key: "speed", label: "Speed", values: [v("normal", "Medium"), v("slow", "Slow"), v("fast", "Fast")] },
      { key: "rounds", label: "Rounds (alone one or endless)", values: [v(3), v(1), v(5), ENDLESS] },
    ],
  },
  {
    id: "bricks", full: "tall", name: "Brick Breaker", icon: "🏓", about: "Smash all bricks with ball and paddle, ten levels", players: [1, 8], bots: false, search: "steinbrecher breakout arkanoid brick breaker",
    options: [
      { key: "lives", label: "Lives", values: [v(3), v(5), v(1), v(0, "Endless: lost balls cost points")] },
      { key: "speed", label: "Speed", values: [v("normal", "Medium"), v("slow", "Slow"), v("fast", "Fast")] },
    ],
  },
  {
    id: "quizduel", name: "Quiz Duel", icon: "❓", about: "Questions against the clock, also from your own pages", players: [1, 8], bots: true, search: "quizduell quiz kahoot trivial wer wird millionär lernkarten auswahlfragen",
    options: [
      {
        key: "topic", label: "Questions",
        values: [v("mixed", "Mixed"), v("it", "IT and networks"), v("general", "General knowledge"), v("science", "Math and science"), v("pages", "From my pages")],
      },
      { key: "pages", label: "Pages with quiz questions, flashcards or vocabulary", pages: 5, when: (o) => o.topic === "pages" },
      { key: "count", label: "Number of questions", values: [v(10), v(5), v(15), v(20), ENDLESS] },
      { key: "limit", label: "Time per question", values: [v(20, "20 seconds"), v(10, "10 seconds"), v(30, "30 seconds"), v(60, "1 minute")] },
      { key: "lang", label: "Language", values: [v("de", "German"), v("en", "English")], when: (o) => o.topic !== "pages" },
    ],
  },
  {
    id: "cables", full: "tall", name: "Cable Clutter", icon: "🔌", about: "Turn cables until all devices reach the router", players: [1, 8], bots: false, search: "kabelsalat netwalk rohre pipes netzwerk lf5",
    options: [
      { key: "size", label: "Board size", values: [v("medium", "7 × 7"), v("small", "5 × 5"), v("large", "9 × 9"), v("huge", "11 × 11")] },
      { key: "mode", label: "Game mode", values: [v("race", "Race: same puzzle for everyone"), v("coop", "Together on one board")] },
      SERIES,
    ],
  },
  {
    id: "merge", full: "tall", name: "2048", icon: "🔟", about: "Merge equal numbers until nothing moves", players: [1, 8], bots: false, search: "2048 zahlen schieben threes",
    options: [
      { key: "size", label: "Board size", values: [v(4, "4 × 4"), v(5, "5 × 5 (easier)"), v(3, "3 × 3 (hard)")] },
      { key: "goal", label: "The game ends", values: [v(0, "When nothing moves any more"), v(11, "At 2048"), v(10, "At 1024"), v(9, "At 512 (short)")] },
    ],
  },
  {
    id: "crates", full: "tall", name: "Crate Pusher", icon: "📦", about: "Push all crates onto the targets", players: [1, 8], bots: false, search: "kistenschieber sokoban lager",
    options: [{ key: "pack", label: "Difficulty", values: LEVELS }, { key: "count", label: "Number of levels", values: [v(3), v(1), v(5), ENDLESS] }],
  },
  {
    id: "codebreaker", name: "Crack the Color Code", icon: "🔐", about: "Find the secret colors with few tries", players: [1, 8], bots: false, search: "farbcode knacken mastermind superhirn",
    options: [
      { key: "length", label: "Length of the code", values: [v(4), v(5), v(3)] },
      { key: "colors", label: "Colors", values: [v(6), v(8)] },
      { key: "repeat", label: "Same color several times", values: YES_NO("Allowed", "Not allowed") },
      { key: "rounds", label: "Codes per person", values: [v(1), v(3), v(5), ENDLESS] },
    ],
  },
  { id: "fivedice", name: "Five Dice", icon: "🎲", about: "Roll three times and fill 13 fields", players: [1, 8], bots: true, local: "open", search: "kniffel kniffeln yahtzee fünf würfel fuenf wuerfel pasch", options: [DICE] },
  {
    id: "reversi", full: "tall", name: "Reversi", icon: "⚫", about: "Enclose pieces and turn them over", players: [2, 2], bots: true, local: "open", search: "reversi othello",
    options: [{ key: "level", label: "Strength of the computer", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")] }],
  },
  {
    id: "dots", full: "tall", name: "Dots and Boxes", icon: "🔲", about: "Draw lines and close boxes", players: [2, 6], bots: true, local: "open", search: "käsekästchen kaesekaestchen dots boxes",
    options: [{ key: "size", label: "Board size", values: [v(5, "5 × 5"), v(4, "4 × 4"), v(7, "7 × 7")] }],
  },
  {
    id: "golf", full: "wide", name: "Minigolf", icon: "⛳", about: "Nine holes with sand, water and moving gates", players: [1, 8], bots: false, search: "minigolf golf",
    options: [{ key: "holes", label: "Holes", values: [v(9), v(3, "3 (short)"), v(6)] }],
  },
  {
    id: "subnets", name: "Subnet Race", icon: "🌐", about: "Calculate subnets faster than the others (LF5)", players: [1, 8], bots: false, search: "subnetz rennen subnetting ipv4 netzadresse broadcast lf5 lernfeld 5",
    options: [
      { key: "level", label: "Difficulty", values: [v("easy", "Easy: /24 to /28"), v("medium", "Medium: up to /30 and host ranges"), v("hard", "Hard: large networks and splitting")] },
      { key: "count", label: "Tasks", values: [v(5), v(3), v(10), ENDLESS] },
    ],
  },
  {
    id: "ports", name: "Port Alarm", icon: "🚨", about: "Give each service its port before it gets through", players: [1, 8], bots: false, search: "port alarm ports protokolle dienste tcp udp lf5 lf9 lernfeld",
    options: [
      { key: "mode", label: "Answering", values: [v("pick", "Choose one of four ports"), v("type", "Type the port")] },
      { key: "level", label: "Services", values: [v("easy", "The 11 most important"), v("medium", "21 services"), v("hard", "36 services")] },
    ],
  },
  {
    id: "typing", name: "Typing Race", icon: "⌨️", about: "Type the same text faster than the others", players: [1, 8], bots: false, search: "tipp rennen tippen zehnfinger schreibmaschine typeracer",
    options: [
      { key: "topic", label: "Texts", values: [v("mixed", "Mixed"), v("it", "IT and technology")] },
      { key: "length", label: "Length", values: [v("medium", "Medium"), v("short", "Short"), v("long", "Long")] },
      { key: "rounds", label: "Rounds", values: [v(3), v(1), v(5), ENDLESS] },
      { key: "lang", label: "Language", values: [v("de", "German"), v("en", "English")] },
    ],
  },
  {
    id: "blackjack", name: "Blackjack", icon: "🂡", about: "Get closer to 21 than the dealer, with play chips", players: [1, 6], bots: true, local: "open", search: "blackjack black jack 17 und 4 siebzehn und vier 21 einundzwanzig",
    options: [{ key: "chips", label: "Starting chips", values: [v(500), v(200), v(1000)] }, { key: "hands", label: "Hands", values: [v(10), v(5), v(20), ENDLESS] }],
  },
  {
    id: "craters", full: "wide", name: "Crater Clash", icon: "💥", about: "Aim over the hills and blast craters into the ground", players: [2, 6], bots: true, search: "worms shellshock live kraterschlacht artillerie panzer gorillas scorched earth",
    options: [
      { key: "land", label: "Terrain", values: [v("hills", "Hills"), v("mountains", "Mountains"), v("flat", "Flat")] },
      { key: "wind", label: "Wind", values: [v("normal", "Medium"), v("none", "No wind"), v("strong", "Strong")] },
      ROUNDS,
    ],
  },
  {
    id: "gaps", full: "tall", name: "Gap Filler", icon: "🟧", about: "Place shapes and clear full rows and columns", players: [1, 8], bots: false, search: "block buster blockbuster block blast woodoku lückenfüller lueckenfueller blockpuzzle",
    options: [{ key: "limit", label: "The game ends", values: [v(0, "When no shape fits any more"), v(30, "After 30 shapes (short)"), v(60, "After 60 shapes")] }],
  },
  {
    id: "water", name: "Sort the Water", icon: "🧪", about: "Pour until each glass has only one color", players: [1, 8], bots: false, search: "watersort water sort wasser sortieren farben gläser reagenzglas",
    options: [{ key: "level", label: "Difficulty", values: [v("easy", "Easy: 5 colors"), v("medium", "Medium: 8 colors"), v("hard", "Hard: 11 colors")] }, { key: "count", label: "Number of levels", values: [v(3), v(1), v(5), ENDLESS] }],
  },
  {
    id: "land", full: "wide", name: "Border Runner", icon: "🚩", about: "Walk around land and make it yours", players: [1, 8], bots: false, search: "land.io landio paper.io splix grenzgänger grenzgaenger gebiet erobern",
    options: [
      { key: "computers", label: "Computer players", values: [v(3), v(0, "None"), v(1), v(2), v(5)] },
      { key: "minutes", label: "Playing time", values: [v(2, "2 minutes"), v(1, "1 minute"), v(3, "3 minutes"), v(5, "5 minutes")] },
      { key: "speed", label: "Speed", values: [v("normal", "Medium"), v("slow", "Slow"), v("fast", "Fast")] },
      { key: "rounds", label: "Rounds", values: [v(1), v(3), ENDLESS] },
    ],
  },
  {
    id: "defense", full: "wide", name: "Hardware Defence", icon: "🛡️", about: "Protect the server from bugs, worms and trojans", players: [1, 8], bots: false, search: "hardware defence defense tower defence turm verteidigung td",
    options: [
      { key: "map", label: "Circuit board", values: [v("board", "Mainboard"), v("rack", "Server rack (long track)"), v("spiral", "Spiral")] },
      { key: "level", label: "Difficulty", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")] },
      { key: "waves", label: "Waves", values: [v(15), v(10, "10 (short)"), v(25, "25 (long)"), v(0, "Endless: a failed server restarts")] },
    ],
  },
  {
    id: "bubbles", full: "tall", name: "Soap Bubbles", icon: "🫧", about: "Shoot bubbles, three of a color pop", players: [1, 8], bots: false, search: "bubble shooter puzzle bobble seifenblasen kugeln",
    options: [
      { key: "level", label: "Difficulty", values: [v("medium", "Medium: 5 colors"), v("easy", "Easy: 4 colors"), v("hard", "Hard: 6 colors")] },
      { key: "fields", label: "Fields to clear", values: [v(2), v(1), v(4), ENDLESS] },
    ],
  },
  {
    id: "cipher", name: "Secret Script", icon: "🕵️", about: "Each number is a letter: decode the sentence", players: [1, 8], bots: false, search: "cryptogram crytogram kryptogramm letters and numbers geheimschrift zahlen buchstaben",
    options: [
      { key: "topic", label: "Texts", values: [v("mixed", "Mixed"), v("sayings", "Sayings"), v("it", "IT and technology")] },
      { key: "level", label: "Difficulty", values: [v("easy", "Easy: almost half of the letters given"), v("medium", "Medium: a quarter given"), v("hard", "Hard: hardly any given")] },
      { key: "errors", label: "Mistakes per text", values: [v(3), v(5), v(0, "Any number, 10 seconds each")] },
      { key: "rounds", label: "Number of texts", values: [v(1), v(3), v(5), ENDLESS] },
      { key: "lang", label: "Language", values: [v("de", "German"), v("en", "English")] },
    ],
  },
  {
    id: "planets", full: "wide", name: "Planet Swarm", icon: "🪐", about: "Send ships and conquer planets, all at the same time", players: [1, 6], bots: false, search: "galcon 2 planetenschwarm weltraum planeten erobern schiffe",
    options: [
      { key: "computers", label: "Computer players (alone at least one)", values: [v(1), v(0, "None"), v(2), v(3)] },
      { key: "level", label: "Strength of the computer", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")] },
      { key: "size", label: "Number of planets", values: [v("medium", "Medium"), v("small", "Few"), v("large", "Many")] },
      { key: "rounds", label: "Rounds", values: [v(1), v(3), ENDLESS] },
    ],
  },
  {
    id: "clicker", full: "wide", saves: true, idle: true, name: "Hardware Clicker", icon: "🖱️", about: "Make chips by clicking and grow a chip factory", players: [1, 8], bots: false, search: "hardware klicker clicker cookie idle incremental chips fabrik",
    options: [
      {
        key: "end", label: "The game ends",
        values: [
          v("never", "Never: your factory stays"), v("m10", "After 10 minutes"), v("m30", "After 30 minutes"), v("m60", "After 1 hour"), v("m1440", "After 1 day"),
          v("c6", "At 1 million chips"), v("c9", "At 1 billion chips"), v("c12", "At 1 trillion chips (long)"),
        ],
      },
      { key: "guard", label: "Auto-clicker protection", values: [v("on", "On: overheats when an auto-clicker clicks"), v("off", "Off")] },
    ],
  },
  {
    id: "dataworks", full: "wide", saves: true, idle: true, name: "Data Works", icon: "🗄️", about: "Connect modules with cables and grow a data center that keeps running on its own", players: [1, 8], bots: false,
    search: "datenwerk upload labs idle incremental knoten kabel dateien download server rechenzentrum automatisierung",
    options: [
      {
        key: "end", label: "The game ends",
        values: [
          v("never", "Never: your data center stays"), v("m30", "After 30 minutes"), v("m60", "After 1 hour"), v("m1440", "After 1 day"),
          v("c6", "At 1 million credits"), v("c9", "At 1 billion credits"), v("c12", "At 1 trillion credits (long)"),
        ],
      },
    ],
  },
  {
    id: "scratch", full: "wide", saves: true, idle: true, name: "Scratch Kiosk", icon: "🎟️", about: "Scratch tickets, collect bottle caps and expand your kiosk", players: [1, 8], bots: false,
    search: "rubbelkiosk rubbellos rubbellose rubbeln lose scratchcard scratch card scritchy scratchy idle incremental clicker klicker kronkorken",
    options: [
      {
        key: "end", label: "The game ends",
        values: [
          v("never", "Never: your kiosk stays"), v("m10", "After 10 minutes"), v("m30", "After 30 minutes"), v("m60", "After 1 hour"), v("m1440", "After 1 day"),
          v("c6", "At 1 million bottle caps"), v("c9", "At 1 billion bottle caps"), v("c12", "At 1 trillion bottle caps (long)"),
        ],
      },
    ],
  },
  {
    id: "tycoon", full: "wide", name: "Hardware Tycoon", icon: "🏭", about: "Build your own hardware company from 1975 to 2028", players: [1, 6], bots: false, saves: true,
    search: "hardware tycoon firma computer konsole wirtschaft simulation wirtschaftssimulation management game dev",
    options: [
      { key: "mode", label: "With several people", values: [v("versus", "Versus: everyone has their own company"), v("coop", "Together: one company for all")] },
      { key: "period", label: "Period", values: [v("full", "1975 to 2028 (long)"), v("early", "1975 to 2000"), v("middle", "1990 to 2010 (short)"), v("late", "2005 to 2028")] },
      { key: "step", label: "One round lasts", values: [v(2, "Half a year"), v(1, "A quarter (precise)"), v(4, "A year (fast)")] },
      { key: "level", label: "Difficulty", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")] },
      { key: "rivals", label: "Competing companies", values: [v("normal", "Up to 18"), v("few", "Up to 11"), v("many", "Up to 29"), v("none", "None, only you")] },
    ],
  },
  {
    id: "redphone", full: "wide", name: "Red Telephone", icon: "☎️", about: "USA against USSR: win the Cold War without a hot one", players: [2, 2], bots: true,
    search: "rotes telefon wargames war games kalter krieg cold war usa udssr ussr sowjetunion strategie atomkrieg defcon",
    options: [
      { key: "mode", label: "Game mode", values: [v("cold", "Cold War from 1949 to 1989"), v("hot", "Red alert: four waves (short)")] },
      { key: "rounds", label: "Length", when: (o) => o.mode !== "hot", values: [v(10, "10 rounds"), v(6, "6 rounds (short)"), v(16, "16 rounds (long)")] },
      { key: "side", label: "You play", values: [v("random", "Chance decides"), v("usa", "The USA"), v("sov", "The USSR")] },
      { key: "ending", label: "If nuclear war breaks out", when: (o) => o.mode !== "hot", values: [v("none", "Nobody wins"), v("fight", "Fight it out in four waves")] },
      { key: "level", label: "Strength of the computer", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")] },
    ],
  },
  {
    id: "bitbattle", name: "Bit Battle", icon: "💡", about: "Binary numbers and IPv4 against the clock (LF5)", players: [1, 8], bots: false, search: "binary game cisco binär binaer ipv4 lf5 lernfeld 5 subnetz bitbattle",
    options: [
      { key: "mode", label: "Tasks", values: [v("ipv4", "IPv4: masks, networks and binary numbers"), v("binary", "Only binary numbers")] },
      { key: "level", label: "Difficulty", values: LEVELS },
      { key: "help", label: "Place values (128 64 32 …)", values: YES_NO("Show", "Do not show") },
    ],
  },
  {
    id: "outbreak", full: "wide", name: "Curfew", icon: "🧟", about: "Zombie apocalypse simulator: save the people of a city", players: [1, 6], bots: false,
    search: "sperrstunde zombie zombies apokalypse apocalypse simulator zombies aren't real stadt verteidigen seuche ausbruch outbreak horde evakuieren tower defence",
    options: [
      { key: "mode", label: "Mode", values: [v("coop", "Defend together (or alone)"), v("versus", "Compete: everyone saves the same city on their own"), v("horde", "One against all: you lead the zombies"), v("free", "Free simulation: everything for free, no goal")] },
      { key: "city", label: "City", values: [v("random", "Random"), v("river", "Old town by the river"), v("grid", "Big city"), v("village", "Village"), v("island", "Island with bridges")] },
      { key: "size", label: "Size of the city", values: [v("medium", "Medium: 700 people"), v("small", "Small: 350 people"), v("large", "Large: 1200 people")] },
      { key: "level", label: "Difficulty", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")], when: (o) => o.mode !== "free" },
      { key: "breed", label: "Zombies", values: [v("mixed", "Mixed: slow with a few runners"), v("slow", "Slow, like in old films"), v("fast", "Almost only runners")] },
      { key: "sick", label: "From bite to zombie", values: [v(8, "About 8 seconds"), v(4, "About 4 seconds"), v(20, "About 20 seconds")] },
    ],
  },
  {
    id: "sweep", full: "wide", saves: true, idle: true, name: "Data Sweep", icon: "💾", about: "Clear drives of viruses and upgrade your write head", players: [1, 8], bots: false,
    search: "datenputz defrag defragmentieren defragmentierung festplatte viren bullet hell heaven roguelike incremental ballern shooter aufrüsten",
    options: [
      {
        key: "end", label: "The game ends",
        values: [
          v("never", "Never: your drives stay"), v("d1", "At 1 clean drive (short)"), v("d3", "At 3 clean drives"), v("d5", "At 5 clean drives (long)"),
          v("m10", "After 10 minutes of missions"), v("m30", "After 30 minutes of missions"), v("m60", "After 1 hour of missions"),
        ],
      },
      { key: "level", label: "Difficulty", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")] },
    ],
  },
  {
    id: "dash", full: "wide", saves: true, idle: true, name: "Neon Runner", icon: "🏃", about: "Endless run in 3D: dodge, jump, slide and run across the roofs", players: [1, 8], bots: false,
    search: "neonläufer neonlaeufer endlosläufer endloslaeufer endless runner subway surfers temple run laufen rennen springen ausweichen 3d",
    options: [
      { key: "end", label: "The game ends", values: [v("never", "Never: coins and upgrades stay"), v("r1", "After 1 run each (short)"), v("r3", "After 3 runs each"), v("r5", "After 5 runs each"), v("r10", "After 10 runs each (long)")] },
      { key: "level", label: "Difficulty", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")] },
    ],
  },
  {
    id: "march", full: "wide", name: "On the March", icon: "🚩", about: "Spread your realm across the map in real time, with alliances, ships and rockets", players: [1, 8], bots: false,
    search: "vormarsch openfront open front openfront.io territorial.io gebiete erobern eroberung reiche landkarte europa welt echtzeit strategie bündnis allianz krieg",
    options: [
      { key: "map", label: "Map", values: [v("random", "Random (newly drawn)"), v("continent", "One continent"), v("islands", "Islands"), v("inland", "Land around an inland sea"), v("strait", "Two continents and a strait"), v("europe", "Europe"), v("world", "The world")] },
      { key: "size", label: "Size of the map", values: [v("medium", "Medium"), v("small", "Small"), v("large", "Large")], when: (o) => o.map !== "europe" && o.map !== "world" },
      { key: "mode", label: "Mode", values: [v("ffa", "Everyone against everyone"), v("coop", "All players together against the computer"), v("teams", "Two teams")] },
      { key: "computers", label: "Computer realms (up to 8 realms in total)", values: [v(5), v(3), v(7), v(1), v(0, "None (alone at least 1)")] },
      { key: "level", label: "Strength of the computer", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")] },
      { key: "tribes", label: "Minor states (weak neighbors to conquer)", values: [v("some", "Some"), v("none", "None"), v("many", "Many")] },
      { key: "goal", label: "Land needed to win", values: [v(80, "80 %"), v(60, "60 % (shorter)"), v(95, "95 % (longer)")] },
      { key: "minutes", label: "Time limit", values: [v(15, "15 minutes"), v(10, "10 minutes"), v(20, "20 minutes"), v(30, "30 minutes")] },
      { key: "rockets", label: "Rockets", values: YES_NO("With rockets", "Without rockets") },
    ],
  },
  {
    id: "runes", full: "wide", name: "Rune Workshop", icon: "🪄", about: "Build your own spells from runes and fight your way room by room", players: [1, 4], bots: false,
    search: "runenwerkstatt zauberhandwerk magicraft zauber zauberstab magie magic wand spell craft runen roguelike dungeon noita boss",
    options: [
      { key: "mode", label: "Mode", values: [v("coop", "Together through the same rooms (or alone)"), v("versus", "Compete: everyone on their own, same rooms and rewards")] },
      { key: "level", label: "Difficulty", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")] },
      { key: "rooms", label: "Length", values: [v(15, "15 rooms, three bosses"), v(10, "10 rooms, two bosses"), v(5, "5 rooms, one boss (short)"), v(0, "Endless")] },
    ],
  },
  {
    id: "scrap", full: "wide", saves: true, name: "Scrap and Debt", icon: "🧾", about: "Take old devices apart, pay your bills and get rid of the loan", players: [1, 8], bots: false,
    search: "schrott schulden bills must be paid rechnungen bezahlen kredit schrottplatz sparschwein hammer incremental roguelite pleite",
    options: [
      { key: "loan", label: "Loan", values: [v("medium", "€500,000"), v("short", "€20,000 (short)"), v("long", "€20 million (long)")] },
      { key: "level", label: "Bills", values: [v("medium", "Normal"), v("easy", "Low"), v("hard", "High")] },
      { key: "days", label: "The game ends", values: [v(0, "When the loan is paid off"), v(15, "After 15 days (short)"), v(30, "After 30 days")] },
    ],
  },
  {
    id: "patterns", full: "wide", saves: true, idle: true, name: "Pattern Works", icon: "🧩", about: "Build a factory with belts and machines that makes mosaic tiles", players: [1, 6], bots: false,
    search: "musterwerk shapez formen fabrik factory factorio automatisierung automation fließband förderband belts muster mosaik fliesen",
    options: [
      { key: "mode", label: "With several people", values: [v("own", "Everyone builds their own factory"), v("coop", "Together: one factory for all")] },
      { key: "end", label: "The game ends", values: [v("never", "Never: your factory stays"), v("o9", "After 9 orders"), v("o24", "After all 24 fixed orders (long)"), v("m30", "After 30 minutes of playing time"), v("m60", "After 1 hour of playing time")] },
    ],
  },
  {
    id: "heap", saves: true, idle: true, name: "Wire Puller", icon: "🔌", about: "Walk through a 3D hall, untangle a huge heap of cables and bring the internet back", players: [1, 6], bots: false,
    search: "strippenzieher untangle the internet kabel kabelsalat entwirren netzwerk rechenzentrum datacenter 3d ego perspektive first person koop",
    options: [
      { key: "mode", label: "With several people", values: [v("coop", "Together in one hall"), v("own", "Race: everyone has their own hall")] },
      { key: "halls", label: "Length", values: [v(5, "All five halls (long)"), v(1, "Only the garage (short)"), v(2, "Two halls"), v(3, "Three halls")] },
      { key: "clock", label: "Time limit", values: [v("calm", "Relaxed, no time limit"), v("timer", "Timer: every cable brings time"), v("tight", "Tight timer: for experts")] },
    ],
  },
  {
    id: "vault", full: "wide", saves: true, idle: true, name: "Old Money", icon: "🪙", about: "Empty a 3D vault with one million coins and banknotes", players: [1, 6], bots: false,
    search: "altgeld tresor münzen muenzen scheine geld schmelze schredder konfetti drohnen one million coins shred a billion 3d vault coins money shredder idle incremental clicker klicker",
    options: [
      { key: "mode", label: "With several people", values: [v("own", "Everyone empties their own vault"), v("coop", "Together: one vault for all")] },
      {
        key: "end", label: "The game ends",
        values: [
          v("never", "Never: your vault stays"), v("m15", "After 15 minutes"), v("m30", "After 30 minutes"), v("m60", "After 1 hour"),
          v("p50", "After 50,000 pieces (short)"), v("p170", "After 170,000 pieces"), v("p1000", "When the vault is empty: 1 million pieces (long)"),
        ],
      },
    ],
  },
  {
    id: "coldaisle", saves: true, idle: true, name: "Cold Aisle", icon: "🧊", about: "Build a data center in 3D and walk through it: racks, cables, cold air, contracts and AI", players: [1, 6], bots: false,
    search: "kaltgang datacenter data center tycoon rechenzentrum server rack 3d first person simulator verkabeln kabel kühlung strom krypto mining ki koop",
    options: [
      { key: "mode", label: "With several people", values: [v("coop", "Together: one data center for all"), v("own", "Everyone runs their own data center")] },
      { key: "level", label: "Difficulty", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")] },
      { key: "end", label: "The game ends", values: [v("never", "Never: your data center stays"), v("e5", "At €100,000 earned (short)"), v("e6", "At €1 million earned"), v("e8", "At €100 million earned (long)"), v("m30", "After 30 minutes of playing time"), v("m60", "After 1 hour of playing time")] },
    ],
  },
  {
    id: "firewall", full: "wide", name: "Hacker Defense", icon: "🧑‍💻", about: "Write firewall rules and stop attacks day by day (LF9)", players: [1, 6], bots: true,
    search: "hacker abwehr firewall regeln angriffe netzwerk sicherheit security cyber dmz acl paketfilter lf5 lf9 lernfeld 9 administrator",
    options: [
      { key: "days", label: "Length", values: [v(10, "10 days"), v(6, "6 days (short)"), v(15, "15 days (long)")] },
      { key: "level", label: "Difficulty", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")] },
      { key: "mode", label: "With several people", values: [v("same", "Same attacks for everyone"), v("raid", "Also send each other attacks")] },
    ],
  },
  {
    id: "post", full: "wide", name: "Packet Post", icon: "📮", about: "Sort data packets by IP address and port before the belt ends", players: [1, 8], bots: false,
    search: "paketpost pakete sortieren routing router ip port subnetz subnetting netzwerk lf3 lf5 lf9 lernfeld rohrpost förderband packet sorting",
    options: [
      { key: "focus", label: "Sort by", values: [v("mixed", "IP address and port"), v("ip", "Only IP addresses and networks"), v("port", "Only ports and services")] },
      { key: "level", label: "Difficulty", values: LEVELS },
      { key: "shifts", label: "Length", values: [v(10, "10 shifts"), v(5, "5 shifts (short)"), v(0, "Endless")] },
    ],
  },
  {
    id: "starwatch", full: "tall", name: "Star Watch", icon: "🛸", about: "Defend your station against swarms from space and upgrade your ship after every level", players: [1, 4], bots: false,
    search: "sternenwacht weltraum abwehr weltraumabwehr space invaders galaga galaxian shooter shoot em up schießen ballern raumschiff aliens außerirdische arcade",
    options: [
      { key: "style", label: "Style of attack", values: [v("line", "Formation: rows move closer step by step"), v("dive", "Swarm: they fly in and dive at you"), v("mixed", "Both, taking turns")] },
      { key: "mode", label: "Mode", values: [v("coop", "Together in the same level (or alone)"), v("versus", "Compete: everyone on their own, same waves and upgrades")] },
      { key: "level", label: "Difficulty", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")] },
      { key: "goal", label: "Length", values: [v(10, "10 levels, two bosses"), v(20, "20 levels, four bosses (long)"), v(5, "5 levels, one boss (short)"), v(0, "Endless")] },
    ],
  },
  {
    id: "duel", full: "wide", name: "Card Creatures", icon: "🐉", about: "Play creatures and spells and defeat the leader of the other side", players: [2, 2], bots: true, local: "hidden",
    search: "karten-wesen kartenwesen hearthstone sammelkarten kartenduell duell magic yugioh pokemon tcg ccg trading card game deck deckbau wesen zauber",
    options: [
      { key: "decks", label: "Decks", values: [v("ready", "Ready-made or your own"), v("draft", "Draft: put it together card by card")] },
      { key: "life", label: "Life of the leaders", values: [v(25), v(15, "15 (short)")] },
      { key: "limit", label: "Time per turn", values: [v(0, "No limit"), v(60, "1 minute"), v(90, "90 seconds"), v(120, "2 minutes")] },
      { key: "level", label: "Strength of the computer", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")] },
    ],
  },
  {
    id: "feud", full: "wide", name: "Eternal Enemies", icon: "🏰", about: "Two fortresses fight their way from the club to the laser: train troops, build towers, advance through six ages", players: [1, 4], bots: false,
    search: "ewige feinde fehde age of war flash zeitalter epochen krieg steinzeit mittelalter zukunft festung basis verteidigung einheiten türme strategie echtzeit base defense",
    options: [
      { key: "mode", label: "With several people", values: [v("versus", "Against each other (the computer fills up the smaller side)"), v("coop", "Together against the computer")] },
      { key: "level", label: "Strength of the computer", values: [v("medium", "Medium"), v("easy", "Easy"), v("hard", "Hard")] },
      { key: "pace", label: "Gold and experience", values: [v(1, "Normal"), v(2, "Double (faster through the ages)")] },
      { key: "minutes", label: "Time limit", values: [v(25, "25 minutes"), v(15, "15 minutes"), v(40, "40 minutes")] },
    ],
  },
];
const byId = new Map(GAMES.map((g) => [g.id, g]));
export const gameInfo = (id: string): GameInfo | undefined => byId.get(id);
/** Läuft von allein weiter und hat keine Züge, auf die andere warten */
export const isIdle = (id: string) => !!gameInfo(id)?.idle;

/** Spielfarben der Plätze 0–7, gut unterscheidbar; dazu steht überall die Platznummer oder der Name. */
export const SEAT_COLORS = ["#e03131", "#1971c2", "#2f9e44", "#f08c00", "#9c36b5", "#0c8599", "#e64980", "#5c4033"];

export type GameOptions = Record<string, string | number | boolean>;
/** Einstellungen aus einem Block, sonst die Standardwerte. Werte, die es nicht (mehr) gibt, fallen weg. */
export const startOptions = (game: GameInfo, preset: GameOptions = {}): GameOptions =>
  Object.fromEntries(
    (game.options ?? []).map((o) => [o.key, o.values ? (o.values.find((v) => v.value === preset[o.key]) ?? o.values[0]).value : typeof preset[o.key] === "string" ? preset[o.key] : ""]),
  );
