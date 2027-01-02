# Sticker im Freunde-Chat

Sticker sind größere Bilder, die als eigene Nachricht im Chat erscheinen. Sie gehören dem ganzen Arbeitsbereich und
lassen sich in Gruppen ordnen.

## Verschicken

Im Chat links neben dem Textfeld auf das **Sticker-Symbol** klicken und einen Sticker auswählen. Er wird sofort
gesendet, angefangener Text bleibt stehen.

- Die Bildleiste oben springt zu den Gruppen, die Uhr zu den sechs zuletzt benutzten (pro Gerät).
- Die Suche findet Sticker nach Namen und ganze Gruppen nach Gruppennamen.

## Hochladen und ordnen

Unter **Einstellungen > Sticker**. Das dürfen Rollen mit dem Recht „Eigene Emojis und Sticker verwalten“.

- **Neue Gruppe** anlegen, dann bei der Gruppe auf **Sticker hochladen**. Mehrere Bilder auf einmal gehen
  (PNG, JPG, WebP, GIF, SVG).
- Standbilder werden auf höchstens 320 Pixel verkleinert. **Animierte** GIF-, WebP- und PNG-Dateien bewegen sich weiter,
  dürfen aber höchstens 1 MB groß und 1024 Pixel breit oder hoch sein.
- Der Dateiname wird zum Namen und lässt sich direkt ändern. Über die Auswahl darunter kommt ein Sticker in eine andere
  Gruppe.
- Gruppen lassen sich umbenennen, mit den Pfeilen sortieren und löschen. Beim Löschen bleiben die Sticker erhalten und
  stehen danach ohne Gruppe da.
- Höchstens 200 Sticker und 30 Gruppen.

## Ausblenden oder löschen

- **Ausblenden** (Auge): Der Sticker verschwindet aus der Auswahl, verschickte Nachrichten zeigen ihn weiter.
- **Löschen**: Das Bild ist endgültig weg. In alten Nachrichten steht dann ein Hinweis.

Ganz abschalten lassen sich Sticker unter **Einstellungen > Freunde und Chat**.

## Technik

Die Bilder liegen in der Tabelle `lt4_stickers` (Gruppen in `lt4_sticker_groups`) und sind damit in der
Datenbank-Sicherung enthalten. Abrufen kann sie nur, wer angemeldet ist.
