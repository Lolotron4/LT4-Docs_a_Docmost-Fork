# Freunde, Online-Status und Chat (LT4 v1.38.1)

Über das Personen-Symbol oben rechts (neben der Glocke) öffnet sich das **Freunde-Menü**.
Ein roter Punkt am Symbol zeigt ungelesene Nachrichten oder offene Freundschaftsanfragen.

## Freunde hinzufügen

1. Im Suchfeld mindestens zwei Buchstaben des Namens eingeben.
2. Bei der Person auf **Hinzufügen** klicken. Sie bekommt sofort einen Hinweis.
3. Die Person nimmt die Anfrage unter **Freundschaftsanfragen** an (oder lehnt ab).

Eigene Anfragen lassen sich unter **Gesendete Anfragen** zurückziehen. Über das
„…“-Menü einer befreundeten Person beendet man die Freundschaft. Gesucht wird nur nach
Namen, E-Mail-Adressen werden nie angezeigt.

Freundschaftsanfragen lassen sich außerdem direkt über das Symbol „Person mit Plus“ unter
**Alle** (Online-Monitor) und bei **Weitere Chats** senden. Eine Uhr zeigt: Anfrage ist
schon gesendet; ein Haken nimmt eine erhaltene Anfrage an.

## Kategorien zuklappen

Ein Klick auf **Freunde**, **Gruppen**, **Gesendete Anfragen** oder eine andere Überschrift klappt
den Abschnitt zu oder auf. Der Browser merkt sich das. Zugeklappt zeigt die Überschrift weiter an,
wenn es dort ungelesene Nachrichten gibt.

## Private Notizen

Im „…“-Menü einer befreundeten Person (oder im Chat unter ⋮) gibt es **Private Notiz**
(bis 1000 Zeichen). Sie steht in der Freundesliste unter dem Namen und ist nur für die
Person sichtbar, die sie geschrieben hat. Schreiben geht nur bei Freunden. Endet die
Freundschaft, bleibt die Notiz gespeichert und erscheint wieder, wenn man sich erneut
befreundet. Hinweis: Notizen liegen unverschlüsselt in der Datenbank (und in Sicherungen).

## Online-Status

- Online ist, wer LT4-Docs gerade in mindestens einem Browser-Tab offen hat
  (grüner Punkt). Sonst steht dort „Zuletzt aktiv vor …“.
- Der Status ändert sich live. Ein kurzes Neuladen der Seite zählt nicht als „offline“.
- **Meinen Online-Status verbergen** (unten im Menü): Freunde sehen einen dann immer
  als offline, ohne „zuletzt aktiv“.

## Online-Monitor (Alle)

Personen mit dem Rollenrecht **Online-Status aller sehen** (`presence_all`) können oben
zwischen **Freunde** und **Alle** umschalten. „Alle“ zeigt jedes aktive Mitglied mit
Status, „zuletzt aktiv“, Anzahl offener Tabs/Geräte und Rolle, mit Filter nach Namen und
„Nur online“. Wer den Status verbirgt, erscheint hier trotzdem echt, mit einem
durchgestrichenen Auge daneben.

Owner und Admin haben das Recht standardmäßig. Bei gespeicherten Rollen bekommt es die
Migration für alle Rollen mit dem Recht „Mitglieder verwalten“.

## Chat

- Ein Klick auf eine befreundete Person öffnet den Chat. Enter sendet, Umschalt+Enter
  macht eine neue Zeile. Höchstens 2000 Zeichen.
- Neue Nachrichten kommen live an. Ist der Chat nicht offen, erscheint ein Hinweis
  unten rechts; ein Klick darauf öffnet den Chat.
- Unter der letzten eigenen Nachricht steht **Gelesen**, sobald die andere Person sie
  gesehen hat (in Gruppen **Gelesen von N** bzw. **Von allen gelesen**).
- Eigene Nachrichten lassen sich löschen (Papierkorb beim Darüberfahren).
- Chatten geht mit Freunden, mit allen, wenn man das Rollenrecht **Alle anschreiben**
  (`chat_all`, Owner/Admin standardmäßig) hat, und mit Personen, deren Einstellung
  „Wer darf mir Nachrichten schicken“ es erlaubt. Wer angeschrieben wurde, darf antworten.
  Solche Chats stehen im Freunde-Menü unter **Weitere Chats**. Chats beginnen über das
  Sprechblasen-Symbol in der Personensuche oder im Online-Monitor.
- Admins können Chats **nicht** mitlesen.

### Wer darf mir schreiben? (Meine Einstellungen)

Unter **Einstellungen > Konto > Einstellungen** (ganz unten) wählt jede Person:

- **Alle**: jedes Mitglied darf einen Chat beginnen.
- **Freunde von Freunden**: wer mindestens einen gemeinsamen Freund hat.
- **Nur Freunde** (Standard).

Freunde und Personen mit `chat_all` dürfen immer schreiben. Wird die Einstellung enger,
verschwinden bestehende Chats mit Personen, die nicht mehr schreiben dürfen.

### Blockieren

- Über das „…“-Menü eines Freundes, in der Personensuche oder im Chat (⋮) > **Blockieren**.
- Blockierte Personen können einem nicht mehr schreiben, keine Freundschaftsanfragen
  senden und finden einen nicht mehr in der Suche. Eine Freundschaft endet.
- Die Liste der Blockierten mit **Nicht mehr blockieren** steht unter Meine Einstellungen.
- **Ausnahme-Rollen** (Einstellungen > Freunde und Chat > Blockieren, Standard Owner und
  Admin): Personen mit diesen Rollen (auch über Gruppen-Rollen) lassen sich nicht
  blockieren, z. B. Lehrkräfte.
- In gemeinsamen Gruppen sehen sich blockierte Personen weiterhin.

### Eingabezeile

Links neben dem Textfeld:

- **Emoji** (Smiley): fügt das Emoji an der Cursor-Position ein.
- **GIF**: Suche bei GIPHY oder KLIPY, Klick sendet das GIF. Nur sichtbar, wenn ein Admin
  einen Anbieter samt API-Schlüssel eingetragen hat (siehe unten).
  Der Stern auf einem GIF (in der Suche und in Nachrichten) merkt es unter **Favoriten**, höchstens
  200 pro Person.
- **Sticker**: Sticker des Arbeitsbereichs, nach Gruppen sortiert, Klick sendet ([Anleitung](sticker.md)).
- **Datei anhängen** (Büroklammer): beliebige Datei bis zur eingestellten Größe. Bilder und
  Videos erscheinen als Vorschau, andere Dateien als Karte mit Download. Optional mit
  Beschreibung im Textfeld. Bilder lassen sich auch mit Strg+V einfügen.
- **+ > Umfrage**: Frage, 2–10 Antworten, wahlweise Mehrfachauswahl. Alle Mitglieder
  stimmen ab, Ergebnis live; Fahren über eine Antwort zeigt, wer sie gewählt hat. Wer die
  Umfrage erstellt hat, kann sie beenden.
- **Mikrofon** (rechts, solange das Textfeld leer ist): Sprachnachricht aufnehmen, bis zu
  10 Minuten. „Stoppen und senden“ schickt sie ab, der Papierkorb verwirft sie.

- **+ > Seite verlinken**: Seite suchen und als Link einfügen.

### Mini-Games

Über **+ > Spiel spielen** lassen sich 70 Spiele im Chat starten. Ohne Chat geht es im Freunde-Menü bei **Meine Spiele** über
**Spiel spielen**: allein, gegen den Computer oder mit ausgewählten Freunden. Siehe [Mini-Games](mini-games.md).

### Links

- **Externe Links** (`https://…`, `www.…`) sind klickbar. Vor dem Öffnen zeigt eine
  Sicherheitsabfrage die echte Adresse. Abschaltbar unter **Einstellungen > Konto >
  Einstellungen > Vor dem Öffnen von Links im Chat nachfragen**.
- **YouTube-Links** zeigen zusätzlich eine Vorschau mit Player (bis zu 3 pro Nachricht,
  auch Shorts und Startzeit). Titel und Vorschaubild lädt der LT4-Server (braucht
  Internetzugang); erst beim Klick auf Abspielen verbindet sich der Browser mit YouTube
  (`youtube-nocookie.com`).
- **Links auf Seiten in LT4-Docs** erscheinen mit Symbol und Titel und öffnen sich ohne
  Abfrage. Wer die Seite nicht öffnen darf, sieht nur „Seite ohne Zugriff“. Die Prüfung
  passiert auf dem Server für jede Person einzeln (Bereich, Seitenrechte, Lernpfade,
  Prüfungsmodus). **+ > Seite verlinken** fügt deshalb eine kurze Adresse ohne Titel
  ein. Wer selbst eine lange Adresse aus der Adresszeile einfügt, verschickt den Titel darin
  mit (im Chat ausgeblendet, technisch aber enthalten).

### Benachrichtigungen (Glocke)

Die Glocke hat den Reiter **Chat** mit Zähler: neue Nachrichten (ein Eintrag pro Chat mit
Anzahl), Freundschaftsanfragen und angenommene Anfragen. Ein Klick öffnet den Chat bzw.
das Freunde-Menü. Wer den Chat gerade offen hat, bekommt keinen Eintrag; wird der Chat
gelesen, gilt auch der Eintrag als gelesen. Der Nachrichtentext wird nicht in der
Benachrichtigung gespeichert.

Wer Push eingerichtet hat, bekommt diese Meldungen auch dort (Kategorie **Chat und
Freundschaftsanfragen**, standardmäßig an): einmal pro Chat, bis er gelesen wurde.

### Gruppenchats

- Im Freunde-Menü unter **Gruppen > Neue Gruppe**: Name eingeben und Freunde ankreuzen.
- Nur Freunde lassen sich hinzufügen. Die Gruppe bleibt bestehen, auch wenn sich
  Mitglieder später entfreunden.
- Menü ⋮ im Gruppenkopf: **Mitglieder**, **Mitglieder hinzufügen**, **Gruppe umbenennen**
  (diese beiden nur für den Besitzer), Mitglieder entfernen (Besitzer), **Gruppe verlassen**.
- Verlässt der Besitzer die Gruppe, wird das am längsten dabei gewesene Mitglied Besitzer.
  Verlässt das letzte Mitglied die Gruppe, wird sie samt Nachrichten und Dateien gelöscht.
- Ereignisse (erstellt, hinzugefügt, entfernt, verlassen, umbenannt) stehen grau im Chat.

### Voice-Chat

Anrufe und Voice-Chats in Gruppen: siehe [Voice-Chat](voice-chat.md).

### Temporäre Nachrichten

Nachrichten werden standardmäßig nach **30 Tagen automatisch gelöscht** (Prüfung stündlich).

Admins (Rollenrecht „Arbeitsbereich-Einstellungen verwalten“) stellen die Dauer unter
**Einstellungen > Freunde und Chat** ein: 1 Tag bis 3 Jahre (1095 Tage), mit Schnellwahl
1 Tag / 7 / 30 / 90 Tage / 1 Jahr / 3 Jahre. Wird die Dauer verkürzt, löscht das Speichern
ältere Nachrichten sofort. Gespeichert in `workspaces.settings.lt4Chat.retentionDays`.

Ohne Einstellung gilt der Standard 30 Tage; die Umgebungsvariable
`LT4_CHAT_RETENTION_DAYS` ändert nur diesen Standard.

### Weitere Einstellungen (Einstellungen > Freunde und Chat)

| Einstellung | Standard |
| --- | --- |
| Datei-Anhänge erlauben | an |
| Sprachnachrichten erlauben | an |
| Maximale Dateigröße (gilt auch für Sprachnachrichten), größer als 0 bis 100 GB, Anzeige in MB oder GB umschaltbar | 20 MB |
| Dateien löschen nach (Tagen): allgemeines Limit, höchstens so lange wie Nachrichten | wie Nachrichten |
| Regeln nach Dateigröße (bis zu 8), z. B. „Dateien über 2 GB nur 15 Tage speichern“; greifen mehrere, gilt die kürzeste Zeit | keine |
| Umfragen im Chat erlauben | an |
| Gruppenchats erlauben | an |
| GIF-Anbieter (Aus / KLIPY / GIPHY), Altersfreigabe, API-Schlüssel | Aus |

Abgelaufene Dateien werden gelöscht; die Nachricht bleibt bis zu ihrem eigenen Ablauf mit
dem Hinweis „Diese Datei ist abgelaufen“ stehen. Verkürzen löscht beim Speichern sofort.

Hinweis zur Dateigröße: Liegt ein Reverse-Proxy (z. B. Nginx Proxy Manager) davor, muss er
genauso große Uploads erlauben (`client_max_body_size`).

### GIFs einrichten

Tenor (Google) wurde im Juni 2026 abgeschaltet. LT4-Docs unterstützt deshalb **KLIPY** und
**GIPHY**, beide mit kostenlosem API-Schlüssel:

- KLIPY: im Partner-Bereich registrieren und eine App anlegen (siehe
  [klipy.com/docs](https://klipy.com/docs)).
- GIPHY: unter [developers.giphy.com](https://developers.giphy.com/dashboard/) eine App
  („API“) anlegen.

Schlüssel unter **Einstellungen > Freunde und Chat > GIFs** eintragen. Er wird nur
gespeichert, nie wieder vollständig angezeigt (nur die letzten 4 Zeichen). Suche und Bilder
laufen über den Server (`/api/lt4-friends/gif/*`), der Anbieter sieht also weder die IP
der Schüler noch, wer chattet. Erlaubt sind nur Bilder von giphy.com/klipy.com, höchstens
15 MB. Der Server braucht dafür Internetzugang (ggf. `HTTPS_PROXY`).

### Während einer Prüfung

Wer gerade eine Prüfung schreibt, kann Chat, Anrufe und Spiele nicht nutzen (abschaltbar pro Prüfung, siehe
[Prüfungsmodus](pruefungsmodus.md)). Neue Nachrichten bleiben erhalten und erscheinen danach.

## Rechte

| Recht | Bedeutung | Standard |
| --- | --- | --- |
| Freunde und Chat (`friends`) | Freunde-Menü, Online-Status von Freunden, Chat | alle Rollen (Grundrecht, abwählbar) |
| Online-Status aller sehen (`presence_all`) | Umschalter „Alle“ im Freunde-Menü | Owner, Admin |
| Alle anschreiben (`chat_all`) | Chats mit allen beginnen, ohne Freundschaft und unabhängig von deren Einstellung | Owner, Admin |

Wer `friends` nicht hat, sieht das Symbol nicht und taucht in der Suche nicht auf.

## Technik

- Server: `apps/server/src/lt4/friends` (Controller `/api/lt4-friends/*`).
- Tabellen `lt4_friendships` (ein Eintrag pro Paar, `pending`/`accepted`) und
  `lt4_chat_messages`; Migration `20261216T100000-lt4-friends-chat`.
- Migration `20261216T110000-lt4-chat-groups`: Unterhaltungen (`lt4_chat_conversations`,
  Einzelchat oder Gruppe), Mitglieder mit Lesestand (`lt4_chat_members`), Dateien
  (`lt4_chat_files`, Ablage im Speicher unter `<Workspace>/lt4-chat/<Unterhaltung>/`) und
  Umfrage-Stimmen (`lt4_chat_poll_votes`). Bestehende Nachrichten werden in
  Einzel-Unterhaltungen übernommen, Ungelesenes bleibt ungelesen.
- Migration `20261216T120000-lt4-chat-blocks`: Tabelle `lt4_user_blocks`, Recht `chat_all`
  für gespeicherte Rollen mit „Mitglieder verwalten“. Einstellung „Wer darf mir schreiben“
  in `users.settings.lt4Friends.messagePolicy`, Ausnahme-Rollen in
  `workspaces.settings.lt4Chat.blockExemptRoles`.
- Migration `20261222T010000-lt4-chat-notifications`: Tabelle `lt4_friend_notes` und
  eindeutiger Teilindex auf `notifications` (eine ungelesene Chat-Meldung pro Unterhaltung).
  Typen `lt4.chat_message`, `lt4.friend_request`, `lt4.friend_accepted`
  (`chat-notification.service.ts`). Abfrage vor Links: `users.settings.lt4Friends.confirmLinks`.
- Dateien liefert `GET /api/lt4-friends/chat/file` nur an Mitglieder aus (mit Range für
  Audio/Video, `Content-Security-Policy: sandbox`, `nosniff`).
- Online-Status zählt die WebSocket-Verbindungen (`fetchSockets`, funktioniert auch mit
  dem Redis-Adapter). Live-Ereignisse `lt4:friends` und `lt4:chat`.
- Schutz: höchstens 15 Nachrichten pro 10 Sekunden und 30 Anfragen pro Stunde pro Person.
- Die Client-App zeigt das Freunde-Menü noch nicht.
