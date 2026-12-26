# Musik-Player (LT4 v1.39.0)

Der Block **Musik-Player** spielt eine Wiedergabeliste ab, gemischt aus

- **Audiodateien auf dem Server** (MP3, M4A/AAC, OGG/Opus, WAV, FLAC, WebM),
- **Web-Streams**: Internetradio (Icecast/Shoutcast), MP3-/AAC-/OGG-Streams und HLS (`.m3u8`).

Die Musik läuft beim Wechsel auf andere Seiten im **Mini-Player** unten rechts weiter.

## Einfügen

- `/musik` → **Musik-Player**: öffnet gleich die Dateiauswahl (mehrere Dateien gehen auf einmal).
- `/radio` → **Webradio**: öffnet gleich „Web-Stream hinzufügen“.

Dateien lassen sich auch einfach **auf den Block ziehen**. Titel, Interpret und Dauer werden beim
Hochladen aus der Datei gelesen (ID3-Tags bei MP3, sonst aus dem Dateinamen wie `Interpret - Titel.mp3`).

### Gespeicherte Musik

Ab v1.39.1: Über **Gespeicherte Musik** (Ordner-Symbol) lassen sich Audiodateien auswählen, die schon auf
einer Seite liegen, auch mehrere auf einmal. Die Suche findet Dateinamen und Seitentitel, der Bereichsfilter
zeigt nur Dateien aus einem Bereich.

- Angezeigt werden nur Dateien von Seiten, die man selbst öffnen darf. Ohne das Rollenrecht
  „Datei-Manager nutzen“ sind es nur die selbst hochgeladenen. Chat-Dateien und Seiten im Papierkorb fehlen.
- Liegt die Datei auf einer anderen Seite, legt der Server für diese Seite eine **Kopie** an. So können alle
  Lesenden (auch Gäste) sie abspielen, und sie bleibt erhalten, wenn die andere Seite gelöscht wird. Die Kopie
  belegt noch einmal Speicherplatz.
- Liegt sie schon auf derselben Seite, wird sie ohne Kopie verwendet.

### Komprimieren

Ab v1.39.1: **Komprimieren** unten am Block (oder ⋮ am Titel) wandelt große Dateien, z. B. WAV, in MP3 oder OGG um
und tauscht sie in der Liste aus. Titel, Interpret, Titelbild und Reihenfolge bleiben. Unkomprimierte Dateien
sind schon ausgewählt. Wird eine Datei dadurch nicht kleiner, bleibt sie, wie sie ist.

Die Umwandlung läuft auf dem eigenen Gerät, der Tab muss dafür offen bleiben. Die Originale bleiben gespeichert und
gelten im Datei-Manager als ungenutzt, dort lassen sie sich über **Aufräumen** löschen (frühestens 24 Stunden nach
dem Hochladen).

## Bedienung

| Was | Wie |
| --- | --- |
| Abspielen | **Wiedergeben** oder direkt auf einen Titel klicken |
| Vor/Zurück | Knöpfe neben Play; „Zurück“ springt nach 3 s erst an den Titelanfang |
| Zufall / Wiederholen | Knöpfe links/rechts von Play (aus → ganze Liste → ein Titel) |
| Lautstärke | Regler; wird pro Gerät gemerkt |
| Titel bearbeiten, verschieben, entfernen, herunterladen | ⋮ am Titel |
| Einstellungen | Zahnrad: Titel des Blocks, Vorgaben für Zufall/Wiederholen, automatisch weiter, Herunterladen erlauben |

Der Block zeigt bis zu 30 Titel; bei längeren Listen klappt **Alle Titel anzeigen** den Rest auf.

Bearbeiten darf, wer die Seite bearbeiten darf (auch im Lesemodus). Alle anderen können nur hören.
Zufall und Wiederholen kann jede Person beim Hören für sich umschalten; die Einstellungen sind nur die Vorgabe.

Tasten am Gerät (Medientasten, Sperrbildschirm am Handy) steuern den Player über die Media-Session des Browsers.

## Playlisten

Ab v1.40.1. Unter der Anzeige des laufenden Titels steht eine Leiste mit **Alle Titel** und den Playlisten.

- **Neue Playlist**: Namen eingeben und Titel ankreuzen. Danach ist die Playlist gleich geöffnet.
- **⋮ am Titel → Zu Playlist hinzufügen…**: einen Titel in eine oder mehrere Playlisten legen oder herausnehmen.
- Ist eine Playlist geöffnet, landen neu hochgeladene Dateien, gespeicherte Musik und Web-Streams auch gleich darin.
- **⋮ an der Playlist**: umbenennen, Titel auswählen, Playlist nach links/rechts verschieben, löschen.
- Jede Playlist hat eine **eigene Reihenfolge**: „Nach oben/unten“ am Titel gilt nur für die geöffnete Liste.

Eine Playlist verweist nur auf die Titel des Blocks. Ein Titel in drei Playlisten belegt den Speicherplatz einmal, und
**Aus Playlist entfernen** oder **Playlist löschen** löscht keine Datei. Ganz entfernen geht unter **Alle Titel** über
„Aus Liste entfernen“, der Titel verschwindet dann aus allen Playlisten.

Beim Ansehen einer anderen Playlist läuft die Musik weiter. Ein Klick auf einen Titel oder auf **Playlist abspielen**
wechselt; Zufall, Wiederholen und „automatisch weiter“ gelten innerhalb der laufenden Playlist. Im **Mini-Player** stehen
die Playlisten über der Wiedergabeliste.

Anlegen und ändern darf, wer die Seite bearbeiten darf; hören und wechseln dürfen alle, auch Gäste. Bei
**gemeinsamer Wiedergabe** wählt die Person mit Schreibrecht die Playlist für alle.

Höchstens 50 Playlisten pro Block. Playlisten gelten für den Block, in dem sie angelegt sind, nicht über mehrere Seiten.

## Albumbild

Ab v1.39.1. Wer die Seite bearbeiten darf, klickt auf das Bild links im Player:

- **Albumbild hochladen**: gilt für die ganze Liste.
- **Titelbild hochladen**: nur für den gerade laufenden Titel. Für jeden anderen Titel geht das über ⋮ am Titel.
  Ein Titelbild hat Vorrang vor dem Albumbild und steht klein vor dem Titel in der Liste.
- **Gespeichertes Bild wählen**: nimmt ein Bild, das schon auf einer Seite liegt, statt es noch einmal hochzuladen.
  Geht für Album- und Titelbild, mit Suche und Bereichsfilter, die neuesten zuerst. Liegt das Bild auf einer anderen
  Seite, bekommt diese Seite eine eigene Kopie (wie bei [gespeicherter Musik](#gespeicherte-musik)).
- **Albumbild als Titelbild setzen**: übernimmt das aktuelle Albumbild fest für diesen Titel. Es bleibt auch, wenn
  das Albumbild später geändert wird.
- **Entfernen**: Danach erscheint wieder das Notensymbol.

Ein einzelnes Bild lässt sich auch auf den Block ziehen, es wird dann zum Albumbild. Erlaubt sind PNG, JPG,
WebP, GIF und AVIF; nicht quadratische Bilder werden in der Anzeige mittig zugeschnitten. Das Bild erscheint
auch im Mini-Player und, wo der Browser es unterstützt, auf dem Sperrbildschirm.
Die Bilder sind normale Anhänge der Seite, es gilt dasselbe wie für die Musikdateien.

## Mini-Player

Sobald etwas läuft und der Block nicht mehr zu sehen ist, erscheint unten rechts ein kleiner Player mit
Titel, Vor/Zurück, Zufall, Wiederholen, Lautstärke, Wiedergabeliste und Playlisten. Ein Klick auf den Namen der
Liste führt zurück zur Seite mit dem Block. Der Player lässt sich einklappen oder mit ✕ stoppen.

## Web-Streams

1. Stream-Symbol (📻) am Block → Adresse eintragen.
2. **Stream prüfen**: Der Server schaut nach, was hinter der Adresse steckt, und zeigt Sendername,
   Genre und Bitrate. Wiedergabelisten (`.m3u`, `.pls`, `.xspf`) werden aufgelöst; man wählt, welche
   Streams hinzukommen.
3. **Hinzufügen.**

Bei Webradios mit ICY-Metadaten zeigt der Player **„Jetzt läuft“** (Interpret – Titel), für angemeldete
Personen alle 20 Sekunden aktualisiert.

**Wichtig:** Der Ton selbst läuft direkt vom Sender in den Browser, nicht über den LT4-Server. Der Server
macht nur die kurze Prüfung und liest alle 20 s den Titel (zwischengespeichert, für alle gemeinsam).

### http:// statt https://

Browser blockieren unverschlüsselte Streams (`http://`) auf https-Seiten. Am besten die https-Adresse des
Senders nehmen; viele Sender haben beide. Der Dialog weist darauf hin.

### Streams im eigenen Netz

Der Server fragt aus Sicherheitsgründen nur öffentliche Adressen ab. Für einen Stream im eigenen Netz
(z. B. ein Icecast auf `192.168.1.20`) in der Compose-Datei bzw. den Stack-Variablen
`ALLOWED_PRIVATE_NETWORKS` setzen, z. B. `192.168.1.0/24` (oder `all` für alle privaten Netze).
Abspielen klappt auch ohne – nur „Stream prüfen“ und „Jetzt läuft“ brauchen es.

## Dateien, Freigaben, externer Speicher

Jeder Datei-Titel ist ein **normaler Anhang der Seite**. Deshalb gilt automatisch:

- Seitenrechte schützen die Dateien wie Bilder und PDFs.
- **Öffentliche Freigaben / Gastlinks**: Gäste können die Liste abspielen (ohne „Jetzt läuft“ und ohne Bearbeiten).
- **Kopieren, Vorlagen, Export (.lt4docs, Markdown-ZIP)** nehmen die Dateien mit.
- **Externer Speicher**: Liegen Anhänge auf einem externen Speicher, liegt die Musik auch dort – der Player
  lädt sie über die normale Anhang-Schnittstelle.
- Die Größe ist durch `FILE_UPLOAD_SIZE_LIMIT` begrenzt (Standard 50 MB pro Datei).

## Client-App

Der Block funktioniert auch in der Client-App (ab 0.25.0): Dateien liegen verschlüsselt im lokalen Notizbuch
und spielen offline (Albumbilder ab 0.25.1), Web-Streams brauchen Internet. „Stream prüfen“ und „Jetzt läuft“ gibt es nur im Web.
HLS-Streams (`.m3u8`) gehen in der App nur dort, wo das System sie selbst abspielt (Android, macOS).

## Grenzen

- Höchstens 500 Titel pro Block.
- Kein Überblenden/Equalizer; in den Musikdateien eingebettete Cover werden nicht übernommen (Bild selbst hochladen, siehe [Albumbild](#albumbild)).
- Im Prüfungsmodus wird der Player nicht gesperrt.

## Gemeinsame Wiedergabe (ab v1.39.0)

In den Einstellungen des Blocks gibt es den Umschalter **Wiedergabe: Pro Person / Gemeinsame Wiedergabe**.

- **Pro Person** (Standard): Jede Person hört für sich, wie bisher.
- **Gemeinsame Wiedergabe**: Alle auf der Seite hören synchron denselben Titel an derselben Stelle. Wer Schreibrecht hat, steuert (Für alle starten, Pause, Titel wählen, Spulen). Lesende klicken auf **Mithören** und folgen; ihre Steuerknöpfe sind gesperrt, nur die Lautstärke bleibt frei.
- Zustand (Titel, Start-Zeitpunkt nach Server-Uhr, Position) steht im Block und läuft über die Live-Zusammenarbeit; jedes Gerät gleicht etwa jede Sekunde nach. Zufallswiedergabe ist dabei aus.
- Browser erlauben Ton erst nach einem Klick, darum braucht es einmal „Mithören“.
