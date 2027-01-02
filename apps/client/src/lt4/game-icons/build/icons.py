# LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
"""Liste der Game-Icons. Motive stehen für Thema und Spielprinzip, bewusst ohne
Original-Logos, Figuren oder Gegenstände der Spiele.

Spiel:  (id, Name, Suchwörter, Kachelfarbe, [Ebenen])
Symbol: (id, deutscher Name, englischer Name, Suchwörter, [Ebenen]) ohne Kachel
Ebene:  (Farbe, Form, x, y, Größe) auf 512 x 512. Form = Name aus game-icons.net
        oder "M..." (SVG-Pfad, dann ohne x/y/Größe).
Reihenfolge nicht ändern, Neues nur hinten anhängen: Die Position legt das
Schriftzeichen fest, das auf den Seiten gespeichert ist.
"""
W = "#ffffff"


def rect(x, y, w, h):
    return f"M{x} {y}h{w}v{h}h{-w}z"


def circle(x, y, r):
    return f"M{x-r} {y}a{r} {r} 0 1 0 {2*r} 0a{r} {r} 0 1 0 {-2*r} 0z"


def iso(x, y, r):
    """Oberseite eines Würfels; iso_l und iso_r sind die Seitenflächen."""
    return f"M{x} {y-r//2}l{r} {r//2}l{-r} {r//2}l{-r} {-r//2}z"


def iso_l(x, y, r):
    return f"M{x-r} {y}l{r} {r//2}v{r}l{-r} {-(r//2)}z"


def iso_r(x, y, r):
    return f"M{x+r} {y}l{-r} {r//2}v{r}l{r} {-(r//2)}z"


HILL = "M0 400Q130 330 256 380T512 350V432Q512 512 432 512H80Q0 512 0 432z"
PEAKS = "M0 432L130 270L200 350L320 220L512 420V432Q512 512 432 512H80Q0 512 0 432z"

GAMES = [
    ("minecraft", "Minecraft", "block würfel bauen survival mc", "#3f6f8f", [
        ("#8fc4a0", iso(150, 322, 92)), ("#5f9a78", iso_l(150, 322, 92)), ("#3f7558", iso_r(150, 322, 92)),
        ("#e3b45a", iso(150, 190, 92)), ("#b98232", iso_l(150, 190, 92)), ("#8f5f20", iso_r(150, 190, 92)),
        (W, "war-pick", 220, 50, 270)]),
    ("terraria", "Terraria", "graben baum schwert sandbox", "#6fb7e9", [
        ("#4c9a3a", HILL), ("#2f6b2b", "fruit-tree", 30, 60, 330), ("#fff3c4", "broadsword", 250, 180, 250)]),
    ("veloren", "Veloren", "gleiter voxel rpg berge", "#2d7f8c", [
        ("#bfe3df", PEAKS), ("#ffb33f", "hang-glider", 130, 20, 260)]),
    ("hytale", "Hytale", "insel abenteuer kristall", "#2f5ea8", [
        ("#ffd65c", circle(370, 140, 70)), ("#8fe0b0", "island", 20, 110, 400), ("#a9ecff", "floating-crystal", 320, 240, 170)]),
    ("palworld", "Palworld", "tiere pfote monster bauen", "#31a9cc", [
        (W, "paw-print", 40, 40, 330), ("#ffc93c", "wrench", 270, 270, 210)]),
    ("7dtd", "7 Days to Die", "zombie sieben tage blutmond 7d2d", "#3a1214", [
        ("#d8342b", circle(320, 190, 150)), ("#120506", "shambling-zombie", 40, 90, 400)]),
    ("cs", "Counter-Strike", "cs cs2 csgo bombe shooter", "#d98b1f", [
        ("#3b2a12", "time-bomb", 90, 100, 330), ("#fff1d0", "crosshair", 16, 16, 480)]),
    ("valorant", "Valorant", "messer shooter agenten", "#d8404b", [
        ("#5d1420", "crosshair", 16, 16, 480), (W, "curvy-knife", 76, 76, 360)]),
    ("fortnite", "Fortnite", "fallschirm bauen battle royale", "#6a3fc4", [
        ("#ffd84a", "parachute", 40, 20, 330), (W, "hammer-nails", 260, 260, 230)]),
    ("roblox", "Roblox", "steine bauen", "#e4e7ec", [
        ("#e0483e", rect(70, 270, 170, 170)), ("#2f78d6", rect(272, 270, 170, 170)), ("#f2b632", rect(171, 88, 170, 170)),
        ("#a52f27", rect(70, 400, 170, 40)), ("#205aa6", rect(272, 400, 170, 40)), ("#c08a17", rect(171, 218, 170, 40))]),
    ("amongus", "Among Us", "raumschiff verräter impostor astronaut", "#1d2440", [
        ("#c9d6ef", "astronaut-helmet", 30, 30, 360), ("#ff4d4d", "bowie-knife", 260, 260, 230)]),
    ("rocketleague", "Rocket League", "auto fußball", "#1f5fc9", [
        (W, "soccer-ball", 210, 30, 270), ("#ff9a2e", "race-car", 20, 210, 330)]),
    ("gta", "Grand Theft Auto", "gta auto stadt palme", "#f0669a", [
        ("#ffd166", circle(330, 210, 130)), ("#3b1e4f", "palm-tree", 20, 30, 330), ("#3b1e4f", "city-car", 210, 250, 260)]),
    ("mario", "Super Mario", "jump and run springen", "#5aa9f0", [
        ("#2f8a5a", HILL), ("#1d3c66", "jump-across", 50, 60, 400)]),
    ("pokemon", "Pokémon", "monster sammeln fangen blitz", "#f3c623", [
        ("#3c3c46", "bug-net", 30, 30, 360), ("#d23c3c", "paw-print", 270, 270, 210)]),
    ("zelda", "The Legend of Zelda", "schwert abenteuer stein", "#3c8a4c", [
        ("#e9f3dc", "sword-in-stone", 56, 46, 400)]),
    ("tetris", "Tetris", "blöcke puzzle fallen reihen", "#20264a", [
        ("#ff8a3d", rect(214, 60, 84, 84)), ("#8a93c4", "M200 170H312L256 226z"),
        ("#4cc38a", rect(76, 352, 84, 84)), ("#58a6ff", rect(168, 352, 84, 84)), ("#e667c5", rect(260, 352, 84, 84)),
        ("#ffd23f", rect(352, 352, 84, 84)), ("#58a6ff", rect(76, 260, 84, 84)), ("#4cc38a", rect(352, 260, 84, 84))]),
    ("pacman", "Pac-Man", "labyrinth punkte arcade", "#173a34", [
        ("#3fae8f", "maze", 30, 30, 452), ("#ffe9a8", circle(256, 256, 34))]),
    ("lol", "League of Legends", "moba turm lol riot", "#123a56", [
        ("#d8b25a", "stone-tower", 20, 40, 350), ("#63d8ee", "crystal-cluster", 260, 240, 230)]),
    ("dota", "Dota 2", "moba turm", "#8f2a1e", [
        ("#f3d9b0", "tower-fall", 46, 46, 420)]),
    ("rust", "Rust", "gasmaske survival", "#b5502c", [
        ("#2a1a14", "gas-mask", 56, 46, 400)]),
    ("ark", "ARK: Survival", "dinosaurier dino", "#2c6f6a", [
        ("#d9f2c7", "dinosaur-rex", 36, 36, 440)]),
    ("valheim", "Valheim", "wikinger schiff", "#4d7796", [
        ("#f3e2be", "drakkar", 30, 20, 450)]),
    ("satisfactory", "Satisfactory", "fabrik roboterarm", "#f08a2b", [
        ("#3d4046", "factory", 20, 40, 330), (W, "factory-arm", 230, 210, 270)]),
    ("factorio", "Factorio", "zahnräder fabrik", "#4a4540", [
        ("#f2a13a", "gears", 36, 36, 440)]),
    ("stardew", "Stardew Valley", "bauernhof garten huhn", "#7cc4e8", [
        ("#6aa84f", HILL), ("#7a4a25", "watering-can", 30, 60, 300), ("#fff8e6", "chicken", 240, 220, 250)]),
    ("sims", "Die Sims", "sims haus leben familie", "#36a6a0", [
        (W, "family-house", 30, 80, 380), ("#c5f05a", "hearts", 320, 20, 170)]),
    ("cities", "Cities: Skylines", "stadt bauen hochhaus", "#2e86c8", [
        (W, "modern-city", 36, 40, 440)]),
    ("ets", "Euro Truck Simulator", "lkw laster ets ets2 ats", "#2d5fb0", [
        ("#ffd23f", "truck", 30, 30, 452)]),
    ("ls", "Landwirtschafts-Simulator", "traktor farming simulator ls feld", "#e9c04a", [
        ("#8a5a2b", HILL), ("#2f7a35", "farm-tractor", 40, 30, 430)]),
    ("portal", "Portal", "rätsel tür", "#dfe5ea", [
        ("#2aa58a", "exit-door", 20, 20, 290), ("#7a4fd0", "entry-door", 210, 210, 290)]),
    ("halflife", "Half-Life", "atom physik labor", "#3a3a3a", [
        ("#f0c04a", "atom", 46, 46, 420)]),
    ("skyrim", "Skyrim", "elder scrolls drache berge helm", "#5b6b7a", [
        ("#9fb2c2", PEAKS), ("#f4f1e6", "spiked-dragon-head", 70, 20, 330)]),
    ("witcher", "The Witcher", "hexer schwerter trank", "#2b2b30", [
        ("#c9ccd4", "crossed-swords", 16, 16, 480), ("#69c06a", "round-potion", 156, 200, 210)]),
    ("darksouls", "Dark Souls", "lagerfeuer schwert", "#24211f", [
        ("#f07b28", "campfire", 56, 160, 340), ("#d9d2c3", "broadsword", 190, 20, 290)]),
    ("eldenring", "Elden Ring", "ring baum gold", "#2a2618", [
        ("#e8c252", "ring", 30, 30, 290), ("#f5e3a0", "tree-roots", 210, 200, 280)]),
    ("hollowknight", "Hollow Knight", "käfer insekt", "#22304f", [
        ("#dfe9f7", "long-antennae-bug", 46, 46, 420)]),
    ("doom", "Doom", "dämon hölle shooter", "#7d1a12", [
        ("#ffcf5c", "daemon-skull", 46, 46, 420)]),
    ("diablo", "Diablo", "teufel hölle", "#2a0d0d", [
        ("#e2382c", "devil-mask", 46, 46, 420)]),
    ("wow", "World of Warcraft", "wow ork fantasy", "#1d4f8f", [
        ("#f0c14b", "crossed-axes", 16, 16, 480), ("#9bd16a", "orc-head", 126, 130, 260)]),
    ("aoe", "Age of Empires", "burg katapult aoe", "#a8792f", [
        ("#6b4515", "castle", 10, 20, 270), ("#fff0cc", "trebuchet", 190, 180, 310)]),
    ("civ", "Civilization", "tempel welt strategie civ", "#2b6f9e", [
        ("#9fd3ee", "globe", 210, 20, 280), ("#fff3d6", "greek-temple", 20, 190, 310)]),
    ("anno", "Anno", "schiff insel handel", "#2f8fb3", [
        ("#fff3da", "galleon", 30, 20, 450)]),
    ("subnautica", "Subnautica", "u-boot tauchen meer", "#0e5f86", [
        ("#ffcf4a", "submarine", 30, 30, 380), ("#8ff0e0", "tropical-fish", 300, 300, 190)]),
    ("nms", "No Man’s Sky", "planet weltraum nms", "#5a2a86", [
        ("#ff9f6b", "ringed-planet", 30, 30, 380), ("#b9f3ff", "interceptor-ship", 300, 290, 190)]),
    ("ksp", "Kerbal Space Program", "rakete weltraum ksp", "#16264c", [
        ("#f4f6fa", "rocket", 40, 20, 400), ("#77c56a", "M0 430Q256 350 512 430V432Q512 512 432 512H80Q0 512 0 432z")]),
    ("beatsaber", "Beat Saber", "vr musik rhythmus", "#1c1430", [
        ("#ffc23f", "saber-slash", 20, 130, 360), ("#5fe0a8", "musical-notes", 250, 20, 240)]),
    ("phasmophobia", "Phasmophobia", "geist taschenlampe grusel", "#1f2b33", [
        ("#dfeef2", "ghost", 150, 20, 340), ("#ffd257", "flashlight", 20, 250, 240)]),
    ("dbd", "Dead by Daylight", "haken horror dbd", "#2c2a2a", [
        ("#c9302c", "meat-hook", 56, 56, 400)]),
    ("fallguys", "Fall Guys", "krone party", "#ff7ac0", [
        ("#ffe14d", "crown", 46, 30, 420)]),
    ("geometrydash", "Geometry Dash", "stacheln springen", "#7a3fd6", [
        ("#ffb13f", circle(170, 190, 80)), ("#2a1160", rect(40, 420, 432, 30)),
        (W, "M240 410L320 260L400 410z")]),
    ("osu", "osu!", "musik rhythmus kreis", "#e65fa5", [
        ("#ffd6ea", "on-target", 16, 16, 480), ("#5a1740", "musical-notes", 146, 146, 220)]),
    ("fc", "EA FC", "fußball fifa", "#2c8a45", [
        (W, "soccer-ball", 66, 66, 380)]),
    ("forza", "Forza / F1", "rennen auto rennspiel f1", "#d23434", [
        ("#ffd9d2", "checkered-flag", 210, 20, 280), ("#22232a", "race-car", 20, 150, 380)]),
    ("splatoon", "Splatoon", "farbe tintenfisch", "#6a3df0", [
        ("#c6f02e", "splash", 10, 10, 492), ("#3c1f9a", "squid", 126, 126, 260)]),
    ("animalcrossing", "Animal Crossing", "insel angeln", "#63c6b4", [
        ("#fff5d2", "island", 20, 20, 400), ("#8a4f2a", "fishing-pole", 260, 220, 240)]),
    ("raft", "Raft", "floß meer hai", "#2fa0c9", [
        ("#7a4a20", "raft", 60, 10, 390), ("#12506b", "shark-fin", 280, 280, 210)]),
    ("forest", "The Forest", "wald axt baum", "#2e4b36", [
        ("#86b672", "pine-tree", 10, 20, 360), ("#f0dfc0", "wood-axe", 240, 220, 260)]),
    ("dst", "Don’t Starve", "lagerfeuer nacht", "#2a2433", [
        ("#f6eebd", "moon", 300, 30, 170), ("#ff9136", "campfire", 50, 110, 370)]),
    ("gmod", "Garry’s Mod", "gmod schraubenschlüssel sandbox", "#1e82d8", [
        (W, "wrench", 76, 76, 360)]),
    ("pubg", "PUBG", "fallschirm battle royale", "#4a4638", [
        ("#f2b63a", "parachute", 56, 46, 400)]),
    ("undertale", "Undertale", "skelett herz rpg", "#2a2340", [
        ("#e9e6f2", "skeleton", 20, 30, 370), ("#ff6b8b", "hearts", 300, 290, 180)]),
    ("balatro", "Balatro", "poker karten joker", "#b8322f", [
        ("#fdf6e3", "card-joker", 46, 46, 420)]),
    ("pvz", "Pflanzen gegen Zombies", "plants vs zombies pvz sonnenblume", "#4f9b46", [
        ("#ffd63a", "sunflower", 20, 20, 330), ("#dfe8c9", "raise-zombie", 250, 230, 250)]),
    ("angrybirds", "Angry Birds", "vögel schleuder", "#8ed0f5", [
        ("#6b3d1c", "slingshot", 56, 56, 400)]),
    ("candycrush", "Candy Crush", "bonbon süßigkeiten", "#f28ccb", [
        ("#8a1f6a", "wrapped-sweet", 46, 46, 420)]),
    ("clash", "Clash of Clans", "barbar dorf clash royale", "#3f8f3a", [
        ("#ffe08a", "barbarian", 46, 46, 420)]),
    ("genshin", "Genshin Impact", "stern anime", "#5b8de0", [
        ("#fff2b8", "polar-star", 46, 46, 420)]),
    ("assassinscreed", "Assassin’s Creed", "dolche schleichen burg", "#e6e3dc", [
        ("#b9ae97", "castle", 30, 30, 452), ("#9c1f22", "daggers", 126, 126, 300)]),
    ("cyberpunk", "Cyberpunk 2077", "cyborg zukunft", "#f6e02e", [
        ("#16181d", "cyborg-face", 46, 46, 420)]),
    ("fallout", "Fallout", "strahlung atom bunker", "#27527f", [
        ("#ffd84a", "radioactive", 56, 56, 400)]),
    ("residentevil", "Resident Evil", "virus biohazard horror", "#1d1d20", [
        ("#dd2f2f", "biohazard", 46, 46, 420)]),
    ("fnaf", "Five Nights at Freddy’s", "bär nacht horror fnaf", "#2a1c3d", [
        ("#c98a4e", "bear-face", 46, 46, 420)]),
    ("zomboid", "Project Zomboid", "zombie haus", "#4a5540", [
        ("#d9d3b4", "house", 10, 10, 340), ("#9fd06a", "shambling-zombie", 230, 190, 310)]),
    ("wot", "World of Tanks", "panzer wot", "#6b7448", [
        ("#f1eed8", "battle-tank", 36, 36, 440)]),
    ("warthunder", "War Thunder", "flugzeug jet", "#7fa6c4", [
        ("#22364a", "jet-fighter", 46, 46, 420)]),
    ("r6", "Rainbow Six Siege", "schild r6 siege", "#26364c", [
        ("#e9edf2", "riot-shield", 56, 46, 410)]),
    ("sonic", "Sonic", "rennen schnell schuh", "#1f9a7a", [
        ("#ffffff", "running-shoe", 36, 60, 440)]),
    ("seaofthieves", "Sea of Thieves", "piraten schatz", "#147a78", [
        ("#f2dfae", "treasure-map", 30, 30, 360), ("#22211f", "pirate-flag", 230, 210, 270)]),
    ("drg", "Deep Rock Galactic", "zwerg bergbau drg", "#3b2f4a", [
        ("#ffb13d", "dwarf-face", 20, 20, 360), ("#cfe9ff", "war-pick", 270, 250, 230)]),
]

ITEMS = [
    ("controller", "Controller", "Controller", "gamepad zocken", [("#7a6cf0", "gamepad")]),
    ("retro", "Retro-Controller", "Retro controller", "konsole nes", [("#e05a5a", "retro-controller")]),
    ("joystick", "Joystick", "Joystick", "arcade automat", [("#e0743a", "joystick")]),
    ("console", "Konsole", "Console", "playstation xbox switch", [("#3f8fe0", "game-console")]),
    ("sword", "Schwert", "Sword", "waffe sword", [("#7f93ab", "broadsword")]),
    ("swords", "Gekreuzte Schwerter", "Crossed swords", "kampf pvp duell", [("#d1574b", "crossed-swords")]),
    ("axe", "Streitaxt", "Battle axe", "waffe axe", [("#a8693a", "battle-axe")]),
    ("pick", "Spitzhacke", "Pickaxe", "pickaxe abbauen mining erz", [("#2fa9b8", "war-pick")]),
    ("bow", "Bogen", "Bow", "pfeil bow", [("#a8743a", "bow-arrow")]),
    ("shield", "Schild", "Shield", "verteidigung shield tank", [("#3b7ddb", "checked-shield")]),
    ("armor", "Rüstung", "Armor", "brustplatte armor", [("#7f93ab", "chest-armor")]),
    ("boots", "Stiefel", "Boots", "schuhe boots", [("#a8693a", "boots")]),
    ("helmet", "Helm", "Helmet", "ritter helmet", [("#8a96a8", "visored-helm")]),
    ("healthpotion", "Heiltrank", "Healing potion", "leben potion hp", [("#e0455e", "health-potion")]),
    ("manapotion", "Manatrank", "Mana potion", "magie potion mana", [("#4a7bf0", "round-potion")]),
    ("poison", "Gift", "Poison", "poison trank", [("#58a83c", "poison-bottle")]),
    ("heart", "Herz", "Heart", "leben hp health", [("#e8455a", "hearts")]),
    ("chest", "Schatztruhe", "Treasure chest", "loot beute chest", [("#c98a2b", "open-treasure-chest")]),
    ("lockedchest", "Verschlossene Truhe", "Locked chest", "loot lager kiste", [("#a8743a", "locked-chest")]),
    ("gamekey", "Schlüssel", "Key", "key tür", [("#d9a520", "key")]),
    ("coins", "Münzen", "Coins", "gold geld coins", [("#dca31d", "two-coins")]),
    ("diamond", "Diamant", "Diamond", "edelstein diamond", [("#2bb5cf", "cut-diamond")]),
    ("gems", "Edelsteine", "Gems", "smaragd rubin gems", [("#2fae6a", "gems")]),
    ("goldbar", "Goldbarren", "Gold bar", "gold barren", [("#dca31d", "gold-bar")]),
    ("anvil", "Amboss", "Anvil", "schmiede craften anvil", [("#7b8594", "anvil")]),
    ("torch", "Fackel", "Torch", "licht torch", [("#ee8a2a", "torch")]),
    ("bomb", "Bombe", "Bomb", "explosion bomb", [("#d9534a", "unlit-bomb")]),
    ("dynamite", "Dynamit", "Dynamite", "tnt explosion sprengstoff", [("#d9453a", "dynamite")]),
    ("crosshair", "Fadenkreuz", "Crosshair", "zielen aim shooter", [("#e0455e", "crosshair")]),
    ("headshot", "Kopfschuss", "Headshot", "headshot shooter", [("#d1574b", "headshot")]),
    ("ammo", "Munition", "Ammo", "ammo kiste", [("#8f8a3a", "ammo-box")]),
    ("wand", "Zauberstab", "Magic wand", "magie wand", [("#a65ae0", "crystal-wand")]),
    ("spellbook", "Zauberbuch", "Spell book", "magie verzaubern enchant", [("#8b55d8", "spell-book")]),
    ("fireball", "Feuerball", "Fireball", "magie feuer", [("#f0702a", "fireball")]),
    ("lightning", "Blitzzauber", "Lightning spell", "magie strom", [("#e3b11f", "lightning-helix")]),
    ("scroll", "Schriftrolle", "Scroll", "quest auftrag", [("#c49a5a", "scroll-unfurled")]),
    ("map", "Schatzkarte", "Treasure map", "karte map", [("#c08a4a", "treasure-map")]),
    ("compass", "Kompass", "Compass", "richtung", [("#3f8fe0", "compass")]),
    ("backpack", "Rucksack", "Backpack", "inventar backpack", [("#b0703a", "backpack")]),
    ("skull", "Totenkopf", "Skull", "tod gameover skull", [("#8d95a3", "skull-crossed-bones")]),
    ("bossskull", "Boss", "Boss", "endgegner", [("#c0453f", "crowned-skull")]),
    ("dragon", "Drache", "Dragon", "dragon boss", [("#3fa05a", "dragon-head")]),
    ("golem", "Golem", "Golem", "monster mob", [("#8a8f99", "robot-golem")]),
    ("zombie", "Zombie", "Zombie", "untot monster mob", [("#6aa84a", "shambling-zombie")]),
    ("spider", "Spinne", "Spider", "monster mob spider", [("#8a5ad0", "spider-face")]),
    ("wizard", "Zauberer", "Wizard", "magier klasse wizard", [("#5a6fe0", "wizard-face")]),
    ("crown", "Krone", "Crown", "sieg king owner", [("#dca31d", "crown")]),
    ("trophy", "Pokal", "Trophy", "sieg gewinner trophy", [("#d9a520", "trophy")]),
    ("achievement", "Erfolg", "Achievement", "achievement abzeichen", [("#3fa88a", "achievement")]),
    ("upgrade", "Upgrade", "Upgrade", "level up verbessern", [("#3fae5a", "upgrade")]),
    ("goal", "Ziel", "Goal", "level ende flagge", [("#d9534a", "level-end-flag")]),
    ("d6", "Würfel", "Dice", "dice w6", [("#d1574b", "perspective-dice-six-faces-random")]),
    ("d20", "W20", "D20", "dice rollenspiel dnd d20", [("#8b55d8", "dice-twenty-faces-twenty")]),
    ("castle", "Burg", "Castle", "festung castle", [("#7f8b9c", "castle")]),
    ("dungeon", "Verlies", "Dungeon", "dungeon tor", [("#8a7a66", "dungeon-gate")]),
    ("portalgate", "Portal-Tor", "Portal gate", "teleport dimension nether", [("#8b45d8", "portal")]),
    ("shop", "Shop", "Shop", "laden händler", [("#e0743a", "shop")]),
    ("campfire", "Lagerfeuer", "Campfire", "camp rast", [("#ee7a2a", "campfire")]),
    ("bed", "Bett", "Bed", "spawn schlafen", [("#d1574b", "bed")]),
    ("minecart", "Lore", "Minecart", "minecart schiene bergwerk", [("#7b8594", "mine-wagon")]),
]
