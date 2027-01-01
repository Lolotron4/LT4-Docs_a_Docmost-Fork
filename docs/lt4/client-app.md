# LT4-Docs Client (Windows, Linux, macOS, Android, iPad)

Ab LT4 v1.12.0 gibt es einen eigenen Client. Er funktioniert **komplett ohne Internet und ohne
Konto** als lokales Notizbuch und kann später mit einem LT4-Server zusammenarbeiten.
Für iPad und iPhone gibt es ihn ab Client 0.27.0 über AltStore: [Anleitung](client-app-ipad.md).

Stand: lokales Notizbuch, App-Sperre mit Fingerabdruck/Windows Hello, Export/Import, Server öffnen, automatische Updates (Client 0.22.0), Mini-Games ohne Internet (Client 0.27.0).
Plan für die weiteren Phasen: Dokument „LT4-Docs Client für Desktop und Android – Plan“.

## Installieren

1. Auf GitHub rechts bei **Releases** die Vorab-Version **„LT4-Docs Client – neueste Version“**
   öffnen (Adresse: `…/releases/tag/client-latest`). Sie wird nach jedem Build automatisch
   ersetzt und lässt sich ohne GitHub-Login laden. Alternativ: **Actions › LT4 Client-App ›
   Lauf › Artifacts** (nur mit Login, als ZIP).
2. Die Datei für dein System laden:
   - `lt4-docs-windows`: `.msi` oder `…-setup.exe`
   - `lt4-docs-linux`: `.deb` (Debian/Ubuntu) oder `.AppImage` (alle Distributionen)
   - `lt4-docs-macos`: `.dmg` als Universal-App (Apple-Chip und Intel). Hat GitHub keinen arm64-Mac frei, baut automatisch ein Intel-Runner.
   - `lt4-docs-android`: `LT4-Docs_<version>.apk`
   - iPad und iPhone: nicht von Hand laden, sondern [über AltStore](client-app-ipad.md)
3. Die Dateien sind **nicht signiert**:
   - Windows: SmartScreen › „Weitere Informationen“ › „Trotzdem ausführen“.
   - macOS: Rechtsklick auf die App › „Öffnen“ (oder Systemeinstellungen › Datenschutz & Sicherheit › „Dennoch öffnen“).
   - Linux (AppImage): Datei ausführbar machen (`chmod +x`).
   - Android: APK aufs Handy laden und öffnen; einmalig „Installieren aus unbekannten Quellen“
     für den Browser/Dateimanager erlauben.

### Android-Schlüssel (einmal einrichten)

Android installiert Updates nur, wenn jede APK mit **demselben Schlüssel** signiert ist. Ohne
hinterlegten Schlüssel signiert der Workflow mit einem Einmal-Schlüssel (Warnung im Lauf); dann
muss man die App vor jedem Update deinstallieren, und die lokalen Daten sind weg. Vorher deshalb immer die
[App-Daten exportieren](#app-daten-übertragen). Auch nach dem Hinterlegen ist das noch einmal nötig, weil die installierte
App noch den alten Schlüssel trägt. Ab dann lassen sich neue Versionen einfach darüber installieren.

Schlüssel einmal erzeugen (Java nötig) und als Secrets hinterlegen
(GitHub › Settings › Secrets and variables › Actions):

```bash
keytool -genkeypair -keystore lt4docs.jks -alias lt4docs -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 lt4docs.jks   # macOS: base64 -i lt4docs.jks
```

| Secret | Inhalt |
|---|---|
| `LT4_ANDROID_KEYSTORE` | Ausgabe von `base64` |
| `LT4_ANDROID_KEYSTORE_PASSWORD` | Passwort aus `keytool` |
| `LT4_ANDROID_KEY_ALIAS` | `lt4docs` |

Die Datei `lt4docs.jks` gut aufheben, sie lässt sich nicht neu erzeugen.

### Unterschiede auf Android

- Server öffnen sich im Browser des Handys (eigene Fenster gibt es dort nicht).
- PDF-Export fehlt noch (kein Druckdialog in der App); Word, Excel, .lt4docs und Markdown gehen.
- Fingerabdruck zum Entsperren ab Client 0.22.0 (siehe [App-Sperre](#fingerabdruck-windows-hello-touch-id)).
- Ab Client 0.3.3 rückt die App ihre Oberfläche unter die Statusleiste (Uhrzeit, Akku) und über die Navigationsleiste bzw. Tastatur ein. Die eigene `MainActivity` liegt in `apps/client-app/android/` und wird beim APK-Bau über die erzeugte Datei kopiert.

Für eine feste Version einen Tag `client-vX.Y.Z` pushen, dann entsteht ein Release-Entwurf mit allen Dateien.

### Releases und Test-Builds

| Auslöser | Release | Version |
|---|---|---|
| Push auf `main` | `client-latest` („neueste Version“, Quelle der Auto-Updates) | aus `tauri.conf.json` |
| Pull Request, der die App ändert | `client-pr-<Nummer>` (wird beim Schließen/Mergen gelöscht) | `<major>.<minor>.<Laufnummer>` |
| Workflow manuell von einem Branch starten | `client-test` | `<major>.<minor>.<Laufnummer>` |
| Tag `client-v*` | Release-Entwurf | aus `tauri.conf.json` |

Test-Builds zählen die letzte Stelle mit der Laufnummer hoch und suchen Updates nur in ihrem eigenen
Release. So lässt sich das automatische Update vor dem Mergen ausprobieren: Test-Build installieren,
einen neueren Lauf abwarten, „Nach Updates suchen“. Ab dieser Version überschreibt ein manueller
Start von einem Branch **nicht mehr** `client-latest` (ältere Branches ohne diese Änderung schon).

### Schlüssel für automatische Updates (einmal einrichten)

Die App installiert nur Updates, deren Signatur zu dem öffentlichen Schlüssel in
`apps/client-app/src-tauri/tauri.conf.json` (`plugins.updater.pubkey`) passt. Solange dort nichts
steht, zeigt die App statt „Jetzt aktualisieren“ nur einen Download-Link.

1. Schlüsselpaar erzeugen (Node.js nötig, ein Passwort vergeben):
   ```bash
   npx @tauri-apps/cli@2 signer generate -w lt4docs-updater.key
   ```
   Es entstehen `lt4docs-updater.key` (privat) und `lt4docs-updater.key.pub` (öffentlich).
2. Secrets anlegen (GitHub › Settings › Secrets and variables › Actions):

   | Secret | Inhalt |
   |---|---|
   | `TAURI_SIGNING_PRIVATE_KEY` | Inhalt von `lt4docs-updater.key` |
   | `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | das Passwort aus Schritt 1 |
3. Inhalt von `lt4docs-updater.key.pub` in `tauri.conf.json` bei `plugins.updater.pubkey` eintragen
   (öffentlich, darf ins Repo).

Ohne Secrets baut der Workflow trotzdem, nur ohne Update-Signaturen. **Privaten Schlüssel und Passwort
gut aufheben:** Gehen sie verloren, braucht es ein neues Paar, und alle müssen die App einmal von Hand
neu installieren.

## Erster Start

Beim ersten Start wählst du die App-Sperre:

| Sperre | Regel |
|---|---|
| Muster | mindestens 4 von 9 Punkten verbinden |
| PIN | mindestens 6 Ziffern |
| Passwort | mindestens 8 Zeichen |
| Keine | nicht empfohlen auf geteilten Rechnern |

Aus dem Code wird der Schlüssel für die lokalen Daten erzeugt (Argon2id, Verschlüsselung
XChaCha20-Poly1305). Ohne Sperre liegt der Schlüssel im Schlüsselbund des Systems.

- Automatisch sperren nach 1, 5 (Standard), 15 oder 60 Minuten ohne Eingabe, oder nie.
- Nach 5 Fehlversuchen steigen die Wartezeiten (30 s, 60 s, … bis 1 Stunde).
- **Code vergessen = lokale Daten weg.** Darum erinnert der Client alle 14 Tage an einen Export.
- Ehrliche Grenze: Muster und kurze PIN schützen gegen Mitschüler am Gerät. Gegen eine
  ausgebaute Festplatte schützt nur ein langes Passwort.

### Fingerabdruck, Windows Hello, Touch ID

Ab Client 0.22.0: **Einstellungen › App-Sperre › „Mit … entsperren“**. Geht nur zusätzlich zu einer
Sperre (Muster, PIN oder Passwort); der Code bleibt immer gültig. Beim Start und nach dem automatischen
Sperren fragt die App direkt nach dem Finger, „Code verwenden“ bricht ab.

| System | Wie | Sicherheit |
|---|---|---|
| Windows | Windows Hello (Gesicht, Finger oder Windows-Hello-PIN) | Windows erzeugt einen Schlüssel im TPM; dessen Signatur einer zufälligen Nachricht ergibt den Schlüssel für den Tresor. Ohne Windows Hello gibt es ihn nicht. |
| Android | Fingerabdruck (starke Biometrie) | AES-Schlüssel im Android-Keystore, nur nach Fingerabdruck nutzbar. Neue Fingerabdrücke im System machen ihn ungültig: dann einmal mit Code entsperren und neu einschalten. |
| macOS | Touch ID | Touch ID-Abfrage, danach kommt der Schlüssel aus dem Schlüsselbund. |
| iPad, iPhone | Touch ID oder Face ID | wie macOS |
| Linux | – | keine einheitliche Schnittstelle |

Fehlversuche mit dem Finger zählen nicht zu den Wartezeiten (das regelt das System). Ein
erfolgreiches Entsperren per Finger setzt die Fehlversuche zurück. Wer die Sperre auf „Keine“ stellt,
schaltet den Fingerabdruck mit aus; ein Wechsel zwischen Muster, PIN und Passwort behält ihn.

### Was ist verschlüsselt?

| Daten | Ort | Schutz |
|---|---|---|
| Seiten, Datenbanken, Bilder/Anhänge, Server-Liste, Einstellungen | `vault/data`, `vault/files` | Tresor (XChaCha20-Poly1305) |
| Antworten in Blöcken (Lückentext, Quiz, Zuordnen, Wort-Detektiv, Rechen-/Funktions-/Chemie-Aufgaben, Freitext, Umfragen, Lernkarten, Vokabeltrainer), **Anwesenheit im Sitzplan**, eigene Schaltungs-Bausteine | `vault/data/kv.bin` | Tresor – ab 0.22.0; vorher unverschlüsselt im Speicher der WebView. Alte Einträge werden beim ersten Entsperren übernommen und dort gelöscht. |
| Tokens der Push-Kopplung | `push.json` | eigener Geräteschlüssel im Schlüsselbund (ab 0.22.0), damit Meldungen auch bei gesperrter App kommen. Ohne Schlüsselbund (Android, Linux ohne Secret Service) lesbar, aber im privaten App-Ordner. |
| App-Daten (.lt4app) | wo du speicherst | mit Passwort: Argon2id + XChaCha20-Poly1305. Ohne Passwort **nicht** geschützt. |
| Exporte (.lt4docs, Word, PDF …) | wo du speicherst | **nicht** verschlüsselt (sollen ja woanders geöffnet werden) |

## Updates

Ab Client 0.22.0 sucht die App beim Start (abschaltbar unter **Einstellungen › Updates**) auf GitHub nach
einer neueren Version. Gesendet wird dabei nur die Anfrage nach `latest.json`, nichts aus dem Notizbuch.

- **Windows, macOS, Linux-AppImage:** Hinweis „Neue Version verfügbar“ › **Jetzt aktualisieren**. Die
  App speichert alles, lädt die neue Version, prüft die Signatur und startet neu. Unter Windows läuft
  der Installer kurz sichtbar (ohne Fragen).
- **Android und Linux-.deb:** Knopf **Herunterladen** öffnet die neue APK bzw. .deb im Browser; einfach
  über die alte installieren, die Daten bleiben. (Android braucht dafür den festen APK-Schlüssel, siehe oben.)
- **iPad und iPhone:** AltStore installiert die neue Version, siehe [Anleitung](client-app-ipad.md).
- **Später** blendet den Hinweis für diese Version aus; unter Einstellungen › Updates lässt sich jederzeit
  von Hand suchen.
- Updates kommen erst, wenn eine Version mit Update-Funktion (0.22.0 oder neuer) **einmal von Hand**
  installiert ist.

## Notizbuch

- Bereiche und Seiten mit Unterseiten, Seiten verschieben und löschen.
- Editor im Aussehen der Web-Version mit Überschriften, Fett/Kursiv/Unterstrichen,
  **Hex-Textfarben und Hervorhebungen**, Links, Listen, Aufgabenlisten, Zitaten, Codeblöcken,
  Infoboxen, aufklappbaren Bereichen, Tabellen, Trennlinien und Bildern (auch per Einfügen/Ziehen).
- Ab Client 0.3.0 im „/“-Menü außerdem: **2 bis 5 Spalten** (Menü unter dem Block: Anzahl, Aufteilung, volle Breite, duplizieren, löschen), **Registerkarten** (Reiter per
  Doppelklick umbenennen, Menü am aktiven Reiter zum Duplizieren, Verschieben, Löschen),
  **Tabellen-Menü** unter der Tabelle (Spalten/Zeilen einfügen und löschen, Zellen verbinden/teilen, Kopfzeile/-spalte, Zellfarbe auch per Hex, Ausrichtung), **Formel** und **Formelblock** (LaTeX mit KaTeX, Live-Vorschau), **Status**-Label und **Datum**.
- **Datenbanken** wie in der Web-Version: über **+ › Neue Datenbank** (Tabelle, Kanban-Board,
  Kalender) als eigene Seite, oder im Text über „/Kanban-Board“, „/Kalender“,
  „/Datenbank (Tabelle)“ – dann als Unterseite angelegt und direkt eingebettet. Spalten-Typen
  Text, Zahl, Auswahl, Mehrfachauswahl, Datum (mit Uhrzeit), Checkbox, URL und Formel; Ansichten
  Tabelle, Kanban (Karten ziehen) und Kalender; Filter, Sortierung, Suche. Alles offline und
  verschlüsselt im Tresor.
- Suche über Titel und Inhalt (auch Datenbank-Einträge), funktioniert offline.

## Exportieren und auf dem Server importieren

Knopf **Exportieren** (Pfeil nach unten) oben rechts:

| Format | Wofür | Formatierung |
|---|---|---|
| **LT4-Docs (.lt4docs)** | Import auf einem LT4-Server, Sicherung | verlustfrei |
| Word (.docx) | Abgeben, weitergeben, in Word weiterbearbeiten | Text, Überschriften, Listen, Tabellen, Bilder; Infobox-Farben nicht |
| PDF | Drucken, Abgeben | wie in der App; im Druckdialog „Als PDF speichern“ bzw. „Microsoft Print to PDF“ wählen |
| Excel (.xlsx) | Tabellen weiterrechnen | nur Tabellen: jede Tabelle ein Blatt (Name = Seitentitel), erste Zeile fett und fixiert, Zahlen als Zahlen |
| Markdown (.zip) | andere Programme | Farben und LT4-Blöcke gehen verloren |

Datenbanken landen in Word, PDF und Markdown als Tabelle und in Excel als eigenes Blatt.
Im .lt4docs-Format bleiben sie vollständig erhalten (Spalten, Ansichten, Einträge) und werden auf
dem Server wieder zu echten Datenbanken – und umgekehrt.

Word, PDF und Excel gehen für ganze Bereiche oder nur für die gerade offene Seite (wahlweise mit
Unterseiten). Mehrere Seiten landen in einem Dokument, jede beginnt mit ihrem Titel als Überschrift.
Nur ein .lt4docs-Export oder ein Export der [App-Daten](#app-daten-übertragen) zählt als Sicherung für die 14-Tage-Erinnerung.

Exportieren geht immer ohne Login. Für den Import auf dem Server musst du dort angemeldet sein:
Bereich öffnen › **Seiten importieren › LT4-Docs** › Datei wählen. Die Seiten landen mit
Seitenbaum, Bildern und Formatierung im Bereich. Bei mehreren Bereichen in einer Datei gibt
es pro Bereich eine Sammelseite.

Umgekehrt geht es auch: In der Web-App **Seite oder Bereich exportieren › Format „LT4-Docs (.lt4docs)“**
und die Datei im Client über „Datei einlesen“ übernehmen (z. B. um einen Bereich mitzunehmen).

„Datei einlesen“ im selben Fenster übernimmt eine .lt4docs-Datei in das lokale Notizbuch
(z. B. auf ein zweites Gerät). Dabei bekommen alle Seiten neue IDs, es wird nichts überschrieben.

## App-Daten übertragen

Ab Client 0.27.0 passt die ganze App in eine Datei (`.lt4app`), zum Beispiel für ein neues Gerät oder wenn du die App zum
Aktualisieren deinstallieren musst. Das geht auch zwischen Windows, Linux, macOS, Android und iPad.

1. Alte App: **Einstellungen › Daten › App-Daten exportieren**. „Mit Passwort verschlüsseln“ ist eingeschaltet, das
   Passwort braucht mindestens 8 Zeichen. Die App liest die Datei nach dem Speichern zur Kontrolle noch einmal.
2. Datei auf das neue Gerät bringen. **Android:** Vor dem Deinstallieren an einem Ort speichern, der bleibt, etwa unter
   Downloads oder in einer Cloud.
3. Neue App: beim ersten Start **Daten übernehmen** wählen, Datei öffnen, Passwort eingeben und eine App-Sperre festlegen.
   In einer schon eingerichteten App geht es unter **Einstellungen › Daten › App-Daten einlesen**. Das **ersetzt** alles,
   was dort liegt. Wer nur Seiten dazuholen will, nimmt .lt4docs.

| Dabei | Nicht dabei |
|---|---|
| Bereiche, Seiten, Bilder, Datenbanken | App-Sperre und Fingerabdruck (pro Gerät) |
| Antworten in Blöcken, Anwesenheit, eigene Bausteine | Kopplung für Benachrichtigungen (neu koppeln) |
| Spiele, Spielstände, Favoriten der Spieleliste | Anmeldung in Server-Fenstern |
| Server-Liste, Einstellungen, Farbschema | |

- **Passwort vergessen = Datei nicht mehr lesbar.** Es lässt sich nicht zurücksetzen.
- Ohne Passwort kann jeder, der die Datei hat, alles darin lesen.
- Ist die Datei beschädigt oder unvollständig oder das Passwort falsch, bleibt auf dem Gerät alles, wie es war.
- Eine Datei aus einer neueren App zeigt einen Hinweis. Dann am besten zuerst die App aktualisieren.

## Spiele

Ab Client 0.27.0: Der Knopf mit dem Gamepad oben rechts öffnet die [Mini-Games](mini-games.md), ganz ohne Internet und
ohne Konto. Man spielt allein, gegen den Computer oder
[zu mehreren an einem Gerät](mini-games.md#zu-mehreren-an-einem-gerät). Es sind dieselben Spiele wie in LT4-Docs,
nur Stadt Land Fluss und Malen und Raten fehlen, weil dort jede Person ein eigenes Gerät braucht.

- **Weiterspielen**: Angefangene Spiele stehen oben auf der Seite, bis sie zu Ende sind oder gelöscht werden (höchstens 50).
- **Pause von selbst**: Wer ein Spiel schließt, die App wechselt oder das Handy sperrt, macht später an derselben Stelle
  weiter. Zeitlimits und Computer-Gegner stehen so lange still. Spiele, die auch in LT4-Docs von allein weiterlaufen
  (Hardware-Klicker, Datenwerk, Rubbelkiosk …), laufen auch hier weiter.
- **Spielstände** lassen sich wie in LT4-Docs unter einem Namen speichern, wenn das Spiel das anbietet.
- **Quizduell** nimmt auf Wunsch Auswahlfragen, Lernkarten und Vokabeln aus dem eigenen Notizbuch.
- Alles liegt im verschlüsselten Tresor auf diesem Gerät. Spielstände wandern nicht zwischen App und Server und sind nicht
  im .lt4docs-Export enthalten, wohl aber in den [App-Daten](#app-daten-übertragen).

Mit Freunden spielt man weiterhin in LT4-Docs auf dem Server.

## Server

Unter **Einstellungen › Server** Server hinzufügen, umbenennen, Adresse ändern oder entfernen
und einen Standard-Server festlegen. Ein Server öffnet sich in einem eigenen Fenster mit der
normalen Anmeldung (Passwort, Benutzername, SSO, LDAP, 2FA). Fremde Seiten in diesem Fenster
haben keinen Zugriff auf die lokalen Daten.

Direktes Hochladen aus dem Client und ganze Bereiche offline speichern kommen in Phase 2 und 3.

## Benachrichtigungen

Unter **Einstellungen › Benachrichtigungen** lässt sich die App per Kopplungscode mit einem Konto
auf einem LT4-Server verbinden (ab LT4-Docs v1.28.0). Neue Benachrichtigungen (Aufgaben, Feedback,
Erwähnungen …) erscheinen dann als System-Meldung, solange die App läuft. Details:
[Push-Benachrichtigungen](push.md).

## Technik

- Code: `apps/client-app` (React + Mantine + Tiptap im Tauri-2-WebView), Rust-Teil in
  `apps/client-app/src-tauri` (Tresor, Export, Server-Fenster).
- Editor-Knoten kommen aus `@docmost/editor-ext`, damit Seiten auf dem Server gleich aussehen.
- Datenbanken: die Oberfläche kommt unverändert aus `apps/client/src/lt4/base`; deren Server-Aufrufe
  (`services/base-service.ts`) leitet `apps/client-app/vite.config.ts` auf
  `apps/client-app/src/base/base-service.ts` um (lokaler Tresor, gleiche Regeln wie der Server).
- Mini-Games: Regeln aus `apps/server/src/lt4/games/engines`, Bretter aus `apps/client/src/lt4/games`, beide unverändert.
  `src/games/local-games.ts` ersetzt Datenbank und Timer des Servers (Dateien `games`, `game-<id>`, `gamesave-<id>` im
  Tresor), weitere Ersatzteile leitet `vite.config.ts` um. Neue Spiele sind mit dem nächsten Client-Build dabei. Regel-Dateien
  dürfen deshalb nichts aus Node.js, Nest oder der Datenbank importieren.
- Daten: App-Datenordner › `vault/` (`vault.json`, `data/*.bin`, `files/*.bin`, alles verschlüsselt).
  Block-Antworten über `src/lib/secure-kv.ts` (Ersatz für localStorage, Datei `kv`).
- App-Daten (.lt4app): `src-tauri/src/transfer.rs`, Oberfläche `src/lib/transfer.ts` und `src/components/transfer.tsx`. Die
  Datei besteht aus `LT4APP1\n`, einem kurzen Kopf (JSON mit Version, Datum und Salz) und einzeln verschlüsselten
  Datensätzen mit laufender Nummer. Eingelesen wird erst nach `vault/import/`, getauscht wird nach vollständiger Prüfung.
- Fingerabdruck: `src-tauri/src/bio.rs` (Windows: `KeyCredentialManager`, Android/macOS:
  `tauri-plugin-biometric`), verpackter Schlüssel in `vault.json` › `bio`.
- Updates: `src-tauri/src/updates.rs` + `tauri-plugin-updater`; `latest.json` und Kanäle erzeugen
  `apps/client-app/scripts/latest-json.mjs` und `build-config.mjs` im Workflow.
- Server-Import: `apps/server/src/lt4/lt4docs-import`, Quelle `lt4docs` in `POST /api/pages/import-zip`.
- Format: [lt4docs-format.md](lt4docs-format.md).
- Entwickeln: `cd apps/client-app && pnpm tauri dev` (Linux braucht `libwebkit2gtk-4.1-dev`).
