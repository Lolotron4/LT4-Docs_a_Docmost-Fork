<div align="center">
    <h1><b>LT4-Docs</b></h1>
    <p>
        Eigener Fork von <a href="https://github.com/docmost/docmost">Docmost</a>: kollaboratives Wiki ohne Paywall,
        mit vielen Zusatzfunktionen für Schule, Gruppenarbeit und kleine Teams.
        <br />
        <a href="docs/lt4"><strong>Anleitungen</strong></a> |
        <a href="https://github.com/Lolotron4/Docmost-LT4-Fork/releases/tag/client-latest"><strong>Client-App herunterladen</strong></a>
    </p>
    <p><b>LT4-Docs v1.41.0</b> · basiert auf Docmost v0.98.0 · Client-App v0.27.0</p>
</div>
<br />

## Was ist LT4-Docs?

LT4-Docs ist ein Wiki- und Dokumentationssystem auf Basis des freien Docmost-Kerns (AGPL-3.0).
Alle Funktionen, die bei Docmost nur in der kostenpflichtigen Enterprise-Edition stecken, sind hier
**eigenständig neu gebaut** und frei nutzbar. Es wurde **kein Enterprise-Code** von Docmost übernommen;
die `ee`-Ordner sind im Fork entfernt.

Dazu kommen eigene Funktionen, vor allem für den Einsatz in der Schule (Übungen, Abgaben, Noten),
für private Notizen und für kleine Teams wie ein Minecraft-Serverteam.

Die Versionsnummer von LT4-Docs steht in den Einstellungen unter der Docmost-Version.

## Neu in v1.41.0

- **Zu mehreren an einem Gerät spielen**: 22 Brett-, Würfel- und Kartenspiele gehen jetzt zusammen an einem PC, Tablet oder Handy, von Schach bis Poker, in LT4-Docs und offline in der Client-App. Verdeckte Karten und Schiffe bleiben beim Weitergeben abgedeckt ([Anleitung](docs/lt4/mini-games.md#zu-mehreren-an-einem-gerät))
- **Endlos-Modus**: 20 Mini-Games, von Wasser sortieren über Sudoku und Kistenschieber bis Flipper und Quizduell, lassen sich auf „Endlos“ stellen. Es kommt immer eine neue Stufe oder Runde, bis du selbst aufhörst, allein oder zu mehreren, in LT4-Docs und offline in der Client-App ([Anleitung](docs/lt4/mini-games.md#endlos-modus))
- **Client-App für iPad und iPhone**: Die App kommt über AltStore Classic aufs Gerät, ohne App Store und ohne bezahltes Entwicklerkonto. Neue Versionen kommen ebenfalls über AltStore (Client-App 0.27.0, [Anleitung](docs/lt4/client-app-ipad.md))
- **App-Daten übertragen**: Die Client-App packt Seiten, Bilder, Datenbanken, Antworten, Spielstände und Einstellungen in eine Datei, auf Wunsch mit Passwort verschlüsselt. Auf dem neuen Gerät oder nach dem Neuinstallieren liest du sie beim ersten Start wieder ein, auch von Windows auf Android (Client-App 0.27.0, [Anleitung](docs/lt4/client-app.md#app-daten-übertragen))
- **Server-Status für weitere Spiele**: Der Status-Block fragt jetzt auch Server von Veloren, Terraria, Hytale, Palworld, 7 Days to Die und Counter-Strike ab. Bei Minecraft lassen sich Java und Bedrock zusammen in einem Block anzeigen. Eine falsch erkannte Version lässt sich von Hand eintragen (Web + Client-App, [Anleitung](docs/lt4/server-status.md))
- **Game-Icons im Emoji-Wähler**: 80 eigene Symbole für bekannte Spiele (keine Original-Logos) und 60 allgemeine Gaming-Symbole, als Seiten-Symbol, im Text, in Hinweisboxen und im Chat. Im Editor öffnet der Doppelpunkt (`:`) jetzt dasselbe Emoji-Menü mit Suche wie im Freunde-Chat ([Anleitung](docs/lt4/game-icons.md))
- **Eigene Emojis**: Bilder unter Einstellungen > Emojis hochladen und überall im Emoji-Wähler oder mit `:name` benutzen ([Anleitung](docs/lt4/eigene-emojis.md))
- **Sticker im Freunde-Chat**: eigene Sticker, auch animierte, unter Einstellungen > Sticker hochladen, in Gruppen ordnen und im Chat mit einem Klick verschicken ([Anleitung](docs/lt4/sticker.md))
- **Stream-Player**: neuer Block für Livestreams von Twitch, YouTube und Odysee oder direkt per HLS. Ist der Stream offline, läuft ein bestimmtes Video (eigene Datei oder Link), ein zufälliges Video eines Kanals, oder es steht eine eigene Offline-Nachricht mit Links da. Startet der Stream, wechselt der Player von selbst (Web + Client-App, [Anleitung](docs/lt4/stream-player.md))
- **Steckbrief-Block**: Karten nebeneinander mit Bezeichnung und Wert, z. B. für PC-Setup, Server-Hardware, Personen oder Minecraft-Server. Mehrere Haupt-Überschriften mit eigenem Stand, bis zu drei nebeneinander. Mit Vorlagen, Zwischenüberschriften, Symbolen, Links, Kopieren per Klick, Verschieben per Ziehen und auf Wunsch einem Vergleich zwischen altem und neuem Stand (Web + Client-App 0.27.0, [Anleitung](docs/lt4/steckbrief.md))
- **Checklisten mit „teilweise erledigt“**: Einträge sind jetzt offen, erledigt oder teilweise erledigt. Abhaken bleibt ein Klick, der nächste Klick oder ein Rechtsklick macht daraus „teilweise erledigt“. Auch in Kommentaren, „Meine Aufgaben“, Markdown- und Word-Export (Web + Client-App 0.27.0, [Anleitung](docs/lt4/aufgaben.md#checklisten-mit-drei-zuständen-ab-v1410))
- **Mini-Games auf Seiten**: Jedes der 70 Spiele lässt sich als Block auf eine Seite setzen (`/Mini-Game`), mit festen Einstellungen und einem Hinweis. Wer die Seite liest, spielt gleich dort und macht später an derselben Stelle weiter. Umschaltbar zwischen „Lokal“ (alle spielen für sich) und „Zusammen“ (alle auf der Seite spielen dieselbe Partie). Auf geteilten Seiten spielen auch Gäste ohne Konto mit, und auf Wunsch suchen Lesende & Gäste das Spiel selbst aus (Web + Client-App 0.27.0, [Anleitung](docs/lt4/spiel-block.md))
- **Mini-Games offline in der Client-App**: 68 der 70 Spiele stecken jetzt in der App für Windows, Linux, macOS und Android, allein oder gegen den Computer, ohne Internet und ohne Konto. Angefangene Spiele bleiben verschlüsselt auf dem Gerät und halten an, sobald man sie schließt oder die App wechselt (Client-App 0.27.0, [Anleitung](docs/lt4/client-app.md#spiele))
- **Datenwerk**: neues Mini-Game. Module aufstellen, mit Kabeln verbinden und Dateien vom Download über Virenscanner, Veredelung, Packer und Verschlüsselung zum Upload schicken. Mit 26 Forschungsprojekten, Aufträgen, KI-Training und Umzügen, allein ohne Ende oder zu mehreren auf Zeit oder bis zu einem Ziel. Das Rechenzentrum läuft weiter, wenn das Fenster zu ist ([Anleitung](docs/lt4/mini-games.md#datenwerk))
- **Musterwerk**: neues Fabrik-Spiel im Freunde-Menü und im Chat. Förderer holen Mosaikfliesen und Farbe aus dem Boden, Bänder bringen sie zu Säge, Drehtisch, Presse, Färbewerk und Mischer, bis das gesuchte Muster stimmt. 13 Gebäude mit Tunneln, wählbaren Sägemustern und Drehwinkeln, eine Halle, die von 3 × 3 auf 15 × 15 Felder wächst und sich für Münzen verschieben lässt, 24 feste Aufträge und danach endlos weitere, allein, um die Wette oder gemeinsam an einer Fabrik ([Anleitung](docs/lt4/mini-games.md#musterwerk))
- **Strippenzieher**: neues 3D-Spiel im Freunde-Menü und im Chat. In der Ich-Perspektive durch die Halle laufen, Kabel aus einem riesigen Haufen ziehen und beide Enden am richtigen Anschluss einstecken, bis das Internet wieder läuft. Fünf Hallen von Opas Garage bis zum Internetknoten mit 643 Kabeln, sieben Ausbauten, ausfallende Schränke, allein, zu sechst in einer Halle oder um die Wette, entspannt oder mit Timer. Wer eine gute Grafikkarte hat, schaltet mit G hohe Details ein ([Anleitung](docs/lt4/mini-games.md#strippenzieher))
- **Runenwerkstatt**: neues Zauber-Handwerksspiel im Freunde-Chat. Aus 33 Runen eigene Zauberstäbe zusammensetzen, verschmelzen und auf dem Übungsplatz ausprobieren, dann Raum für Raum gegen Gegner und drei Bosse bestehen. Allein, gemeinsam mit bis zu vier Personen oder um die Wette, auch am Handy ([Anleitung](docs/lt4/mini-games.md#runenwerkstatt))
- **Rubbelkiosk**: neues Mini-Game im Freunde-Chat. Zwölf Sorten Rubbellose mit eigenen Regeln mit Maus oder Finger freirubbeln, bis zu neun Lose nebeneinander auf dem Tisch, Kronkorken gewinnen (reine Spielwährung), Werkzeuge, Glück und Rubbelroboter kaufen, Sticker sammeln und mit Treuepunkten neu eröffnen. Allein ohne Ende oder zu mehreren auf Zeit oder bis zu einem Ziel ([Anleitung](docs/lt4/mini-games.md#rubbelkiosk))

## Neu in v1.40.2

- **Musik-Player in der Kopfzeile**: In Bereichen öffnet die Note neben dem Freunde-Menü alle Audiodateien des Bereichs, dazu eigene Playlisten und gespeicherte Alben. Einzelne Dateien lassen sich vom Player ausschließen, nur für sich selbst oder für alle im Bereich ([Anleitung](docs/lt4/musik.md#musik-player-in-der-kopfzeile-ab-v1402))
- **Hardware-Tycoon**: neues Spiel im Freunde-Chat. Baue von 1975 bis 2028 deine eigene Hardware-Firma auf, vom Bausatz-Computer bis zur Smartwatch: Geräte und eigene Komponenten (Prozessor, Grafikkarte, Speicher, Laufwerk, Display, Gehäuse, Betriebssystem, Netzteil, Peripherie) entwerfen, Komponenten einbauen, einzeln verkaufen oder bei der Konkurrenz zukaufen, eigene Software und Spiele mit Fortsetzungen, Portierungen und Open Source, Farb- und Sondereditionen, offene oder geschlossene Plattformen, Fans gewinnen, forschen, Gebäude ausbauen, werben und Konkurrenz übernehmen. Solo, Versus (jede Person hat eine Firma) oder Koop (eine Firma für alle), gegen bis zu 29 erfundene Konkurrenzfirmen. Spielstände lassen sich speichern und in jedem Chat fortsetzen, Entwürfe als Konzept merken ([Anleitung](docs/lt4/mini-games.md#hardware-tycoon))
- **Rotes Telefon**: neues Strategiespiel im Freunde-Chat, USA gegen UdSSR von 1949 bis 1989. Beide geben verdeckt Befehle auf einer Weltkarte mit 41 Regionen: verhandeln, helfen, Geheimoperationen, Truppen, Raketen und Weltraumprogramm. Wird die Spannung zu groß, folgt eine Krise, und einen Atomkrieg gewinnt niemand. Zu zweit oder gegen den Computer, dazu der kurze Modus „Roter Alarm“ ([Anleitung](docs/lt4/mini-games.md#rotes-telefon))
- **Hacker-Abwehr**: neues Rundenspiel im Freunde-Menü und im Chat. Du verwaltest die Firewall einer kleinen Firma und schreibst Regeln aus Quelle, Ziel und Dienst: Gewollte Verbindungen müssen durch, 18 Angriffsarten draußen bleiben. Mit Netzplan, Protokoll, Adressen und Masken wie in LF5 und LF9, 19 Verbesserungen für Technik, Geräte und Firma, allein, gegen den Computer oder mit bis zu sechs Personen, auf Wunsch mit Sabotage ([Anleitung](docs/lt4/mini-games.md#hacker-abwehr))
- **Karten-Wesen**: neues Sammelkarten-Duell im Freunde-Menü und im Chat, zu zweit oder gegen den Computer. 4 Leitwesen, 69 Karten, fertige und eigene Decks oder Karte für Karte auswählen ([Anleitung](docs/lt4/mini-games.md#karten-wesen))
- **Kaltgang**: neues 3D-Spiel im Freunde-Menü und im Chat. Aus einer Garage wird ein Rechenzentrum, durch das du selbst laufen kannst: Racks bestücken, Strom- und Netzwerkkabel ziehen, kalte Gänge planen, Aufträge annehmen, Frostcoin schürfen und KI trainieren. Dazu Stromausfälle, Personal und vier Standorte, allein, um die Wette oder gemeinsam in einem Rechenzentrum ([Anleitung](docs/lt4/mini-games.md#kaltgang))
- **Sperrstunde**: neuer Zombie-Apokalypse-Simulator im Freunde-Chat. Eine Stadt mit bis zu 1.200 einzeln simulierten Menschen, Seuche mit Ansteckung in Häusern, Ausgangssperre, Evakuierung per Hubschrauber, Sperren, Geschütze und Trupps. Allein, gemeinsam, gegeneinander, eine Person lenkt die Zombies oder als freie Simulation ([Anleitung](docs/lt4/mini-games.md#sperrstunde))
- **Ewige Feinde**: neues Zeitalter-Kriegsspiel im Freunde-Chat. Zwei Festungen kämpfen sich von der Steinzeit bis in die Zukunft: Truppen ausbilden, Türme auf die Festung bauen, durch sechs Zeitalter aufsteigen und Spezialangriffe auslösen. 25 Einheiten und 18 Türme. Allein gegen den Computer, gegeneinander oder in Teams mit bis zu vier Personen ([Anleitung](docs/lt4/mini-games.md#ewige-feinde))
- **Schrott & Schulden**: neues Mini-Game im Freunde-Chat. Alte Geräte auf dem Schrottplatz zerlegen, vom Toaster bis zum flüchtenden Geldautomaten, und damit immer teurere Rechnungen und einen Kredit bezahlen. 13 Fertigkeiten, 5 Werkzeuge, Boni für pünktliches Bezahlen und nach jeder Pleite dauerhafte Verbesserungen. Allein oder zu mehreren um die Wette, speicherbar ([Anleitung](docs/lt4/mini-games.md#schrott--schulden))
- **Altgeld**: neues 3D-Spiel im Freunde-Chat. Ein Tresor mit genau einer Million Münzen und Scheinen im Wert von einer Milliarde Taler will leer geräumt werden: greifen, tragen, einschmelzen und zu Konfetti mahlen, dazu acht Werkzeuge, Drohnen, Lieferschächte, versteckte Fundstücke und goldene Schlüssel. Allein, um die Wette oder zusammen in einem Tresor, auch am Handy. Wer eine gute Grafikkarte hat, schaltet „Hohe Details“ mit Schatten und Spiegelungen ein ([Anleitung](docs/lt4/mini-games.md#altgeld))
- **Paketpost**: neues Lernspiel im Freunde-Menü und im Chat. Datenpakete auf laufenden Bändern nach IP-Adresse und Port in die richtigen Rohre sortieren, von /24-Netzen über Dienste und geteilte Netze bis zum Routing mit Standardroute. Mit jeder Schicht wird es schneller, dazwischen gibt es Verbesserungen. Allein oder um die Wette, auch am Handy ([Anleitung](docs/lt4/mini-games.md#paketpost))
- **Vollbild**: 52 der jetzt 65 Mini-Games lassen sich auf den ganzen Bildschirm vergrößern ([Anleitung](docs/lt4/mini-games.md#vollbild))

## Neu in v1.40.1

- **Oben, Mitte, Unten in Tabellen**: Der Inhalt von Tabellenzellen lässt sich jetzt auch senkrecht ausrichten, einzeln oder für mehrere markierte Zellen, Zeilen und Spalten. Zu finden im Ausrichten-Menü, sobald der Cursor in einer Tabelle steht, und in den Tabellen-Menüs. Bleibt beim Drucken und im Word-Export erhalten (Web + Client-App 0.26.1)
- **Einzelne Tabellenzellen unterteilen**: „Zelle teilen“ geht jetzt bei jeder Zelle, nach links, rechts, oben oder unten. Der Rest der Tabelle behält Breiten, Farben und Ausrichtung (Web + Client-App 0.26.1)
- **Kopfzeilen und Größen in Tabellen**: Jede Zeile lässt sich als Kopfzeile festlegen. Bis zu fünf Kopfzeilen am Tabellenanfang bleiben beim Scrollen stehen, solange die Tabelle zu sehen ist, pro Tabelle abschaltbar. Zeilenhöhe durch Ziehen am unteren Rand ändern, Zeilenhöhe und Spaltenbreite auch im Menü in Pixeln einstellen (Web, Client-App 0.26.1 ohne Fixieren und Größenmenü)
- **Sicherungen mit Passwort verschlüsseln**: Unter Einstellungen > Sicherungen ein Passwort setzen, dann sind alle neuen Sicherungen verschlüsselt, auch geplante und Kopien auf externem Speicher. Sicherungen von anderen Servern werden beim Einspielen geprüft, übernommen werden nur ihre Daten ([Anleitung](docs/lt4/sicherungen.md#sicherungspasswort))
- **Chat-Sperre in Prüfungen**: Chat, Anrufe und Mini-Games sind für Lernende gesperrt, solange sie eine Prüfung schreiben. Pro Prüfung abschaltbar, neue Nachrichten erscheinen danach ([Anleitung](docs/lt4/pruefungsmodus.md))
- **Externer Speicher**: SFTP-Server werden an ihrem Schlüssel wiedererkannt, Hinweis bei Adressen ohne Verschlüsselung. Das Ziel für Sicherungen kann nur ändern, wer auch Sicherungen verwalten darf ([Anleitung](docs/lt4/externer-speicher.md#server-schlüssel-bei-sftp))
- **Formate übertragen**: Mit dem Pinsel in der Symbolleiste das Aussehen einer Stelle auf eine andere übertragen: Schrift, Farben, Überschrift, Ausrichtung und in Tabellen die Zellfarbe. Doppelklick auf den Pinsel für mehrere Stellen ([Anleitung](docs/lt4/formate-uebertragen.md), Web + Client-App 0.26.1)
- **Datei-Manager und Duplizieren** richten sich jetzt auch nach Prüfungen und Lernpfaden
- **Musik-Bereich mit Playlisten und Alben**: neuer Punkt „Musik“ auf der Startseite. Playlisten gehören jeder Person selbst, Alben können alle abspielen. Titel hochladen, aus gespeicherter Musik oder als Web-Stream hinzufügen, oder direkt aus einem Musik-Player auf einer Seite übernehmen. Die Musik läuft im Mini-Player weiter. Lieblingsalben lassen sich unter „Gespeicherte Alben“ merken, das Album „Mini-Game-Musik“ mit den Stücken aller Mini-Games ist schon dabei. Neue Rollenrechte „Alben anlegen“ und „Alben verwalten“ ([Anleitung](docs/lt4/musik.md))
- **Musik-Player in Mini-Games**: Läuft Musik im Musik-Player, bleibt die Spielmusik stumm. Der Mini-Player ist auch über dem Spiel zu sehen, Pause und Überspringen gehen ohne das Spiel zu verlassen ([Anleitung](docs/lt4/mini-games.md#musik-und-soundeffekte))
- **Vollbild für Mini-Games**: 42 der 55 Spiele lassen sich im Spielfenster auf den ganzen Bildschirm vergrößern, das Spielfeld wächst mit ([Anleitung](docs/lt4/mini-games.md#vollbild))
- **Spielauswahl mit Ansichten und Filtern**: Kacheln, Liste oder Symbole, Filter nach Art, Personenzahl, Dauer, Spielweise, Computer, Team und neuen Spielen, dazu Sortierung, Favoriten und zuletzt gespielte Spiele ([Anleitung](docs/lt4/mini-games.md#spiel-aussuchen-ansichten-und-filter))
- **Mini-Games ohne Chat starten**: Im Freunde-Menü auf „Spiel spielen“ klicken und sofort allein, gegen den Computer oder mit ausgewählten Freunden loslegen. Eingeladene können im Freunde-Menü beitreten oder ablehnen ([Anleitung](docs/lt4/mini-games.md#ohne-chat-direkt-im-freunde-menü-ab-v1401))
- **Hardware-Klicker**: neues Mini-Game im Chat. Chips anklicken, Geräte kaufen, Strukturen verkleinern, 16 Forschungsprojekte abschließen und mit jeder neuen Generation Patente für 20 Verbesserungen sammeln, allein ohne Ende oder zu mehreren auf Zeit oder bis zu einem Ziel. Die Fabrik läuft weiter, wenn das Fenster zu ist. Ein abschaltbarer Schutz bremst Auto-Klicker ([Anleitung](docs/lt4/mini-games.md#hardware-klicker))
- **Neonläufer**: neues Mini-Game. Endloslauf in 3D durch eine Stadt bei Nacht: Spur wechseln, springen, rutschen, über Dächer laufen und mit dem Raketenrucksack fliegen. Münzen für Ausbau und sechs Figuren, Aufgaben für mehr Punkte, Spielstände. Zu mehreren auf derselben Strecke gegen die Geister der anderen ([Anleitung](docs/lt4/mini-games.md#neonläufer))
- **Datenputz**: neues Mini-Game. Den Schreibkopf durch verseuchte Laufwerke steuern, Viren löschen, Cluster reparieren und Bosse besiegen. Mit Daten einen Baum aus 19 Knoten ausbauen, mit Kernen 10 Waffenmodule kombinieren, dazu Prüfungen, Spielstände und Laufwerke ohne Ende. Allein oder zu mehreren auf Zeit oder bis zu einem Ziel ([Anleitung](docs/lt4/mini-games.md#datenputz))
- **Vormarsch**: neues Echtzeit-Strategiespiel im Freunde-Chat. Bis zu acht Reiche breiten sich gleichzeitig über eine Landkarte aus: Truppen einteilen, Nachbarn erobern und einkesseln, mit Booten landen, Städte, Häfen und Festungen bauen, Handel treiben, Bündnisse schließen, Kriegsschiffe und Raketen. Vier Kartenarten, die jedes Mal neu entstehen, dazu Europa und die Welt. Allein gegen den Computer, jeder gegen jeden, gemeinsam oder in zwei Teams ([Anleitung](docs/lt4/mini-games.md#vormarsch))
- **Sternenwacht**: neues Weltraum-Abwehrspiel im Freunde-Chat mit zwei Spielarten. Formationen rücken Reihe für Reihe vor, oder ein Schwarm fliegt ein und stürzt sich herab. Nach jedem Level steigt man auf und wählt eine von drei Aufrüstungen. Mit vier Bossen, allein, gemeinsam mit bis zu vier Personen oder um die Wette, auch am Handy ([Anleitung](docs/lt4/mini-games.md#sternenwacht))
- **Schachfiguren aussuchen**: Beim Schach wählt jede Person ihre eigenen Figuren aus neun Designs: Klassisch, Holz, Minimal, Kristall, Pixel, Hardware, Tiere, Weltraum und Buchstaben. Beide Designs sind für alle zu sehen ([Anleitung](docs/lt4/mini-games.md#schachfiguren-aussuchen))

## Neu in v1.40.0

- **Schnellerer Start**: Die Web-App lädt beim ersten Öffnen rund 60 % weniger Programmcode (gepackt 0,63 statt 1,56 MB). Aufgabenblöcke, Tabellen, Musik-Player und Chat kommen erst, wenn sie gebraucht werden, und werden angemeldet im Hintergrund vorgeladen, damit sie auch offline bereitstehen
- **Weniger Last auf dem Server**: Lernpfade, Prüfungen und die Chat-Übersicht brauchen weniger Datenbank-Abfragen
- **Aufgeräumter Code**: Das Laden und Speichern der Antworten ist für fast alle Aufgabenblöcke jetzt an einer Stelle. An der Bedienung ändert sich nichts
- **Hausaufgaben-Kalender**: Hausaufgaben, Klassenarbeiten und Termine in Monats-, Wochen- und Listenansicht, für sich selbst, einen Bereich oder eine Gruppe. Jede Person hakt für sich ab, Lehrkräfte sehen, wer fertig ist. Verschieben per Ziehen, Fächer mit Farben, verknüpfte Seiten, Erinnerungen in der Glocke und per Push. Fristen aus „Abgaben“ und „Meine Aufgaben“ erscheinen mit. Neues Rollenrecht „Hausaufgaben-Kalender verwalten“ ([Anleitung](docs/lt4/hausaufgaben-kalender.md))
- **Kompetenzraster und Selbsteinschätzung**: neuer Block mit Kompetenzen und 2 bis 6 Stufen (`/kompetenzraster`, `/selbsteinschätzung`). Lernende schätzen sich selbst ein und sehen ihren Verlauf, Lehrkräfte sehen die ganze Klasse, geben eine eigene Einschätzung mit Rückmeldung dazu und exportieren als CSV. Tabellen aus Excel oder Word lassen sich einfügen (Web + Client-App 0.26.0, [Anleitung](docs/lt4/kompetenzraster.md))
- **Notenblock-Musik**: neuer Block zum Komponieren mit den 20 Instrumenten der Minecraft-Notenblöcke (auch die Kupfer-Trompeten aus 26.1). Noten im Raster setzen, kopieren und verschieben, sofort anhören, als Reihe von Notenblöcken mit Klickzahl, Verstärkern und Materialliste zum Nachbauen ansehen. Import und Export von `.nbs` (Note Block Studio), Export als WAV. Klänge und Grafiken sind selbst erzeugt (Web + Client-App 0.26.0, [Anleitung](docs/lt4/notenblock-musik.md))
- **Befehlsblöcke für Minecraft** als Block: Befehle mit Farben, Vorschlägen und Fehlerprüfung für 11 Java-Versionen (1.20.1 bis 26.4) schreiben, als Kette aus Impuls, Kette und Wiederholen anordnen, lesbar umbrechen und als `/give`, `/setblock` oder `.mcfunction` ins Spiel übertragen (Web + Client-App 0.26.0, [Anleitung](docs/lt4/befehlsblock.md))
- **Redstone-Simulator**: neuer Block, in dem du Redstone-Schaltungen in 2D (Ebene für Ebene) und in 3D baust und direkt laufen lässt. Staub, Fackeln, Verstärker, Komparatoren, Kolben, Beobachter, Schleim- und Honigblöcke, Lampen, Türen, Notenblöcke und mehr, mit Pause, Einzelschritten, Kopieren/Einfügen, Materialliste und 14 Beispielen von der UND-Schaltung bis zur Flugmaschine. Lesende können schalten und an einer eigenen Kopie weiterbauen (Web + Client-App 0.26.0, [Anleitung](docs/lt4/redstone-simulator.md))
- **Voice-Chat für Freunde und Gruppen**: Freunde direkt aus dem Chat anrufen oder in Gruppen einen Voice-Chat starten, dem alle jederzeit beitreten können. Stummschalten, Ton aus, Lautstärke pro Person, Rauschunterdrückung (auch gegen Tastaturklicks), feste Sprachräume pro Gruppe mit AFK-Raum und Moderation, Bildschirm teilen, zusammen Musik hören, Hand heben und Reaktionen, Mikrofontest, Soundboard mit eigenen Sounds (für sich selbst oder pro Person stummschaltbar), Mikrofon- und Lautsprecherwahl, Sprechanzeige, verpasste Anrufe in der Glocke und als Push. Der Ton geht verschlüsselt direkt von Browser zu Browser. Einstellbar: wer anrufen darf, Personenzahl, eigener STUN-/TURN-Server ([Anleitung](docs/lt4/voice-chat.md))
- **Freunde-Menü und Chat**: Freunde, Gruppen und Anfragen lassen sich zuklappen, GIFs lassen sich als Favoriten merken ([Anleitung](docs/lt4/freunde-chat.md))
- **Mini-Games im Chat**: 50 Spiele mit Freunden, in Gruppen, allein oder gegen den Computer: Schach, Dame, Mühle, Backgammon, Gipfelsturm, Weltenreich (fünf Karten), Pool-Billard, Vier in einer Reihe, Ludo (Brett für 4, 6 oder 8), Schiffe versenken, Paare finden, Poker (nur Spielchips), Buntes Mau-Mau, Stapel leer!, Zehn Etappen, Solitär, Elferreihe, Stadt Land Fluss, Galgenmännchen, Sudoku (4 × 4 bis 16 × 16), Tic-Tac-Toe, Häusermeer, Minensuche, Flipper, Blocksturz, Bit-Battle (Binärzahlen und IPv4 für Lernfeld 5), Malen und Raten, Schlange, Steinbrecher, Quizduell (auch mit Fragen aus euren Auswahlfragen und Lernkarten), Kabelsalat, 2048, Kistenschieber, Farbcode knacken, Fünf Würfel, Reversi, Käsekästchen, Minigolf, Subnetz-Rennen (Lernfeld 5), Port-Alarm, Tipp-Rennen, Blackjack (nur Spielchips), Kraterschlacht, Lückenfüller, Wasser sortieren, Grenzgänger, Hardware Defence (Tower Defence), Seifenblasen, Geheimschrift und Planetenschwarm. Würfelspiele gehen auch mit echten Würfeln: selbst würfeln, Ergebnis antippen. Jedes Spiel hat Soundeffekte und auf Wunsch eigene Musik, beides pro Spiel stummschaltbar. Einladen über „+“ im Chat, Züge kommen live an, „Du bist dran“ auch in der Glocke und als Push. Spiele lassen sich einzeln abschalten ([Anleitung](docs/lt4/mini-games.md))
- **Sicherung beim Einrichten einspielen**: Auf der Seite „Workspace erstellen“ lässt sich direkt eine Sicherung hochladen und einspielen, ohne vorher ein Konto anzulegen. Sicherungen aus einer neueren LT4-Version werden jetzt vor dem Einspielen abgelehnt ([Anleitung](docs/lt4/sicherungen.md#beim-einrichten-einspielen))

## Neu in v1.39.1

- **Dateien im Datei-Manager auf externen Speicher verschieben**: im Dreipunkte-Menü einer Datei das Ziel wählen (eingerichteter externer Speicher oder zurück auf den Server). Seiten zeigen die Datei danach unverändert. Braucht das Rollenrecht „Externen Speicher verwalten“ ([Anleitung](docs/lt4/datei-manager.md#externer-speicher))
- **Audiodateien umwandeln und komprimieren**: unter „Dateien umwandeln“ (auch im Datei-Manager und an Anhängen) nach MP3, OGG oder WAV mit wählbarer Qualität. Im Datei-Manager ersetzt das auf Wunsch gleich die gespeicherte Datei, auch für mehrere auf einmal ([Anleitung](docs/lt4/datei-manager.md#audiodateien-umwandeln)). Im Musik-Player komprimiert ein Knopf gleich mehrere Titel und tauscht die Dateien in der Liste aus. Läuft im Browser ([Anleitung](docs/lt4/dateien-umwandeln.md))
- **Gespeicherte Musik im Musik-Player**: Audiodateien, die schon auf einer Seite liegen, per Suche und Bereichsfilter auswählen statt sie noch einmal hochzuladen (Web + Client-App 0.25.1, [Anleitung](docs/lt4/musik-player.md#gespeicherte-musik))
- **Albumbild im Musik-Player**: Klick auf das Bild links im Player lädt ein eigenes Albumbild hoch oder nimmt ein schon gespeichertes Bild, für die ganze Liste oder nur für einen Titel. Das Albumbild lässt sich auch als Titelbild übernehmen. Es erscheint auch im Mini-Player und auf dem Sperrbildschirm (Web + Client-App 0.25.1, [Anleitung](docs/lt4/musik-player.md#albumbild))
- **Gäste können Kommentare und Notizen schreiben**: neuer Schalter „Erweiterter Zugriff“ im Teilen-Dialog. Gäste geben auf der geteilten Seite einen Namen und ein zusätzliches Passwort ein und können dann kommentieren, antworten und Zettel anheften. Mehrere Passwörter pro Link, einzeln löschbar, auf Wunsch samt allem, was damit geschrieben wurde. Interne Kommentare bleiben für Gäste verborgen ([Anleitung](docs/lt4/gastlinks.md#erweiterter-zugriff))
- **Fehler behoben**: Im Musik-Player konnten die ersten Titel beim Scrollen scheinbar unter der Anzeige des laufenden Titels verschwinden. Die Liste scrollt nicht mehr in sich; ab 31 Titeln gibt es „Alle Titel anzeigen“

## Neu in v1.39.0

- **Musik-Player**: Block mit Wiedergabeliste aus Audiodateien vom Server (Titel/Interpret/Dauer aus der Datei) und Web-Streams (Internetradio, MP3/AAC/OGG, HLS), Wiedergabelisten .m3u/.pls werden aufgelöst, „Jetzt läuft“ bei Webradios. Zufall, Wiederholen, Lautstärke, Medientasten. Die Musik läuft beim Seitenwechsel im Mini-Player weiter. Dateien sind normale Anhänge (Freigaben, Export, Kopieren, externer Speicher) (Web + Client-App 0.25.0, [Anleitung](docs/lt4/musik-player.md))
- **Wort-Detektiv**: neuer Aufgabenblock, in dem Lernende gesuchte Wörter im Text (z. B. Fach- oder Fremdwörter) anklicken und so markieren. Die Lehrkraft wählt die Wörter per Klick, auf Wunsch mit Erklärung; Prüfen, Ergebnisübersicht, Notenübersicht und Prüfungsmodus wie bei den anderen Aufgaben (Web + Client-App 0.25.0, [Anleitung](docs/lt4/wort-detektiv.md))
- **Notizen auf Seiten**: Klebezettel in sechs Farben direkt neben dem Text oder in der Leiste „Notizen“, wahlweise privat, für den Bereich oder öffentlich (auch für Gäste geteilter Links, ohne Namen). Private Notizen gehen auch mit reinem Leserecht; Zettel lassen sich verschieben, wandern mit ihrem Absatz mit und erscheinen bei anderen sofort ([Anleitung](docs/lt4/notizen.md))
- **Druckvorlagen, hell und dunkel**: „Drucken / PDF…“ im Seitenmenü öffnet einen Druckdialog mit Blattvorschau. Seite in A3, A4, A5, A6, Letter oder eigenem Format drucken, hell oder dunkel, mit Rändern, Kopf- und Fußzeile (Platzhalter für Titel, Datum, Seitenzahl …) und Feldern für Name, Klasse und Datum. Eigene Vorlagen speichern: nur für sich, für eine Seite oder für alle. Zu jeder Seite lassen sich außerdem fertige PDF-Druckdateien hinterlegen, z. B. je eine für A3, A4 und A5 ([Anleitung](docs/lt4/druckvorlagen.md))
- **Dateien umwandeln**: PDF in Word (mit Tabellen, Textmarkern und Formatierung) oder in Bilder, Bilder und Word in PDF. Direkt im Browser über „Dateien umwandeln“ in der Seitenleiste, an Anhängen, im Datei-Manager oder im Editor; das Ergebnis lässt sich in die Seite einfügen. Optionaler Office-Dienst für originalgetreue PDFs aus Word, PowerPoint und Excel ([Anleitung](docs/lt4/dateien-umwandeln.md))

## Neu in v1.38.1

- **Update-Hinweis für LT4-Docs**: „Neues Update“ in den Einstellungen erscheint nicht mehr für Docmost, sondern neben der LT4-Docs-Version, sobald es eine neuere gibt. Ein Klick öffnet die Neuerungen. Der Server fragt höchstens einmal pro Stunde bei GitHub nach; abschalten mit `DISABLE_VERSION_CHECK=true` ([Details](docs/lt4/schnelles-deployment.md#update-hinweis))
- **Neue Rollenrechte für Sichtbarkeit**: pro Rolle einstellen, wen man unter Einstellungen > Mitglieder sieht (alle, eigene und niedrigere Rollen, nur eigene Rollen, keine) und welche Gruppen (alle, nur eigene, keine). Dazu eigene Rechte für E-Mail-Adressen, ausstehende Einladungen, API-Schlüssel und den Datei-Manager. Vorhandene Rollen behalten beim Update alles wie bisher ([Anleitung](docs/lt4/rollen.md#sichtbarkeit))
- **Freunde und Chat erweitert**: neuer Reiter „Chat“ in der Glocke für Nachrichten und Freundschaftsanfragen (auch als Push), klickbare Links mit abschaltbarer Sicherheitsabfrage, YouTube-Videos direkt im Chat, Links auf interne Seiten (Titel nur mit Zugriffsrecht), private Notizen über Freunde und ein Knopf für Freundschaftsanfragen unter „Alle“ und „Weitere Chats“ ([Anleitung](docs/lt4/freunde-chat.md))

## Neu in v1.38.0

- **Datei-Manager**: alle Dateien und Bilder pro Bereich oder über alle Bereiche (linke Leiste „Dateien“ und Bereichsmenü). Suchen, nach Bereich, Art und Verwendung filtern, sehen, auf welchen Seiten eine Datei verwendet wird, Vorschau, mehrere als ZIP herunterladen und ungenutzte Dateien aufräumen. Spalte „Speicherort“ zeigt, ob eine Datei auf dem Server oder extern liegt. Neues Rollenrecht „Dateien verwalten“ ([Anleitung](docs/lt4/datei-manager.md))
- **Externer Speicher**: Dateien auf Nextcloud/ownCloud, Hetzner Storage Box (WebDAV oder SFTP), S3, Dropbox, OneDrive, Google Drive oder einen Server-Ordner (z. B. rclone für Proton Drive) auslagern. Eigene Ordner pro Ziel, Regeln nach Dateiart und Größe, Chat-Dateien und Sicherungen auf ein Ziel, Dateiliste mit Bereichsfilter, Vorschau per Klick und Fortschrittsanzeige mit Richtung. Ist ein Ziel nicht erreichbar, zeigen Seiten Platzhalter in Originalgröße. Neues Rollenrecht „Externen Speicher verwalten“ (nur Owner) (Web + Client-App 0.24.0, [Anleitung](docs/lt4/externer-speicher.md))

## Neu in v1.37.3

- **Nummerierung bei Aufgaben ausblendbar**: Schalter „Fragen/Aufgaben nummerieren“ in Auswahlfragen, Rechenaufgaben und Physik-Aufgaben (Web + Client-App 0.23.1)

## Neu in v1.37.1

- **IPv4-Rechnen und Netzdokumentation** in den Rechenaufgaben: Netz- und Broadcastadresse, Subnetzmaske, Präfix, Wildcard, erster/letzter Host, Hostanzahl, Netzklasse und Binärdarstellung, mit Zufalls-IP-Adressen je Person. Subnetting in gleich große Subnetze oder nach Hostbedarf (VLSM). Mehrere Zeilen werden zur ausfüllbaren Netzdokumentation; alle Lösungen rechnet der Block automatisch aus, die Lehrkraft wählt nur, welche Spalten vorgegeben und welche gefragt sind. Assistent „Netz aufteilen“, Rechenweg mit UND-Verknüpfung binär, drei neue Vorlagen im „/“-Menü (Web + Client-App 0.23.0, [Anleitung](docs/lt4/rechenaufgaben.md#ipv4-und-netzdokumentation))
- **Netzdokumentation im Netzwerk-Simulator**: Aufgabe „Netzdokumentation vervollständigen“ (IP-Adressplan), die Lösungen kommen automatisch aus dem simulierten Netz; Doku auch ohne Aufgabe öffnen, kopieren oder als Tabelle einfügen ([Details](docs/lt4/netzwerk-simulator.md))

## Neu in v1.37.0

- **Sicherheit (aus dem Sicherheitsbericht v1.30.0)**: Der Code-Block läuft jetzt abgeschottet in einem Sandbox-Rahmen ohne Zugriff auf Login, Cookies und Speicher von LT4-Docs (auch beim „Alle prüfen“ der Lehrkraft). API-Schlüssel können keine Verwaltungseinstellungen mehr ändern (Rollen, Sicherheit, SSO/LDAP, Webhooks, Beitrittslinks, Mitglieder, Sicherungen …), dafür braucht es eine echte Anmeldung. Bewertete Aufgaben ohne „Prüfen“ und „Lösung zeigen“ werden Lesenden wie im Prüfungsmodus ohne Lösungen ausgeliefert (auch in Export, Verlauf, Gastlinks und Kopien). Abhängigkeiten aktualisiert (Socket.IO, ws, DOMPurify, React Router u. a.) ([Details](docs/lt4/sicherheit.md))
- **Bearbeitungssperren gegen Trolle**: Personen oder Gruppen zeitweise das Bearbeiten von Seiten entziehen (10 Min. bis 1 Woche, bis Zeitpunkt oder bis zur Aufhebung, alle Bereiche oder einer, mit Grund, optional auch Kommentare). Offene Editoren werden sofort schreibgeschützt, Betroffene sehen einen Hinweis und bekommen eine Benachrichtigung. Neues Rollenrecht „Bearbeitungssperren“, nur für Personen unterhalb der eigenen Rolle ([Details](docs/lt4/bearbeitungssperren.md))

## Neu in v1.36.2

- **Client-App: richtige Versionsnummer**: Einstellungen › Updates und › Daten zeigen jetzt die tatsächlich installierte Version (bei Test-Builds z. B. 0.22.46 statt der fest eingetragenen Nummer) (Client-App 0.22.2)

## Neu in v1.36.1

- **Textaufgaben in den Rechenaufgaben**: neue Aufgabenart „Textaufgabe“ mit Sachtext über mehrere Absätze (Zahlen als feste Werte oder Zufallszahlen, **fett** möglich), gesuchter Größe mit Formelzeichen und Einheit (`Q = ____ C`). Lernende dürfen Zehnerpotenzen (`1,6 · 10^-16`, `1,6e-16`, `1,6·10⁻¹⁶`) und Vorsilben (`0,16 fC`, `2 km`) schreiben, eine erlaubte Abweichung in % fängt gerundete Konstanten ab. Der Rechenweg steht wie im Heft da: Gegeben, Gesucht, Formel, Rechnung, Antwortsatz. Naturkonstanten (Elementarladung, g, c, …) per Klick, neue Vorlage „Textaufgaben“ im „/“-Menü (Web + Client-App 0.22.1, [Anleitung](docs/lt4/rechenaufgaben.md#textaufgaben))

## Neu in v1.36.0

- **Zahlensysteme umrechnen**: im Rechenaufgaben-Block gibt es die Aufgabenart „Zahlensystem umrechnen“ für Dezimal, Binär, Oktal und Hexadezimal (auch andere Basen bis 36), mit festen Zahlen oder Zufallszahlen pro Person. Eingaben wie `1100 1010`, `0xCA` oder `ca` werden verstanden, falsche Ziffern gemeldet. Neue Vorlagen „Zahlensysteme umrechnen“ und „Zahlensysteme: feste Aufgaben“ im „/“-Menü, feste Umrechnungen als Liste (`202 -> 2`, `CA_16 -> 10`) ([Anleitung](docs/lt4/rechenaufgaben.md))
- **Rechenwege zu den Lösungen**: bei jeder Lösung lässt sich der Rechenweg aufklappen. Automatisch Schritt für Schritt nach „Klammer vor Punkt vor Strich“, bei einfachen Aufgaben zusätzlich die schriftliche Addition, Subtraktion, Multiplikation oder Division im Karogitter; bei Zahlensystemen Divisionsrestverfahren, Stellenwerttabelle, Bündeln in Dreier-/Vierergruppen oder der Weg über das Binärsystem. Lehrkräfte können pro Aufgabe einen eigenen Rechenweg schreiben (Web + Client-App 0.22.0)
- **Alte Seitenverläufe löschen**: einzelne Versionen im Verlaufsfenster löschen, alte Versionen einer Seite, eines Bereichs oder des ganzen Workspace gesammelt löschen (älter als X Tage oder auf eine Version pro Tag ausdünnen, die neuesten N Versionen bleiben immer) und automatisch aufräumen lassen. Gesteuert über das neue Rollenrecht „Seitenverläufe löschen“, jede Löschung steht im Audit-Log ([Anleitung](docs/lt4/seitenverlauf-loeschen.md))
- **Vokabel- und Fachwörtertrainer**: Wortlisten mit Lektionen eintippen (tolerante Prüfung: mehrere Antworten, Klammern optional, Tippfehler und fehlende Akzente als „fast richtig“, Sonderzeichen-Leiste), aus vier Antworten auswählen oder als Karteikarte lernen, beide Richtungen, Vorlesen, Wortliste zum Abdecken, Karteikasten und Lernstand aller wie bei den Lernkarten. Fachwörter-Variante mit Begriff ↔ Erklärung (Web + Client-App 0.22.0, [Anleitung](docs/lt4/vokabeltrainer.md))
- **Client-App: Fingerabdruck, Windows Hello und Touch ID** zum Entsperren (zusätzlich zu Muster, PIN oder Passwort), **automatische Updates** über GitHub Releases (Windows, macOS, AppImage; Android und .deb mit Download-Link) und **mehr Verschlüsselung**: Antworten in Aufgaben-Blöcken, Anwesenheit im Sitzplan und Push-Kopplungen liegen jetzt ebenfalls verschlüsselt auf dem Gerät (Client-App 0.22.0, [Anleitung](docs/lt4/client-app.md))

## Neu in v1.35.0

- **Bilder drehen**: in der Bild-Symbolleiste mit „Nach links drehen“ und „Nach rechts drehen“ in 90°-Schritten, z. B. für seitlich fotografierte Handybilder. Die Bilddatei selbst wird gedreht, daher passt es auch beim Herunterladen, im Export, auf geteilten Seiten und in der Client-App; gedreht wird immer vom Original aus, ohne Qualitätsverlust bei mehrfachem Drehen (Web + Client-App 0.21.0)

## Neu in v1.34.2

- **Emoji-Wähler zeigt wieder alle Emojis**: gelbe, grüne, orange, lila und braune Kreise und Quadrate (und andere neuere Emojis) fehlten in manchen Browsern, weil die Erkennung der Emoji-Unterstützung durch Canvas-Schutz (z. B. Helium, Brave) gestört wurde
- **Text in Block-Feldern markieren**: Markieren oder Ziehen von Text in Feldern von Blöcken (Code, Lückentext, Auswahlfragen …) zieht nicht mehr den ganzen Block als Doppelbild mit (Web + Client-App 0.20.1)

## Neu in v1.34.1

- **Vorlesen auf geteilten Seiten**: im Teilen-Menü pro Link „Vorlesen erlauben“ einschalten, dann können Gäste die Seite oder markierten Text vorlesen lassen ([Anleitung](docs/lt4/gastlinks.md))

## Neu in v1.34.0

- **Netzwerk-Simulator** (Lernfeld 5): PCs, Server, Switches, Router, Access Points und Internet verkabeln, IP-Adressen, Subnetzmasken, Gateway, DNS, DHCP und Routen einstellen, mit `ping`, `tracert`, `ipconfig` und `nslookup` in der Konsole testen – mit animierten Paketen und Erklärung, warum etwas nicht klappt. Ping Schritt für Schritt mit Frames, ARP und Switch-Tabellen. Aufgaben: Subnetting (auch mit Zufallszahlen je Person), VLSM, „Erreichbarkeit herstellen“, „Ping vorhersagen“ (auch für TCP-Ports) und „Netzdokumentation vervollständigen“ (IP-Adressplan, Lösungen automatisch aus dem Netz). Netzdokumentation per Klick als Tabelle in die Seite. NAT, Portweiterleitung und Dienste mit `curl`/`telnet`. Erweitert (ab 2. Lehrjahr): VLANs, Router-on-a-Stick, IPv6 mit SLAAC und Firewall-Regeln ([Anleitung](docs/lt4/netzwerk-simulator.md))

## Neu in v1.33.0

- **Seitenzugriff für Rollen und @everyone**: Seiten mit eigenen Rechten lassen sich jetzt auch Rollen (inkl. Gruppen-Rollen) und @everyone geben, mit „Kann lesen“ oder „Kann bearbeiten“ ([Anleitung](docs/lt4/seitenzugriff.md))

## Neu in v1.32.0

- **Schaltungssimulator** (Lernfeld 2): Stromkreise zusammenklicken und live simulieren – Spannungsquellen, Widerstände, Lampen, Schalter, LEDs, Kondensatoren, Spulen, Messgeräte, mit sichtbarem Stromfluss; Logikgatter und 74xx-Bausteine; eigene Schaltungen als Baustein speichern; Aufgaben mit Messwerten und Wahrheitstabellen ([Anleitung](docs/lt4/schaltungssimulator.md))

## Neu in v1.30.0

- **Weitere Sprachen im Code-Block**: HTML/CSS mit Live-Vorschau, Blockprogrammierung wie in Scratch (mit Figur auf einer Bühne), C, C++ und Rust (experimentell) – alles läuft im Browser, auch mit Tests und Abgabe ([Anleitung](docs/lt4/code-sprachen.md))

## Neu in v1.29.0

- **Programmieraufgaben**: Python-/JavaScript-Aufgaben mit Tests (auch versteckten), Musterlösung, Abgabe, automatischer Prüfung und Punkten in der Notenübersicht ([Anleitung](docs/lt4/programmieraufgaben.md))

## Neu in v1.28.0

- **Prüfungsmodus**: Seite mit Zeitlimit, Warteseite, automatischer Abgabe und gesperrten Lösungen ([Anleitung](docs/lt4/pruefungsmodus.md))
- **Mindmap**: gemeinsam live Ideen sammeln, auch in der Client-App ([Anleitung](docs/lt4/mindmap.md))
- **Chemie und Physik**: Reaktionsgleichungen ausgleichen, Moleküle, Physik-Formeln mit Einheiten, Periodensystem ([Anleitung](docs/lt4/chemie-physik.md))
- **Vorlesen und Sprachaufnahme**: Seiten vorlesen lassen, mündliche Antworten aufnehmen und bewerten ([Anleitung](docs/lt4/vorlesen-sprachaufnahme.md))
- **Sitzplan und Anwesenheit** mit Zufallsgruppen ([Anleitung](docs/lt4/sitzplan-anwesenheit.md))
- **Push-Benachrichtigungen** im Browser und in der Client-App ([Anleitung](docs/lt4/push.md))

## Funktionen

### Aus dem Docmost-Kern
Echtzeit-Zusammenarbeit, Bereiche, Gruppen, Kommentare, Seitenverlauf, Suche, Dateianhänge,
Diagramme (Draw.io, Excalidraw, Mermaid), Einbettungen und Übersetzungen.

### Früher Enterprise, in LT4 frei
- **Berechtigungen pro Seite** (Seiten nur für bestimmte Personen, Gruppen, Rollen oder @everyone, [Anleitung](docs/lt4/seitenzugriff.md))
- **Zwei-Faktor-Anmeldung** (TOTP, Backup-Codes, Geräte verwalten, 2FA-Pflicht)
- **SSO** per OIDC (Discord, Google, Microsoft, eigene Anbieter), **LDAP-Login** und **SCIM 2.0** ([Anleitung](docs/lt4/scim.md))
- **Bases**: Datenbanken mit Tabelle, **Kanban** und **Kalender** (mit Uhrzeiten), Formel-Spalte, auch eingebettet in Seiten
- **Stundenplan und Dienstplan**: Wochenplan-Ansicht der Bases (Tage × Stunden oder Schichten), mit Vorlagen `/stundenplan` und `/dienstplan` ([Anleitung](docs/lt4/stundenplan.md))
- **Zeitleiste (Projektplan)**: Bases-Ansicht mit Balken, Meilensteinen, Abhängigkeiten, Gruppen und Zoom, Vorlage `/zeitleiste` ([Anleitung](docs/lt4/zeitleiste.md))
- **KI-Schreibassistent** (Claude, ChatGPT, Gemini) mit Freigabe für Gruppen/Personen
- **MCP-Schnittstelle** für KI-Werkzeuge ([Anleitung](docs/lt4/mcp.md)) und **API-Schlüssel**
- **Vorlagen** mit Variablen, **persönliche Bereiche**, **Bereich sperren** (Teilen/Export)
- **Ankündigungen** als Banner
- **Export** als Word (.docx), PDF über den Browser-Druck, **Import** aus Word, PDF und Confluence ([Anleitung](docs/lt4/confluence-import.md))
- **Seitenprüfung** (Seiten verifizieren), **Lesebestätigung**, **Audit-Log**, **Sicherheitseinstellungen**
- **Anhangsuche** (Inhalte von Anhängen durchsuchen)
- **Integrationen**: Vorschaukarten für GitHub und GitLab, auch ohne OAuth-App für öffentliche Repos ([Anleitung](docs/lt4/integrationen.md))
- **Link-Vorschauen**: eingefügte Links als Karte (Titel, Beschreibung, Bild) oder Erwähnung im Text ([Anleitung](docs/lt4/link-vorschau.md))

### Eigene LT4-Funktionen
- **Konten ohne E-Mail**: Beitrittslinks mit Registrierungscode, Anmeldung mit Benutzername, automatische Gruppenzuordnung
- **Eigene Rollen** mit Rangfolge und Einzelrechten, auch als Gruppen-Rollen ([Anleitung](docs/lt4/rollen.md))
- **Sicherungen aus der Oberfläche** mit Zeitplan und Wiederherstellung ([Anleitung](docs/lt4/sicherungen.md))
- **Notizen auf Seiten**: Klebezettel, privat, für den Bereich oder öffentlich ([Anleitung](docs/lt4/notizen.md))
- **Datei-Manager** für alle Dateien und Bilder, mit Verwendung, Vorschau, ZIP und Aufräumen ([Anleitung](docs/lt4/datei-manager.md))
- **Externer Speicher** (Nextcloud, Storage Box, S3, Dropbox, OneDrive, Google Drive, Server-Ordner) ([Anleitung](docs/lt4/externer-speicher.md))
- **Webhooks** für Discord und eigene Dienste mit HMAC-Signatur ([Anleitung](docs/lt4/webhooks.md))
- **Gastlinks**: öffentliche Links mit Ablaufdatum und Passwort ([Anleitung](docs/lt4/gastlinks.md))
- **Aufgaben** mit Zuweisung und Fälligkeit ([Anleitung](docs/lt4/aufgaben.md)) und **Abgaben** für Gruppenarbeit mit Frist und Sperre ([Anleitung](docs/lt4/abgaben.md))
- **Hausaufgaben-Kalender** für Klassen, Bereiche und einen selbst, mit Abhaken und Erinnerungen ([Anleitung](docs/lt4/hausaufgaben-kalender.md))
- **Seitenstatistik** und Liste veralteter Seiten ([Anleitung](docs/lt4/seitenstatistik.md))
- **Alte Seitenverläufe löschen**: einzeln, gesammelt oder automatisch ([Anleitung](docs/lt4/seitenverlauf-loeschen.md))
- **Themes** und freier Farbwähler im Editor
- **Offline-Lesen und App-Installation (PWA)** ([Anleitung](docs/lt4/offline-pwa.md))
- **Push-Benachrichtigungen** im Browser, als installierte App und in der Client-App (Windows, macOS, Linux, Android): Aufgaben, Feedback, Erwähnungen usw. kommen auch bei geschlossenem Tab an, mit Auswahl pro Person, Ruhezeiten und Sperrbildschirm-Schutz ([Anleitung](docs/lt4/push.md))
- **Präsentationsmodus live**: Seite als Folien zeigen, Umfragen und Timer laufen mit, Lehrkraft präsentiert und alle folgen auf ihren Geräten, inkl. Laserpointer ([Anleitung](docs/lt4/praesentation.md))
- **Vorlesen**: ganze Seite oder markierten Text von der Sprachausgabe des Browsers vorlesen lassen, mit Mitlese-Markierung, Geschwindigkeit und Stimmenwahl ([Anleitung](docs/lt4/vorlesen-sprachaufnahme.md))
- **Game-Icons** im Emoji-Wähler, Symbole für Spiele und Gaming von [game-icons.net](https://game-icons.net), CC BY 3.0 ([Anleitung](docs/lt4/game-icons.md))
- **Eigene Emojis** für den ganzen Arbeitsbereich, hochladbar in den Einstellungen ([Anleitung](docs/lt4/eigene-emojis.md))
- **Sticker** für den Freunde-Chat, hochladbar und in Gruppen sortiert ([Anleitung](docs/lt4/sticker.md))
- **Stream-Player** als Block: zeigt einen Livestream (Twitch, YouTube, Odysee, HLS) und, solange er offline ist, ein Video oder eine Nachricht ([Anleitung](docs/lt4/stream-player.md))
- **Server-Status für Spiele** als Block: zeigt live, ob ein Server läuft und wer spielt, auch auf öffentlichen Links. Für Minecraft (Java, Bedrock oder beide), Veloren, Terraria, Hytale, Palworld, 7 Days to Die und Counter-Strike ([Anleitung](docs/lt4/server-status.md))
- **Steckbrief**: Karten mit Bezeichnung und Wert für Setups, Server oder Personen, mit Vergleich alt/neu ([Anleitung](docs/lt4/steckbrief.md))
- **Mini-Game**: ein Spiel zum Spielen direkt auf der Seite ([Anleitung](docs/lt4/spiel-block.md))
- **Befehlsblöcke**: Minecraft-Befehle mit Vorschlägen und Prüfung schreiben und als Kette dokumentieren ([Anleitung](docs/lt4/befehlsblock.md))

### Lern- und Übungsblöcke für den Unterricht
Alle Blöcke lassen sich über das `/`-Menü einfügen. Antworten können pro Person, pro Gruppe, gemeinsam
oder gar nicht gespeichert werden; Schreibberechtigte sehen eine Ergebnisübersicht.

| Block | Wofür | Anleitung |
| --- | --- | --- |
| Lückentext | Texte mit Lücken und Wortliste | [lueckentext.md](docs/lt4/lueckentext.md) |
| Auswahlfragen | Single und Multiple Choice | [auswahlfragen.md](docs/lt4/auswahlfragen.md) |
| Zuordnen | Paare und Reihenfolgen per Drag & Drop | [zuordnen.md](docs/lt4/zuordnen.md) |
| Wort-Detektiv | Gesuchte Wörter (z. B. Fach- oder Fremdwörter) im Text anklicken und markieren | [wort-detektiv.md](docs/lt4/wort-detektiv.md) |
| Freitext | Offene Antworten mit Feedback und Punkten | [freitext.md](docs/lt4/freitext.md) |
| Sprachaufnahme | Mündliche Antworten (z. B. Aussprache, Vortrag) direkt im Browser aufnehmen und abgeben; Text zum Nachsprechen mit Vorlesen; Lehrkraft hört an, gibt Feedback und Punkte | [vorlesen-sprachaufnahme.md](docs/lt4/vorlesen-sprachaufnahme.md) |
| Peer-Feedback | Lernende bewerten Freitext-Antworten gegenseitig nach Kriterien, auf Wunsch anonym; die Lehrkraft verteilt und sieht alles | [peer-feedback.md](docs/lt4/peer-feedback.md) |
| Lernkarten | Karteikarten mit Wiederholung nach Lernstand | [lernkarten.md](docs/lt4/lernkarten.md) |
| Vokabel-/Fachwörtertrainer | Wortlisten eintippen, auswählen oder als Karteikarte lernen, mit Lektionen und Vorlesen | [vokabeltrainer.md](docs/lt4/vokabeltrainer.md) |
| Umfragen | Abstimmungen und Terminumfragen, auf Wunsch anonym | [umfragen.md](docs/lt4/umfragen.md) |
| Timer | Gemeinsamer Countdown für Arbeitsphasen | [timer.md](docs/lt4/timer.md) |
| Funktionen zeichnen | Funktionsplotter mit Schiebereglern, besonderen Punkten, Wertetabelle und Aufgabe „Funktionsterm bestimmen“ | [funktionen.md](docs/lt4/funktionen.md) |
| Geometrie | Konstruieren wie mit Zirkel und Lineal: Punkte, Strecken, Kreise, Vielecke, Winkel, Senkrechte, Spiegelungen; Punkte ziehen, Schritt-für-Schritt-Wiedergabe | [geometrie.md](docs/lt4/geometrie.md) |
| Code ausführen | Python (auch mit numpy und matplotlib), JavaScript, HTML/CSS, Blöcke (wie Scratch), C, C++ und Rust direkt im Browser, mit eigener Kopie für Schülerinnen und Schüler, Eingaben, Fehlerhinweisen und Aufgabe „erwartete Ausgabe“ | [code-ausfuehren.md](docs/lt4/code-ausfuehren.md), [code-sprachen.md](docs/lt4/code-sprachen.md) |
| Programmieraufgaben | Code-Block mit Testfällen (Eingaben, erwartete Ausgabe, Prüfcode), versteckten Tests, Musterlösung, Abgabe pro Person/Gruppe, „Alle prüfen“, Feedback und Punkten in der Notenübersicht | [programmieraufgaben.md](docs/lt4/programmieraufgaben.md) |
| Rechenaufgaben | Feste Aufgaben oder Zufallszahlen (jede Person eigene Zahlen), automatische Prüfung | [rechenaufgaben.md](docs/lt4/rechenaufgaben.md) |
| Schaltungssimulator | Stromkreise und Logikschaltungen live simulieren (Stromfluss, Messgeräte, 74xx-Bausteine, eigene Bausteine als Bibliothek), Aufgaben „Größe berechnen“, „Ausgang bestimmen“ und Wahrheitstabelle | [schaltungssimulator.md](docs/lt4/schaltungssimulator.md) |
| Netzwerk-Simulator | Netze aufbauen und konfigurieren (IPv4, DHCP, DNS, Routing), Konsole mit ping/tracert, Aufgaben zu Subnetting und Erreichbarkeit; erweitert mit VLANs und IPv6 | [netzwerk-simulator.md](docs/lt4/netzwerk-simulator.md) |
| Reaktionsgleichung | Gleichungen schön gesetzt, Atombilanz, automatisches Ausgleichen, molare Massen, Stoffmengen-Rechner und Aufgabe „Koeffizienten eintragen“ | [chemie-physik.md](docs/lt4/chemie-physik.md) |
| Molekül | Strukturformel aus Stoffliste, Name (PubChem) oder SMILES, mit Summenformel und molarer Masse; Aufgabe „Name“ oder „Summenformel“ | [chemie-physik.md](docs/lt4/chemie-physik.md) |
| Physik-Formel | Formelrechner mit Einheiten (jede Größe gesucht), Einheitenrechner, über 20 Formelvorlagen, Aufgaben mit Toleranz | [chemie-physik.md](docs/lt4/chemie-physik.md) |
| Periodensystem | Interaktiv mit Färbung nach Gruppen, Zustand oder Elektronegativität, Elektronenkonfiguration und Schalenmodell | [chemie-physik.md](docs/lt4/chemie-physik.md) |
| Kompetenzraster & Selbsteinschätzung | Kompetenzen mit Stufen („Ich kann …“), Selbsteinschätzung mit Verlauf, Einschätzung und Rückmeldung der Lehrkraft, Klassenübersicht und CSV | [kompetenzraster.md](docs/lt4/kompetenzraster.md) |
| Sitzplan & Anwesenheit | Sitzplan zum Ziehen, Anwesenheit pro Tag mit Auswertung und CSV, Zufallsgruppen und „zufällige Person“ | [sitzplan-anwesenheit.md](docs/lt4/sitzplan-anwesenheit.md) |
| Notenblock-Musik | Musik mit Minecraft-Notenblöcken komponieren, abspielen und als Bauplan mit Verstärkern ansehen, `.nbs`-Import/-Export, WAV-Export | [notenblock-musik.md](docs/lt4/notenblock-musik.md) |
| Whiteboard | Gemeinsames Live-Zeichnen | [whiteboard.md](docs/lt4/whiteboard.md) |
| Redstone-Simulator | Redstone-Schaltungen in 2D und 3D bauen und simulieren, mit Einzelschritten, Beispielen und Materialliste | [redstone-simulator.md](docs/lt4/redstone-simulator.md) |
| Mindmap | Gemeinsam live Ideen sammeln: Punkte per Tastatur oder Ziehen anlegen und ordnen, Farben, Einklappen, drei Anordnungen, Gliederung einfügen, Export als PNG/SVG | [mindmap.md](docs/lt4/mindmap.md) |

**Lernpfade** schalten die Unterseiten einer Seite nacheinander frei: der nächste Schritt öffnet sich erst,
wenn die Aufgaben davor geschafft sind (Mindestpunktzahl, alles bearbeitet oder „Erledigt“), mit Fortschritt
für die Lehrkraft und Freischalten von Hand ([Anleitung](docs/lt4/lernpfade.md)).

Der **Prüfungsmodus** schaltet eine Seite für eine feste Zeit frei: Warteseite vor dem Start, Restzeit-Anzeige,
automatische Abgabe nach Ablauf, Lösungen und andere Seiten während der Prüfung gesperrt, Zusatzzeit pro Person
und Ergebnisse erst nach Freigabe ([Anleitung](docs/lt4/pruefungsmodus.md)).

Die **Notenübersicht** sammelt die Punkte aller Aufgabenblöcke eines Bereichs pro Person oder Gruppe,
mit Notenschlüssel und CSV-Export ([Anleitung](docs/lt4/notenuebersicht.md)).

## Client-App (Windows, Linux, macOS, Android, iPad)

Die LT4-Docs Client-App (Tauri 2) funktioniert **komplett ohne Internet und ohne Konto** als lokales
Notizbuch, mit App-Sperre per Muster, PIN oder Passwort und auf Wunsch Fingerabdruck, Windows Hello
oder Touch ID. Ab Version 0.22.0 aktualisiert sie sich selbst. Seiten lassen sich als `.lt4docs`
(verlustfrei), Markdown, Word, PDF und Excel exportieren und auf einen LT4-Server hochladen.

- Download ohne Login: [Releases › client-latest](https://github.com/Lolotron4/Docmost-LT4-Fork/releases/tag/client-latest)
- Anleitung: [docs/lt4/client-app.md](docs/lt4/client-app.md), Dateiformat: [docs/lt4/lt4docs-format.md](docs/lt4/lt4docs-format.md)

## Installation (Docker)

Am einfachsten mit dem fertigen Image aus der GitHub Container Registry und
[`docker-compose.lt4.yml`](docker-compose.lt4.yml), z. B. als Git-Stack in Portainer:

1. Stack aus diesem Repository anlegen, Compose-Pfad `docker-compose.lt4.yml`.
2. Mindestens diese Variablen setzen: `APP_SECRET` (min. 32 Zeichen), `DB_PASSWORD` (nur Buchstaben und Ziffern),
   `APP_URL` und `DATA_DIR`. Alle weiteren Variablen sind oben in der Compose-Datei erklärt.
3. Starten. Das Image `ghcr.io/lolotron4/lt4-docs_a_docmost-fork:main` wird geladen, nicht auf dem Server gebaut.

LT4-Docs erwartet einen Reverse-Proxy (z. B. Nginx Proxy Manager) im externen Netz `PROXY_NETWORK`.
Details, Test-Images für Branches und Bauen auf dem eigenen Server: [docs/lt4/schnelles-deployment.md](docs/lt4/schnelles-deployment.md).

Für die Entwicklung gilt die [Docmost-Entwicklungsdokumentation](https://docmost.com/docs/self-hosting/development).
Eigener LT4-Code liegt in `apps/server/src/lt4`, `apps/client/src/lt4`, `apps/client-app` und `packages/editor-ext`.

## Lizenz

LT4-Docs steht wie der Docmost-Kern unter der [AGPL-3.0](LICENSE). Alle LT4-Erweiterungen sind
eigenständige Implementierungen und enthalten keinen Code aus der Docmost Enterprise Edition.

## Danke

An das [Docmost-Team](https://github.com/docmost/docmost) für den freien Kern, auf dem dieses Projekt aufbaut.
