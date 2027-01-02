# Eigene Emojis

Unter **Einstellungen > Emojis** lassen sich Bilder als Emojis für den ganzen Arbeitsbereich hochladen. Das dürfen
Rollen mit dem Recht „Eigene Emojis und Sticker verwalten“. Beim Update bekommen es alle Rollen, die den Arbeitsbereich
einstellen dürfen.

## Hochladen

- Mehrere Bilder auf einmal gehen (PNG, JPG, WebP, GIF, SVG). Sie werden auf 128 × 128 Pixel verkleinert,
  Animationen stehen still.
- Der Dateiname wird zum Namen und lässt sich direkt in der Liste ändern: 2 bis 32 Zeichen, Buchstaben, Zahlen,
  `_` und `-`. Jeder Name geht nur einmal, Groß- und Kleinschreibung zählt dabei nicht.
- Höchstens 300 Emojis.

## Benutzen

- **Seiten-Symbol, Hinweisboxen und Chat**: Emoji-Wähler öffnen, Reiter mit dem Stern.
- **Im Text und in Kommentaren**: `:` tippen und den Namen dahinter, z. B. `:kaffee`.
- Gäste sehen auf geteilten Seiten die Emojis, die dort vorkommen, aber nicht die ganze Liste.

## Ausblenden oder löschen

- **Ausblenden** (Auge): Das Emoji verschwindet aus dem Wähler, bestehende Seiten zeigen es weiter.
- **Löschen**: Das Bild ist endgültig weg. Wo es benutzt wurde, steht danach ein leeres Kästchen. Ein neues Emoji mit
  demselben Namen füllt diese Stellen nicht wieder.

## Grenzen

- Im **Browser-Tab**, in **Push-Nachrichten, E-Mails und Webhooks** steht stattdessen 🙂, im Export als
  **Markdown, HTML und Word** der Name, z. B. `:kaffee:`.
- Die **Client-App** zeigt eigene Emojis noch nicht an, dort steht ein leeres Kästchen.
- `.lt4docs` enthält nur das Zeichen, nicht das Bild. Auf einem anderen Server fehlt das Emoji oder es erscheint ein
  anderes, das dort dieselbe Nummer hat.
- Die Bilder sind ohne Anmeldung abrufbar, wenn jemand die zufällige Adresse kennt. Das brauchen die geteilten Seiten.
  Für Vertrauliches sind Emojis darum nicht gedacht.

## Technik

Jedes Emoji ist ein Zeichen aus dem privaten Unicode-Bereich ab U+F8000, das der Server als kleine Schrift ausliefert.
Die Bilder liegen in der Tabelle `lt4_custom_emojis` und sind damit in der Datenbank-Sicherung enthalten.
