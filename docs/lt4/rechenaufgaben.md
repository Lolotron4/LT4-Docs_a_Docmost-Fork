# Rechenaufgaben (fest oder mit Zufallszahlen)

Auch für **Zahlensysteme** (Dezimal, Binär, Oktal, Hex) und mit
**Rechenweg** zu jeder Lösung (ab LT4-Docs v1.36.0).

Der Block **Rechenaufgaben** enthält feste Aufgaben (für alle gleich) und/oder
Aufgaben mit Zufallszahlen. Jede Person
bekommt **eigene Zahlen**, die aber dauerhaft gleich bleiben (auch nach dem
Neuladen und auf einem anderen Gerät). Abschreiben beim Nachbarn hilft also
nicht. Die Ergebnisse werden automatisch geprüft und zählen in der
[Notenübersicht](notenuebersicht.md).

## Einfügen

Im Editor `/rechen` tippen (auch über *Einfügen > Rechenaufgaben*):

- **Rechenaufgaben** – Startblock mit einer Plus-Aufgabe, die Einstellungen öffnen sich sofort.
- **Feste Rechenaufgaben** – vier vorgegebene Aufgaben ohne Zufall, für alle gleich.
- **Kopfrechnen: Plus und Minus** – zweistellige Aufgaben, keine negativen Ergebnisse.
- **Einmaleins** – zehn Malaufgaben, Lesende dürfen sich neue Zahlen holen.
- **Teilen ohne Rest** – Divisionsaufgaben, die immer aufgehen.
- **Prozentrechnung** – Prozentwerte, gerundet auf Cent.
- **Satz des Pythagoras** – Hypotenuse aus zufälligen Seitenlängen.
- **Zahlensysteme umrechnen** (`/zahlen`, `/binär`, `/hex`) – Zufallszahl 16–255
  dezimal → binär, dezimal → hex, binär → dezimal, hex → dezimal, zwei Durchgänge.
- **Zahlensysteme: feste Aufgaben** – fünf vorgegebene Umrechnungen für alle.

## Aufgaben anlegen

Über den **Stift** (im Bearbeitungsmodus) öffnen sich drei Reiter:

### Aufgaben

- **Feste Aufgabe**: einfach eintippen, z. B. Aufgabentext `24 · 15 =` und
  Lösung `360` (oder `24 · 15`, dann rechnet der Block selbst).
- **Mehrere feste Aufgaben einfügen**: eine Aufgabe pro Zeile:
  - `24 · 15` – Lösung wird ausgerechnet,
  - `12 · 7 = 84` – Lösung steht hinter dem Gleichheitszeichen,
  - `Wie viele Beine haben 3 Hunde? | 12` – Textaufgabe, Lösung nach dem Strich
    (Einheit dahinter erlaubt: `… | 3,25 kg`).
- Feste und zufällige Aufgaben lassen sich in einem Block mischen.
- **Aufgabentext** mit Platzhaltern in geschweiften Klammern: `{a} · {b} =`.
  Auch Rechnungen gehen: `Ein Rechteck ist {a} cm lang und {b} cm breit.`
  oder `{a · b}`.
- **Lösung (Formel)** mit denselben Buchstaben: `a · b`, `a / b`,
  `sqrt(a^2 + b^2)`, `p / 100 · G`. Erlaubt ist alles, was auch der
  [Funktionen-Block](funktionen.md) versteht (`²`, `√`, `sin`, `round`, `floor`,
  Komma als Dezimalzeichen …).
- **Einheit** (cm, €, %) steht hinter dem Eingabefeld; Lernende dürfen sie
  mittippen.
- **Runden auf** ganze Zahlen oder 1–3 Nachkommastellen. Genauere Eingaben
  zählen auch (5,83 statt 5,8).
- **Erlaubte Abweichung**, z. B. 0,1 für Schätzaufgaben.

### Zahlensysteme umrechnen

Oben in jeder Aufgabe zwischen **Rechnen** und **Zahlensystem umrechnen**
wählen (oder *Umrechnung hinzufügen*):

- **Zahl**: im Ausgangssystem geschrieben, z. B. `CA` (hex), `1100 1010`
  (binär), `312` (oktal), `202` (dezimal). Für Zufallszahlen einen Buchstaben
  aus dem Reiter *Zufallszahlen* eintragen (`a`) oder eine Formel (`a + 16`);
  Buchstaben und Formeln sind immer dezimal gemeint. Gibt es einen Buchstaben
  `a`, gilt `a` als Buchstabe, nicht als Hex-Ziffer.
- **Von** / **Nach**: Binär (2), Oktal (8), Dezimal (10), Hexadezimal (16),
  dazu weitere Basen (3–7, 9, 12, 20, 36). Nur ganze Zahlen ab 0.
- **Text vor der Zahl** (optional), z. B. „Teil einer IP-Adresse:“.
- Angezeigt wird die Aufgabe als `(CA)₁₆ = ____ ₂`. Lernende dürfen
  Leerzeichen, Kleinbuchstaben, `0b`/`0o`/`0x` davor, `h` hinter Hexzahlen
  und die tiefgestellte Basis mittippen. Falsche Ziffern (z. B. eine 2 im
  Binärsystem) werden gleich gemeldet.
- **Mehrere feste Aufgaben einfügen** versteht Umrechnungen mit Pfeil:
  `202 -> 2`, `202 -> hex`, `CA_16 -> 10`, `1011 0110_2 -> 16`,
  `0b1011 -> 8`, `(777)₈ -> 2`. Ohne Angabe ist die Zahl dezimal.

### Rechenweg

Zu jeder Lösung gibt es einen **Rechenweg** (Treppen-Symbol neben der Lösung,
oder unten *Alle Rechenwege zeigen*). Er erscheint nur zusammen mit der
Lösung, also für Lesende nur, wenn *Lösung zeigen* erlaubt ist, bei
*Nicht speichern – nur Lösungen* sofort (dort sind die Rechenwege auch gleich
aufgeklappt) und für die Lehrkraft über das Auge.

- **Automatisch beim Rechnen**: die Lösungsformel mit eingesetzten Zahlen
  Schritt für Schritt (Klammern zuerst, dann Hoch, dann Punkt vor Strich,
  gleiche Stufe von links nach rechts), z. B.
  `(3 + 4) · 2 − 6 : 3 = 7 · 2 − 6 : 3 = 14 − 2 = 12`. Bei einer einzelnen
  Rechnung mit ganzen Zahlen zusätzlich die **schriftliche Rechnung** im
  Karogitter: Addition und Subtraktion (Ergänzungsverfahren) mit Überträgen,
  Multiplikation mit Teilprodukten, Division mit Rest. Gerundete Lösungen
  zeigen den Rundungsschritt.
- **Automatisch bei Zahlensystemen**:
  - Dezimal → andere Basis: **Divisionsrestverfahren** als Tabelle, Reste von
    unten nach oben lesen.
  - Andere Basis → Dezimal: **Stellenwerttabelle** (2⁷ … 2⁰ bzw. 16¹, 16⁰)
    und die Summe.
  - Binär → Oktal/Hex: in **Dreier-/Vierergruppen** bündeln.
  - Oktal/Hex → Binär: jede Ziffer in 3 bzw. 4 Binärstellen.
  - Oktal ↔ Hex: über das Binärsystem; alle anderen über das Dezimalsystem.
- **Eigener Rechenweg**: in der Aufgabe auf *Eigenen Rechenweg schreiben*
  klicken. Ein Schritt pro Zeile, Platzhalter wie `{a}` werden ersetzt. Ist
  das Feld ausgefüllt, ersetzt es den automatischen Rechenweg.
- Ausschalten für den ganzen Block: *Einstellungen > Hilfen für Lesende >
  Rechenweg mit der Lösung zeigen*.

### Zufallszahlen

Jeder Buchstabe (`a`, `b`, `n`, `a_1` …) bekommt pro Person eine Zahl:

| Art | Beispiel |
| --- | --- |
| Zahlenbereich | von 10 bis 99, Schrittweite 1 (oder 0,5 / 10 …), außer `0` |
| Liste von Werten | `5; 10; 15; 20; 25` |
| Fester Wert | `12` – für alle gleich |
| Formel | `b · c` aus weiter oben stehenden Buchstaben |

**Bedingungen** stehen eine pro Zeile, z. B. `a > b` (keine negativen
Ergebnisse), `a ≠ b` oder `a + b <= 100`. Es wird so lange neu gezogen, bis
alle Bedingungen stimmen. Lassen sie sich nicht erfüllen, warnt der Dialog.

Tipp für Aufgaben, die aufgehen: erst die Lösung ziehen, dann rückwärts
rechnen (`b` und `c` zufällig, `a = b · c`, Aufgabe `{a} : {b}`).

### Einstellungen

- **Titel**, **Arbeitsauftrag** und **Durchgänge**: Bei 10 Durchgängen
  erscheinen alle Aufgaben zehnmal mit jeweils neuen Zahlen.
- **Speicherart** wie bei den anderen Lernblöcken:
  - *Pro Person*: eigene Zahlen und Antworten (Standard).
  - *Pro Gruppe*: jede Gruppe hat eigene Zahlen und eine gemeinsame Antwort.
  - *Für alle: Bearbeitung*: alle haben dieselben Zahlen und füllen gemeinsam aus.
  - *Nicht speichern*: eigene Zahlen, nach dem Neuladen leer.
  - *Nicht speichern – nur Lösungen*: alle sehen dieselben Aufgaben mit Lösung.
- **Hilfen für Lesende**: *Prüfen*, *Lösung zeigen* und *Neue Zahlen holen*.
  „Neue Zahlen“ löscht die Antworten und ist zum Üben gedacht, nicht für Tests.

Unten im Dialog zeigt eine **Vorschau** die Aufgaben mit Lösung; der Würfel
zieht andere Beispielzahlen.

## Im Unterricht

- Lernende tippen ihre Ergebnisse ein (Enter = prüfen). Nach *Prüfen* werden
  richtige Zeilen grün, falsche rot markiert, dazu „x von y richtig“.
- Lesende sehen die Lösungen nie von selbst, nur über *Lösung zeigen*, wenn
  das erlaubt ist.
- Im Bearbeitungsmodus sieht die Lehrkraft ihre eigenen Zahlen. Die Lösungen
  sind ausgeblendet (z. B. zum Zeigen am Beamer) und lassen sich über das
  **Auge** in der Kopfzeile einblenden. Der Würfel zeigt andere Beispielzahlen.
- Über das **Diagramm-Symbol** sehen Schreibberechtigte alle Ergebnisse: pro
  Person (bzw. Gruppe) die Eingaben mit richtig/falsch. Beim Überfahren
  erscheinen die Aufgabe mit den Zahlen dieser Person und die Lösung.
  Antworten lassen sich dort zurücksetzen.
- In der **Notenübersicht** zählt jede Aufgabe (je Durchgang) einen Punkt.

Im [Prüfungsmodus](pruefungsmodus.md) sind Lösung und Rechenweg aus, eigene
Rechenwege werden gar nicht erst ausgeliefert.

Hinweis: Die Formeln stecken wie bei Lückentext und Auswahlfragen im
Seiteninhalt. Für echte Prüfungen deshalb nicht auf Geheimhaltung verlassen.

## Technik

- Knoten `mathtask` in `packages/editor-ext/src/lib/mathtask`. Die
  Zufallszahlen entstehen aus einem Startwert aus Block-ID, Speicherschlüssel
  (`u:<Person>`, `g:<Gruppe>`, `all`), Variante und Durchgang (FNV-1a +
  mulberry32). Darum kann der Server sie zum Bewerten nachrechnen, ohne sie zu
  speichern. Formeln laufen über den Parser des Funktionen-Blocks (kein `eval`).
- Antworten über `/api/cloze/*` (Tabelle `lt4_cloze_answers`) als
  `FrageId#Durchgang=Wert`, neue Zahlen als `_v=<Variante>`. Keine Migration.
- Bewertung `scoreMathTask(attrs, antworten, scopeKey)`, Notenquelle in
  `apps/server/src/lt4/grades/cloze-grade-source.ts`.
- Darstellung in `apps/client/src/lt4/mathtask` (Block und Dialog auch von der
  LT4-Docs-App genutzt). In der App (ab 0.13.0) hängen die Zahlen an einer
  Gerätekennung, die Antworten bleiben auf dem Gerät.
- Word-/HTML-Export und Suche: Zeile mit Beispielzahlen, z. B.
  „🧮 Einmaleins: 7 · 4 = ____ (10 Durchgänge)“.
- Zahlensysteme (ab v1.36.0): Frage-Art `kind: 'convert'` mit `fromBase`,
  `toBase`; die Zahl steht in `answer`. Lesen/Schreiben in
  `mathtask-bases.ts`, Bewertung exakt über `checkMathAnswer`. Alte Blöcke
  gelten als `kind: 'calc'`.
- Rechenwege: `mathtask-steps.ts` (`mathSteps(item)`, `calcChain`,
  `writtenAddition` …, `convertSteps`), Anzeige in
  `apps/client/src/lt4/mathtask/mathtask-steps-view.tsx`. Eigener Text in
  `question.steps`, Schalter `showSteps` am Block (Standard an).
- Tests: `apps/server/src/lt4/mathtask/mathtask.spec.ts`.
