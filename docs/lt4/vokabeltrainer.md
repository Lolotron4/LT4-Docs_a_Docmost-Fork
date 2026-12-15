# Vokabel- und Fachwörtertrainer

Ab LT4-Docs v1.36.0 (Client-App 0.22.0).

Ein Block mit einer Wortliste, die man **eintippen**, **auswählen** (vier Antworten) oder als
**Karteikarte** lernen kann. Es gibt zwei Arten:

- **Vokabeltrainer** (`/vokabeltrainer`, auch `/vokabeln`): Wort ↔ Bedeutung in zwei Sprachen,
  mit Vorlesen und Sonderzeichen-Leiste.
- **Fachwörtertrainer** (`/fachwörter`, auch `/fachbegriffe`, `/glossar`): Begriff ↔ Erklärung,
  z. B. für Lernfelder. Voreingestellt: Erklärung zeigen, Begriff gesucht, zuerst „Auswählen“.

## Unterschied zu den Lernkarten

| | Lernkarten (`/lernkarten`) | Vokabeltrainer |
|---|---|---|
| Abfrage | Karte umdrehen, selbst bewerten | Eintippen mit automatischer Prüfung, Auswählen oder Karteikarte |
| Liste | Vorder-/Rückseite | Wort, Bedeutung, Lektion, Beispielsatz, Tipp |
| Richtung | legt die Lehrkraft fest | Lehrkraft legt fest oder lässt Lernende wählen |
| Lektionen | – | Lernende wählen, welche Lektionen sie üben |
| Vorlesen | – | Lautsprecher-Knopf, auf Wunsch automatisch |

Der Karteikasten (fünf Fächer, Standard: Wiederholung nach 1, 3, 7, 14, 30 Tagen, im Vokabeltrainer einstellbar) und die Auswertung
„Lernstand aller“ sind dieselben wie bei den Lernkarten.

## Liste anlegen

Nach dem Einfügen öffnet sich der Dialog. **Liste einfügen** nimmt ganze Listen auf, eine Zeile pro Wort:

```
# Unit 3 – At home
house = Haus; Gebäude
(to) cook = kochen
kitchen = Küche | We cook in the kitchen.
```

- Trenner zwischen Wort und Bedeutung: `=`, Tab (aus Excel), ` - `, `:` oder `;`.
- Eine dritte Spalte nach ` | ` (oder ein weiterer Tab) wird zum **Beispielsatz**.
- `# Name` setzt die **Lektion** für die folgenden Wörter.
- Im Antwortfeld: mehrere richtige Antworten mit `;` trennen, optionale Teile in Klammern:
  `(to) go` erlaubt „to go“ und „go“.
- Über den Pfeil neben jeder Zeile gibt es Beispielsatz und eigenen Tipp (sonst zeigt „Tipp“
  die Anfangsbuchstaben).
- „Spalten tauschen“ dreht die ganze Liste samt Sprachen um.

Höchstens 500 Wörter pro Block.

## Einstellungen

- **Abfragen**: nur eine Richtung oder „Beide, Lernende wählen“ (Lernstand zählt je Richtung).
- **Lernarten**: welche der drei Arten erlaubt sind; die erste ist voreingestellt.
- **Eingetippte Antworten prüfen**:
  - Groß-/Kleinschreibung ignorieren (Standard an; aus = falsche Schreibung zählt „fast richtig“).
  - Kleine Tippfehler erlauben (1 Fehler ab 5 Buchstaben, 2 ab 9). Zählt „fast richtig“.
  - Fehlende Akzente (é, ü, ñ, ß → ss, ä → ae …): als fast richtig, richtig oder falsch werten.
- Lernstand speichern: **pro Person** (mit Schalter „Karteikasten mit Fächern anzeigen“: aus = Fächer
  ausgeblendet, die Wiederholung nach Lernstand läuft im Hintergrund weiter), **nicht speichern (nur üben)**:
  ohne Fächer, „Lernen starten“ übt alle Wörter, oder **„Nicht speichern – nur Wortliste“**:
  Lesende sehen dann nur die Wortliste (mit Lektionen, Beispielsätzen und Vorlese-Knöpfen), ohne Lernarten und Lernstand.
- **Wiederholung**: nach wie vielen Tagen ein Wort aus Fach 1–5 wiederkommt und wann „Unsicher“/fast richtig
  wiederkommt. Vorlagen: Standard (1, 3, 7, 14, 30), Vor einem Test (1, 1, 2, 3, 5), Jeden Tag, Langfristig
  (2, 7, 21, 60, 180), oder eigene Werte (0–365 Tage, 0 = am selben Tag). Gilt ab der nächsten Antwort.
- Neue Wörter pro Runde, zufällige Reihenfolge.

## Lernen

- **Eintippen**: Enter prüft, Enter noch einmal geht weiter. Richtig = „Gewusst“, fast richtig =
  „Unsicher“ (kommt morgen wieder), falsch = „Nicht gewusst“ (kommt in der Runde noch einmal).
  „Ich hatte recht“ zählt eine Antwort trotzdem als gewusst (z. B. Synonym). Mit Tipp höchstens
  „fast richtig“. Unter dem Feld gibt es Sonderzeichen passend zur Sprache.
- **Auswählen**: vier Antworten aus derselben Liste (bevorzugt aus derselben Lektion), Tasten 1–4.
- **Karteikarte**: umdrehen und selbst bewerten wie bei den Lernkarten.
- **Wortliste**: alle Wörter mit Fach; eine Spalte lässt sich zum Selbsttest abdecken, ein Klick deckt auf.
- Nach der Runde: Liste der Fehler und „Fehler üben“ (ändert den Lernstand nicht).
- Vorlesen über die Sprachausgabe des Browsers (wie „Vorlesen“). Latein wird nicht vorgelesen.

## Speicherung

- Web: Lernstand pro Person auf dem Server in derselben Tabelle wie die Lernkarten
  (`lt4_flashcard_progress`, `deck_id` = ID des Blocks), zusätzlich im Browser für offline. Keine Migration.
- Wer die Seite bearbeiten darf, sieht über das Diagramm-Symbol den Lernstand aller und die schwierigsten Wörter.
- Client-App: Lernstand bleibt auf dem Gerät. Liste und Einstellungen wandern mit `.lt4docs` und dem Server-Import.
- Export (HTML, Markdown, Word): Tabelle bzw. Liste Wort – Bedeutung mit Lektionen.

## Grenzen

- Zählt (wie die Lernkarten) nicht in der Notenübersicht.
- Im Prüfungsmodus wird die Wortliste nicht ausgeblendet; für Tests Auswahlfragen oder Lückentext nehmen.
