# Rechenaufgaben (fest oder mit Zufallszahlen)

Auch für **Zahlensysteme** (Dezimal, Binär, Oktal, Hex) und mit
**Rechenweg** zu jeder Lösung (ab LT4-Docs v1.36.0), dazu **Textaufgaben**
mit Einheiten und Gegeben/Gesucht/Formel/Rechnung (ab LT4-Docs v1.36.1) und
**IPv4-Rechnen** mit Netzdokumentation, Subnetting und VLSM (ab LT4-Docs v1.37.1).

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
- **Textaufgaben** (`/textaufgabe`, `/sachaufgabe`) – zwei Beispiele: Ladungsmenge
  aus Elementarladungen und Strecke aus Geschwindigkeit und Zeit.
- **IPv4: Netz berechnen** (`/ipv4`, `/subnetz`) – zufällige Adresse
  `192.168.x.y/22…30`, gesucht sind Netzadresse, Subnetzmaske, erster und
  letzter Host, Broadcast und nutzbare Hosts, drei Durchgänge.
- **IPv4: Subnetze bilden** (`/subnetting`) – `10.x.0.0/16` in 4, 8 oder 16
  gleich große Subnetze teilen, Subnetz 1–3 und das letzte ausfüllen.
- **Netzdokumentation (VLSM)** (`/vlsm`, `/netzdokumentation`) – IP-Adressplan
  für Verwaltung (50 Hosts), Vertrieb (25), Technik (12), Server (5) in
  `192.168.x.0/24`.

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

### Textaufgaben

Oben in der Aufgabe **Textaufgabe** wählen (oder *Textaufgabe hinzufügen*).
Beispiel aus der Physik:

> Eine Ladung besteht aus **1000 Elementarladungen**.
>
> Wie groß ist die Ladungsmenge?  `Q = [______] C`

- **Aufgabentext**: Sachverhalt und Frage, gern über mehrere Absätze
  (Leerzeile). Zahlen als Platzhalter (`{n}`), `**…**` macht Text fett:
  `Eine Ladung besteht aus **{n} Elementarladungen**.`
- **Gesuchte Größe** (Ladungsmenge) und **Formelzeichen** (`Q`, `F_G`, `s`):
  Das Formelzeichen steht vor dem Eingabefeld (`Q =`).
- **Lösung (Formel)**: z. B. `n · e`, **Einheit**: `C`.
- **Erlaubte Abweichung in %**: z. B. 1 %, damit `1,6 · 10⁻¹⁶ C` statt
  `1,602 · 10⁻¹⁶ C` auch zählt. Daneben gibt es wie bisher Runden und eine
  feste Abweichung.
- **Runden** bei Zehnerpotenzen gilt für die Zahl vor dem `· 10ⁿ`:
  1,24844 · 10¹⁸ auf 2 Nachkommastellen ist 1,25 · 10¹⁸.
- Steht bei *Gesuchte Größe* nur ein Zeichen (`N`) und das Formelzeichen ist
  leer, gilt es als Formelzeichen. Für Anzahlen die **Einheit leer lassen**.
- **Antwortsatz** (optional): `Die Ladungsmenge beträgt {Lösung}.` steht am
  Ende des Rechenwegs, `{Lösung}` wird durch Ergebnis und Einheit ersetzt.
- **Teilaufgaben**: einfach mehrere Textaufgaben untereinander; eine
  Textaufgabe ohne Text zeigt nur `Q = ____`.

**Größen und Konstanten** stehen im Reiter *Zufallszahlen*. Sobald es eine
Textaufgabe gibt, haben Buchstaben zusätzlich **Einheit** und
**Bezeichnung** (für „Gegeben“). *Konstante einfügen* legt feste Werte an:
Elementarladung `e`, Fallbeschleunigung `g`, Lichtgeschwindigkeit `c`,
Planck `h`, Avogadro `N_A`, Boltzmann `k_B`, Gaskonstante `R`,
Gravitationskonstante `G`, Elektronenmasse `m_e`. Feste Werte dürfen als
Zehnerpotenz geschrieben werden: `1,602 · 10^(-19)` oder `1,602e-19`.
Ein selbst angelegtes `e` ersetzt in diesem Block die Eulersche Zahl.

**Eingaben der Lernenden**: Zehnerpotenzen als `1,602 · 10^-16`,
`1,602·10⁻¹⁶`, `1,602e-16` oder `1,6 x 10^-16`; die Einheit darf
mitgeschrieben werden, auch mit **Vorsilbe** (`0,1602 fC`, `160 mC`,
`2 km` bei Einheit m, `3 cm²` bei Einheit m²). Vorsilben gelten nur bei
Einheiten aus Buchstaben, nicht bei €, % oder °C.

Sehr kleine und sehr große Zahlen (unter 0,0001 bzw. ab 10⁸ mit wenigen
gültigen Ziffern, z. B. `2,998 · 10⁸`) zeigt der Block überall als
Zehnerpotenz (`1,602 · 10⁻¹⁹`). Genaue große Zahlen wie 123456789 bleiben.

**Rechenweg einer Textaufgabe** (automatisch):

```
Gegeben: n = 1000 (Anzahl); e = 1,602 · 10⁻¹⁹ C (Elementarladung)
Gesucht: Ladungsmenge Q in C
Formel: Q = n · e
Rechnung: Q = 1000 · 1,602 · 10⁻¹⁹ = 1,602 · 10⁻¹⁶ C
Antwort: Die Ladungsmenge beträgt 1,602 · 10⁻¹⁶ C.
```

Unter „Gegeben“ stehen die Buchstaben aus der Lösungsformel mit Einheit und
Bezeichnung. Ein eigener Rechenweg ersetzt auch hier den automatischen.

### IPv4 und Netzdokumentation

Aufgaben-Art **IPv4**: Jede IPv4-Aufgabe ist **eine Zeile einer
Netzdokumentation**. Aufeinanderfolgende IPv4-Zeilen mit denselben Spalten
erscheinen als eine Tabelle.

- **Bezeichnung** (optional): z. B. „Verwaltung“, „PC 1“, „Serverraum“.
- **IP-Adresse**: `192.168.1.10/24`, `10.0.0.5 255.0.0.0` oder
  `172.16.5.200/255.255.240.0`. Mit Platzhaltern wie `192.168.{b}.{c}/{p}`
  bekommt jede Person eigene Adressen (Buchstaben unter *Zufallszahlen*,
  z. B. `p` als Liste `24; 25; 26; 27`).
- **Aufteilen** (optional):
  - *Gleich große Subnetze (Anzahl)*: das Ausgangsnetz in n Subnetze teilen
    (5 Subnetze → 3 Bit → 8 Subnetze); „Welches Subnetz“ wählt die Zeile.
  - *Nach Hostbedarf (VLSM)*: eine Zahl (`50`) = gleich große Subnetze für
    50 Hosts; mehrere (`50; 25; 12; 5`) = VLSM: größter Bedarf zuerst, ohne
    Lücken hintereinander. „Welcher Bedarf“ wählt die Zeile (1 = erster).
  - Anzahl, Bedarf und Nummer dürfen Buchstaben für Zufallszahlen sein.

**Autovervollständigung:** Alle Werte rechnet der Block selbst aus. Im
Dialog stehen sie mit Beispielzahlen in der Liste „Automatisch ausgerechnet“;
du wählst pro Spalte nur *Ausgeblendet*, *Gegeben* (Wert steht in der
Tabelle) oder *Abgefragt* (Lesende tragen ihn ein). Spalten: Ausgangsnetz,
Bedarf, IP-Adresse, Netzklasse, Netzadresse, Präfix, Subnetzmaske,
Wildcard-Maske, erster/letzter Host, Broadcast, nutzbare Hosts, Adressen,
Anzahl Subnetze, IP-Adresse und Subnetzmaske binär.

**Netz aufteilen (Netzdokumentation):** Knopf unter den Aufgaben. Ausgangsnetz
eingeben, dann entweder die Anzahl Subnetze oder den Hostbedarf (eine Zeile
pro Subnetz, z. B. `Verwaltung: 50`) und die Spalten zum Ausfüllen wählen –
der Assistent legt alle Zeilen an.

**Mehrere feste Aufgaben einfügen** versteht auch IPv4-Zeilen:
`192.168.1.10/24` oder `Vertrieb | 192.168.10.77/26`.

Eingaben der Lernenden: Adressen mit Punkten (Leerzeichen egal, auch binär
mit 32 Bit), Präfix als `/26` oder `26`, Subnetzmaske ausgeschrieben
(`255.255.255.192`), Hostanzahl als Zahl (auch `2^6 - 2`), Netzklasse als
Buchstabe (`C`, „Klasse C“). /31 zählt nach RFC 3021 zwei nutzbare Adressen,
/32 eine.

Der **Rechenweg** zeigt die Aufteilung (zusätzliche Netzbits bzw. Hostbits,
VLSM-Tabelle), die UND-Verknüpfung von IP und Maske binär mit Strich an der
Netz/Host-Grenze und die Hostanzahl `2^h − 2`.

Jede abgefragte Zelle zählt einen Punkt (Notenübersicht).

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
- IPv4 (ab v1.37.1): Frage-Art `kind: 'ipv4'` mit `answer` (Adresse mit
  Platzhaltern), `ipGiven`, `ipAsk`, `ipSplit` (`none`/`subnets`/`hosts`),
  `ipSplitValue`, `ipIndex`. Rechnen in `mathtask-ipv4.ts` (`ipv4Compute`,
  `checkIpv4Field`), pro abgefragter Spalte eine Antwort
  `FrageId.Spalte#Durchgang`. Tabelle in
  `apps/client/src/lt4/mathtask/mathtask-ipv4-table.tsx`. Keine Migration.
- Tests: `apps/server/src/lt4/mathtask/mathtask.spec.ts`,
  `mathtask-ipv4.spec.ts`.

## Nummerierung ausblenden

Im Bearbeiten-Dialog unter **Hilfen für Lesende** schaltet **Aufgaben nummerieren** die automatischen Nummern „1.“, „2.“ … vor den Aufgaben ab, z. B. wenn die Aufgaben schon selbst nummeriert sind (Standard an, seit LT4 v1.37.3).
