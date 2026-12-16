# Freunde, Online-Status und Chat (LT4 v1.37.0)

Über das Personen-Symbol oben rechts (neben der Glocke) öffnet sich das **Freunde-Menü**.
Ein roter Punkt am Symbol zeigt ungelesene Nachrichten oder offene Freundschaftsanfragen.

## Freunde hinzufügen

1. Im Suchfeld mindestens zwei Buchstaben des Namens eingeben.
2. Bei der Person auf **Hinzufügen** klicken. Sie bekommt sofort einen Hinweis.
3. Die Person nimmt die Anfrage unter **Freundschaftsanfragen** an (oder lehnt ab).

Eigene Anfragen lassen sich unter **Gesendete Anfragen** zurückziehen. Über das
„…“-Menü einer befreundeten Person beendet man die Freundschaft. Gesucht wird nur nach
Namen, E-Mail-Adressen werden nie angezeigt.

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
  macht eine neue Zeile. Höchstens 2000 Zeichen, nur Text.
- Neue Nachrichten kommen live an. Ist der Chat nicht offen, erscheint ein Hinweis
  unten rechts; ein Klick darauf öffnet den Chat.
- Unter der letzten eigenen Nachricht steht **Gelesen**, sobald die andere Person sie
  gesehen hat.
- Eigene Nachrichten lassen sich löschen (Papierkorb beim Darüberfahren).
- Chatten geht nur zwischen Freunden. Admins können Chats **nicht** mitlesen.

### Temporäre Nachrichten

Nachrichten werden standardmäßig nach **30 Tagen automatisch gelöscht** (Prüfung stündlich).

Admins (Rollenrecht „Arbeitsbereich-Einstellungen verwalten“) stellen die Dauer unter
**Einstellungen > Freunde und Chat** ein: 1 Tag bis 3 Jahre (1095 Tage), mit Schnellwahl
1 Tag / 7 / 30 / 90 Tage / 1 Jahr / 3 Jahre. Wird die Dauer verkürzt, löscht das Speichern
ältere Nachrichten sofort. Gespeichert in `workspaces.settings.lt4Chat.retentionDays`.

Ohne Einstellung gilt der Standard 30 Tage; die Umgebungsvariable
`LT4_CHAT_RETENTION_DAYS` ändert nur diesen Standard.

## Rechte

| Recht | Bedeutung | Standard |
| --- | --- | --- |
| Freunde und Chat (`friends`) | Freunde-Menü, Online-Status von Freunden, Chat | alle Rollen (Grundrecht, abwählbar) |
| Online-Status aller sehen (`presence_all`) | Umschalter „Alle“ im Freunde-Menü | Owner, Admin |

Wer `friends` nicht hat, sieht das Symbol nicht und taucht in der Suche nicht auf.

## Technik

- Server: `apps/server/src/lt4/friends` (Controller `/api/lt4-friends/*`).
- Tabellen `lt4_friendships` (ein Eintrag pro Paar, `pending`/`accepted`) und
  `lt4_chat_messages`; Migration `20261216T100000-lt4-friends-chat`.
- Online-Status zählt die WebSocket-Verbindungen (`fetchSockets`, funktioniert auch mit
  dem Redis-Adapter). Live-Ereignisse `lt4:friends` und `lt4:chat`.
- Schutz: höchstens 15 Nachrichten pro 10 Sekunden und 30 Anfragen pro Stunde pro Person.
- Die Client-App zeigt das Freunde-Menü noch nicht.
