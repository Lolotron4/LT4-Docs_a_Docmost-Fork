# Notenblock-Musik

Ab v1.40.0 (Client-App 0.26.0). Musik mit den Instrumenten der Minecraft-Notenblöcke komponieren,
anhören und im Spiel nachbauen. Alle Klänge und Grafiken erzeugt LT4-Docs selbst; es sind keine
Dateien aus dem Spiel enthalten, darum klingt es ähnlich, aber nicht identisch.

## Einfügen

`/Notenblock` eintippen oder in der Symbolleiste **Weiteren Inhalt einfügen › Notenblock-Musik**. Über **⋮ › Beispiel laden**
gibt es „Ode an die Freude“, „Alle meine Entchen“ und einen Beat zum Ausprobieren.

## Notenraster

Waagerecht laufen die Schritte, senkrecht die 25 Tonhöhen eines Notenblocks. Links stehen Tonname und
**Klickzahl** (so oft muss man den Block im Spiel mit Rechtsklick stimmen).

1. Oben ein Instrument wählen. Der Tooltip zeigt, welcher Block unter den Notenblock gehört.
2. In das Raster klicken oder ziehen. Ein Klick auf eine Note entfernt sie wieder.
3. **Abspielen**. Änderungen während der Wiedergabe sind sofort zu hören.

| Aktion | Bedienung |
| --- | --- |
| Abspielen / Pause | Leertaste oder Knopf |
| Stelle wählen | Klick auf das Lineal oben |
| Noten aller Instrumente an einer Stelle entfernen | Rechtsklick |
| Mehrere Noten auswählen | **Auswählen**, dann Rahmen ziehen (Umschalt = zur Auswahl dazu), Strg+A = alles |
| Verschieben | Auswahl ziehen oder Pfeiltasten (Umschalt+↑/↓ = eine Oktave) |
| Kopieren, Ausschneiden, Einfügen | Strg+C, Strg+X, Strg+V (eingefügt wird an der Marke) |
| Rückgängig, Wiederholen | Strg+Z, Strg+Y |

Am Handy setzt Antippen eine Note, Wischen verschiebt den Ausschnitt.

Unter **Stück einstellen** stehen Titel, Komponist/in und Schritte pro Takt (12 oder 24 für Dreiviertel- und
Sechsachteltakt). Die **Lautstärke pro Instrument** gilt für alle; **Stummschalten** und die Gesamtlautstärke nur für dich.

## Ansicht „Notenblöcke“ (Bauplan)

Zeigt das Stück als Reihe von Notenblöcken mit dem richtigen Block darunter und den **Verstärkern** mit
Stufe 1–4 dazwischen, dazu eine **Materialliste**. Linksklick spielt einen Block an, Rechtsklick stimmt ihn
einen Halbton höher (nach 24 geht es bei 0 weiter).

- Übereinander gezeichnete Noten klingen gleichzeitig. Im Spiel muss über jedem Notenblock **Luft** sein,
  gleichzeitige Blöcke also nebeneinander bauen.
- Genau nachbauen lassen sich 10, 5, 3,33 und 2,5 Schritte pro Sekunde (Verstärker-Stufe 1–4). Bei anderen
  Tempos werden die Verzögerungen gerundet, dann erscheint ein Hinweis.
- Redstone-Staub ist nicht mitgezählt, er hängt von der Bauweise ab.

## Instrumente

| Instrument | Block darunter | Umfang |
| --- | --- | --- |
| Harfe | Erde oder anderer Block | F♯3–F♯5 |
| Bass | Holz | F♯1–F♯3 |
| Große Trommel / Kleine Trommel / Hi-Hat | Stein / Sand / Glas | Schlagzeug |
| Gitarre | Wolle | F♯2–F♯4 |
| Flöte | Ton | F♯4–F♯6 |
| Glocke / Glockenspiel / Xylofon | Goldblock / Packeis / Knochenblock | F♯5–F♯7 |
| Eisen-Xylofon | Eisenblock | F♯3–F♯5 |
| Kuhglocke | Seelensand | F♯4–F♯6 |
| Didgeridoo | Kürbis | F♯1–F♯3 |
| 8-Bit / Banjo / Pling | Smaragdblock / Strohballen / Leuchtstein | F♯3–F♯5 |
| Trompete, angelaufen | Kupferblock, angelaufen | F♯3–F♯5 |
| Trompete, verwittert und oxidiert | Kupferblock, verwittert und oxidiert | F♯2–F♯4 |

Die Trompeten gibt es im Spiel ab Minecraft 26.1.

## Dateien

- **.nbs importieren**: Dateien aus Note Block Studio (klassisch und Version 1–6). Töne außerhalb der zwei Oktaven
  werden um ganze Oktaven verschoben, eigene Klänge spielt die Harfe. Die Lautstärke einzelner Noten wird zu einer
  Lautstärke pro Instrument gemittelt; Panorama und Feinstimmung entfallen.
- **.nbs exportieren**: zum Weiterbearbeiten in Note Block Studio. Mit Trompeten entsteht Version 6, sonst Version 5.
- **Als Audio exportieren**: WAV-Datei, bis 10 Minuten. Zum Einbinden im Musik-Player oder Umwandeln in MP3.

## Lesende und Gäste

Wer nur lesen darf, kann abspielen, beide Ansichten nutzen und exportieren. Mit **Selbst ausprobieren** gibt es eine
eigene Kopie zum Verändern. Sie wird nicht gespeichert und ist nach dem Neuladen weg.

## Grenzen

- Höchstens 10.000 Noten und 12.000 Schritte pro Stück.
- Bearbeiten zwei Personen dasselbe Stück im selben Augenblick, gilt die letzte Änderung.
- Word- und Markdown-Export enthalten Titel, Tempo und Instrumente als Text, nicht die Noten.
