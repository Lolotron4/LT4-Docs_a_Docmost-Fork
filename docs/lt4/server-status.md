# Server-Status für Spiele

Der Block zeigt live auf einer Seite, ob ein Spielserver läuft. Er geht mit **Minecraft**, **Veloren**,
**Terraria**, **Hytale**, **Palworld**, **7 Days to Die** und **Counter-Strike**. Bei Minecraft zeigt er:

- **Online/Offline** mit Ping in Millisekunden
- **Spielende**: Anzahl von Höchstzahl, dazu die **Namen** der Leute online (soweit der Server sie verrät)
- **Servernachricht (MOTD)** mit den Minecraft-Farben
- **Version** und das **Server-Symbol**
- **Adresse mit Kopier-Knopf**, damit neue Leute schnell beitreten können

Java Edition und Bedrock Edition werden unterstützt, einzeln oder **beide zusammen**. Was die anderen Spiele
verraten, steht unter [Weitere Spiele](#weitere-spiele).

## Einfügen

1. Auf einer Seite `/minecraft` tippen und **Minecraft-Server-Status** wählen, für andere Spiele `/server` und
   **Spiele-Server-Status**. Das Spiel lässt sich im Dialog jederzeit umstellen.
2. Edition (Java, Bedrock oder Beide) und **Serveradresse** eintragen, z. B. `play.example.de` oder `1.2.3.4:25566`.
   - Ohne Port nimmt Java `25565` und beachtet auch SRV-Einträge (`_minecraft._tcp.…`), Bedrock nimmt `19132`.
3. Mit **Verbindung testen** sofort prüfen, dann **Speichern**.

Über den Stift lassen sich später Titel, Adresse und die Anzeige ändern:

| Einstellung | Wirkung |
| --- | --- |
| Servernachricht (MOTD) | Zeigt die Nachricht aus der Serverliste |
| Spieleranzahl | Zeigt „3 von 20 Spielenden“ mit Balken |
| Namen der Spielenden online | Namen als Liste; Java-Server schicken höchstens 12, Bedrock gar keine |
| Version | Zeigt die Serverversion neben der Edition. Erkennt der Block sie falsch oder gar nicht, lässt sie sich darunter von Hand eintragen (bei „Beide“ je Edition). Sie bleibt dann auch stehen, wenn der Server aus ist, und muss nach einem Update selbst angepasst werden |
| Adresse mit Kopier-Knopf | Zeigt die Adresse unten im Block |
| Automatisch aktualisieren | alle 30 s, 1, 2 oder 5 Minuten, oder nur per Knopf |

Mit dem Pfeil-Knopf oben rechts kann jede Person sofort neu prüfen.

## Minecraft: beide Editionen

Mit der Edition **Beide** fragt der Block Java und Bedrock gleichzeitig ab, zum Beispiel bei einem Server mit
Geyser. Jede Edition bekommt eine eigene Zeile mit Version, Spielenden und Ping, und beide Adressen lassen sich
kopieren. Nachricht, Symbol und Namen kommen von Java, oder von Bedrock, wenn Java aus ist. Läuft nur eine von
beiden, steht oben **Teilweise online**.

Die Bedrock-Adresse kann leer bleiben, wenn sie gleich ist und Bedrock den Port `19132` nutzt. Sonst dort die
eigene Adresse oder den eigenen Port eintragen, z. B. `bedrock.example.de:19133`.

Seit Bedrock 26.60 nutzt Minecraft für Bedrock-Server **NetherNet**. Solche Server, auch mit Geyser, antworten auf die
alte Abfrage per UDP nicht mehr, ihren Status gibt es per TCP auf dem gleichen Port. Der Block fragt beides
gleichzeitig. Für NetherNet muss der Bedrock-Port deshalb in der Firewall für **TCP und UDP** offen sein.

## Weitere Spiele

| Spiel | Standard-Port | Abfrage über | Was zu sehen ist | Was der Server braucht |
| --- | --- | --- | --- | --- |
| Veloren | 14004 | UDP 14006 | Spielerzahl, Version, PvP/PvE | Bei neuen Servern an. Bei älteren in `settings.ron` `query_address: Some("0.0.0.0:14006")` eintragen |
| Terraria | 7777 | TCP 7777, TShock 7878 | Ohne TShock nur online/offline. Mit TShock Name, Spielerzahl, Namen, Welt | TShock mit `RestApiEnabled: true` und erreichbarem Port 7878 |
| Hytale | 5520 | UDP 5520, Nitrado:Query 5523 | Ohne Plugin nur online/offline. Mit Plugin Name, Spielerzahl, Version, je nach Einstellung Namen | Plugin HyQuery, OneQuery oder Nitrado:Query (dort der Gruppe `ANONYMOUS` das Recht `nitrado.query.web.read.basic` geben) |
| Palworld | 8211 | REST-API 8212, Steam 27015 | Mit REST-API Name, Spielerzahl, Namen, Version | Siehe [Palworld](#palworld) |
| 7 Days to Die | 26900 | UDP 26900 bis 26902 | Name, Spielerzahl, Karte, Version | Nichts extra |
| Counter-Strike | 27015 | UDP 27015 | Name, Karte, Spielerzahl, Bots, Version, Namen, soweit erlaubt | Nichts extra (CS2, CS:GO, Source, 1.6) |

- Nutzt dein Server für die Abfrage einen anderen Port, trag ihn unter **Abfrage-Port** ein. Bei Terraria ist das
  der Port der REST-API, bei Hytale der von Nitrado:Query, bei Palworld der Steam-Port.
- Diese Abfrage-Ports müssen in der Firewall offen sein, zusätzlich zum Spielport.
- **Keine Antwort** heißt bei diesen Spielen nicht sicher, dass der Server aus ist. Oft ist nur die Abfrage
  abgeschaltet oder ihr Port gesperrt.
- Ein Terraria-Server schreibt jede Abfrage als kurzen Verbindungsversuch in seine Konsole. Einen Platz belegt
  sie nicht. Wen das stört, der stellt „Automatisch aktualisieren“ seltener oder auf „nur per Knopf“.

### Palworld

Palworld nennt Spielerzahlen zuverlässig nur über seine REST-API, und die verlangt das Admin-Passwort. Damit es auf
keiner Seite steht, trägt es ein Admin einmal in den Stack-Variablen ein:

```
LT4_PALWORLD_REST=pal.example.de|192.168.178.20:8212|AdminPasswort
```

Zuerst die Adresse, wie sie im Block steht, dann die Adresse der REST-API, dann das Passwort. Mehrere Server mit `;`
trennen, das Passwort darf also kein `;` enthalten. In der `PalWorldSettings.ini` muss `RESTAPIEnabled=True` stehen.

Die REST-API überträgt das Passwort unverschlüsselt und kann den Server auch steuern. Gib ihren Port nicht im
Internet frei, sondern trag die Adresse im eigenen Netz ein. Das geht hier auch ohne `LT4_MINECRAFT_ALLOW_PRIVATE`.

Ohne diese Variable versucht der Block die Steam-Abfrage. Antwortet sie nicht, zeigt er höchstens, dass die REST-API
läuft.

## Wie die Abfrage funktioniert

- Der **LT4-Server** fragt den Spielserver ab (bei Minecraft per Server List Ping), nicht der Browser.
  Die Leute auf der Seite sehen also nie die IP des Spielservers, wenn die Adresse ausgeblendet ist.
- Ergebnisse werden **30 Sekunden** zwischengespeichert (offline 15 Sekunden). Auch wenn eine ganze
  Klasse die Seite offen hat, bekommt der Spielserver höchstens eine Anfrage je halbe Minute.
- Automatisch aktualisiert wird nur, solange der Tab sichtbar ist.
- Auf **öffentlichen Links** (Teilen) funktioniert der Block auch ohne Anmeldung. Dort nennt der Browser nur
  Seite und Block, die Adresse liest der Server aus der gespeicherten Seite. Ablauf und Passwort des Links
  gelten auch hier.
- Gespeichert wird nur die Adresse und die Anzeige, kein Status. Im Word-Export steht der Block als Zeile mit
  Adresse.

## Server im eigenen Netz

Zum Schutz fragt der LT4-Server standardmäßig **keine privaten Adressen** ab (z. B. `192.168.x.x`, `10.x.x.x`,
`127.0.0.1`, Docker-Containernamen). Sonst könnte man über den Block das interne Netz abtasten.

Läuft der Spielserver im selben Netz oder auf demselben Docker-Host, in den Stack-Variablen setzen:

```
LT4_MINECRAFT_ALLOW_PRIVATE=true
```

und den Stack neu starten. Die Variable gilt trotz ihres Namens für alle Spiele. Danach gehen auch Adressen wie `minecraft:25565` (Containername im gleichen
Docker-Netz) oder `192.168.178.20`. Zeigt die öffentliche Domain des Minecraft-Servers auf eine öffentliche IP,
ist die Einstellung nicht nötig.

## In der Client-App

Die LT4-Docs-App fragt den Spielserver **direkt vom Gerät** ab, ganz ohne LT4-Server und auch im
eigenen Netz. SRV-Einträge wertet die App nicht aus: nutzt der Server einen SRV-Eintrag, den Port in der
Adresse mit angeben. Bei Palworld sieht die App keine Spielerzahlen über die REST-API, weil das Passwort nur auf dem
LT4-Server liegt. Nitrado:Query (Hytale) fragt sie nur ohne HTTPS ab, ebenso Bedrock-Server mit NetherNet.

## Fehlermeldungen

| Meldung | Ursache |
| --- | --- |
| Der Server ist nicht erreichbar. | Server aus, falscher Port oder Firewall |
| Der Server hat nicht rechtzeitig geantwortet. | Keine Antwort in 5 Sekunden (bei Bedrock oft falscher Port, oder TCP bzw. UDP gesperrt) |
| Die Serveradresse wurde nicht gefunden. | Domain existiert nicht oder Tippfehler |
| Die Adresse liegt in einem privaten Netz … | Siehe „Server im eigenen Netz“ |
| Da antwortet etwas, aber kein Minecraft-Server (oder kein Status des gewählten Spiels). | Falscher Port, z. B. ein Webserver |
| Zu viele Abfragen. | Mehr als 30 neue Abfragen pro Minute von einer Person |

## Technik

- Knoten `minecraftStatus` (Name aus der ersten Fassung, gilt für alle Spiele) in `packages/editor-ext/src/lib/minecraft-status` (Attribute `host`, `port`,
  `edition`, `game`, `host2`, `port2`, `queryPort`, Anzeige-Schalter, `refreshSec`), gemeinsame Auswertung in `minecraft-status-utils.ts`.
- Server: `apps/server/src/lt4/minecraft` mit `POST /api/minecraft/status` (angemeldet) und
  `POST /api/minecraft/share-status` (öffentliche Links). Ping ohne Zusatzpakete (`node:net`, `node:dgram`).
- Ansicht: `apps/client/src/lt4/minecraft-status` (auch von der App genutzt), App-Abfrage in
  `apps/client-app/src-tauri/src/minecraft.rs`.
- Protokolle der anderen Spiele: `game-query.ts` im selben Ordner, gemeinsam für Server und App. Gesendet wird in
  `apps/server/src/lt4/minecraft/game-io.ts` und `apps/client-app/src-tauri/src/game_query.rs`.
- Keine Datenbank-Migration.
