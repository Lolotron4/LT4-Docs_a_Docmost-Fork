# Stream-Player

Der Block zeigt einen Livestream auf einer Seite. Läuft der Stream gerade nicht, zeigt er stattdessen ein Video oder
eine Nachricht. Startet der Stream, wechselt der Player von selbst.

## Einfügen

1. Auf einer Seite `/stream` tippen und **Stream-Player** wählen.
2. Unter **Stream** den Kanal eintragen, am besten die Adresse aus dem Browser:

   | Anbieter | Beispiele |
   | --- | --- |
   | Twitch | `twitch.tv/name` |
   | YouTube | `youtube.com/@name`, `youtube.com/channel/UC…`, oder die Adresse eines einzelnen Livestreams |
   | Odysee | `odysee.com/@name:1` |
   | Direkt | `https://stream.example.de/live.m3u8` (HLS), z. B. von einem eigenen Streaming-Server |

3. Mit **Testen** prüfen, ob der Kanal gefunden wird, dann **Speichern**.

## Solange der Stream offline ist

| Auswahl | Was passiert |
| --- | --- |
| Offline-Nachricht | Überschrift, Text und Links auf dunklem Grund. Leere Felder zeigen „Aktuell offline“ und „Sobald ein Stream startet, taucht der Player automatisch hier auf.“ |
| Bestimmtes Video | Eine hochgeladene Datei oder ein Link zu YouTube, Twitch (auch Clips), Odysee oder einer Videodatei. Auf Wunsch wiederholt |
| Zufälliges Video | Ein zufälliges Video eines Kanals bei YouTube, Twitch oder Odysee. Bleibt das Feld leer, gilt der Kanal des Streams. Der Knopf mit den gekreuzten Pfeilen wählt ein anderes |

- Links stehen untereinander, auf Wunsch mit Namen davor: `Discord https://discord.gg/…`.
- Lässt sich das Ersatzvideo nicht abspielen, kommt die Nachricht.
- Beim zufälligen Video zieht jede Person ihr eigenes. Nach dem Ende startet bei YouTube das nächste von selbst, bei
  Twitch und Odysee über den Knopf.
- Ausgewählt wird aus den neuesten Videos: bei Twitch bis zu 100, bei Odysee 50, bei YouTube rund 30 aus „Videos“ und
  30 aus „Live“.
- Twitch löscht Aufzeichnungen nach einiger Zeit. Hat ein Kanal keine, kommt die Nachricht.

## Wiedergabe

- **Automatisch starten** und **Ohne Ton starten** sind an. Mit Ton lassen viele Browser Videos erst nach einem Klick
  starten.
- **Zum Stream wechseln, sobald er startet**: Ist das aus, läuft das Ersatzvideo weiter und darüber erscheint ein
  Knopf.
- **Prüfen, ob der Stream läuft**: alle 30 Sekunden bis 5 Minuten, solange der Tab zu sehen ist, oder nur beim Öffnen.

## Was du wissen solltest

- **Twitch** spielt nur auf Seiten mit `https`.
- Der LT4-Server fragt bei Twitch, YouTube und Odysee nach, ohne Konto und ohne API-Schlüssel. Er braucht dafür
  Zugriff auf `gql.twitch.tv`, `www.youtube.com`, `api.na-backend.odysee.com` und `api.odysee.live`. Das sind keine
  zugesicherten Schnittstellen. Ändert ein Anbieter etwas oder sperrt er
  den Server zeitweise (YouTube macht das vor allem bei gemieteten Servern), steht beim Bearbeiten, dass sich der
  Stand nicht prüfen ließ, und der Block zeigt den Player des Anbieters, wo das geht.
- Das Bild kommt direkt vom Anbieter in den Browser. Wer die Seite öffnet, ruft also Twitch, YouTube oder Odysee auf.
  YouTube läuft über `youtube-nocookie.com`.
- **Direkte Adressen** prüft der Browser selbst. Der Streaming-Server muss `https` können und das Abspielen auf anderen
  Webseiten erlauben (CORS). Bleibt das Bild 30 Sekunden stehen, gilt der Stream als beendet. RTMP können Browser nicht.
- Auf **öffentlichen Freigaben** geht alles genauso. In veröffentlichten Bereichen ohne Freigabelink wird der
  Stand nicht abgefragt, dort steht der Player des Anbieters.

## Client-App

Ob der Kanal live ist, fragt die App selbst. Eigene Videodateien laufen in der App. Streams und Videos von Twitch,
YouTube und Odysee öffnet sie per Knopf im Browser, weil die App keine fremden Webseiten in ihre Oberfläche lässt.
HLS-Streams gehen in der App nur auf Geräten, die das Format selbst abspielen.
