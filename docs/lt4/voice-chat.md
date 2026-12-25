# Voice-Chat (LT4 v1.40.0)

Anrufe zwischen zwei Personen und Voice-Chats in Gruppen, direkt im Freunde-Menü
([Freunde und Chat](freunde-chat.md)). Nur Ton, kein Bild.

## Anrufen

- **Einzelanruf**: Chat öffnen und oben auf den **Telefonhörer** klicken, oder in der
  Freundesliste **… > Anrufen**. Bei der anderen Person klingelt es 45 Sekunden in jedem
  offenen Tab. Legt eine Person auf, ist der Anruf für beide vorbei.
- **Gruppe**: Im Gruppenchat startet der Telefonhörer einen Voice-Chat. Die Mitglieder
  bekommen einen Hinweis ohne Klingelton und können jederzeit dazukommen oder gehen. Ein
  grüner Streifen im Chat und ein Zeichen in der Gruppenliste zeigen, dass einer läuft.
- Wer nicht abnimmt, findet den **verpassten Anruf** in der Glocke (Reiter Chat). Wer Push
  eingerichtet hat, bekommt den Anruf auch dort (Kategorie „Chat und Freundschaftsanfragen“).
- Beginn, Dauer, verpasste und abgelehnte Anrufe stehen grau im Chat.

Beim ersten Mal fragt der Browser nach dem Mikrofon. Ohne Mikrofon kann man zuhören.

## Während des Gesprächs

Die Leiste links unten (am Handy oben) bleibt beim Seitenwechsel stehen:

- **Mikrofon** stummschalten, **Ton aus** (nichts hören, nicht sprechen), Chat öffnen, auflegen.
- Grüner Ring: diese Person spricht gerade. Rote Zeichen: stumm bzw. Ton aus.
- Lautsprecher neben einem Namen: Lautstärke dieser Person, nur für einen selbst.
- Zahnrad: Mikrofon, Rauschunterdrückung und (in Chrome/Edge/Firefox) Lautsprecher auswählen.

Man ist immer nur in einem Gespräch und dort mit einem Tab. Tritt man in einem anderen Tab
oder auf einem anderen Gerät bei, wandert das Gespräch dorthin. Neuladen der Seite beendet
die Teilnahme. Bricht die Verbindung kurz ab, verbindet sich der Browser von selbst neu.

### Soundboard

Der Knopf mit der Note in der Gesprächsleiste öffnet kurze Sounds für alle im Gespräch: 12
fertige und bis zu 30 eigene pro Person.

- **Stummschalten**: Der Lautsprecher oben im Soundboard schaltet alle Sounds für einen selbst
  stumm, der Regler daneben stellt die Lautstärke ein. Stimmen bleiben unverändert.
- **Nur eine Person stumm**: Lautsprecher neben ihrem Namen > **Soundboard dieser Person stumm**.
- Beides gilt nur für einen selbst und bleibt im Browser gespeichert. „Ton aus“ schaltet auch
  das Soundboard aus.
- Ein Emoji neben dem Namen zeigt, wer gerade einen Sound abspielt.
- **Eigener Sound**: „Neu“, Audiodatei wählen, bei längeren Dateien den Ausschnitt (höchstens
  10 Sekunden) einstellen, Name und Symbol wählen. Abspielen kann ihn nur, wer ihn angelegt hat.
- Gegen Spam: höchstens 8 Sounds in 10 Sekunden, pro Person läuft immer nur einer. Alle Sounds
  werden auf eine ähnliche Lautstärke gebracht.

### Rauschunterdrückung

Im Zahnrad der Gesprächsleiste, für das eigene Mikrofon und pro Browser gespeichert:

| Stufe | Wirkung |
| --- | --- |
| **Stark** (Standardeinstellung) | Entfernt Lüfter, Tastaturklicks und andere plötzliche Geräusche. Die Stimme verliert dabei etwas Höhen (über 8 kHz). |
| **Standard** | Filter des Browsers: gegen gleichmäßiges Rauschen, lässt Tastaturklicks durch. |
| **Aus** | Kein Filter, gut für Musik und Instrumente. |

„Stark“ rechnet im eigenen Browser, der Ton geht dafür an keinen Dienst. Es verzögert den Ton
um rund 30 ms. Kann ein Browser den Filter nicht ausführen, läuft von selbst „Standard“ und
das Fenster weist darauf hin. Stimmen anderer Personen im Raum filtert keine der Stufen heraus.

## Wer darf mich anrufen?

**Einstellungen > Konto > Einstellungen**: alle, die mir schreiben dürfen / **nur Freunde**
(Standard) / niemand. Blockierte Personen können nie anrufen. Bei „Niemand“ kommt auch kein
Hinweis auf Voice-Chats in Gruppen. Wer während eines Gesprächs blockiert, entfreundet oder
aus der Gruppe entfernt wird, fliegt sofort aus dem Gespräch.

## Einstellungen für Admins

**Einstellungen > Freunde und Chat > Voice-Chat**:

| Einstellung | Standard |
| --- | --- |
| Voice-Chat erlauben (Ausschalten beendet laufende Gespräche) | an |
| Personen pro Gruppen-Voice-Chat (2–16) | 8 |
| Soundboard erlauben | an |
| STUN-Server | `stun:stun.cloudflare.com:3478` |
| TURN-Server und TURN-Geheimnis | keiner |
| Immer den TURN-Server verwenden | aus |

**Verbindung testen** prüft STUN und TURN von dem Gerät aus, an dem man gerade sitzt.

Voraussetzung: LT4-Docs muss über **https://** erreichbar sein (sonst gibt der Browser das
Mikrofon nicht frei) und der Reverse-Proxy muss WebSockets durchlassen, was für LT4-Docs
ohnehin nötig ist.

### STUN und TURN

Der Ton läuft direkt zwischen den Browsern.

- **STUN** sagt einem Browser seine öffentliche Adresse, damit sich zwei Netze finden. Es
  läuft kein Ton darüber, der Anbieter sieht aber die IP-Adresse. Wer das nicht möchte, trägt
  einen eigenen Server ein oder lässt das Feld leer (dann nur im selben Netz oder über TURN).
- **TURN** leitet den (weiter verschlüsselten) Ton um, wenn ein Netz direkte Verbindungen
  blockiert. Das kommt vor allem in Schulnetzen und im Mobilfunk vor. Steht bei jemandem
  dauerhaft „Verbinde …“ oder „Keine Verbindung“, hilft ein TURN-Server.

### Eigenen TURN-Server starten

`docker-compose.lt4.yml` enthält coturn als optionalen Dienst. In Portainer:

```
COMPOSE_PROFILES=turn
LT4_TURN_SECRET=<langes Zufallswort>
LT4_TURN_URLS=turn:<Domain oder öffentliche IP>:3478
LT4_STUN_URLS=stun:<Domain oder öffentliche IP>:3478
```

(Weitere Profile mit Komma anhängen, z. B. `COMPOSE_PROFILES=office,turn`.)

- Ports auf dem Server/Router freigeben: **3478 TCP und UDP** sowie **49160–49200 UDP**.
- Die Domain muss direkt auf den Server zeigen. Der Nginx Proxy Manager und Cloudflares
  orange Wolke leiten TURN nicht weiter.
- Steht der Server zu Hause hinter einem Router, muss der Router „NAT-Loopback“ (Hairpin)
  können, sonst klappt es nicht, wenn beide Seiten über TURN gehen. Mit fester öffentlicher
  IP am Server (V-Server, Root-Server) gibt es das Problem nicht. Erkennt der Dienst die
  öffentliche IP nicht selbst: `LT4_TURN_EXTERNAL_IP` setzen.
- Der Dienst nutzt das Netz des Hosts (`network_mode: host`) und leitet nicht in private
  Netze weiter, damit niemand darüber auf interne Geräte zugreift.
- Zugangsdaten erzeugt LT4-Docs pro Anruf aus dem Geheimnis; sie gelten 12 Stunden und
  enthalten keinen Namen.

## Datenschutz

- Verschlüsselt (WebRTC, DTLS-SRTP), keine Aufzeichnung, der LT4-Server bekommt keinen Ton.
- Bei direkter Verbindung können Teilnehmende technisch die IP-Adresse der anderen
  herausfinden. **Immer den TURN-Server verwenden** verhindert das.
- Eigene Sounds liegen auf dem LT4-Server, bis man sie löscht.
- Vom Gespräch gespeichert wird nur der Eintrag im Chat (wer, wann, wie lange); er wird mit den Nachrichten
  nach der eingestellten Dauer gelöscht.

## Grenzen

- Der Prüfungsmodus sperrt Chat und Voice-Chat nicht. Für Prüfungen den Voice-Chat bei
  Bedarf in den Einstellungen ausschalten.
- Ein Neustart von LT4-Docs beendet laufende Gespräche.
- Am Handy beendet das Betriebssystem das Gespräch evtl., wenn der Browser im Hintergrund ist.
- Die Client-App hat noch kein Freunde-Menü und damit keinen Voice-Chat.

## Technik

- Server `apps/server/src/lt4/friends`: `call.service.ts` (Zustand im Speicher, Rechte,
  Klingeln), `call.gateway.ts` (WebSocket-Befehle `lt4:call`), `call-ice.ts` (STUN/TURN).
  Ausgelegt auf eine App-Instanz.
- Client `apps/client/src/lt4/friends`: `call-engine.ts` (Zustand außerhalb von React),
  `call-peer.ts` (eine WebRTC-Verbindung), `call-noise.ts` (starker Rauschfilter),
  `call-audio.ts`, `call-ui.tsx`.
- Starker Filter: GTCRN als WebAssembly aus `@sapphi-red/web-noise-suppressor` (MIT), wird erst
  beim ersten Gespräch geladen (rund 200 KB) und liegt auf dem eigenen Server.
- Jeder Browser verbindet sich mit jedem (Mesh). Wer dazukommt, schickt die Angebote.
- Soundboard: `sound.service.ts`/`sound.controller.ts`, im Client `call-sounds.ts` (fertige Sounds
  per Web Audio erzeugt, keine Audiodateien), `call-soundboard.tsx`, `sound-file.ts`. Der Server
  meldet nur den Knopfdruck, jeder Browser spielt selbst ab. Eigene Sounds: Tabelle
  `lt4_call_sounds` (Migration `20261222T100000`), Dateien unter `<workspace>/lt4-sounds/`. Laden
  darf sie nur, wer gerade mit der Person im selben Gespräch ist.
- Eintrag im Chat: Nachricht `system` mit `event: "call"`. Glocke: Typ `lt4.call`.
- Einstellungen: `workspaces.settings.lt4Chat.call*`, `users.settings.lt4Friends.callPolicy`.
