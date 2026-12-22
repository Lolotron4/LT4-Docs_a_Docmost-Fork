# Dateien umwandeln (LT4 v1.39.0)

PDF in Word, Word in PDF, PDF in Bilder, Bilder in PDF und Audiodateien – direkt in LT4-Docs.

## Wo?

- **Seitenleiste > Dateien umwandeln** (`/convert`): Dateien vom Gerät wählen oder hineinziehen, umwandeln, herunterladen.
- **Im Editor**
  - Datei-Anhang (PDF, Word, Bild, Office): Knopf **Umwandeln** beim Darüberfahren.
  - Eingebettetes PDF: Knopf **Umwandeln** oben rechts (auch mit Leserecht, dann nur Herunterladen).
  - Bild anklicken: **In PDF umwandeln**, dazu **Alle Bilder dieser Seite hinzufügen** (z. B. abfotografierte Tafelbilder zu einem PDF).
  - Slash-Befehl **/Dateien umwandeln** (auch `/umwandeln`).
  - Datei-Manager: im Menü einer Datei **Umwandeln**.
  - Mit Schreibrecht landet das Ergebnis per **In Seite einfügen** direkt hinter dem Block: Bilder als Bild-Blöcke, PDF/Word als Anhang.

## Was geht?

| Umwandlung | Optionen | Hinweise |
|---|---|---|
| PDF → Word (.docx) | **Bearbeitbarer Text** oder **Seiten als Bilder** | Text: Überschriften (nach Schriftgröße), fett/kursiv, Aufzählungen, Absätze, Tabellen (mit und ohne Rahmen, an untereinander liegenden Spalten erkannt, in ihrer echten Breite), Textmarker-/Zellfarben und Unterstreichungen, Abstände wie im PDF, Silbentrennung wird zusammengefügt, Seitengröße bleibt. Bilder, Handschrift/Freihand-Zeichnungen (z. B. aus OneNote) und Schriftfarben fehlen im Text-Modus, verbundene Zellen werden vereinfacht; wer sie braucht, nimmt „Seiten als Bilder“. Scans ohne Text: Hinweis + „Seiten als Bilder“. |
| PDF → Bilder | PNG/JPG, 72/150/300 dpi, Seitenauswahl (`1-3, 5`), JPG-Qualität | Mehrere Bilder als ZIP. |
| Bilder → PDF | A4/A5/Letter/wie Bild, Hoch/Quer/automatisch, Rand, Dateiname | Reihenfolge per Pfeilen, EXIF-Drehung von Handyfotos wird beachtet. JPG/PNG, WebP, GIF, BMP, SVG, AVIF (HEIC nur, wenn der Browser es kann, z. B. Safari). |
| Word → PDF | Im Browser oder Office-Dienst | Im Browser: Text, Überschriften, Listen, Tabellen, Bilder (Layout vereinfacht). Mit Office-Dienst: fast wie in Word, außerdem .doc, .odt, .rtf, .pptx, .xlsx, .odp, .ods, .csv. |

| Audio → MP3, OGG, WAV (ab v1.39.1) | Qualität: ca. 256, 192, 128 kbit/s oder Sprache (64 kbit/s, mono) | Liest, was der Browser abspielen kann (WAV, MP3, FLAC, OGG, meist auch M4A/AAC). Mehrere Dateien auf einmal. Titel und Interpret aus MP3-Dateien bleiben bei MP3 erhalten, eingebettete Cover nicht. Ausgabe mit 44,1 kHz, höchstens Stereo. |

Passwortgeschützte PDFs fragen nach dem Passwort.

## Datenschutz

Alles läuft **im Browser** (pdf.js, pdf-lib, docx, mammoth, pdfmake, für Audio LAME und libvorbis als WebAssembly). Die Dateien verlassen das Gerät nicht –
außer bei „Word → PDF mit Office-Dienst“: dann geht die Datei an den eigenen Server und von dort an den
Office-Container im internen Netz. Nichts wird gespeichert, bis man „In Seite einfügen“ wählt.

## Optional: Office-Dienst (LibreOffice)

Für Word/PowerPoint/Excel → PDF wie im Original kann ein [Gotenberg](https://gotenberg.dev)-Container
(LibreOffice) mitlaufen. In Portainer bei den Stack-Variablen setzen:

```
COMPOSE_PROFILES=office
LT4_OFFICE_URL=http://docmost-lt4-test1-office:3000
```

Der Name muss zu `CONTAINER_OFFICE_NAME` passen (Standard `docmost-lt4-test1-office`). Der Container hängt nur
im internen Netz `lt4-internal` (kein Internet, kein Port nach außen), Chromium-Routen und Webhooks sind
abgeschaltet. Das Image ist ca. 1,5 GB groß. Wer schon andere Profile nutzt: `COMPOSE_PROFILES=local-build,office`.

Ohne `LT4_OFFICE_URL` funktioniert alles andere wie gewohnt, Word → PDF läuft dann vereinfacht im Browser.

Grenzen des Servers: Dateigröße wie `FILE_UPLOAD_SIZE_LIMIT`, höchstens 2 Umwandlungen gleichzeitig, 3 Minuten Zeitlimit.

## Technik

- Client: `apps/client/src/lt4/convert/` (`converters.ts` = Umwandlungen, `pdf-layout.ts` = PDF-Text zu Absätzen,
  `convert-panel.tsx` = Oberfläche, `convert-store.ts` = `openConvert()` für andere Stellen wie Datei-Manager oder Chat,
  `editor-convert.ts` = Einfügen im Editor).
- Audio: `apps/client/src/lt4/audio-convert/` (Paket `wasm-media-encoders`, MIT; enthält LAME, LGPL, und libvorbis, BSD).
- pdf.js-Zusatzdaten (Zeichensätze, Standardschriften, WASM) legt `apps/client/lt4-pdfjs-plugin.ts` unter
  `/lt4/pdfjs/<version>/` in den Build (kein CDN).
- Server: `apps/server/src/lt4/convert/` – `POST /api/lt4-convert/info`, `POST /api/lt4-convert/office-to-pdf` (multipart `file`).
- Keine Datenbank-Migration.

## Noch nicht

- Client-App (Tauri): kommt mit dem Datei-Manager.
- Texterkennung (OCR) für eingescannte PDFs.
