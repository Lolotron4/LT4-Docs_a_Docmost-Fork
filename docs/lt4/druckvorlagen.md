# Druckvorlagen

**⋯ > Drucken / PDF…** auf einer Seite öffnet den Druckdialog. Links wählt man die Vorlage, rechts
steht die Vorschau Blatt für Blatt. **Drucken oder als PDF speichern** öffnet das Druckfenster des
Browsers; dort lässt sich als Ziel auch „Als PDF speichern“ wählen.

Hell oder dunkel gilt nur für den Druck und ist unabhängig von der eigenen Oberfläche.

## Aus der Seite erzeugt

Eingebaut sind A4, A3 und A5, jeweils hell und dunkel, und ein Arbeitsblatt mit Feldern für Name,
Klasse und Datum. Jede Vorlage lässt sich vor dem Drucken anpassen:

| Einstellung | Möglichkeiten |
| --- | --- |
| **Farben** | Hell oder dunkel (der Hintergrund reicht bis zum Blattrand) |
| **Papierformat** | A3, A4, A5, A6, Letter oder eigenes Format (50 bis 1200 mm), Hoch- oder Querformat |
| **Größe des Inhalts** | 50 bis 200 % |
| **Inhalt** | Seitentitel, Autor und letzte Änderung, Felder für Name/Klasse/Datum, neues Blatt bei jeder Überschrift 1, zugeklappte Bereiche mitdrucken |
| **Ränder** | oben, unten, links, rechts in mm |
| **Kopf- und Fußzeile** | je links, Mitte, rechts, mit Platzhaltern |

Platzhalter: `{title}` Seitentitel, `{space}` Bereich, `{author}` Ersteller der Seite, `{user}` wer
gerade druckt, `{date}` heute, `{updated}` letzte Änderung, `{page}` Blattnummer, `{pages}` Anzahl
Blätter.

Zu breite Tabellen werden verkleinert statt abgeschnitten, Aufgabenblöcke möglichst nicht auf zwei
Blätter verteilt. Ein Seitenumbruch im Text (`/Seitenumbruch`) beginnt ein neues Blatt. Knöpfe werden
nicht gedruckt, und statt eingebetteter Webseiten steht die Adresse da.

## Eigene Vorlagen speichern

**Als Vorlage speichern…** legt die aktuellen Einstellungen ab:

| Verfügbar für | Wer sieht sie | Wer darf anlegen und ändern |
| --- | --- | --- |
| **Nur mich** | man selbst, auf allen Seiten | man selbst |
| **Diese Seite** | alle, die die Seite öffnen dürfen | alle mit Schreibrecht auf der Seite |
| **Alle, auf allen Seiten** | alle | Anlegen und eigene ändern: Rollenrecht *Vorlagen erstellen*; fremde: *Vorlagen verwalten* |

Beim Öffnen ist eine an der Seite hinterlegte Druckdatei oder Vorlage vorausgewählt, sonst die zuletzt
benutzte.

## Fertige Druckdateien (PDF) hinterlegen

Mit Schreibrecht auf der Seite: **Druckdatei (PDF) hinterlegen**, Datei wählen, Name, Format und
hell/dunkel angeben (das Format wird aus der PDF vorgeschlagen). So kann eine Seite z. B. ein
gestaltetes A3-Plakat und eine A5-Fassung mitbringen. Alle, die die Seite öffnen dürfen, können sie
ansehen, drucken und herunterladen. Mehrere Dateien pro Seite sind möglich.

Die PDF ist ein Anhang der Seite: Sie zählt im [Datei-Manager](datei-manager.md) als verwendet.
**Druckdatei löschen** entfernt auch die Datei, außer sie steht zusätzlich im Inhalt einer Seite.

## Grenzen

- Der Drucker muss das Papierformat können. Als PDF speichern geht mit jedem Format.
- Farbiger Blattrand sowie Kopf- und Fußzeile brauchen einen aktuellen Browser auf Chromium-Basis
  (Chrome, Edge, Brave, Helium, ab Version 131). Andere Browser drucken die Seite, lassen Kopf-/Fußzeile
  und Randfarbe aber eventuell weg.
- Ist Export/Drucken für Bereich oder Seite gesperrt, ist auch der Druckdialog gesperrt.
- Hinterlegte Vorlagen und PDFs werden beim Kopieren einer Seite nicht mitkopiert.
- Datenbank-Seiten druckt weiterhin direkt der Browser. Geteilte Seiten und die Client-App haben den
  Dialog noch nicht.

## API

Alle Endpunkte `POST`, nur angemeldet:

| Endpunkt | Inhalt |
| --- | --- |
| `/api/lt4-print-templates/list` | `pageId?` |
| `/api/lt4-print-templates/create` | `scope` (`private`, `workspace`, `page`), `name`, `config`, `pageId?`, `attachmentId?` |
| `/api/lt4-print-templates/update` | `id, name?, config?` |
| `/api/lt4-print-templates/delete` | `id` |
