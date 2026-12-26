# Externer Speicher (LT4 v1.38.0)

Dateien aus Seiten (Bilder, Videos, PDFs, andere Anhänge) und aus Chats können
auf einem anderen Speicher liegen als auf dem LT4-Docs-Server. So spart der
Hauptserver Platz. Seiten, geteilte Links, Exporte und die Client-App
funktionieren wie bisher: LT4-Docs holt die Datei beim Abrufen vom externen
Speicher.

Einrichten unter **Einstellungen > Externer Speicher** (Rollenrecht
„Externen Speicher verwalten“, standardmäßig nur Owner).

## Unterstützte Speicher

| Anbieter | Typ | Hinweise |
| --- | --- | --- |
| Nextcloud, ownCloud | WebDAV | App-Passwort verwenden (Einstellungen > Sicherheit). Adresse: `https://cloud.example.de/remote.php/dav/files/BENUTZER/` |
| Hetzner Storage Box | WebDAV oder SFTP | WebDAV bzw. SSH in der Hetzner Console einschalten. WebDAV: `https://uXXXXXX.your-storagebox.de`, SFTP: Port 23 |
| Anderer WebDAV-Server | WebDAV | z. B. Synology, `rclone serve webdav` |
| SFTP-Server | SFTP | Passwort oder privater Schlüssel |
| S3-kompatibel | S3 | Hetzner Object Storage (`https://fsn1.your-objectstorage.com`, Region `fsn1`), MinIO (Pfad-Adressen an), Backblaze B2, Wasabi, Cloudflare R2, AWS |
| Dropbox | OAuth | eigene Dropbox-App nötig (siehe unten) |
| OneDrive | OAuth | eigene App-Registrierung bei Microsoft nötig |
| Google Drive | OAuth | eigener OAuth-Client nötig; LT4-Docs sieht nur seine eigenen Dateien (`drive.file`) |
| Ordner auf dem Server | lokal | ein Ordner unter `/mnt/external` im Container (rclone-Mount, NFS, USB-Platte …) |
| Proton Drive | über rclone | siehe unten |

### Proton Drive

Proton Drive hat (Stand Dezember 2026) **keine offizielle Schnittstelle für
fremde Apps**. Proton veröffentlicht zwar ein Drive-SDK, sagt aber selbst, dass
es noch nicht für Drittanbieter-Integrationen freigegeben ist und die Anmeldung
fehlt. Darum bindet LT4-Docs Proton Drive nicht direkt an.

Der Weg über rclone funktioniert (rclone hat ein inoffizielles `protondrive`-Backend):

```sh
rclone config            # Remote "proton" vom Typ protondrive anlegen
rclone mount proton: /home/docker-data/lt4_new_docmost/extern/proton \
  --uid 1000 --gid 1000 --vfs-cache-mode writes --daemon
```

Danach in LT4-Docs „Proton Drive (über rclone)“ wählen und als Ordner `proton`
eintragen. Den Mount **vor** dem Start des Containers anlegen (oder den
Container danach neu starten), sonst sieht der Container den leeren Ordner.
Für pCloud, Mega, Box usw. klappt es genauso mit dem passenden rclone-Backend.

## Ordner auf dem Server

Im Compose ist `LT4_EXTERNAL_DIR` (Standard `DATA_DIR/extern`) als
`/mnt/external` eingebunden. Ziele vom Typ „Ordner auf dem Server“ dürfen nur
Ordner darunter verwenden, damit niemand über die Oberfläche in beliebige
Server-Ordner schreiben kann. Ein anderer Ort im Container lässt sich mit
`LT4_EXTERNAL_MOUNT_ROOT` setzen.

## Dropbox, OneDrive, Google Drive verbinden

Diese Anbieter verlangen eine eigene „App“ (Client-ID und Secret). Die
**Weiterleitungsadresse** zeigt der Dialog an, sie lautet
`APP_URL/api/lt4-storage/oauth/callback` (APP_URL muss die öffentliche
https-Adresse sein).

- **Dropbox:** dropbox.com/developers/apps > Create app > Scoped access,
  „App folder“. Unter Permissions `files.content.write`, `files.content.read`,
  `account_info.read` anhaken. Unter OAuth 2 die Weiterleitungsadresse eintragen.
- **OneDrive:** entra.microsoft.com > App-Registrierungen > Neue Registrierung,
  Kontotyp „Konten in einem beliebigen Organisationsverzeichnis und persönliche
  Microsoft-Konten“, Plattform Web mit der Weiterleitungsadresse. Unter
  „Zertifikate & Geheimnisse“ einen geheimen Clientschlüssel anlegen.
  Berechtigungen: `Files.ReadWrite`, `offline_access`, `User.Read`.
- **Google Drive:** console.cloud.google.com > Google Drive API aktivieren >
  OAuth-Zustimmungsbildschirm > Anmeldedaten > OAuth-Client-ID (Webanwendung)
  mit der Weiterleitungsadresse. Den Zustimmungsbildschirm auf „In Produktion“
  stellen, sonst läuft die Verbindung nach 7 Tagen ab.

Nach dem Speichern leitet LT4-Docs zur Anmeldung beim Anbieter weiter. Das
Refresh-Token wird verschlüsselt gespeichert (Schlüssel aus `APP_SECRET`).

## Eigene Ordner

Jedes Ziel hat einen **Hauptordner** (Standard `LT4-Docs-Data`) und darin
beliebig viele eigene Ordner (bis 30, Unterordner mit `/`, z. B.
`Seiten/Bilder`). Für jeden Ordner wählst du, was hineinkommt:

| Inhalt | Standardordner, wenn nicht zugeordnet |
| --- | --- |
| Bilder, Videos, PDF, andere Dateien in Seiten | `Pages` |
| Audio und Musik (z. B. Musik-Player) | `Music` |
| Direktnachrichten (Chat-Dateien, Sprachnachrichten) | `DMs` |
| Sicherungen | `Backups` |

Jeder Inhalt gehört zu genau einem Ordner. Beispiel:

```
LT4-Docs-Data/
  Seiten/Bilder/<Anhang-ID>/foto.png
  Seiten/Videos/<Anhang-ID>/versuch.mp4
  Musik/<Anhang-ID>/lied.mp3
  Direktnachrichten/<Unterhaltung>/datei.pdf
  Sicherungen/lt4-backup-….tar.gz
```

Ordner ändern gilt nur für Dateien, die danach verschoben werden; vorhandene
Dateien bleiben, wo sie sind, und werden weiter gefunden. Den Hauptordner kann
man nur ändern, solange das Ziel keine Dateien enthält (vorher zurückholen).
Pfade mit `..` werden abgelehnt. Google Drive legt echte Ordner an.

## Server-Schlüssel bei SFTP

LT4-Docs merkt sich den Schlüssel eines SFTP-Servers und meldet sich nur an, wenn der Server denselben wieder zeigt.
Beim Einrichten erscheint der Fingerabdruck (`SHA256:…`). Er lässt sich mit dem vergleichen, den der Anbieter angibt.
Ziele aus älteren Versionen merken sich den Schlüssel bei der nächsten Verbindung.

Hat sich der Schlüssel geändert, z. B. nach einer Neuinstallation des Servers, ist das Ziel nicht erreichbar.
Dann beim Ziel **Bearbeiten → Server-Schlüssel erneut prüfen** wählen und den neuen Schlüssel bestätigen.

Bei WebDAV und S3 weist LT4-Docs auf Adressen mit `http://` hin, weil dort nichts verschlüsselt ist.

## Regeln

- **Neue Dateien in Seiten verschieben nach:** Neue Uploads landen zuerst auf
  dem Server und werden direkt danach im Hintergrund ausgelagert. Das Hochladen
  wartet nie auf den externen Speicher; ist er weg, bleibt die Datei einfach auf
  dem Server. Einschränkbar nach Dateiart und Mindestgröße.
- **Dateien in Direktnachrichten und Gruppenchats:** Dateien, Bilder und
  Sprachnachrichten aus dem Chat werden auf dem gewählten Ziel gespeichert.
  Vorhandene Chat-Dateien lassen sich mit einem Knopf dorthin verschieben oder
  zurückholen. Namen einzelner Chat-Dateien zeigt die Seite bewusst nicht.
- **Sicherungen zusätzlich kopieren nach:** Jede neue Sicherung (von Hand und
  geplant) wird nach dem Erstellen zusätzlich in den Sicherungsordner des Ziels
  kopiert. In Einstellungen > Sicherungen zeigt ein Abzeichen die Kopie (oder
  „Kopie fehlgeschlagen“). Löschen einer Sicherung löscht auch die Kopie.
  Ändern darf das nur, wer das Rollenrecht „Sicherungen“ hat. Das gilt auch für
  das Ziel selbst: bearbeiten, neu verbinden oder löschen. Mit einem
  [Sicherungspasswort](sicherungen.md#sicherungspasswort) sind die Kopien
  verschlüsselt. Zurückspielen
  geht weiterhin von der Sicherung auf dem Server (oder per Hochladen).

## Dateien verschieben

Die Liste „Dateien in Seiten“ zeigt alle Anhänge mit Ort (Dieser Server oder
Ziel). Filtern nach Name, Ort und Art, dann „Auswahl verschieben“ oder „Alle
passenden verschieben“ – nach extern, zu einem anderen Ziel oder zurück auf den
Server. Das läuft im Hintergrund, der Fortschritt steht oben. Die Datei wird
erst im Hauptspeicher gelöscht, wenn sie auf dem Ziel liegt.

Einzelne Dateien lassen sich ab v1.39.1 auch im
[Datei-Manager](datei-manager.md#externer-speicher) über das Dreipunkte-Menü
verschieben.

Ein Ziel lässt sich erst löschen, wenn es leer ist: vorher im Menü „Alle
Dateien zurückholen“.

## Wenn ein Speicher nicht erreichbar ist

- **Bilder** bekommen einen Platzhalter in genau der Originalgröße
  („Datei gerade nicht erreichbar“), die Seite verrutscht nicht.
- **Videos** zeigen einen Platzhalter im Player.
- **PDFs, Downloads** zeigen eine kurze Erklärung statt der Datei.
- Der Status des Ziels wird alle 5 Minuten geprüft. Nach einem Fehler gibt es
  30 Sekunden lang sofort Platzhalter, statt jedes Mal auf eine Zeitüberschreitung
  zu warten. Sobald das Ziel antwortet, kommen wieder die echten Dateien.
- Die Offline-Kopie der Web-App (PWA) behält die echte Datei und speichert nie
  einen Platzhalter.

## Client-App / Export (.lt4docs)

Beim Export als `.lt4docs` (z. B. um Seiten in der Client-App offline zu haben)
lädt der Server die Dateien vom externen Speicher mit. Ist er zu diesem
Zeitpunkt nicht erreichbar, kommt stattdessen ein Platzhalter in die Datei
(Bilder als gleich großes SVG, sonst eine kurze Textdatei; im Manifest
`placeholder: true`). Später erneut exportieren holt die echte Datei.

## Grenzen

- **Sicherungen** (Einstellungen > Sicherungen) enthalten nur Dateien auf dem
  Server. Dateien auf externem Speicher sichert der jeweilige Anbieter.
  Eine Kopie der Sicherung kann aber auf einem Ziel liegen (siehe Regeln).
- Dropbox, OneDrive und Google Drive sind nach den offiziellen APIs gebaut, aber
  ohne echte Konten getestet. WebDAV, SFTP und Server-Ordner sind getestet
  (inkl. Ausfall und Platzhalter), S3 nutzt dieselbe Bibliothek wie der
  Docmost-Kern.
- Profilbilder, Logos und KI-Chat-Dateien bleiben immer auf dem Server.
