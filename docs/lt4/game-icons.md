# Game-Icons im Emoji-Wähler

Der Emoji-Wähler hat zwei zusätzliche Kategorien:

- **Spiele**: 80 Symbole für bekannte Spiele, z. B. Minecraft, Terraria, Veloren, Counter-Strike oder Factorio.
  Es sind eigene Motive zum Thema des Spiels, keine Original-Logos oder Figuren. Welches Spiel gemeint ist, steht
  beim Überfahren mit der Maus unten im Wähler.
- **Gaming-Symbole**: 60 allgemeine Symbole wie Schwert, Spitzhacke, Heiltrank, Schatztruhe, Boss oder Pokal.

## Benutzen

- **Seiten-Symbol, Hinweisboxen und Chat**: Emoji-Wähler öffnen, Reiter mit Gamepad oder Schwert anklicken oder suchen.
- **Im Text und in Kommentaren**: `:` tippen und den Namen dahinter, z. B. `:minecraft` oder `:trank`.
- Die Suche kennt Namen, Kürzel (`gta`, `lol`, `ets2`) und Themen auf Deutsch und teils auf Englisch.

Die Client-App zeigt die Symbole auf Seiten an, hat aber keinen eigenen Emoji-Wähler.

## Außerhalb von LT4-Docs

Die Symbole sind Schriftzeichen aus dem privaten Unicode-Bereich und brauchen die mitgelieferte Schrift. Darum steht

- im **Browser-Tab**, in **Push-Nachrichten, E-Mails und Webhooks** stattdessen 🎮,
- im Export als **Markdown, HTML und Word** der Name, z. B. „Minecraft“.

Drucken, PDF über den Browser und `.lt4docs` behalten die Symbole. Wer den Text in ein anderes Programm kopiert,
sieht dort ein leeres Kästchen.

## Neue Symbole ergänzen

Liste in `apps/client/src/lt4/game-icons/build/icons.py` **hinten** erweitern (die Position legt das gespeicherte
Zeichen fest), dann `build.py` ausführen. Die Schritte stehen am Anfang der Datei.

## Herkunft

Die Bausteine stammen von [game-icons.net](https://game-icons.net) (Lorc, Delapouite und weitere), Lizenz
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), für LT4-Docs eingefärbt und kombiniert. Spielnamen sind
Marken der jeweiligen Inhaber; LT4-Docs steht mit ihnen in keiner Verbindung.
