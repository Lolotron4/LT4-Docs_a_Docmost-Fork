# Redstone-Simulator

Block im Seiten-Editor, mit dem du Redstone-Schaltungen in **2D** und **3D** baust und direkt
ausprobierst. Einfügen über `/redstone` oder die Symbolleiste („Weitere“). In der Web-App ab LT4 v1.40.0,
in der Client-App ab 0.26.0 (auch offline).

Alle Grafiken und Töne sind selbst erstellt, es sind keine Dateien von Mojang enthalten.
LT4-Docs ist kein offizielles Minecraft-Produkt und steht nicht mit Mojang oder Microsoft in Verbindung.

## Ansichten

- **2D**: eine Ebene von oben (Norden ist oben), die Ebene darunter blass. Ebene wechseln mit den
  Pfeilen oben rechts oder Bild auf/ab. Zahlen zeigen die Signalstärke.
- **3D**: Ziehen dreht, rechte Maustaste verschiebt. „Ebenen ausblenden“ zeigt nur bis zur gewählten Ebene.
- **2D + 3D** nebeneinander; beide zeigen dieselbe Schaltung.
- Mausrad zoomt mit Strg oder nach einem Klick in die Ansicht. In 2D passt ein Doppelklick mit der Hand
  die Ansicht wieder ein, in 3D das Symbol oben rechts.

## Bedienen

Mit der **Hand** klicken:

| Baustein | Wirkung |
| --- | --- |
| Hebel, Knopf, Druckplatte | schalten (nur in der laufenden Simulation, der Plan bleibt gleich) |
| Verstärker | Verzögerung 1–4 |
| Komparator | vergleichen / subtrahieren |
| Notenblock | einen Ton höher und abspielen |
| Fass | Füllstand 0–15 |

Unter der Ansicht erscheinen Zustand, Signalstärke und Einstellungen des angeklickten Blocks.
Beim Hebel legt „Zu Beginn an“ fest, wie die Simulation startet.

Simulation: Pause/Start (Leertaste), ein Spieltick (`.`), ein Redstone-Tick, Geschwindigkeit 10–500 %,
neu starten. 20 Spielticks sind eine Sekunde.

## Bauen

- **Bauen**: Baustein wählen und klicken; in 2D mit gedrückter Maustaste Linien ziehen. `R` dreht.
  Staub, Verstärker usw. bekommen automatisch einen Block darunter, wenn sie in der Luft hängen.
- Fackel, Hebel und Knopf: „Befestigen: automatisch“ nimmt den Boden, in 3D die angeklickte Fläche.
  `R` legt eine feste Seite fest.
- **Entfernen**: Blöcke ohne Halt fallen mit ab.
- **Bereich auswählen**: 2D Rechteck ziehen (alle Ebenen oder nur die aktuelle), 3D zwei Ecken anklicken.
  Strg+C/X/V, `Entf`, beim Einfügen dreht `R`. Kopieren geht auch zwischen zwei Redstone-Blöcken.
- Strg+Z / Strg+Y, Vollbild, Materialliste und 14 fertige Beispiele (Gatter, Speicher, Taktgeber,
  Kolbentür, Flugmaschine …).

Größe des Bauplatzes (bis 64 × 64, 32 Ebenen, höchstens 6000 Blöcke), Titel, Aufgabenstellung,
Ansicht und Höhe stehen in den Einstellungen (Stift).

## Lesende

Lesende können Hebel, Knöpfe und Druckplatten immer bedienen. Ist „Dürfen Änderungen ausprobieren“ an,
gibt es zusätzlich „Selbst bauen“: eine eigene Kopie, die nicht gespeichert wird. Das gilt auch für geteilte Seiten.

## Was simuliert wird

Verhalten nach der Java-Edition:

- Staub (15 Stufen, Stufen hoch und runter, Glas, Punkt/Kreuz), starke und schwache Versorgung von Blöcken
- Fackeln samt Durchbrennen, Verstärker mit Sperren, Komparator (auch Füllstand durch einen Block hindurch)
- Kolben und klebrige Kolben: bis 12 Blöcke, Quasi-Konnektivität, kurze Impulse lassen den Block liegen,
  Schleim- und Honigblöcke, Flugmaschinen
- Beobachter, Lampe, Kupferbirne, Eisentür, Eisenfalltür, Notenblock

## Grenzen

- Nicht enthalten: Trichter, Werfer/Spender, Schienen, Stolperdraht, Tageslichtsensor, Sculk-Sensoren, TNT, Wasser.
- Der Boden unter Ebene 1 hält Bausteine, leitet aber keinen Strom.
- Druckplatten lösen beim Anklicken für eine Sekunde aus.
- Sehr ungewöhnliche Schaltungen, die von der genauen Reihenfolge der Block-Updates abhängen
  (z. B. ortsabhängige Schaltungen, Null-Tick-Impulse), können sich anders verhalten als im Spiel.
- Bauen zwei Personen im selben Moment am selben Block, gilt die letzte Änderung.
- 3D braucht WebGL. Fehlt es, bleibt die 2D-Ansicht nutzbar.
- Export nach Word/Markdown: Titel, Aufgabenstellung und Materialliste als Text.

## Technik

- Knoten `redstone` in `packages/editor-ext/src/lib/redstone`: `redstone-model.ts` (Bausteine, Kurzformat,
  Bauregeln), `redstone-sim.ts` (Simulation), `redstone-examples.ts`. Gespeichert wird nur der Bauplan, keine Migration.
- Ansicht in `apps/client/src/lt4/redstone`, von der Client-App mitbenutzt. 3D mit three.js (MIT), wird erst
  geladen, wenn eine 3D-Ansicht gebraucht wird.
- Tests: `apps/server/src/lt4/redstone/redstone.spec.ts`
