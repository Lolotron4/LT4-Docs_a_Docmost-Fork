# Mini-Games im Chat (LT4 v1.40.0)

31 Spiele direkt im Chat, mit Freunden, in Gruppen, allein oder gegen den Computer. Alles läuft auf dem
eigenen Server, es werden keine fremden Dienste aufgerufen.

## Spiele

| Spiel | Personen | Computer | Bekannt als |
| --- | --- | --- | --- |
| Schach | 2 | ja | |
| Dame | 2 | ja | |
| Mühle | 2 | ja | |
| Backgammon | 2 | ja | |
| Gipfelsturm (1, 2, 3 oder 5 Figuren am Gipfel) | 2–4 | ja | Malefiz |
| Weltenreich (fünf Karten) | 2–6 | ja | Risiko |
| Pool-Billard (8-Ball) | 2 | ja | |
| Vier in einer Reihe | 2 | ja | Vier gewinnt |
| Ludo (Brett für 4, 6 oder 8) | 2–8 | ja | Mensch ärgere dich nicht |
| Schiffe versenken | 2 | ja | |
| Paare finden | 1–8 | ja | Memory |
| Poker (Texas Hold’em, nur Spielchips) | 2–8 | ja | |
| Buntes Mau-Mau – Die letzte Karte | 2–8 | ja | Uno |
| Stapel leer! (drei Stapel-Regeln) | 2–6 | ja | Skip-Bo |
| Zehn Etappen | 2–6 | ja | Phase 10 |
| Solitär (auch als Wettrennen) | 1–8 | nein | |
| Elferreihe | 2–6 | ja | Elfer raus! |
| Stadt Land Fluss | 2–8 | nein | |
| Galgenmännchen | 1–8 | ja | |
| Sudoku (4 × 4 bis 16 × 16; allein, Wettrennen oder gemeinsam) | 1–8 | nein | |
| Tic-Tac-Toe | 2 | ja | |
| Häusermeer | 2–6 | ja | Monopoly |
| Minensuche (allein, Wettrennen oder gemeinsam) | 1–8 | nein | Minesweeper |
| Flipper | 1–8 | nein | Pinball |
| Blocksturz | 1–8 | nein | Tetris |
| Bit-Battle (Binärzahlen und IPv4, Lernfeld 5) | 1–8 | nein | Cisco Binary Game |
| Malen und Raten | 2–8 | nein | Montagsmaler |
| Schlange (alle auf einem Feld) | 1–8 | bis zu 3 Computer-Schlangen | Snake |
| Steinbrecher (zehn Stufen, Extras) | 1–8 | nein | Breakout |
| Quizduell (eingebaute oder eigene Fragen) | 1–8 | ja | |
| Kabelsalat (allein, Wettrennen oder gemeinsam) | 1–8 | nein | NetWalk |

Bei Markenspielen verwendet LT4-Docs eigene Namen, eigene Grafiken und eigene Regeltexte. Die Suche in
der Spielauswahl findet sie auch unter dem bekannten Namen.

### Einstellungen einzelner Spiele

- **Gipfelsturm**: Wie viele eigene Figuren auf den Gipfel müssen. Mit allen fünf dauert es sehr lange.
- **Stapel leer!**: vier Stapel von 1 bis 12, vier von 12 bis 1 oder je zwei.
- **Weltenreich**: Fünf Reiche (24 Gebiete), Kleines Tal (15), Ringwelt (26), Inselreich (30) und Großer
  Kontinent (42).
- **Flipper**: sechs verschieden aufgebaute Tische. Weltraum (Umlaufbahn, schwarzes Loch, Rampe), Dschungeltempel
  (Steine vor dem Heiligtum, dritter Flipper), Neonstadt (zwei Stockwerke, vier Flipper), Vulkan (Rampe in den
  Krater), Tiefsee (schwimmende Bumper, Strudel, verbundene Muscheln) und Polarstation (klassisch). Jeder Tisch hat
  Aufträge, die der Reihe nach Punkte bringen. Alle Mitspielenden spielen am selben Tisch.
- **Häusermeer** (Angebote lassen sich annehmen, ablehnen oder mit einem Gegenangebot beantworten): 15, 30 oder 50 Runden, dann gewinnt das größte Vermögen, oder bis alle anderen pleite sind
  (höchstens 150 Runden). Tauschen geht vor und nach dem Würfeln.
- **Blocksturz**: bis das Feld voll ist oder 3 bzw. 5 Minuten. Mit Zeitlimit gibt es keine Pause.
- **Bit-Battle**: nur Binärzahlen oder gemischt mit IPv4 (Subnetzmaske, Netzadresse, Broadcast, nutzbare Hosts).
- **Malen und Raten**: gemischte Wörter oder IT und Technik, deutsch oder englisch, 1 bis 3 Bilder pro Person, 60, 80
  oder 120 Sekunden. Wer rät, sieht das Wort erst nach der richtigen Lösung.
- **Schlange**: Hindernisse (keine, Steine, vier Räume, Hecken), Wände oder offener Rand, Geschwindigkeit, Runden und
  Computer-Schlangen.
- **Steinbrecher**: 1, 3 oder 5 Leben und die Geschwindigkeit des Balls.
- **Quizduell**: siehe unten.
- **Kabelsalat**: 5 × 5 bis 11 × 11. Kästen mit drei Anschlüssen sind Switches.

Minensuche, Flipper, Blocksturz, Bit-Battle und Steinbrecher spielt jede Person für sich, wann sie möchte. Alle haben
dasselbe Feld, dieselben Steine oder dieselben Aufgaben. Bei Schlange, Malen und Raten und Quizduell sind alle
gleichzeitig dabei: Es geht los, wenn alle auf **Ich bin bereit** geklickt haben, spätestens nach 90 Sekunden.

### Quizduell mit eigenen Fragen

Unter **Fragen** gibt es eingebaute Themen (IT und Netzwerke, Allgemeinwissen, Mathe und Naturwissenschaft) und
**Aus meinen Seiten**. Damit wählt man bis zu fünf Seiten aus. Das Spiel nimmt von dort:

- **Auswahlfragen**, auch mit mehreren richtigen Antworten, samt Erklärung
- **Lernkarten** und den **Vokabeltrainer**: gefragt ist die Rückseite, die falschen Antworten stammen von anderen
  Karten desselben Stapels. Ein Stapel braucht deshalb mindestens zwei verschiedene Karten.

Es gelten die Rechte der einladenden Person: Seiten ohne Zugriff und Seiten einer laufenden Prüfung lassen sich nicht
nehmen, und Fragen mit verborgener Lösung fallen weg. Die Mitspielenden sehen die Fragen im Spiel, auch wenn sie die
Seite selbst nicht öffnen dürfen. Punkte zählen nur im Spiel, nicht in der Notenübersicht.

## Spielen

1. Im Chat auf **+** und dann **Spiel spielen** klicken, ein Spiel aussuchen und einstellen.
2. **In den Chat einladen** schickt eine Karte in den Chat. Andere klicken dort auf **Mitspielen**.
   Im Einzelchat geht es los, sobald beide dabei sind. In Gruppen startet, wer eingeladen hat, oder
   das Spiel beginnt von selbst, wenn alle Plätze besetzt sind.
3. **Jetzt gegen den Computer** bzw. **Jetzt allein spielen** startet sofort.

- Freie Plätze lassen sich mit Computer-Mitspielern füllen.
- Wer im Chat ist, aber nicht mitspielt, kann zuschauen. Verdeckte Karten anderer sieht niemand.
- Die Spielregeln stehen im Spielfenster rechts.
- Spiele müssen nicht am Stück gespielt werden. Alle offenen Spiele stehen im Freunde-Menü unter
  **Meine Spiele**, mit dem Hinweis, wo man dran ist.
- Ist man dran und schaut gerade nicht zu, kommt eine kurze Meldung, nach 20 Sekunden zusätzlich ein
  Eintrag in der Glocke (Reiter **Chat**) und auf Wunsch eine Push-Nachricht.

### Rückgängig

Wer allein oder nur gegen Computer spielt, kann Züge zurücknehmen: mit **Rückgängig** im Spielfenster oder
**Strg+Z**. Das nimmt den letzten eigenen Zug und die Computer-Züge danach zurück, bis zu 50 Züge weit und
auch nach dem Spielende. Würfel und Karten fallen danach wieder gleich, ein Wurf lässt sich also nicht so
lange wiederholen, bis er passt.

Nicht möglich ist das, sobald ein zweiter Mensch mitspielt, nach dem Aufgeben und bei Spielen in Echtzeit
(Flipper, Blocksturz, Bit-Battle, Schlange, Steinbrecher, Quizduell). Solitär hat einen eigenen Knopf auf dem Spielfeld.

### Abwesende Mitspielende

Beim Einladen wird eine Bedenkzeit pro Zug gewählt (5 Minuten, 1 Stunde oder 1 Tag). Ist sie um, können
die anderen den Computer für die abwesende Person spielen lassen. Sie kann jederzeit zurückkommen und
wieder selbst spielen.

**Aufgeben** beendet Spiele zu zweit. Bei mehr Personen spielt der Computer für die Person weiter.

## Einstellungen (Einstellungen > Freunde und Chat)

- **Mini-Games in Chats erlauben**: schaltet neue Spiele ein oder aus. Laufende bleiben erhalten.
- **Abgeschaltete Spiele**: einzelne Spiele sperren, zum Beispiel Poker an einer Schule.

Spiele hängen an ihrer Chatnachricht: Wird sie gelöscht oder läuft die Speicherdauer des Chats ab,
verschwindet auch das Spiel. Pro Chat sind höchstens 20 offene Spiele möglich.

## Technik

- Server: `apps/server/src/lt4/games`. Jedes Spiel ist eine reine Regel-Datei in `engines/`
  (Aufbau, Zug prüfen, Sicht pro Person, Ergebnis, Computer-Zug), eingetragen in `registry.ts`.
  Der Server prüft jeden Zug und schickt jeder Person nur ihre eigene Sicht.
- Tabelle `lt4_chat_games` (Migration `20261222T090000-lt4-chat-games`), Spielstand als JSON.
- Oberfläche: `apps/client/src/lt4/games`, ein Brett pro Spiel in `boards/`, Namen und Einstellungen in
  `catalog.ts`, Regeltexte in `rules.ts`. Das Spielfenster lädt erst beim Öffnen nach.
- Echtzeitspiele (Flipper, Blocksturz, Bit-Battle): Die Regeln liegen in
  `packages/editor-ext/src/lib/arcade`, weil Browser und Server denselben Code brauchen. Der Browser spielt
  flüssig vor und schickt nur Eingaben (Ablageplätze, Lösungen, Tastendrücke). Der Server rechnet sie nach
  und zählt die Punkte selbst. Beim Flipper wird deshalb jede Kugel mit fester Schrittweite nachgespielt.
- Schlange: Der Server hält den Stand von vor einer Sekunde und die Richtungswechsel seitdem. Jeder Browser rechnet
  daraus das Jetzt aus. So wirken eigene Eingaben sofort, und bis zu einer Sekunde verspätete zählen noch.
- Steinbrecher: Die Eingaben kommen alle paar Sekunden als Paket (`bricks.ts`). Nach dem Neuladen geht es beim letzten
  Paket weiter. Neue Stufen: `BRICKS_LEVELS`.
- Quizduell: eingebaute Fragen in `engines/quiz-questions.ts`, Fragen aus Seiten in `quiz-pages.service.ts`. Lösungen
  verlassen den Server erst nach der Antwort. Wörter für Malen und Raten: `engines/drawing-words.ts`.
- Rückgängig: `undo.ts` merkt sich die Stände vor jedem eigenen Zug im Spielstand (`undoLog`). Mit
  `undo: false` nimmt sich ein Spiel davon aus. Schlüssel im Spielstand dürfen keinen Unterstrich enthalten.
- Spielkarten: `cards.tsx` zeichnet alle Karten selbst als SVG und lässt sie fliegen (`useCardFlight`,
  Kennungen über `data-card` und `data-from`). Wer im System „Bewegungen reduzieren“ einschaltet, sieht
  keine Flüge. Die Farbkarten sehen bewusst anders aus als bei bekannten Marken.
- Neuer Flippertisch: Aufbau und Aufträge in `packages/editor-ext/src/lib/arcade/pinball-tables.ts`, Farben und
  Hintergrund in `boards/pinball-themes.ts`, Name in `catalog.ts`. `games.spec.ts` prüft, ob alles erreichbar ist.
- Neue Karte für Weltenreich: `engines/conquest-maps.ts` und die Auswahl in `catalog.ts`.
- Neues Spiel ergänzen: Regel-Datei, `registry.ts`, `catalog.ts`, `rules.ts`, Brett und Übersetzungen.
