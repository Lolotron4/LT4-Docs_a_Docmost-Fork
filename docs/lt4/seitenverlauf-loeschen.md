# Alte Seitenverläufe löschen

Ab LT4-Docs v1.36.0.

Jede Seite speichert beim Bearbeiten ältere Versionen im **Seitenverlauf**. Bei viel genutzten Seiten
kommen so schnell hunderte Versionen zusammen, die Platz in der Datenbank (und in jeder Sicherung)
belegen. Personen mit dem Rollenrecht **Seitenverläufe löschen** können alte Versionen entfernen.
Der aktuelle Inhalt einer Seite wird dabei nie verändert, es verschwinden nur Einträge aus dem Verlauf.

## Wer darf das?

- Rollenrecht **Seitenverläufe löschen** (Einstellungen > Rollen). Owner und Admin haben es standardmäßig.
  Gespeicherte Rollen mit dem Recht "Arbeitsbereich-Einstellungen verwalten" bekommen es beim Update per Migration dazu.
- Beim Löschen auf einer Seite muss man die Seite außerdem öffnen dürfen.
- Jede Löschung wird im **Audit-Log** festgehalten (Kategorie "Seiten"):
  - *Seitenversionen gelöscht* – einzelne Versionen, mit Seitentitel und Zeitpunkt der Versionen
  - *Alte Seitenversionen aufgeräumt* – gesammelt oder automatisch, mit Anzahl, Seiten, Größe und Regel
  - *Automatisches Aufräumen der Seitenverläufe geändert*

## 1. Einzelne Version löschen

Seite öffnen > **⋯ > Seitenverlauf** > beim gewünschten Eintrag auf **⋯ > Version löschen**.

## 2. Alte Versionen einer Seite löschen

Im Seitenverlauf oben auf **Alte Versionen löschen**:

- **Alte Versionen löschen** – löscht alle Versionen, die älter als die angegebene Zahl von Tagen sind
  (0 = unabhängig vom Alter).
- **Ausdünnen (eine pro Tag)** – behält bei älteren Versionen nur die letzte Version jedes Tages.
  So bleibt der Verlauf grob nachvollziehbar, aber Zwischenstände desselben Tages verschwinden.
- **Neueste Versionen immer behalten** – die neuesten N Versionen jeder Seite werden nie gelöscht.

Vor dem Löschen zeigt das Fenster, wie viele Versionen (und wie viel Speicher) betroffen sind, und fragt noch einmal nach.

## 3. Gesammelt für einen Bereich oder den ganzen Workspace

**Einstellungen > Seitenverlauf** zeigt, wie viele Versionen gespeichert sind, wie viel Speicher sie belegen
und wie sich das auf die Bereiche verteilt. Unter **Alte Versionen jetzt löschen** wählt man den ganzen
Workspace oder einen Bereich und dieselben Regeln wie oben.

## 4. Automatisch aufräumen

Unter **Einstellungen > Seitenverlauf > Automatisch aufräumen** einschalten und Regel wählen
(Standard: ausdünnen, älter als 180 Tage, neueste 10 behalten). Der Server prüft alle 6 Stunden und
räumt höchstens einmal am Tag auf. Beim automatischen Aufräumen müssen Versionen mindestens 1 Tag alt sein.
Letzter Lauf und Anzahl gelöschter Versionen stehen unter dem Schalter; jeder Lauf mit Löschungen
steht im Audit-Log (Handelnder: System).

## Hinweise

- Gelöschte Versionen lassen sich nicht wiederherstellen, außer aus einer älteren [Sicherung](sicherungen.md).
- Seitenprüfungen, die auf eine gelöschte Version verweisen, verlieren nur diesen Verweis.
- "Pro Tag" beim Ausdünnen richtet sich nach der Zeitzone des Browsers (automatisch: Zeitzone beim Speichern).

## Technik

- Server: `apps/server/src/lt4/page-history/` (API `/api/lt4-page-history/overview|delete|preview|purge|auto`).
- Regel für das automatische Aufräumen: `workspaces.settings.lt4PageHistoryCleanup`.
- Migration `20261214T230000-lt4-history-delete-permission` (nur Rollenrecht, keine neue Tabelle).
- Oberfläche: `apps/client/src/lt4/page-history/`.
