# Sicherungen aus der Oberfläche

Unter **Einstellungen → Sicherungen** lassen sich Datenbank und Anhänge sichern,
herunterladen, hochladen und wiederherstellen. Ohne Shell, ohne `pg_dump` von Hand.

## Wer darf das?

- **Owner** immer.
- Alle anderen nur mit dem Rollenrecht **„Sicherungen verwalten"** (Einstellungen → Rollen).
  Die eingebaute Admin-Rolle hat es standardmäßig **nicht**, weil Wiederherstellen alle Daten ersetzt.
- Nur mit normaler Anmeldung, **nicht** per API-Schlüssel.

## Was steckt in einer Sicherung?

Eine Datei `lt4-backup-<Datum>_<Uhrzeit>-<Kennung>.tar.gz` mit

| Inhalt | |
| --- | --- |
| `manifest.json` | Zeitpunkt, wer, Postgres-/Docmost-Version, letzte Migration |
| `database.dump` | ganze Datenbank (`pg_dump`, Custom-Format) |
| `storage/…` | alle Anhänge (nur beim lokalen Speicher, auf Wunsch abwählbar) |

Mit gesetztem [Sicherungspasswort](#sicherungspasswort) ist die Datei verschlüsselt und endet auf `.lt4backup`.

Mit S3/Azure als Speicher werden nur die Datenbank gesichert; die Dateien sichert man beim Anbieter.

## Wo liegen die Sicherungen?

Im Datenordner der App: `DATA_DIR/docmost/lt4-backups` auf dem Host
(im Container `/app/data/storage/lt4-backups`). Dort liegt auch `settings.json` mit dem Zeitplan.
Diese Dateien werden bewusst **nicht** in der Datenbank gespeichert, damit eine Wiederherstellung
Liste und Zeitplan nicht überschreibt. Der Ordner selbst wird nicht mitgesichert.

Eigener Ordner (z. B. andere Platte): Variable `LT4_BACKUP_DIR` setzen und den Ordner als Volume einbinden.

**Tipp:** Wichtige Sicherungen herunterladen und woanders aufbewahren. Eine Sicherung auf derselben
Platte hilft nicht, wenn die Platte kaputtgeht.

## Sicherungspasswort

Unter **Einstellungen → Sicherungen → Sicherungspasswort** lässt sich ein Passwort setzen. Ab dann sind alle
neuen Sicherungen verschlüsselt: von Hand erstellte, geplante, „Vor Wiederherstellung“ und die Kopien auf
[externem Speicher](externer-speicher.md#regeln).

- **Das Passwort außerhalb von LT4-Docs aufschreiben**, z. B. in einem Passwort-Manager. Ohne Passwort kann
  niemand eine verschlüsselte Sicherung öffnen, es gibt keinen Ersatzweg.
- Beim Wiederherstellen auf demselben Server reicht das gespeicherte Passwort, das Feld kann leer bleiben.
  Auf einem neuen Server fragt LT4-Docs danach.
- Ältere Sicherungen bleiben, wie sie sind. Nach einem Passwortwechsel brauchen sie das Passwort, das beim
  Erstellen eingestellt war.
- Wird `APP_SECRET` geändert oder zieht man um, muss man das Passwort neu setzen. Ist das gespeicherte Passwort nicht mehr
  lesbar, erstellt LT4-Docs keine Sicherungen, statt sie unbemerkt unverschlüsselt abzulegen.
- Zeitpunkt, Größe und Versionen stehen lesbar im Kopf der Datei, damit die Liste sie anzeigen kann.

## Automatische Sicherungen

Täglich oder wöchentlich zu einer vollen Stunde (Zeitzone des Browsers beim Speichern).
„Behalten" = so viele automatische Sicherungen bleiben, ältere werden gelöscht.
Manuelle, hochgeladene und „Vor Wiederherstellung"-Sicherungen werden nie automatisch gelöscht.
Läuft der Server zur geplanten Stunde nicht, fällt diese Sicherung aus.

## Wiederherstellen

1. In der Liste bei der Sicherung **⋯ → Wiederherstellen**.
2. Optional „Auch Anhänge wiederherstellen" abwählen.
3. Bestätigen. Ablauf:
   - Automatisch wird erst eine Sicherung des aktuellen Stands angelegt (Typ „Vor Wiederherstellung").
   - Die Datenbank wird in **einer Transaktion** ersetzt. Schlägt etwas fehl, bleibt alles unverändert.
   - Anhänge werden ausgetauscht.
   - Der Server startet neu (Docker startet ihn dank `restart: unless-stopped` wieder),
     führt fehlende Migrationen aus, und die Seite lädt neu.

Eine Sicherung aus einer **älteren** LT4-Version lässt sich einspielen; beim Neustart laufen die
neueren Migrationen. Eine Sicherung aus einer **neueren** Version erst nach einem Update einspielen.

Kennt die laufende Version den Stand der Sicherung nicht, lehnt sie das Einspielen vorher ab.

### Sicherungen von einem anderen Server

Eigene Sicherungen sind mit dem `APP_SECRET` unterschrieben und werden vollständig eingespielt. Bei allen anderen
(anderes `APP_SECRET`, oder vor v1.40.1 erstellt) übernimmt LT4-Docs nur die **Daten**. Tabellen und Funktionen legt es
selbst neu an. Für den Alltag ändert sich nichts, es dauert nur etwas länger.

- Enthält die Sicherung Tabellen oder Spalten, die LT4-Docs nicht kennt, bricht das Einspielen ab und nichts ändert sich.
- Der Datenbank-Benutzer muss dafür eine Datenbank anlegen dürfen (sie wird danach wieder gelöscht).
  Im mitgelieferten Compose-Stack ist das so.
- Notausgang für Sicherungen, denen man voll vertraut, z. B. mit eigenen Tabellen: `LT4_BACKUP_SKIP_CHECK=true`
  setzen, einspielen, danach wieder entfernen.

## Beim Einrichten einspielen

Bei einer frischen Installation steht auf der Seite **Workspace erstellen** unter dem Formular
**„Sicherung einspielen“**. Ein Konto muss man dafür nicht anlegen:

1. Sicherung (`.tar.gz` oder `.lt4backup`) hochladen oder eine auswählen, die schon auf dem Server liegt.
   Bei verschlüsselten Sicherungen das Passwort eingeben.
2. **Jetzt wiederherstellen**. Der Server spielt sie ein, startet neu und zeigt die Anmeldung.
3. Mit einem Konto aus der Sicherung anmelden.

Das geht nur, solange es noch keinen Workspace gibt. Danach ist der Weg gesperrt und es gilt wieder
Einstellungen → Sicherungen. Eine neue Installation, die aus dem Internet erreichbar ist, sollte man
darum gleich einrichten: Bis dahin kann jeder mit der Adresse den Workspace anlegen oder eine Sicherung einspielen.

Ist die Datei zu groß zum Hochladen, kopiert man sie auf dem Server nach `DATA_DIR/docmost/lt4-backups`
(Dateiname wie beim Herunterladen, `lt4-backup-….tar.gz` oder `.lt4backup`, lesbar für UID 1000). Sie erscheint dann in der Liste.

## Umzug auf einen anderen Server

Alte Instanz: Sicherung erstellen, herunterladen. Neue Instanz starten und die Sicherung direkt
[beim Einrichten einspielen](#beim-einrichten-einspielen). Danach gelten die Konten aus der Sicherung.

Wichtig: Auf der neuen Instanz dasselbe `APP_SECRET` wie auf der alten verwenden. Damit sind unter anderem
2FA, SSO- und LDAP-Zugangsdaten verschlüsselt, mit einem anderen Schlüssel lassen sie sich nicht mehr lesen.
Ein [Sicherungspasswort](#sicherungspasswort) nach dem Umzug auf der neuen Instanz neu setzen, es wird nicht mit übernommen.

Hinter Nginx Proxy Manager muss für große Uploads die Grenze erhöht sein
(Proxy Host → Advanced: `client_max_body_size 0;`). Obergrenze in LT4: `LT4_BACKUP_UPLOAD_LIMIT` (Standard 20gb).

## Technik

- Das LT4-Image enthält `pg_dump`/`pg_restore`/`psql` in den Versionen 16, 17 und 18.
  Genommen wird die Version des Datenbankservers (sonst die nächsthöhere).
  Andere Pfade: `LT4_PG_BIN_DIR`.
- `.lt4backup`: AES-256-GCM in Blöcken zu 1 MiB, Schlüssel per scrypt aus dem Passwort. Das Passwort selbst liegt mit
  `APP_SECRET` verschlüsselt in `settings.json`.
- `LT4_BACKUP_RESTART=false` verhindert den automatischen Neustart nach dem Wiederherstellen
  (dann den Container von Hand neu starten).
- Jede Aktion steht im Audit-Log (Kategorie „Sicherungen").
