# Bearbeitungssperren (Editor-Timeouts)

Seit LT4-Docs v1.37.0 kann man Personen oder ganzen Gruppen **zeitweise das Bearbeiten
von Seiten entziehen**, z. B. wenn jemand immer wieder Inhalte löscht, Seiten
verunstaltet oder beleidigende Kommentare schreibt. Lesen bleibt erlaubt.

## Wer darf sperren?

Das Rollenrecht **„Bearbeitungssperren“** (`edit_timeouts`, Einstellungen > Rollen,
Gruppe „Personen“). Owner und die eingebaute Admin-Rolle haben es; gespeicherte Rollen,
die Mitglieder verwalten dürfen, bekommen es beim Update automatisch.

Rangfolge wie bei den Rollen:

- Man kann nur Personen sperren, deren Rolle **unter der eigenen** liegt.
  Owner können nie gesperrt werden, man kann sich nicht selbst sperren.
- Bei **Gruppen** wirkt die Sperre nur auf Mitglieder unterhalb der sperrenden Person.
  Lehrkräfte in der Gruppe „Klasse 7b“ bleiben also frei.
- Aufheben kann die sperrende Person selbst, ein Owner oder wer über der gesperrten
  Person steht.

## Sperre verhängen

- **Einstellungen > Bearbeitungssperren > „Bearbeitung sperren“**, oder
- **Einstellungen > Mitglieder**, Menü (⋯) einer Person > **„Bearbeitung sperren“**.

Einstellungen im Dialog:

| Feld | Bedeutung |
| --- | --- |
| Person / Gruppe | Wer gesperrt wird |
| Dauer | 10 Min., 30 Min., 1 Std., 3 Std., 1 Tag, 3 Tage, 1 Woche, bis zu einem Zeitpunkt oder bis zur Aufhebung |
| Wo | Alle Bereiche oder nur ein bestimmter Bereich |
| Grund | Wird den Betroffenen angezeigt (optional) |
| Auch Kommentare sperren | Standard an. Aus = Betroffene dürfen weiter kommentieren |

## Was passiert bei den Betroffenen?

- Sie können keine Seiten bearbeiten, anlegen, verschieben oder löschen,
  auch nicht auf Seiten mit eigenen Seitenrechten („Kann bearbeiten“).
- **Offene Editoren wechseln sofort in den Lesemodus** – Tippen wird nicht mehr gespeichert.
- Über der Seite steht ein Hinweis mit Ende der Sperre, Restzeit und Grund.
- Sie bekommen eine Benachrichtigung beim Verhängen und beim vorzeitigen Aufheben.
- Endet die Sperre (Ablauf oder Aufheben), können sie ohne Neuladen wieder bearbeiten.
- Bereichs-Admins behalten die Bereichseinstellungen, bearbeiten aber ebenfalls keine Seiten.

## Übersicht

Unter **Einstellungen > Bearbeitungssperren** stehen laufende Sperren (mit Restzeit,
Grund und wer gesperrt hat) und alle Sperren der letzten 30 Tage. Verhängen und Aufheben
landen außerdem im Audit-Log (`lt4.edit_timeout_created`, `lt4.edit_timeout_lifted`).

## Technik

- Tabelle `lt4_edit_timeouts` (Migration `20261216T090000-lt4-edit-timeouts`).
- Server: `apps/server/src/lt4/edit-timeout/` – die Prüfung (`edit-timeout-gate.ts`) wird
  vom Kern in `SpaceAbilityFactory` (Seiten nur lesen), `PageAccessService`, der
  Collaboration-Anmeldung und dem Seitenbaum-Socket aufgerufen. Aktive Sperren liegen
  bis zu 30 s im Speicher und werden bei jeder Änderung sofort neu geladen.
- Client: `apps/client/src/lt4/edit-timeout/`.
