# Datei-Manager

Ab LT4-Docs v1.38.0.

Der Datei-Manager zeigt alle hochgeladenen Dateien und Bilder: wie viel Platz sie belegen, wo sie
verwendet werden und welche niemand mehr braucht. Dateien lassen sich suchen, ansehen, einzeln oder als
ZIP herunterladen und löschen.

## Wo finde ich ihn?

- **Alle Bereiche:** linke Leiste > **Dateien** (`/files`). Oben eine Übersicht nach Dateiart und
  nach Bereich; ein Klick auf einen Bereich filtert die Liste.
- **Ein Bereich:** Bereichsmenü (**⋯** neben dem Bereichsnamen) > **Dateien** (`/s/<bereich>/files`).

Ab v1.38.1 braucht man dafür das Rollenrecht **Datei-Manager nutzen** (hat standardmäßig jede Rolle),
siehe [rollen.md](rollen.md).

## Was sehe ich?

Nur Dateien, die man auch herunterladen dürfte: aus Bereichen, in denen man Mitglied ist (auch über
Gruppen), und von Seiten, die man öffnen darf. Seitenrechte (eingeschränkte Seiten),
laufende Prüfungen und noch gesperrte Lernpfad-Schritte werden beachtet.

Pro Datei: Vorschaubild bzw. Symbol, Name, Art, Größe, die Seite, zu der sie gehört, Verwendung,
wer sie wann hochgeladen hat und den **Speicherort** (siehe unten).

Filter: Suche (Dateiname oder Seitentitel), Bereich, Art (Bilder, Videos, Audio, PDF, Dokumente,
Archive, Sonstige), Verwendung, *Nur meine Uploads*; sortierbar nach Datum, Name oder Größe.

Ein Klick auf den Dateinamen öffnet eine **Vorschau** (Bilder, Videos, Audio, PDF).

### Verwendung

| Anzeige | Bedeutung |
| --- | --- |
| **Verwendet** / **N Seiten** | Die Datei steht im Inhalt (oder ist Titelbild) mindestens einer Seite, die nicht im Papierkorb liegt. Ein Klick zeigt die Seiten. |
| **Ungenutzt** | Keine Seite verwendet die Datei (z. B. Bild wieder aus der Seite entfernt). |
| **Nur im Papierkorb** | Nur Seiten im Papierkorb verwenden die Datei. |

Auch Seiten in anderen Bereichen zählen (z. B. ein kopiertes Bild). Seiten, die man nicht öffnen darf,
werden nur als Anzahl genannt. Die Verwendung wird bei jedem Aufruf frisch aus den Seiten ermittelt.

**Nicht geprüft** werden ältere Versionen im Seitenverlauf. Wird eine gelöschte Datei in einer alten
Version verwendet und diese wiederhergestellt, fehlt dort das Bild.

## Löschen

| Wer | Was |
| --- | --- |
| Bereichs-Admins | alle Dateien ihres Bereichs (wie im Docmost-Kern) |
| Rollenrecht **Dateien verwalten** | alle Dateien in allen Bereichen, die man sehen kann |
| Alle mit Schreibrecht im Bereich | eigene Uploads, sobald sie nicht mehr verwendet werden |

Das Rollenrecht *Dateien verwalten* (Einstellungen > Rollen, Gruppe Arbeitsbereich) haben Owner und
Admin standardmäßig; gespeicherte Rollen mit *Arbeitsbereich-Einstellungen verwalten* bekommen es per
Migration dazu.

- **Einzeln:** **⋯ > Löschen** in der Zeile. Wird die Datei noch verwendet, warnt der Dialog.
- **Mehrere:** Dateien ankreuzen > **Löschen** (oder **Als ZIP herunterladen**, max. 300 Dateien / 2 GB).
- **Aufräumen:** Karte *Ungenutzt* > **Aufräumen** löscht alle ungenutzten Dateien, die man verwalten
  darf. Dateien aus den letzten **24 Stunden** bleiben erhalten (sie könnten gerade eingefügt werden).
  Optional auch Dateien, die nur noch im Papierkorb verwendet werden.

Gelöschte Dateien sind endgültig weg (Datei und Datenbankeintrag). Jede Löschung steht im
**Audit-Log** als *Anhang gelöscht* (mit Quelle `file-manager`).

## Audiodateien umwandeln

Ab v1.39.1. **⋯ > Umwandeln und komprimieren …** in der Zeile, oder mehrere Audiodateien ankreuzen >
**Audio umwandeln**. Format (MP3, OGG, WAV) und Qualität wählen, dann:

- **Gespeicherte Datei ersetzen:** Die Datei wird durch die neue Fassung ersetzt, das Original ist danach
  **endgültig weg**. Alle Seiten, Musik-Player und Freigaben nutzen automatisch die neue Datei, Titelnamen
  im Musik-Player bleiben. Bei gleichem Format wird nur ersetzt, wenn die Datei kleiner wird, und der Name
  bekommt eine Nummer (`lied-2.mp3`).
  Liegt die Datei auf einem externen Speicher, kommt auch die neue Fassung dorthin; ist er gerade nicht
  erreichbar, bleibt sie auf dem Server.
- **Nur herunterladen:** Die gespeicherte Datei bleibt, wie sie ist. Mehrere Ergebnisse kommen als ZIP.

Ersetzen dürfen Bereichs-Admins, Personen mit dem Rollenrecht *Dateien verwalten* und alle mit Schreibrecht
im Bereich für ihre eigenen Uploads. Dateien von Seiten im Papierkorb lassen sich nicht ersetzen. Die
Umwandlung läuft im Browser, das Fenster muss dabei offen bleiben. Das Audit-Log vermerkt den Austausch.

## Externer Speicher

Die Spalte **Speicherort** zeigt, ob eine Datei auf diesem Server (*Intern*) oder auf einem
[externen Speicher](externer-speicher.md) liegt (*Extern*, der Name des Ziels steht im Hinweis).

Ab v1.39.1 lässt sich eine Datei direkt hier verschieben: **⋯ > Auf externen Speicher verschieben …**,
Ziel wählen, **Verschieben**. Bei bereits ausgelagerten Dateien heißt der Eintrag **Speicherort ändern …**
und bietet auch *Dieser Server* an, um die Datei zurückzuholen.

- Nötig ist das Rollenrecht **Externen Speicher verwalten** (standardmäßig nur Owner). Ohne das Recht
  fehlt der Menüpunkt.
- Zur Wahl stehen alle eingeschalteten und verbundenen Ziele, nicht erreichbare sind ausgegraut.
- Seiten verwenden die Datei danach unverändert weiter, Links bleiben gleich.
- Verschoben wird im Hintergrund, der Fortschritt steht über der Liste. Weitere Dateien stellen sich
  hinten an. Klappt es nicht, bleibt die Datei, wo sie ist, und eine Meldung nennt den Grund.
- Viele Dateien auf einmal: Einstellungen > Externer Speicher.

## Nicht enthalten

Sprachaufnahmen (Block), Chat-Dateien, Avatare, Bereichs-/Arbeitsbereich-Logos, KI-Chat- und
Vorlagen-Anhänge werden nicht angezeigt; sie haben eigene Aufräumregeln.

## API

Alle Endpunkte `POST`, nur angemeldet:

| Endpunkt | Inhalt |
| --- | --- |
| `/api/lt4-files/list` | `spaceId?, query?, kind?, status?, mine?, sort?, order?, limit?, offset?` |
| `/api/lt4-files/stats` | `spaceId?` – Größe, Anzahl, ungenutzt, nach Art und Bereich |
| `/api/lt4-files/delete` | `ids[]` – nicht erlaubte IDs kommen unter `skipped` zurück |
| `/api/lt4-files/delete-unused` | `spaceId?, includeTrash?, dryRun?` |
| `/api/lt4-files/replace-audio/<id>` | multipart, Feld `file` (MP3, OGG, WAV) – ersetzt die Audiodatei |
| `/api/lt4-files/zip` | `ids[]` – ZIP-Datei |
