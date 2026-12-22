# Wort-Detektiv

Ein Aufgabenblock mit einem Text, in dem Lesende bestimmte Wörter suchen, anklicken und so wie mit einem Textmarker markieren: Fachwörter, Fremdwörter, Nomen, Verben, Rechtschreibfehler und so weiter.

## Einfügen und bearbeiten

1. Im Editor `/` tippen und **Wort-Detektiv** wählen (Suchbegriffe: detektiv, markieren, fachwörter, fremdwörter, textmarker).
2. Anweisung anpassen und den **Text** eintippen oder einfügen.
3. Unter **Gesuchte Wörter anklicken** die Wörter im Text anklicken. Noch einmal klicken entfernt sie.
   - **Begriffe aus mehreren Wörtern** (z. B. „ohmsches Gesetz“): mit gedrückter Maustaste über die Wörter ziehen.
   - **Gleiches Wort im ganzen Text mitnehmen** (Standard an): Kommt ein Wort mehrfach vor, werden alle Stellen gesucht. Jede Stelle zählt einzeln.
4. Auf Wunsch zu jedem Wort eine **Erklärung** eintragen. Lesende sehen sie, sobald sie das Wort gefunden und geprüft haben, oder zusammen mit der Lösung.

Später ändert man den Block über den Stift oben rechts (nur mit Schreibrecht).

### Schreibweise im Textfeld

Die gesuchten Wörter stehen im Textfeld in eckigen Klammern und lassen sich auch direkt tippen (praktisch auf dem Handy, wo das Ziehen nicht geht):

| Schreibweise | Bedeutung |
| --- | --- |
| `[Diode]` | gesuchtes Wort |
| `[ohmsche Gesetz]` | gesuchter Begriff aus mehreren Wörtern |
| `[Diode\|Lässt Strom nur in eine Richtung durch]` | mit Erklärung |
| `\[1\]` | normale eckige Klammern |

`[...]` für eine Auslassung bleibt normaler Text. Fußnoten wie `[1]` aus kopierten Artikeln gelten dagegen als gesuchtes Wort; unten anklicken entfernt sie.

### Einstellungen

- **Anzahl der gesuchten Wörter anzeigen** (Standard an)
- **Falsch markierte Wörter kosten einen Punkt** (Standard an). Ohne Abzug gäbe es volle Punktzahl, wenn man einfach alles markiert.
- **Dürfen ihre Antworten prüfen** (Standard an) und **Dürfen die Lösung anzeigen** (Standard aus)
- **Antworten speichern**: pro Person, pro Gruppe, gemeinsam für alle, nicht speichern oder nur Lösungen, wie beim [Lückentext](lueckentext.md)

## Lösen

- Wort anklicken oder antippen markiert es, noch einmal hebt die Markierung auf. Bei mehrteiligen Begriffen alle Wörter markieren.
- **Tastatur**: Mit Tab in den Text, mit den Pfeiltasten von Wort zu Wort, Leertaste oder Enter markiert.
- **Prüfen** zeigt richtige Wörter grün und falsche rot durchgestrichen. Gelb bleibt ein Wort, das zu einem längeren Begriff gehört, der noch nicht vollständig markiert ist. Fehlende Wörter verrät das Prüfen nicht, nur ihre Anzahl.

## Bewertung und Ergebnisse

Ein Punkt pro gefundenem Wort oder Begriff, minus ein Punkt pro falsch markiertem Wort (nie unter 0, abschaltbar). Die Aufgabe zählt in der [Notenübersicht](notenuebersicht.md) und in [Lernpfaden](lernpfade.md) mit.

Über das Diagramm-Symbol sehen Schreibberechtigte:

- **Pro Wort**: wie viele es gefunden haben und welche Wörter oft falsch markiert wurden
- **Pro Person / Pro Gruppe**: Punkte, gefundene und falsch markierte Wörter, wer noch fehlt. Einzelne Antworten lassen sich löschen.

## Hinweise

- Im [Prüfungsmodus](pruefungsmodus.md) und bei bewerteten Aufgaben ohne „Prüfen“ und „Lösung zeigen“ werden die gesuchten Wörter nicht an Lesende ausgeliefert ([Lösungsschutz](sicherheit.md)). Sonst stehen sie im Seiteninhalt.
- Höchstens 20.000 Zeichen Text, 150 gesuchte Stellen und 200 Markierungen pro Antwort.
- Word-, HTML- und Markdown-Export sowie die Suche enthalten den Text ohne Hinweis auf die gesuchten Wörter.
- In der Client-App bleiben die Markierungen auf dem Gerät.
- Technisch: Knoten `wordhunt` (Block-ID `wordHuntId`), Antworten in `lt4_cloze_answers` über `/api/cloze/*` als `Wortnummer=Wort`, keine Migration. Wird der Text später geändert, werden Markierungen am Wort wiedergefunden. Bewertung: `scoreWordHunt` aus `@docmost/editor-ext`.
