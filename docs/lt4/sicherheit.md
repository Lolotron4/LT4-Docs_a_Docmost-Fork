# Sicherheit: umgesetzte Punkte aus dem Sicherheitsbericht v1.30.0

Stand LT4-Docs v1.37.0. Die Nummern beziehen sich auf den Sicherheitsbericht vom 08.12.2026.

## 1. Code-Block in einer Sandbox

Python, JavaScript, Blöcke, C, C++ und Rust laufen nicht mehr auf der Adresse von LT4-Docs, sondern in einem
unsichtbaren `<iframe sandbox="allow-scripts">` mit eigener, leerer Herkunft. Darin startet der Worker
(als Modul über eine `data:`-Adresse) und lädt Python und die Compiler von LT4-Docs nach.

Was das bringt:

- Code im Block kann die API von LT4-Docs nicht mehr mit dem Login der ausführenden Person aufrufen
  (das Login-Cookie wird nicht mitgeschickt, `SameSite=Lax` und CORS ohne Zugangsdaten).
- Kein Zugriff auf Cache-Speicher, IndexedDB oder `localStorage` von LT4-Docs (auch nicht auf die Offline-Kopien).
- Das gilt auch für „Alle offenen Abgaben prüfen“ bei Programmieraufgaben: Der Code der Lernenden läuft im
  Browser der Lehrkraft, aber ohne ihre Rechte.

Damit das geht, schickt der Server bei den statischen Dateien unter `/assets/` und `/lt4/pyodide|clang|rust/`
den Kopf `Access-Control-Allow-Origin: *` (die Dateien sind ohnehin öffentlich).

Nicht abgeschottet: der Entwicklungsmodus (`pnpm dev`) und die LT4-Docs-App (Tauri). Dort läuft der Worker wie bisher.

Grenze: Eingereichter Code läuft im selben Worker wie die Tests. Wer es darauf anlegt, kann die Prüf-Helfer
überschreiben und so Tests „bestehen“. Das betrifft nur die eigene Punktzahl, nicht mehr die Sicherheit anderer.

## 5. API-Schlüssel und Verwaltung

API-Schlüssel (und damit auch MCP) dürfen Inhalte lesen und schreiben, aber keine Verwaltung mehr. Diese
Bereiche verlangen jetzt eine echte Anmeldung im Browser (Antwort sonst `403 This action requires an
interactive user session`):

- Rollen, Sicherheitsregeln, Anmeldeschutz, Audit-Log, Webhooks, SSO, LDAP, SCIM-Einstellungen, Sicherungen,
  Seitenverläufe aufräumen, Integrationen installieren, 2FA (eigene und Zurücksetzen bei anderen)
- Beitrittslinks und „Passwort für Mitglied setzen“, eigener Benutzername bzw. eigene E-Mail
- KI-Einstellungen, Ankündigungen anlegen/ändern, Seitenregeln eines Bereichs
- Workspace-Einstellungen, Mitglieder (Rolle ändern, deaktivieren, löschen), Einladungen

## 8. Abhängigkeiten

`pnpm audit` meldete 1 kritische, 10 hohe und 12 mittlere Lücken. Aktualisiert bzw. per `overrides` in
`pnpm-workspace.yaml` angehoben: engine.io 6.6.13, ws 8.23.2, DOMPurify 3.5.1, React Router 7.18.7,
glob 14.0.9, minimatch 11.0.13, fast-xml-parser 5.12.1, cross-spawn 7.1.2, terser 5.51.4.

Übrig sind 5 mittlere Meldungen:

- `css-what` (über cheerio): langsame Auswertung bestimmter CSS-Selektoren. LT4-Docs nutzt nur eigene, feste
  Selektoren, Nutzende können keine Selektoren eingeben. Die behobene Version 8 ist nur noch als ES-Modul
  verfügbar und passt nicht zu cheerio.
- `minimatch` in typescript-eslint: nur beim Entwickeln, nicht im Image.

## 9. Lösungen in bewerteten Aufgaben

Bisher standen die richtigen Antworten (Lückentext, Auswahlfragen, Zuordnen, Rechenaufgaben, Funktionen,
Chemie/Physik, Schaltung, Netzwerk, Musterlösung beim Freitext) im Seiteninhalt und ließen sich in den
Entwicklerwerkzeugen auslesen. Jetzt gilt – wie im Prüfungsmodus:

**Wer die Seite nicht bearbeiten darf, bekommt einen Block ohne Lösungen, wenn**

1. der Block in die Notenübersicht zählt (Speicherart „pro Person“ oder „pro Gruppe“) und
2. weder „Prüfen“ noch „Lösung zeigen“ erlaubt ist.

Beim Freitext wird die Musterlösung entfernt, wenn sie nicht „immer“ sichtbar ist. Bei „nach der Bewertung“
holt sich der Block sie nach der Bewertung vom Server.

Blöcke mit „Prüfen“ oder „Lösung zeigen“ bleiben unverändert, weil die Lernenden die Lösung dort ohnehin
über die Knöpfe bekommen. **Für Tests, die zählen sollen, also „Prüfen“ und „Lösung zeigen“ ausschalten.**
Programmieraufgaben schützen ihre versteckten Tests schon selbst (verschlüsselt).

Ausgewertet wird wie bisher auf dem Server gegen den echten Inhalt.

Wo die bereinigte Fassung greift:

- Seitenansicht: Die Seite lädt für Lesende ohne Live-Verbindung und holt Änderungen alle 30 Sekunden.
  Eine früher im Browser zwischengespeicherte Fassung der Seite wird gelöscht.
- Bekommt eine offene Seite eine solche Aufgabe, werden lesende Verbindungen getrennt und die Seite lädt
  bereinigt neu. Am besten die Aufgabe fertig einrichten, bevor die Klasse die Seite öffnet.
- Seitenverlauf, Export (Markdown, HTML, .lt4docs …), MCP, öffentliche Gastlinks
- Kopieren in einen anderen Bereich mit nur Leserecht (Rollenrecht „Seiten kopieren“)
