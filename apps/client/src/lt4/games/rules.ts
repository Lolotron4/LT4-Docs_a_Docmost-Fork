// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spielregeln in eigenen Worten (Deutsch und Englisch), ein Eintrag je Absatz.
export const RULES: Record<string, { de: string[]; en: string[] }> = {
  chess: {
    de: ["Weiß beginnt. Wer den gegnerischen König so angreift, dass er nicht mehr entkommen kann, gewinnt.", "Rochade, Schlagen im Vorbeigehen und Umwandlung gelten wie üblich. Erlaubte Zielfelder sind blau markiert.", "Unentschieden: Patt, dreimal dieselbe Stellung, 50 Züge ohne Schlagen und Bauernzug, zu wenig Figuren oder nach Einigung."],
    en: ["White starts. Attack the enemy king so that it cannot escape and you win.", "Castling, en passant and promotion work as usual. Allowed fields are marked in blue.", "Draw: stalemate, the same position three times, 50 moves without a capture or pawn move, too few pieces, or by agreement."],
  },
  checkers: {
    de: ["Steine ziehen ein Feld schräg nach vorn. Weiß beginnt.", "Es gilt Schlagzwang: Kannst du springen, musst du springen, auch mehrfach hintereinander.", "Auf der letzten Reihe wird ein Stein zur Dame. Sie darf in alle Richtungen über mehrere Felder ziehen.", "Wer keine Steine mehr hat oder nicht mehr ziehen kann, verliert."],
    en: ["Pieces move one field diagonally forward. White starts.", "Capturing is mandatory, including several jumps in a row.", "On the last row a piece becomes a king that moves in all directions over several fields.", "You lose when you have no pieces or no moves left."],
  },
  mill: {
    de: ["Setzt zuerst abwechselnd eure neun Steine. Danach zieht ihr sie entlang der Linien auf ein freies Nachbarfeld.", "Drei eigene Steine in einer Linie sind eine Mühle: Nimm dann einen gegnerischen Stein weg. Steine in einer Mühle sind geschützt, solange es andere gibt.", "Wer nur noch drei Steine hat, darf auf jedes freie Feld springen.", "Mit zwei Steinen oder ohne möglichen Zug hast du verloren."],
    en: ["First place your nine pieces in turns, then move them along the lines to a free neighboring point.", "Three own pieces in a line form a mill: take one enemy piece. Pieces in a mill are protected while there are others.", "With only three pieces left you may jump to any free point.", "With two pieces, or without a possible move, you lose."],
  },
  backgammon: {
    de: ["Bringe alle 15 Steine in dein Heimfeld (unten rechts) und dann vom Brett. Du siehst das Brett immer aus deiner Sicht.", "Gewürfelt wird automatisch. Jeder Würfel ist ein Zug, ein Pasch zählt vierfach.", "Ein Punkt mit zwei oder mehr gegnerischen Steinen ist gesperrt. Ein einzelner Stein wird geschlagen und muss über die Mitte neu ins Spiel.", "Herausnehmen darfst du erst, wenn alle deine Steine im Heimfeld sind."],
    en: ["Bring all 15 checkers into your home board (bottom right) and then off the board. You always see the board from your side.", "Dice are rolled automatically. Each die is one move, doubles count four times.", "A point with two or more enemy checkers is blocked. A single checker is hit and has to re-enter from the bar.", "You may only bear off once all your checkers are home."],
  },
  barricade: {
    de: ["Wer zuerst die eingestellte Zahl an Figuren auf den Gipfel bringt, gewinnt. Üblich ist eine. Den Gipfel musst du mit genauer Augenzahl erreichen, dort ist deine Figur sicher.", "Du darfst in jede Richtung ziehen, aber im selben Zug nicht umkehren. Zum Losgehen brauchst du keine 6.", "Über Sperrsteine darfst du nicht hinweg. Triffst du einen genau, nimmst du ihn und legst ihn auf ein freies Feld, nur nicht in die unterste Reihe.", "Triffst du eine fremde Figur genau, muss sie zurück ins Lager."],
    en: ["The first to bring the chosen number of pawns to the summit wins, usually one. You have to reach it with an exact roll, and pawns up there are safe.", "Move in any direction, but do not turn back within a move. You do not need a 6 to start.", "You cannot pass barriers. Land on one exactly to take it and place it on a free field, just not in the bottom row.", "Land on another pawn exactly to send it back to camp."],
  },
  conquest: {
    de: ["Dein Zug: Armeen aufstellen, beliebig oft angreifen, einmal Armeen verschieben.", "Je mehr Gebiete du hältst, desto mehr Armeen bekommst du. Eine ganze Region gibt Extra-Armeen.", "Angriff: bis zu drei Würfel gegen bis zu zwei. Die höchsten Würfel werden verglichen, bei Gleichstand gewinnt die Verteidigung.", "Wer in einem Zug mindestens ein Gebiet erobert, bekommt eine Karte. Drei gleiche oder drei verschiedene Karten kannst du gegen Armeen tauschen.", "Es gewinnt, wer das eingestellte Ziel an Gebieten erreicht oder nach 40 Runden die meisten hat."],
    en: ["Your turn: place armies, attack as often as you like, then move armies once.", "The more territories you hold, the more armies you get. A whole region gives a bonus.", "Attack: up to three dice against up to two. The highest dice are compared, ties go to the defender.", "Conquer at least one territory in a turn to get a card. Trade three equal or three different cards for armies.", "You win by reaching the chosen goal or by holding the most territories after 40 rounds."],
  },
  pool: {
    de: ["Die erste versenkte Kugel nach dem Anstoß entscheidet: volle (1–7) oder halbe (9–15).", "Versenke alle deine Kugeln und zum Schluss die schwarze 8. Triffst du eine eigene Kugel ins Loch, darfst du weiterspielen.", "Foul: weiße Kugel versenkt, falsche oder keine Kugel zuerst getroffen, oder danach keine Bande berührt. Dann darf die andere Seite die weiße Kugel frei hinlegen.", "Fällt die 8 zu früh oder zusammen mit einem Foul, hast du verloren."],
    en: ["The first ball pocketed after the break decides: solids (1–7) or stripes (9–15).", "Pocket all your balls and finally the black 8. After pocketing one of your own you keep shooting.", "Foul: cue ball pocketed, wrong or no ball hit first, or no cushion reached afterwards. Then the other side places the cue ball freely.", "Pocketing the 8 too early or with a foul loses the game."],
  },
  connect4: {
    de: ["Lasst abwechselnd Scheiben in eine der sieben Spalten fallen.", "Wer zuerst vier eigene Scheiben waagerecht, senkrecht oder schräg in einer Reihe hat, gewinnt."],
    en: ["Take turns dropping discs into one of the seven columns.", "The first to get four own discs in a row, across, down or diagonally, wins."],
  },
  ludo: {
    de: ["Bringe alle vier Figuren einmal rundherum und in deine Zielfelder.", "Mit einer 6 kommt eine Figur ins Spiel, und du würfelst noch einmal. Sind alle Figuren draußen, hast du drei Versuche.", "Triffst du eine andere Figur, muss sie zurück an den Anfang. Eigene Figuren kannst du nicht schlagen.", "Ins Ziel kommst du nur mit passender Augenzahl. Das Brett hat 4, 6 oder 8 Arme, je nach Personenzahl."],
    en: ["Bring all four pawns once around the board and into your goal fields.", "A 6 brings a pawn into play and gives another roll. With no pawn on the track you get three tries.", "Hit another pawn and it goes back to the start. You cannot hit your own.", "You need a fitting roll to enter the goal. The board has 4, 6 or 8 arms depending on the number of players."],
  },
  battleship: {
    de: ["Stellt eure Schiffe auf. Sie dürfen sich nicht berühren, auch nicht über Eck.", "Schießt abwechselnd auf ein Feld. Bei einem Treffer darfst du noch einmal, wenn es so eingestellt ist.", "Wer zuerst alle gegnerischen Schiffe versenkt, gewinnt."],
    en: ["Place your ships. They must not touch, not even at corners.", "Take turns shooting at a field. After a hit you may shoot again if set that way.", "The first to sink all enemy ships wins."],
  },
  pairs: {
    de: ["Decke zwei Karten auf. Passen sie zusammen, gehören sie dir und du bist noch einmal dran.", "Sonst merke sie dir gut: Sie werden wieder verdeckt.", "Wer am Ende die meisten Paare hat, gewinnt. Du kannst auch allein üben."],
    en: ["Turn over two cards. If they match you keep them and go again.", "Otherwise remember them, they are hidden again.", "Whoever has the most pairs at the end wins. You can also practice alone."],
  },
  poker: {
    de: ["Du bekommst zwei verdeckte Karten, dazu kommen bis zu fünf offene für alle. Es zählt die beste Kombination aus fünf Karten.", "In jeder Setzrunde kannst du mitgehen, erhöhen oder aussteigen. Wer als Letztes übrig bleibt, gewinnt den Topf ohne Aufdecken.", "Reihenfolge: höchste Karte, ein Paar, zwei Paare, Drilling, Straße, Flush, Full House, Vierling, Straight Flush.", "Gespielt wird nur mit Spielchips, nie um echtes Geld."],
    en: ["You get two hidden cards, plus up to five shared open cards. The best five-card combination counts.", "In each betting round you can call, raise or fold. The last one left wins the pot without showing.", "Order: high card, one pair, two pair, three of a kind, straight, flush, full house, four of a kind, straight flush.", "Play chips only, never real money."],
  },
  colors: {
    de: ["Lege eine Karte, die in Farbe oder Zeichen zur obersten passt. Wer zuerst keine Karten mehr hat, gewinnt die Runde.", "🚫 Nächste Person setzt aus. ⇄ Richtung wechselt. +2 zwei Karten ziehen. ✱ Farbe wünschen. ✱+4 Farbe wünschen und vier Karten ziehen.", "Kannst du nicht legen, ziehst du eine Karte. Passt sie, darfst du sie gleich spielen.", "Hake beim Legen der vorletzten Karte „Letzte Karte!“ an, sonst ziehst du zwei Strafkarten.", "Je nach Einstellung lassen sich Strafkarten mit einer weiteren Ziehkarte weitergeben."],
    en: ["Play a card that matches the top card in color or sign. The first without cards wins the round.", "🚫 Next person is skipped. ⇄ Direction changes. +2 draw two cards. ✱ Choose a color. ✱+4 Choose a color and draw four.", "If you cannot play, draw a card. If it fits you may play it right away.", "Tick “Last card!” when you play your second-to-last card, or you draw two penalty cards.", "Depending on the setting, penalties can be passed on with another draw card."],
  },
  stacks: {
    de: ["Werde als Erstes deinen Vorrat los. Nur seine oberste Karte ist spielbar.", "In der Mitte entstehen vier Stapel. Je nach Einstellung laufen sie von 1 bis 12 hinauf (1 ↗ 12) oder von 12 bis 1 hinunter (12 ↘ 1). ★ ist ein Joker und passt immer.", "Spiele vom Vorrat, aus der Hand oder von deinen vier Ablagen. Ist die Hand leer, bekommst du fünf neue Karten.", "Dein Zug endet, wenn du eine Handkarte auf eine deiner Ablagen legst."],
    en: ["Be the first to empty your stockpile. Only its top card can be played.", "Four shared piles are built. Depending on the setting they run up from 1 to 12 (1 ↗ 12) or down from 12 to 1 (12 ↘ 1). ★ is a joker and always fits.", "Play from the stockpile, your hand or your four side piles. When your hand is empty you get five new cards.", "Your turn ends when you put a hand card on one of your side piles."],
  },
  stages: {
    de: ["Erfülle eine Etappe nach der anderen, zum Beispiel zwei Drillinge oder eine Reihe aus sieben Karten.", "Dein Zug: eine Karte ziehen, Etappe auslegen, wenn sie vollständig ist, danach passende Karten überall anlegen, zum Schluss eine Karte ablegen.", "★ ersetzt jede Karte. 🚫 lässt eine andere Person aussetzen.", "Wer keine Karten mehr hat, beendet die Runde. Übrige Karten zählen Strafpunkte. Nur wer ausgelegt hat, kommt eine Etappe weiter.", "Wer die letzte Etappe schafft, gewinnt. Bei Gleichstand zählen die wenigsten Punkte."],
    en: ["Complete one stage after another, for example two sets of three or a run of seven cards.", "Your turn: draw a card, lay down the stage when it is complete, then add fitting cards anywhere, and finally discard one card.", "★ replaces any card. 🚫 makes another person skip a turn.", "Whoever has no cards left ends the round. Remaining cards are penalty points. Only those who laid down move on to the next stage.", "Whoever completes the last stage wins. Ties are decided by the fewest points."],
  },
  solitaire: {
    de: ["Sortiere alle Karten nach Farben von Ass bis König auf die vier Ablagen.", "In den Spalten legst du absteigend und abwechselnd rot und schwarz an. Nur Könige dürfen in leere Spalten.", "Erst die Karte antippen, dann das Ziel. Ein Doppelklick legt eine Karte direkt ab.", "Zu mehreren bekommen alle dieselben Karten, die schnellste Person gewinnt."],
    en: ["Sort all cards by suit from ace to king onto the four foundations.", "In the columns build downwards, alternating red and black. Only kings may go into empty columns.", "Tap the card first, then the target. Double-click puts a card away directly.", "With several players everyone gets the same cards, the fastest wins."],
  },
  elevens: {
    de: ["In jeder Farbe entsteht eine Reihe von 1 bis 20. Sie beginnt immer mit der 11.", "Lege Karten an, die links oder rechts an eine Reihe passen, so viele du möchtest.", "Passt keine, ziehst du bis zu drei Karten. Wer zuerst alle Karten los ist, gewinnt."],
    en: ["Each color forms a row from 1 to 20 that always starts with the 11.", "Add cards that fit to the left or right of a row, as many as you like.", "If nothing fits, draw up to three cards. The first without cards wins."],
  },
  categories: {
    de: ["Findet zu jeder Kategorie ein Wort mit dem gezeigten Buchstaben.", "Wer alles ausgefüllt hat, ruft „Stopp!“. Die anderen haben dann noch 10 Sekunden.", "Danach prüft ihr gemeinsam: Lehnt mehr als die Hälfte der anderen eine Antwort ab, zählt sie nicht.", "20 Punkte für die einzige Antwort in einer Kategorie, 10 für eine eigene, 5 für eine doppelte."],
    en: ["Find a word with the shown letter for each category.", "Whoever has filled in everything calls “Stop!”. The others then have 10 seconds left.", "Then check together: an answer rejected by more than half of the others does not count.", "20 points for the only answer in a category, 10 for a unique one, 5 for a duplicate."],
  },
  hangman: {
    de: ["Eine Person denkt sich ein Wort aus, die anderen raten reihum Buchstaben. Auf Wunsch kommt das Wort aus der Wortliste.", "Ein richtiger Buchstabe lässt dich weiterraten, ein falscher gibt weiter und die Zeichnung wächst.", "Du kannst jederzeit das ganze Wort raten. Nach zehn Fehlern ist die Runde verloren."],
    en: ["One person thinks of a word, the others guess letters in turns. The word can also come from the word list.", "A correct letter lets you go on, a wrong one passes the turn and the drawing grows.", "You can guess the whole word at any time. After ten mistakes the round is lost."],
  },
  sudoku: {
    de: ["Fülle das Gitter so, dass in jeder Zeile, jeder Spalte und jedem dick umrandeten Block jede Zahl einmal vorkommt. Bei 9 × 9 sind das 1 bis 9, bei 16 × 16 also 1 bis 16. Zweistellige Zahlen tippst du zügig nacheinander.", "Im Wettrennen haben alle dasselbe Rätsel und die schnellste Person gewinnt. Gemeinsam füllt ihr ein Gitter zusammen aus.", "Mit Bleistift-Notizen merkst du dir mögliche Zahlen. Nur du siehst sie."],
    en: ["Fill the grid so that every row, column and outlined block contains each number once. With 9 × 9 that is 1 to 9, with 16 × 16 it is 1 to 16. Type two-digit numbers quickly one after the other.", "In a race everyone has the same puzzle and the fastest wins. Together you fill one grid as a team.", "Pencil marks help you remember possible numbers. Only you can see them."],
  },
  tictactoe: {
    de: ["Setzt abwechselnd ein Zeichen auf eines der neun Felder.", "Wer zuerst drei in einer Reihe hat, waagerecht, senkrecht oder schräg, gewinnt die Runde."],
    en: ["Take turns putting your mark on one of the nine fields.", "The first with three in a row, across, down or diagonally, wins the round."],
  },
  estate: {
    de: ["Würfle und zieh im Kreis. Freie Straßen und Bahnhöfe, auf denen du landest, kannst du kaufen. Landen andere darauf, zahlen sie dir Miete.", "Gehören dir alle Straßen einer Farbe, verdoppelt sich die Miete, und du kannst Häuser und zuletzt ein Hotel bauen. Klicke dazu die Straße an. Gebaut wird gleichmäßig.", "Vor und nach dem Würfeln kannst du anderen einen Tausch anbieten, auch mit Geld. Sie können annehmen, ablehnen oder ein Gegenangebot machen.", "Bei einem Pasch bist du noch einmal dran. Beim dritten Pasch oder auf „Umleitung“ geht es zur Baustelle. Dort wartest du bis zu drei Züge, zahlst 50 oder würfelst einen Pasch.", "Fehlt dir Geld, verkaufst du Häuser und Grundstücke zum halben Preis an die Bank. Reicht das nicht, bist du pleite.", "Am Ende gewinnt das größte Vermögen aus Geld, Grundstücken und Häusern."],
    en: ["Roll the dice and move around the board. You can buy free streets and stations you land on. Others who land there pay you rent.", "Owning all streets of a color doubles the rent and lets you build houses and finally a hotel. Click the street to do so. Build evenly.", "Before and after rolling you can offer others a trade, also with money. They can accept, decline or make a counteroffer.", "Doubles give you another turn. The third doubles or the “Detour” field sends you to the building site. There you wait up to three turns, pay 50 or roll doubles.", "If you are short of money, sell houses and plots to the bank at half price. If that is not enough, you are bankrupt.", "In the end the greatest wealth of money, plots and houses wins."],
  },
  mines: {
    de: ["Decke alle Felder ohne Mine auf. Eine Zahl sagt, wie viele Minen auf den acht Nachbarfeldern liegen.", "Der Anfang ist schon aufgedeckt. Das Feld ist so gebaut, dass du es in aller Regel ohne Raten lösen kannst.", "Markiere Minen mit einer Fahne: Rechtsklick, langes Drücken oder der Schalter „Fahnen setzen“.", "Triffst du zu viele Minen, bist du raus. Im Wettrennen haben alle dasselbe Feld, die schnellste Person gewinnt."],
    en: ["Uncover all fields without a mine. A number tells how many mines are on the eight neighboring fields.", "The start is already uncovered. The field is built so that you can normally solve it without guessing.", "Mark mines with a flag: right-click, press longer, or use the “Set flags” switch.", "Hit too many mines and you are out. In a race everyone has the same field and the fastest wins."],
  },
  pinball: {
    de: ["Leertaste halten und loslassen schießt die Kugel ab, die Pfeiltasten bewegen die Flipper. Am Handy tippst du links oder rechts auf den Tisch.", "Pilze geben 100 Punkte, grüne Ziele 500, die Bahnen oben 250. Alle sechs Ziele bringen 5000 extra.", "Leuchten alle drei Bahnen oben, steigt der Punktefaktor, höchstens auf das Fünffache.", "Geht die Kugel kurz nach dem Abschuss verloren, bekommst du sie einmal zurück.", "Jede Person spielt für sich, wann sie möchte. Die meisten Punkte gewinnen."],
    en: ["Hold the space bar and release to launch, the arrow keys move the flippers. On a phone tap the left or right side of the table.", "Bumpers give 100 points, green targets 500, the lanes at the top 250. All six targets give 5000 extra.", "When all three lanes at the top are lit, the multiplier goes up, to five at most.", "If you lose the ball shortly after the launch, you get it back once.", "Everyone plays on their own whenever they like. Most points win."],
  },
  blocks: {
    de: ["Stapele die fallenden Steine so, dass volle Reihen entstehen. Volle Reihen verschwinden.", "Mehrere Reihen auf einmal zählen viel mehr: 100, 250, 450 oder 700 Punkte, mal die Stufe. Alle acht Reihen steigt die Stufe und es geht schneller.", "Pfeile bewegen, Pfeil hoch oder X dreht, Y dreht andersherum, Leertaste lässt fallen, P macht Pause (nur ohne Zeitlimit).", "Zu mehreren bekommen alle dieselben Steine. Die meisten Punkte gewinnen."],
    en: ["Stack the falling blocks into full rows. Full rows disappear.", "Several rows at once count much more: 100, 250, 450 or 700 points, times the level. Every eight rows the level goes up and it gets faster.", "Arrows move, up or X turns, Z turns the other way, space drops, P pauses (only without a time limit).", "With several players everyone gets the same blocks. Most points win."],
  },
  bitbattle: {
    de: ["Von oben kommen immer neue Zeilen dazu. Löse sie, bevor mehr als acht offen sind.", "Steht rechts eine Zahl, schalte die Bits so, dass sie zusammen diese Zahl ergeben. Von links zählen sie 128, 64, 32, 16, 8, 4, 2 und 1.", "Stehen die Bits schon da, tippe die passende Dezimalzahl ein und drücke Enter.", "IPv4: Subnetzmaske: das fehlende Oktett. Netzadresse: das letzte Oktett, wenn alle Hostbits 0 sind. Broadcast: alle Hostbits sind 1. Nutzbare Hosts: 2 hoch Hostbits minus 2.", "Beispiel /26: 2 Netzbits im letzten Oktett, also Maske 192 und Schritte von 64. Die Adresse .77 liegt im Netz .64 mit Broadcast .127 und 62 Hosts.", "Alle fünf Lösungen steigt die Stufe: mehr Punkte, aber auch mehr Tempo."],
    en: ["New rows keep coming in. Solve them before more than eight are open.", "If there is a number on the right, switch the bits so that they add up to it. From the left they count 128, 64, 32, 16, 8, 4, 2 and 1.", "If the bits are given, type the matching decimal number and press Enter.", "IPv4: mask: the missing octet. Network address: the last octet with all host bits 0. Broadcast: all host bits are 1. Usable hosts: 2 to the power of host bits minus 2.", "Example /26: 2 network bits in the last octet, so mask 192 and steps of 64. The address .77 is in network .64 with broadcast .127 and 62 hosts.", "Every five solutions the level goes up: more points, but also more speed."],
  },
};
