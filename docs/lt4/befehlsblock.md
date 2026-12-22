# Befehlsblöcke (Minecraft)

Ein Block zum Schreiben, Prüfen und Weitergeben von Minecraft-Befehlen (Java Edition): mit Farben, Vorschlägen beim Tippen und Fehlerhinweisen, angeordnet wie eine Kette aus Befehlsblöcken im Spiel. Die Idee stammt von der Mod „Better Command Block UI“, der Block ist aber komplett eigenständig gebaut.

## Einfügen

Im Editor `/` tippen und **Befehlsblöcke** wählen (Suchbegriffe: befehlsblock, command, minecraft, mcfunction). Oben rechts die **Minecraft-Version** einstellen, für die die Befehle gedacht sind: 1.20.1, 1.20.4, 1.20.6, 1.21.1, 1.21.4, 1.21.8, 1.21.11, 26.1, 26.2, 26.3 oder 26.4. Liegt die eigene Version dazwischen, die nächstliegende nehmen.

## Befehle schreiben

- **Vorschläge** erscheinen beim Tippen: Befehle, Selektoren, Items, Blöcke, Blockzustände, Verzauberungen, Item-Komponenten, NBT-Schlüssel, Geräusche und mehr, immer passend zur Version. `Tab` übernimmt, `↑`/`↓` wählt aus (danach übernimmt auch `Enter`), `Esc` schließt die Liste, `Strg+Leertaste` öffnet sie wieder.
- Die **Zeile unter dem Befehl** zeigt, was als Nächstes erwartet wird, z. B. `<count> ganze Zahl ≥ 1`.
- **Fehler** sind rot unterstrichen, oft mit „Meintest du …?“. **Gelb** sind Hinweise, bei denen der Befehl trotzdem richtig sein kann, z. B. bei IDs aus Datenpaketen oder Befehlen von Plugins.
- Alte Schreibweisen werden erkannt, etwa Item-NBT in `{…}` (bis 1.20.4) statt Komponenten in `[…]` oder `clickEvent` statt `click_event` (seit 1.21.5).
- **Umbrechen** (Symbol rechts über dem Befehl) verteilt lange Befehle auf mehrere eingerückte Zeilen. Mit `Enter` lässt sich auch selbst umbrechen. Am Befehl ändert das nichts: **Kopieren** liefert immer die eine Zeile, die ins Spiel gehört.

## Die Kette

Jeder Eintrag ist ein Befehlsblock:

| Angabe | Bedeutung |
| --- | --- |
| Impuls / Kette / Wiederholen | Art des Blocks (orange, grün, lila wie im Spiel) |
| Bedingt | läuft nur, wenn der Block davor erfolgreich war (gestrichelter Rand) |
| Immer aktiv / Braucht Redstone | wie im Spiel |

Über **⋯** kann man eine Notiz ergänzen, Blöcke einfügen, duplizieren, verschieben und löschen.

## Ins Spiel übertragen

- **Befehl kopieren**: eine Zeile zum Einfügen in den Befehlsblock.
- **⋯ > /give für diesen Befehlsblock kopieren**: gibt dir den fertig ausgefüllten Befehlsblock als Item.
- **Import und Export > Kette mit /setblock setzen**: je Befehlsblock ein `/setblock`, das die ganze Kette in eine Richtung baut. Alle Zeilen vom selben Platz aus ausführen, am besten als Funktion.
- **Import und Export > Als .mcfunction herunterladen** oder **Alle Befehle kopieren**: Notizen werden zu Kommentaren (`#`). Art, Bedingung und Redstone gibt es in Funktionen nicht.
- **Import und Export > Befehle einfügen**: mehrere Zeilen oder den Inhalt einer `.mcfunction` als Kette übernehmen.

In den Chat passen nur 256 Zeichen, in einen Befehlsblock 32.500.

## Werkzeuge

Das Werkzeug-Symbol oben rechnet um und fügt das Ergebnis am Cursor ein:

- **Bereich**: zwei Ecken → `x=…,dx=…` für Selektoren oder Koordinaten für `/fill` und `/clone`
- **Farbe**: für Texte, als Zahl (Lederrüstung, Tränke) und als Liste (Partikel)
- **Drehung**: Grad → Bogenmaß und `left_rotation` für Display-Entities

## Lesende und geteilte Seiten

Wer nur lesen darf, sieht die Befehle farbig und kann sie kopieren und exportieren. Das geht auch über geteilte Links. Im Word-, Markdown- und HTML-Export stehen die Befehle als Text.

## Grenzen

- Geprüft wird der Aufbau, nicht die Wirkung. Ob ein Scoreboard-Ziel, ein Tag, ein Team oder eine Funktion auf dem Server existiert, weiß der Block nicht.
- Unbekannte NBT-Schlüssel werden nicht bemängelt, weil Minecraft sie auch annimmt.
- Befehle von Plugins und Mods werden als unbekannt gemeldet, aber nur als Hinweis.
- Nur Java Edition, keine Bedrock-Befehle. Makros in Funktionen (`$(…)`) werden nicht unterstützt.
- Prüfung und Vorschläge laufen im Browser. Es wird nichts an einen Minecraft-Server geschickt. In der Client-App (ab 0.26.0) geht alles auch offline.

## Für Entwickler

- Knoten `commandBlock` in `packages/editor-ext/src/lib/command-block`, Ansicht und Prüfung in `apps/client/src/lt4/command-block` (`mc-parser.ts`). Keine Migration, keine Server-Schnittstelle.
- Befehlsbaum und IDs in `data/` erzeugt `node scripts/lt4-minecraft-data.mjs` (in `apps/client`) aus den Berichten des Minecraft-Servers. Für eine neue Version dort `VERSIONS`, `MC_COMMAND_VERSIONS` (editor-ext) und `LOADERS` (`mc-data.ts`) ergänzen.
- Test: `vitest run src/lt4/command-block`.
