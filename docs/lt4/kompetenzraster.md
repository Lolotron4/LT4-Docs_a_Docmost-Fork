# Kompetenzraster & Selbsteinschätzung

Ab **LT4-Docs v1.40.0** (Client-App 0.26.0) gibt es einen Block, in dem Lernende einschätzen, was sie schon
können. Lehrkräfte sehen die ganze Klasse auf einen Blick und geben eine eigene Einschätzung dazu.

## Einfügen

| Befehl | Was entsteht |
| --- | --- |
| `/kompetenzraster` | Raster mit drei Stufen (Grundlegend, Erweitert, Vertieft) und einer Beschreibung pro Stufe |
| `/selbsteinschätzung` | „Ich kann …“-Liste mit vier Stufen (Noch nicht, Mit Hilfe, Meistens sicher, Sicher) zum Ankreuzen |

Beides ist derselbe Block und lässt sich jederzeit umstellen. Der Dialog öffnet sich beim Einfügen, später
über den Stift:

- **Stufen**: 2 bis 6, frei benennbar, von der niedrigsten zur höchsten. **Vorlage wählen** bietet auch Ampel
  und Smileys an. Beim Wechsel der Vorlage bleiben vorhandene Einschätzungen der Reihe nach erhalten.
- **Kompetenzen**: bis zu 60, auf Wunsch nach Bereichen gruppiert, je mit Link zum Übungsmaterial
  (Internetadresse oder Pfad einer Seite wie `/s/mathe/p/…`).
- **Liste oder Tabelle einfügen**: eine Kompetenz pro Zeile, `# Name` beginnt einen Bereich. Eine Tabelle aus
  Excel, LibreOffice oder Word bringt die Beschreibungen gleich mit: erste Spalte Kompetenz, danach die Stufen.
- **Lernende sehen die Einschätzung der Lehrkraft**: nach der eigenen Einschätzung (Standard, damit sie sich
  zuerst selbst Gedanken machen), sofort oder nie.
- **Lernende können zu jeder Kompetenz einen Kommentar schreiben**

## Für Lernende

- Auf die passende Stufe klicken, nochmal klicken nimmt sie zurück. Gespeichert wird sofort.
- Leserecht auf der Seite genügt.
- Wer sich an einem anderen Tag neu einschätzt, sieht unter der Kompetenz den **Verlauf**, z. B. 1 → 2 → 3.
  Mehrere Änderungen am selben Tag zählen als eine (Tageswechsel nach der Uhr der Datenbank, meist UTC).
- Andere Lernende sehen die eigene Einschätzung nicht.

## Für Lehrkräfte

**Auswertung** (Knopf oben im Block) sehen alle, die die Seite bearbeiten dürfen:

- **Personen**: Tabelle aller Personen mit Zugriff auf die Seite. Kreis = Selbsteinschätzung, Quadrat =
  Lehrkraft, farbig hinterlegt = beide weichen voneinander ab.
- **Person anklicken**: eigene Einschätzung eintragen und zu jeder Kompetenz eine Rückmeldung schreiben.
  **Person benachrichtigen** schickt eine Meldung (Glocke und, falls eingerichtet, Push).
- **Kompetenzen**: Verteilung der Stufen und Durchschnitt, um zu sehen, was die Klasse noch üben muss.
- **CSV** für Excel/LibreOffice, mit den gerade gefilterten Personen.
- **Papierkorb**: Einschätzungen einer Person oder aller löschen (samt Verlauf, nicht rückgängig zu machen).

## Wer darf was?

| | Sich selbst einschätzen | Alle Einschätzungen sehen, Rückmeldung geben | Raster ändern |
| --- | --- | --- | --- |
| Lesende | ✓ | – | – |
| Wer die Seite bearbeiten darf | ✓ | ✓ | ✓ |
| Gäste über einen geteilten Link | nur auf ihrem Gerät | – | – |

Die Einschätzungen stehen nicht im Seiteninhalt, sondern in der Tabelle `lt4_competence_ratings`. Der Server
prüft auch, ob Lernende die Einschätzung der Lehrkraft schon sehen dürfen.

## Grenzen

- Einschätzungen sind keine Noten und zählen nicht in der Notenübersicht.
- Bei einer kopierten Seite oder einem kopierten Block fängt die Kopie ohne Einschätzungen an.
- Exporte (Markdown, HTML, Word, `.lt4docs`) enthalten nur das leere Raster.
- In der Client-App bleiben Einschätzungen auf dem Gerät. Auswertung und Rückmeldung gibt es nur im Browser.
