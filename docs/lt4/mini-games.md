# Mini-Games im Chat (LT4 v1.40.0)

21 Spiele direkt im Chat, mit Freunden, in Gruppen, allein oder gegen den Computer. Alles läuft auf dem
eigenen Server, es werden keine fremden Dienste aufgerufen.

## Spiele

| Spiel | Personen | Computer | Bekannt als |
| --- | --- | --- | --- |
| Schach | 2 | ja | |
| Dame | 2 | ja | |
| Mühle | 2 | ja | |
| Backgammon | 2 | ja | |
| Sperrstein | 2–4 | ja | Malefiz |
| Weltenreich | 2–6 | ja | Risiko |
| Pool-Billard (8-Ball) | 2 | ja | |
| Vier in einer Reihe | 2 | ja | Vier gewinnt |
| Rausgeworfen! (Brett für 4, 6 oder 8) | 2–8 | ja | Mensch ärgere dich nicht |
| Schiffe versenken | 2 | ja | |
| Paare finden | 1–8 | ja | Memory |
| Poker (Texas Hold’em, nur Spielchips) | 2–8 | ja | |
| Farbwirbel | 2–8 | ja | Uno |
| Stapellauf | 2–6 | ja | Skip-Bo |
| Zehn Etappen | 2–6 | ja | Phase 10 |
| Solitär (auch als Wettrennen) | 1–8 | nein | |
| Elferreihe | 2–6 | ja | Elfer raus! |
| Stadt Land Fluss | 2–8 | nein | |
| Galgenmännchen | 1–8 | ja | |
| Sudoku (allein, Wettrennen oder gemeinsam) | 1–8 | nein | |
| Tic-Tac-Toe | 2 | ja | |

Bei Markenspielen verwendet LT4-Docs eigene Namen, eigene Grafiken und eigene Regeltexte. Die Suche in
der Spielauswahl findet sie auch unter dem bekannten Namen.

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
- Neues Spiel ergänzen: Regel-Datei, `registry.ts`, `catalog.ts`, `rules.ts`, Brett und Übersetzungen.
