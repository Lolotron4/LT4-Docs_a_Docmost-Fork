# Seitenregeln im Rollensystem

Ab LT4-Docs v1.36.0. Drei Regeln, mit denen sich einschränken lässt, was Personen mit Seiten tun dürfen –
z. B. damit Schülerinnen und Schüler in einem Klassenbereich nur unter vorgegebenen Seiten arbeiten.

**Ausgenommen sind immer:** Admins des Bereichs (Bereichsrolle „Admin“) und Personen mit dem Rollenrecht
**Bereiche verwalten** („Verwaltungs-Admins“, Owner und Admin haben es standardmäßig).

## 1. Nur Unterseiten erstellen

Rollenrecht **Hauptseiten erstellen** (`pages_root`) unter *Einstellungen › Rollen › Seiten*.

- Steht standardmäßig in **jeder** Rolle (auch „Mitglied“ und neue Rollen). Abwählen = die Rolle darf nur noch
  Unterseiten unter bestehenden Seiten anlegen.
- Ohne das Recht verschwinden „Neue Seite“, das „+“ neben „Seiten“ und „Seiten importieren“. Das „+“ an einer
  Seite im Baum (Unterseite) bleibt.
- Der Server prüft auch alle anderen Wege zu einer Hauptseite: Vorlagen, Datenbanken, Abgaben, Import,
  eine Unterseite ganz nach oben ziehen, Duplizieren einer Hauptseite, in einen anderen Bereich kopieren oder
  verschieben (die Seite landet dort oben), MCP/API.
- Rechte aus Gruppen-Rollen zählen zusammen: Hat eine der Rollen der Person das Recht, darf sie es.

## 2. Zum Löschen markieren statt löschen

Rollenrecht **Seiten löschen** (`pages_delete`), ebenfalls standardmäßig in jeder Rolle.

- Ohne das Recht heißt der Menüpunkt **„Zum Löschen markieren“** (Seitenmenü und Seitenbaum). Optional mit Grund.
- Die Seite bleibt unverändert. Oben auf der Seite steht ein roter Hinweis „Zum Löschen markiert“.
- Die Admins des Bereichs bekommen eine Benachrichtigung. Bestätigen oder ablehnen geht
  - direkt im Hinweis auf der Seite oder
  - in der Seitenleiste unter **Löschanfragen** (erscheint mit Zähler, sobald es offene Anfragen gibt).
    Bereichs-Admins sehen ihre Bereiche, Personen mit „Bereiche verwalten“ alle.
- Bestätigen legt die Seite samt Unterseiten in den Papierkorb (wie normales Löschen, wiederherstellbar).
  Die markierende Person wird benachrichtigt, auch bei Ablehnung.
- Die markierende Person kann die Anfrage zurücknehmen.

## 3. Seitenschutz pro Seite

Seitenmenü (⋯) › **Seitenschutz** – nur für Bereichs-Admins und Verwaltungs-Admins sichtbar.

| Schalter | Sperrt |
| --- | --- |
| Nicht kopieren | Duplizieren, „In Bereich kopieren“, „Als Markdown kopieren“, „Seite kopieren“ auf geteilten Seiten. Wer nur lesen darf, kann keinen Text kopieren (Strg+C, Ausschneiden, Ziehen). |
| Nicht offline speichern | Offline-Seiten der Web-App und im Server-Fenster der LT4-Docs-App; vorhandene Kopien werden beim nächsten Öffnen bzw. Abgleich entfernt. |
| Nicht in anderen Bereich | Verschieben und Kopieren in einen anderen Bereich. |
| Nicht exportieren | Export (Markdown, HTML, Word, .lt4docs), Drucken/PDF (auch Strg+P druckt eine leere Seite). Beim Export mit Unterseiten fallen geschützte Unterseiten weg. |
| Nur Admins dürfen löschen | Direktes Löschen für alle außer Bereichs-Admins und Verwaltungs-Admins, **egal was die Rolle erlaubt**. Alle anderen können die Seite nur zum Löschen markieren (Löschanfrage). Gilt auch für übergeordnete Seiten, weil Löschen die Unterseiten mitnimmt. |

- **Gilt auch für alle Unterseiten** (Standard an): Unterseiten erben den Schutz. Hat eine Unterseite selbst
  Schutz, wird eine übergeordnete Seite beim Kopieren/Verschieben in einen anderen Bereich ebenfalls gesperrt,
  weil die Unterseite sonst mitwandern würde.
- Auf der Seite steht klein „Geschützte Seite: …“ mit den aktiven Regeln.
- Gäste auf geteilten Seiten und in veröffentlichten Bereichen: „Seite kopieren“ ausgeblendet, Kopieren und
  Drucken gesperrt (je nach Schalter).
- Ehrliche Grenze: Was sich lesen lässt, lässt sich abfotografieren oder abtippen. Der Schutz sperrt die
  üblichen Wege in der Oberfläche und auf dem Server (API, MCP).

## 4. Seitenschutz und Löschregel für den ganzen Bereich

Bereichseinstellungen › Reiter **Seitenschutz** (nur Bereichs-Admins und Verwaltungs-Admins).

- Die fünf Schalter von oben gelten dort für **alle Seiten des Bereichs**, zusätzlich zum Schutz einzelner Seiten
  (was irgendwo an ist, gilt).
- **Alle mit Schreibrecht dürfen Seiten direkt löschen**: hebt im Bereich das fehlende Rollenrecht
  „Seiten löschen“ auf.

Wer darf direkt löschen? Geprüft wird in dieser Reihenfolge:

1. Bereichs-Admin oder Verwaltungs-Admin → ja.
2. „Nur Admins dürfen löschen“ an der Seite, an einer weitergebenden Elternseite, an einer Unterseite oder im
   Bereich → nein, nur Löschanfrage. **Der Seitenschutz zählt mehr als „Direkt löschen“.**
3. Bereich „Alle mit Schreibrecht dürfen direkt löschen“ → ja.
4. Sonst entscheidet das Rollenrecht „Seiten löschen“.

## Technik

- Rechte: `apps/server/src/lt4/roles/role-store.ts` (`pages_root`, `pages_delete`, `BASIC_PERMISSIONS`).
- Prüfungen für den Kern: `apps/server/src/lt4/page-policy/page-policy-gate.ts` (Seiten anlegen/verschieben/
  duplizieren/löschen in `core/page/page.controller.ts`, Export, Word-Export, Import, Vorlagen, Datenbanken, Abgaben).
- Dienst und API: `apps/server/src/lt4/page-policy/` (`/api/lt4-page-policy/*`).
- Tabellen `lt4_page_protection` (pro Seite) und `lt4_page_delete_requests`,
  Migration `20261215T090000-lt4-page-policy` (gibt allen vorhandenen Rollen die beiden neuen Rechte).
- Oberfläche: `apps/client/src/lt4/page-policy/`; `/pages/info` liefert `lt4Protection` (für die Person wirksam).
- Bereichsregeln: Tabelle `lt4_space_page_policy`, Spalte `lt4_page_protection.no_delete`,
  Migration `20261215T100000-lt4-page-policy-space`, API `/api/lt4-page-policy/space/get|set`.
- Audit-Ereignisse: `lt4.space_page_policy_updated`, `lt4.page_protection_updated`, `lt4.page_delete_requested`, Bestätigen = `page.trashed`.
