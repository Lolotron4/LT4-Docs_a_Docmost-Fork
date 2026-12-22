# Notizen auf Seiten (LT4 v1.39.0)

Klebezettel für jede Seite. Der Seiteninhalt selbst wird dabei nicht verändert, darum
dürfen auch Personen mit reinem Leserecht eigene Notizen machen.

## Notiz schreiben

1. Auf der Seite oben rechts das Notiz-Symbol anklicken (auf dem Handy: **⋯ > Notizen**).
2. Text schreiben, Farbe wählen und festlegen, wer die Notiz sieht.
3. **Auf der Seite anheften** eingeschaltet lassen, wenn der Zettel direkt neben dem Text
   liegen soll. Sonst steht die Notiz nur in der Leiste.
4. **Notiz hinzufügen** (oder Strg + Enter).

## Wer sieht was?

| Sichtbarkeit | Wer sieht die Notiz | Wer darf sie schreiben |
| --- | --- | --- |
| **Privat** | nur du, auch Owner und Admins sehen sie in LT4-Docs nicht | alle, die die Seite lesen dürfen |
| **Bereich** | alle im Bereich, die die Seite öffnen dürfen, mit deinem Namen | alle, die dort kommentieren dürfen |
| **Öffentlich** | zusätzlich Gäste über geteilte Links und veröffentlichte Bereiche, ohne Namen | alle, die die Seite bearbeiten dürfen |

- Die Sichtbarkeit lässt sich über **⋮** am Zettel ändern. Beim Umstellen auf „Öffentlich“ fragt LT4-Docs nach.
- Ändern und verschieben kann eine Notiz nur, wer sie geschrieben hat. Bereichs-Admins können
  Notizen anderer löschen (nicht die privaten).
- [Bearbeitungssperren](bearbeitungssperren.md) gelten auch hier: Gesperrte können keine öffentlichen Notizen
  schreiben und mit „Kommentare auch sperren“ auch keine Bereichs-Notizen.
- Im [Prüfungsmodus](pruefungsmodus.md) sind Notizen für Teilnehmende während der Prüfung nicht erreichbar.
- Passwort und Ablauf von [Gastlinks](gastlinks.md) gelten auch für öffentliche Notizen.
- Ab v1.39.1 können auch Gäste öffentliche Notizen schreiben, wenn beim Teilen der
  [erweiterte Zugriff](gastlinks.md#erweiterter-zugriff) eingeschaltet ist. Löschen darf sie, wer die Seite bearbeiten darf.

## Zettel auf der Seite

- Am Griff links oben ziehen, oder den Griff auswählen und die Pfeiltasten benutzen.
- Ein Zettel hängt am nächsten Absatz und wandert mit, wenn darüber Text dazukommt.
- **–** klappt den Zettel zu einem Symbol ein (gilt nur für dich in diesem Browser).
- Ist neben dem Text kein Platz (Handy, schmales Fenster, volle Breite), erscheint automatisch nur das Symbol.
- In der Leiste: alle Zettel ausblenden, nach Sichtbarkeit filtern, mit dem Standort-Symbol zum Zettel springen.
- Neue und geänderte Notizen erscheinen bei anderen sofort, bei Gästen nach spätestens 10 Sekunden.
- Gäste sehen nicht angeheftete öffentliche Notizen unter dem Seiteninhalt.

## Grenzen

- Höchstens 100 Notizen pro Person und Seite, 4000 Zeichen pro Notiz.
- Notizen werden nicht gedruckt, nicht exportiert und beim Kopieren einer Seite nicht mitkopiert.
- Datenbank-Seiten haben Notizen nur in der Leiste. Die Client-App (lokales Notizbuch) hat sie noch nicht.

## Technik

- Tabelle `lt4_page_notes`, Migration `20261222T020000-lt4-page-notes`.
- Server `apps/server/src/lt4/page-notes`, Client `apps/client/src/lt4/page-notes`.
- API: `POST /api/page-notes`, `/create`, `/update`, `/delete` und für Gäste `/guest`.
