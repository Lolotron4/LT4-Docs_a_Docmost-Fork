# LT4-Docs Client auf dem iPad (AltStore)

Ab Client 0.27.0 gibt es die App auch für iPad und iPhone. Sie steht nicht im App Store, sondern kommt über
**AltStore Classic** aufs Gerät. Ein bezahltes Apple-Entwicklerkonto ist nicht nötig, eine normale Apple-ID reicht.

## Was du brauchst

| | |
|---|---|
| Ganz ohne PC | iPadOS/iOS **27**, Gerät und Apple-ID in der EU, Japan oder Brasilien |
| Mit PC beim Einrichten | iPadOS/iOS ab 17.4, einmal ein PC oder Mac mit AltServer |
| Danach in beiden Fällen | WLAN und die App LocalDevVPN, kein PC mehr |

Den Weg ohne PC beschreibt AltStore selbst: AltStore Classic aus **AltStore PAL** installieren und dann der
eingebauten Anleitung für „Remote AltServer“ folgen.

## Einrichten ohne PC

1. In Safari [altstore.io](https://altstore.io) öffnen und **AltStore PAL** installieren.
2. In AltStore PAL **AltStore Classic** suchen und installieren.
3. In AltStore Classic: **Settings › Set up Remote AltServer** und den Schritten folgen (Gerät koppeln, LocalDevVPN
   installieren und einschalten, mit der Apple-ID anmelden).
4. In den iPad-Einstellungen unter **Datenschutz & Sicherheit** den **Entwicklermodus** einschalten, falls iPadOS danach fragt.

Mit iPadOS 17.4 bis 26 wird AltStore Classic stattdessen einmal über [AltServer am PC](https://faq.altstore.io) installiert
bzw. gekoppelt. Schritt 3 gilt danach genauso.

## LT4-Docs installieren

1. In AltStore Classic unter **Sources** auf **+** tippen und diese Quelle eintragen:

   ```
   https://github.com/Lolotron4/LT4-Docs_a_Docmost-Fork/releases/download/client-latest/altstore.json
   ```
2. LT4-Docs auswählen und installieren.

Für Test-Versionen eines Pull Requests steht statt `client-latest` `client-pr-<Nummer>` in der Adresse. Test- und normale
Version sind für das iPad dieselbe App: Die eine ersetzt die andere, die Daten bleiben.

## Die 7 Tage

Apple lässt Signaturen mit einer kostenlosen Apple-ID nach **7 Tagen** ablaufen. AltStore Classic erneuert sie im
Hintergrund, wenn **Background Refresh** in den AltStore-Einstellungen an ist und WLAN und LocalDevVPN laufen. iPadOS
entscheidet, wann Apps im Hintergrund arbeiten dürfen, darum lohnt ab und zu ein Blick in **My Apps**. Dort geht es mit **Refresh All** auch von Hand.

- **Abgelaufen ist nicht gelöscht:** Die App startet nur nicht mehr. Nach dem Erneuern sind alle Daten wieder da.
- **Die App nicht löschen**, sonst sind die lokalen Daten weg. Vorher die
  [App-Daten exportieren](client-app.md#app-daten-übertragen).
- Immer mit **derselben Apple-ID** signieren. Mit einer anderen gilt LT4-Docs als neue App.
- Kostenlose Apple-IDs erlauben 3 solche Apps gleichzeitig, AltStore Classic kann mitzählen.

## Unterschiede auf dem iPad

- Server öffnen sich in Safari (eigene Fenster gibt es nicht).
- PDF-Export fehlt noch; Word, Excel, .lt4docs und Markdown gehen.
- Entsperren mit Touch ID oder Face ID unter **Einstellungen › App-Sperre**.
- Updates kommen über AltStore (**My Apps › Update**). Die App sagt nur Bescheid.
- Benachrichtigungen kommen nur, solange die App offen ist. Zuverlässiger ist LT4-Docs als
  [Web-App auf dem Home-Bildschirm](push.md).

## Technik

- `.github/workflows/lt4-client-app-ios.yml` baut mit `tauri ios build --no-sign` eine unsignierte IPA. AltStore signiert
  sie auf dem Gerät. Das Xcode-Projekt entsteht bei jedem Lauf neu (`gen/apple` liegt nicht im Repo).
- `apps/client-app/scripts/altstore.mjs` schreibt die AltStore-Quelle `altstore.json` ins selbe Release. Version, Größe und
  Berechtigungstexte kommen aus der fertigen App, weil AltStore bei Abweichungen nicht installiert.
- Neue Berechtigungstexte gehören in `src-tauri/Info.ios.plist` (nur iOS) oder `Info.plist` (auch macOS).
- Speichern: Der iOS-Dialog gibt nur fertige Dateien weiter. `saveFile` in `src/lib/native.ts` schreibt deshalb zuerst in den
  Dokumente-Ordner der App und löscht die Datei nach dem Dialog wieder.
- Bei Pull Requests startet die App zusätzlich im iPad-Simulator, das Bildschirmfoto liegt als `ipad-simulator.png` im
  Test-Release.
