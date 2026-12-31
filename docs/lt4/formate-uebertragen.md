# Formate übertragen (Format-Pinsel)

Ab LT4-Docs v1.40.1 und Client-App 0.26.1. Der Pinsel überträgt das Aussehen einer Stelle auf eine andere, der Text bleibt gleich.

## So geht's

1. Cursor in den Text mit dem gewünschten Aussehen setzen oder ihn markieren.
2. Auf den **Pinsel** klicken. Er steht in der festen Symbolleiste, sonst im Menü über markiertem Text. In Tabellen gibt es ihn auch im Menü der Zelle.
3. Das Ziel anklicken oder markieren. Fertig.

**Mehrere Stellen:** Doppelklick auf den Pinsel, dann nacheinander alle Ziele anklicken oder markieren. **Esc** oder ein Klick auf den Pinsel beendet das.

**Rückgängig** geht wie immer mit Strg+Z.

## Was übertragen wird

| Ziel | Ergebnis |
| --- | --- |
| Klick auf ein Wort | Das Wort bekommt die Schrift |
| Markierter Text | Der Text bekommt die Schrift |
| Ganzer Absatz (z. B. Dreifachklick) oder mehrere Absätze | Schrift, Überschrift oder normaler Text, Ausrichtung und Einzug |
| Klick in einen Absatz, wenn von einer Überschrift kopiert wurde | Der ganze Absatz wird zur Überschrift |
| Klick in eine Tabellenzelle, wenn aus einer Tabelle kopiert wurde | Die ganze Zelle: Schrift, Absatz und Zellfarbe |
| Mehrere markierte Zellen | Alle Zellen, die Zellfarbe nur, wenn aus einer Tabelle kopiert wurde |

Zur Schrift gehören fett, kursiv, unterstrichen, durchgestrichen, Code, hoch- und tiefgestellt, Textfarbe und Hervorhebung. Was die Vorlage nicht hat, wird am Ziel entfernt.

Nicht übertragen werden Links, Kommentare, Listen und Infoboxen. Der erste Absatz eines Listenpunkts kann keine Überschrift werden.

## Tastenkürzel

- **Strg+Alt+Umschalt+C**: Format kopieren
- **Strg+Alt+Umschalt+V**: Format auf die Markierung oder das Wort am Cursor übertragen, auch auf einer anderen Seite, solange der Tab nicht neu geladen wird

Auf dem Mac jeweils Cmd statt Strg und Wahl statt Alt.
