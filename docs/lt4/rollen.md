# Eigene Rollen (LT4)

Unter **Einstellungen > Rollen** lassen sich Rollen anlegen, umbenennen, bearbeiten, verschieben und löschen.

## Rangfolge

Rollen stehen von oben nach unten. Ganz oben steht immer der **Owner**.

- Der Owner darf alles: jede Rolle bearbeiten, umbenennen (auch Owner/Admin/Mitglied), verschieben und Personen jede Rolle geben.
- Alle anderen brauchen das Recht **Rollen verwalten** und dürfen dann nur Rollen **unterhalb** ihrer eigenen Rolle ändern. Die eigene Rolle und höhere Rollen sind gesperrt.
- Man kann nur Rechte vergeben oder entziehen, die man selbst hat.
- Personen verwalten (Rolle ändern, deaktivieren, löschen, Passwort setzen) geht ebenfalls nur bei Personen mit einer Rolle unterhalb der eigenen. Admins können also keine anderen Admins mehr herabstufen; das macht der Owner.

## Rechte

| Recht | Erlaubt |
| --- | --- |
| E-Mail-Adressen sehen | E-Mail-Adressen anderer Personen, siehe [Sichtbarkeit](#sichtbarkeit) |
| Ausstehende Einladungen sehen | Reiter „Ausstehend“ unter Einstellungen > Mitglieder |
| Datei-Manager nutzen | Punkt „Dateien“ in der linken Leiste und im Bereichsmenü. Dateien auf Seiten lassen sich immer öffnen |
| Dateien verwalten | Fremde Dateien im Datei-Manager löschen, siehe [datei-manager.md](datei-manager.md) |
| API-Schlüssel nutzen | Eigene API-Schlüssel erstellen und nutzen (auch für MCP). Ohne: vorhandene Schlüssel funktionieren nicht mehr |
| Arbeitsbereich-Einstellungen verwalten | Allgemein, Sicherheit, Anmeldung (SSO/LDAP), Integrationen, öffentliche Freigabe |
| Ankündigungen verwalten | Banner erstellen, ändern, entfernen |
| Eigene Emojis und Sticker verwalten | Emojis und [Sticker](sticker.md) für den Arbeitsbereich hochladen, umbenennen, ausblenden, löschen |
| Webhooks verwalten | Discord- und andere Webhooks einrichten (Einstellungen > Webhooks) |
| Audit-Log ansehen | Audit-Log |
| Seitenverläufe löschen | Alte Versionen aus Seitenverläufen löschen: einzeln, gesammelt, automatisch (Einstellungen > Seitenverlauf) |
| Mitglieder verwalten | Einladen, Beitrittslinks, Rollen zuweisen, deaktivieren, entfernen |
| Gruppen verwalten | Gruppen anlegen und Mitglieder ändern |
| Rollen verwalten | Rollen unterhalb der eigenen bearbeiten |
| Bearbeitungssperren | Personen/Gruppen unterhalb der eigenen Rolle zeitweise das Bearbeiten entziehen und Sperren aufheben, siehe [bearbeitungssperren.md](bearbeitungssperren.md) |
| Bereiche verwalten | Bereiche anlegen und alle Bereiche verwalten |
| Vorlagen erstellen | Neue Vorlagen anlegen (Arbeitsbereich oder eigene Bereiche) und eigene Vorlagen verwalten: wo nutzbar, bearbeiten, löschen |
| Vorlagen verwalten | Vorlagen anderer verwalten: wo nutzbar, bearbeiten, löschen |
| Hauptseiten erstellen | Seiten auf oberster Ebene eines Bereichs anlegen (auch Import, ganz nach oben ziehen, in anderen Bereich kopieren/verschieben). Ohne: nur Unterseiten. Standardmäßig in jeder Rolle, siehe [seitenregeln.md](seitenregeln.md) |
| Seiten löschen | Seiten direkt in den Papierkorb legen. Ohne: nur zum Löschen markieren, ein Admin bestätigt. Standardmäßig in jeder Rolle |
| Seiten in andere Bereiche kopieren | Kopie in einen Bereich mit Schreibrecht, auch aus Bereichen mit nur Leserecht |
| Hausaufgaben-Kalender verwalten | Für alle Gruppen eintragen, Einträge anderer ändern und sehen, wer abgehakt hat, siehe [hausaufgaben-kalender.md](hausaufgaben-kalender.md) |
| Alben anlegen | Unter „Musik“ Alben für alle anlegen und eigene ändern. Standardmäßig in jeder Rolle, siehe [musik.md](musik.md) |
| Alben verwalten | Alben anderer ändern und löschen |
| KI-Assistent nutzen | KI immer nutzen, auch wenn sie auf bestimmte Personen beschränkt ist |
| KI-Assistent verwalten | Anbieter, Schlüssel und Freigabe einrichten |
| Alle API-Schlüssel verwalten | API-Schlüssel aller sehen und widerrufen |

Rollen, die vor LT4 v1.2.0 gespeichert wurden und "Einstellungen" hatten, bekommen Ankündigungen, Vorlagen und beide KI-Rechte per Migration dazu.
Ab LT4 v1.36.0 bekommen gespeicherte Rollen mit "Einstellungen" auch "Seitenverläufe löschen" dazu.

Seiten lesen, auf die man Zugriff hat, und Dateien hochladen kann jede Rolle.

## Sichtbarkeit

Ab LT4 v1.38.1. Vorhandene Rollen bekommen beim Update alle Sichtbarkeitsrechte sowie „API-Schlüssel nutzen“ und „Datei-Manager nutzen“, es ändert sich also erst etwas, wenn man sie abwählt.

**Mitglieder in den Workspace-Einstellungen**: wen die Rolle in der Mitgliederliste sieht

- Alle
- Rollen, in denen man Mitglied ist, und niedrigere
- Nur Rollen, in denen man Mitglied ist
- Keine: der Punkt „Mitglieder“ wird nicht angezeigt

**Gruppen in den Workspace-Einstellungen**: alle, nur eigene Gruppen oder keine (Punkt „Gruppen“ wird nicht angezeigt).

So wird gerechnet:

- Bei der Person, die gesehen werden soll, zählt ihre **höchste** Rolle. Wer über die Gruppe „Kollegium“ Lehrkraft ist, gilt als Lehrkraft, auch wenn die eigene Rolle „Mitglied“ ist.
- Wer selbst mehrere Rollen hat (eigene Rolle und Gruppen-Rollen), bekommt die **weiteste** Stufe. Zum Einschränken muss man also auch die eigene Rolle der Person anpassen, z. B. „Mitglied“.
- „Mitglieder verwalten“ enthält „Alle“ und „Ausstehende Einladungen sehen“, „Gruppen verwalten“ enthält alle Gruppen, „Alle API-Schlüssel verwalten“ und „Dateien verwalten“ enthalten das jeweilige Nutzungsrecht. „E-Mail-Adressen sehen“ bleibt immer getrennt wählbar.
- In einer eigenen Gruppe sieht man alle ihre Mitglieder. In der Standardgruppe „Everyone“ und in fremden Gruppen gilt die Stufe für Mitglieder.

Damit Zusammenarbeit weiter klappt, bleiben Personen aus gemeinsamen Bereichen und Gruppen bei @-Erwähnungen, in Auswahlfeldern und auf Profilkarten sichtbar, ebenso die Mitgliederliste eines Bereichs, in dem man selbst ist. Die Freunde-Suche hat ein eigenes Recht („Freunde und Chat“).

Ohne „E-Mail-Adressen sehen“ fehlen E-Mail-Adressen in Mitglieder-, Gruppen- und Bereichslisten, Seitenrechten, Suche und Profilen; auch die Suche nach einer E-Mail-Adresse findet dann nichts. Einladungen werden gekürzt angezeigt (`a•••@schule.de`). Alles gilt genauso für die API.

## Technik

- Tabelle `lt4_roles` (Migration `20261126T120000-lt4-roles`). `users.role` bleibt `owner`/`admin`/`member`; eigene Rollen stehen dort mit ihrer UUID.
- Bestehende Installationen brauchen keine Datenänderung: Fehlen die eingebauten Rollen in der Tabelle, gelten die alten Standardrechte (Admin = alles, Mitglied = nichts).
- Beim Löschen einer Rolle bekommen ihre Personen, offene Einladungen und Beitrittslinks eine Ersatzrolle.
- Sichtbarkeit: `apps/server/src/lt4/roles/visibility.ts`, Migration `20261222T000000-lt4-visibility-permissions`.
- Code: `apps/server/src/lt4/roles`, `apps/client/src/lt4/roles`.

## Rollen für Gruppen

Unter **Einstellungen > Gruppen > (Gruppe)** kann man einer Gruppe eine Rolle geben. Alle Mitglieder der Gruppe bekommen die Rechte dieser Rolle zusätzlich zu ihrer eigenen Rolle. Für die Rangfolge zählt die höchste Rolle einer Person.

- Dafür braucht man „Mitglieder verwalten“, und die Rolle muss unter der eigenen stehen. Die Owner-Rolle kann keiner Gruppe gegeben werden.
- Hat eine Gruppe eine Rolle über oder gleich der eigenen, kann man ihre Mitglieder nicht ändern, die Gruppe nicht löschen und niemanden per Einladung oder Beitrittslink in sie aufnehmen. So kann sich niemand selbst hochstufen.
- Tabelle `lt4_group_roles`, Mitgliedschaften werden im Speicher gehalten und nach Änderungen sofort, sonst jede Minute neu geladen.
