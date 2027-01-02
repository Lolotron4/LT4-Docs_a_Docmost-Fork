# Musik: Playlisten und Alben (LT4 v1.40.1)

Der Punkt **Musik** in der linken Leiste der Startseite (`/home`) führt zu den eigenen Playlisten und zu den Alben.
Gespielt wird im Mini-Player unten rechts, die Musik läuft beim Seitenwechsel weiter.
Er lässt sich auch in den [Mini-Games](mini-games.md#musik-und-soundeffekte) bedienen, die Spielmusik schweigt dann.

| | Playlisten | Alben |
| --- | --- | --- |
| Sehen und abspielen | nur die Person selbst, auch Admins nicht | alle angemeldeten Personen |
| Anlegen | jede Person | Rollenrecht „Alben anlegen“ (standardmäßig jede Rolle) |
| Ändern und löschen | die Person selbst | wer das Album angelegt hat, sonst Rollenrecht „Alben verwalten“ |

## Musik-Player in der Kopfzeile (ab v1.40.2)

In jedem Bereich steht oben neben dem Freunde-Menü eine Note. Sie öffnet den Musik-Player als Seitenleiste:

- **Dieser Bereich**: alle Audiodateien, die auf Seiten des Bereichs eingebaut sind, im Musik-Player oder als einzelne
  Audiodatei. Jede Person sieht nur Dateien von Seiten, die sie öffnen darf. Dateien, die auf keiner Seite mehr stehen,
  fehlen.
- **Playlisten und Alben**: die eigenen Playlisten und gespeicherten Alben zum direkten Abspielen.

Ein Punkt an der Note zeigt, dass gerade Musik läuft. Nach dem Schließen geht es im Mini-Player weiter.

### Einzelne Dateien ausschließen

Aufnahmen wie Hörverstehen-Aufgaben passen nicht zwischen die Musik. Unter **⋮ am Titel → Vom Player ausschließen**:

- **Nur für mich**: fehlt nur bei dir, geht auch mit reinem Leserecht.
- **Für alle im Bereich**: fehlt bei allen. Das kann, wer im Bereich Seiten bearbeiten darf.

Auf der Seite selbst und in Playlisten bleibt die Datei abspielbar. Unter **Vom Player ausgeschlossen** am Ende der Liste
holt der Pfeil sie zurück. Wer nur lesen darf, sieht dort nur die selbst ausgeschlossenen.

## Gespeicherte Alben

Das Lesezeichen am Album (oder **Speichern** im geöffneten Album) legt es unter **Gespeicherte Alben** ab. Die Auswahl gilt
nur für die eigene Person, zuletzt gespeicherte Alben stehen vorn. Wird ein Album gelöscht, verschwindet es auch dort.

## Album „Mini-Game-Musik“

Dieses Album ist immer da und enthält die Musik aller [Mini-Games](mini-games.md), auch neuer. Es lässt sich nicht ändern
oder löschen, einzelne Stücke passen aber in eigene Playlisten und Alben. Es belegt keinen Speicher: Der Browser berechnet
ein Stück beim Abspielen, darum dauert der Start ein paar Sekunden. Bekommt ein Spiel neue Musik, bleibt das frühere Stück
im Album, zum Beispiel „Ewige Feinde v1“.

## Titel hinzufügen

- **Hinzufügen** in der geöffneten Liste: Audiodateien hochladen (auch hineinziehen), **Gespeicherte Musik** von Seiten
  oder ein **Web-Stream**.
- **⋮ am Titel → Zu Playlist hinzufügen…** auf der Musik-Seite und in jedem [Musik-Player](musik-player.md) auf einer
  Seite, auch mit reinem Leserecht. Der Knopf neben **Wiedergeben** nimmt gleich alle Titel.

Reihenfolge, Name und Interpret eines Titels stehen unter ⋮ am Titel, Name und Bild der Liste unter ⋮ neben **Hinzufügen**.

## Wem gehört die Datei?

- **Datei von einer Seite in einer Playlist**: Die Playlist verweist nur darauf. Wer die Seite nicht mehr öffnen darf,
  hört auch den Titel nicht mehr. Wird die Datei gelöscht, verschwindet er aus der Playlist.
- **Datei von einer Seite in einem Album**: Das Album bekommt eine eigene Kopie, damit alle sie hören können.
- **Hier hochgeladene Datei**: hört nur, wer sie hochgeladen hat, solange sie nicht in einem Album liegt.
- **Titel aus einem Album in einer Playlist**: verschwindet dort, wenn er aus dem Album entfernt wird.

Hochgeladene Musik liegt im normalen Speicher unter `<Arbeitsbereich>/lt4-music/`. Sie wird gelöscht, sobald sie in keinem
Album und in keiner Playlist der hochladenden Person mehr liegt. Im Datei-Manager erscheint sie nicht.

## Grenzen

- 500 Titel pro Liste, 100 Playlisten pro Person. Dateigröße wie bei Anhängen (`FILE_UPLOAD_SIZE_LIMIT`), Bilder bis 10 MB.
- Die Client-App zeigt den Musik-Bereich nicht. Gäste geteilter Seiten haben keine Playlisten.
- Im Prüfungsmodus wird die Musik nicht gesperrt.
