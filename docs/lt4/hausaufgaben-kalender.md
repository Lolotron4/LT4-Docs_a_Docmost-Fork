# Hausaufgaben-Kalender

Seit LT4-Docs v1.40.0. Linke Leiste > **Hausaufgaben-Kalender** (`/homework`). Die Zahl daneben zeigt offene
Hausaufgaben der nächsten 7 Tage, rot heißt: bis morgen fällig.

## Eintragen

**Neuer Eintrag** oder das **+** im gewünschten Tag:

- **Art**: Hausaufgabe (zum Abhaken), Klassenarbeit oder Termin
- **Fach** mit Farbe. Ein schon benutztes Fach bekommt automatisch wieder seine Farbe.
- **Sichtbar für**: nur ich, ein Bereich oder eine Gruppe (z. B. eine Klasse)
- Fälligkeit, auf Wunsch mit Uhrzeit, Beschreibung (Links sind klickbar) und eine verknüpfte Seite.
  Wer die Seite nicht öffnen darf, sieht auch ihren Titel nicht.

Eigene Einträge lassen sich in Monat und Woche auf einen anderen Tag ziehen. Bei gemeinsamen Einträgen
kommt vorher eine Rückfrage, weil alle Beteiligten benachrichtigt werden.

## Ansichten

- **Monat**, **Woche** und **Liste** (überfällig, heute, morgen, nächste 7 Tage, später). Auf dem Handy gibt es Monat und Liste.
- Filter nach Gruppe oder Bereich. Unter dem Regler-Symbol: Erledigtes ausblenden, Fristen aus
  [Abgaben](abgaben.md) und [Meine Aufgaben](aufgaben.md) mit anzeigen (Standard: an).
- Abhaken gilt nur für einen selbst. Änderungen erscheinen bei anderen sofort.

## Wer darf was

| Aktion | Wer |
| --- | --- |
| Nur für sich eintragen | alle |
| Für einen Bereich eintragen | alle mit Schreibrecht im Bereich |
| Für eine Gruppe eintragen | Rollenrecht **Hausaufgaben-Kalender verwalten** |
| Eintrag eines Bereichs ändern oder löschen | wer ihn angelegt hat, Admins des Bereichs, das Rollenrecht (jeweils mit Schreibrecht im Bereich) |
| Eintrag einer Gruppe ändern oder löschen | das Rollenrecht |
| Sehen, wer abgehakt hat | Admins des Bereichs und das Rollenrecht |

Owner und Admins haben das Recht automatisch. Eigene Rollen mit „Alle Abgaben verwalten“ bekommen es beim Update dazu.
Eine [Bearbeitungssperre](bearbeitungssperren.md) verhindert auch Einträge für andere. Private Einträge sieht niemand sonst, auch kein Owner.

## Benachrichtigungen

Glocken-Symbol oben im Kalender, jede Person stellt es für sich ein:

- neue und verschobene Einträge melden (Standard: an)
- an offene Einträge erinnern: 1 bis 3 Tage vorher ab einer Uhrzeit (Standard: 1 Tag vorher ab 15 Uhr, Zeitzone aus dem Profil)

Die Meldungen erscheinen in der Glocke und als [Push](push.md) (Kategorie „Aufgaben“).

## Grenzen

- Keine wiederkehrenden Einträge und kein Abo für andere Kalender-Apps (iCal).
- In der Client-App gibt es den Kalender nicht, nur im Browser bzw. als installierte Web-App.

## Technik

- Tabellen `lt4_homework` und `lt4_homework_state` (pro Person: erledigt, erinnert), Migration `20261222T040000-lt4-homework`
- Rollenrecht `homework`, eigene Einstellungen in `users.settings.homework`
- Code: `apps/server/src/lt4/homework`, `apps/client/src/lt4/homework`
