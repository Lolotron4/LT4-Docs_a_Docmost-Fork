// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Sätze für die Geheimschrift: alte Sprichwörter (gemeinfrei) und eigene Sätze über Computer.
export const CIPHER_TEXTS: Record<'de' | 'en', Record<'sayings' | 'it', string[]>> = {
  de: {
    sayings: [
      'Der Apfel fällt nicht weit vom Stamm', 'Wer anderen eine Grube gräbt, fällt selbst hinein', 'Morgenstund hat Gold im Mund', 'Viele Köche verderben den Brei',
      'Lügen haben kurze Beine', 'Übung macht den Meister', 'Wer zuletzt lacht, lacht am besten', 'Es ist noch kein Meister vom Himmel gefallen', 'Stille Wasser sind tief',
      'Aller guten Dinge sind drei', 'Wo ein Wille ist, ist auch ein Weg', 'Man soll den Tag nicht vor dem Abend loben', 'Einem geschenkten Gaul schaut man nicht ins Maul',
      'Was du heute kannst besorgen, das verschiebe nicht auf morgen', 'Kleider machen Leute', 'Der frühe Vogel fängt den Wurm', 'Wer im Glashaus sitzt, soll nicht mit Steinen werfen',
      'Gut Ding will Weile haben', 'Steter Tropfen höhlt den Stein', 'Wie man in den Wald hineinruft, so schallt es heraus', 'Reden ist Silber, Schweigen ist Gold',
      'Hunde, die bellen, beißen nicht', 'Wenn zwei sich streiten, freut sich der Dritte', 'Der Krug geht so lange zum Brunnen, bis er bricht', 'Eine Schwalbe macht noch keinen Sommer',
      'Wer nicht wagt, der nicht gewinnt', 'Aus den Augen, aus dem Sinn', 'Auch ein blindes Huhn findet einmal ein Korn', 'Alte Liebe rostet nicht', 'Erst die Arbeit, dann das Vergnügen',
    ],
    it: [
      'Ein gutes Passwort ist lang und wird nur einmal verwendet', 'Ohne Datensicherung ist jeder Fehler doppelt teuer', 'Ein Switch verbindet Geräte im selben Netzwerk',
      'Der Router leitet Pakete in andere Netze weiter', 'Ein Byte besteht aus acht Bits', 'Hast du es schon mit einem Neustart versucht', 'Der Prozessor führt Befehle nacheinander aus',
      'Nach dem Ausschalten vergisst der Arbeitsspeicher alles', 'Eine Firewall entscheidet, welche Pakete durchkommen', 'Der Namensdienst übersetzt Namen in Adressen',
      'Zuerst den Fehler finden, dann den Fehler beheben', 'Jedes Programm hat mindestens einen Fehler', 'Offene Ports sind wie offene Fenster', 'Updates schliessen bekannte Lücken',
      'Gute Kommentare erklären das Warum und nicht das Was', 'Im Binärsystem gibt es nur zwei Ziffern', 'Ein sauberes Kabel spart eine Stunde Fehlersuche', 'Verschlüsselung schützt Daten vor neugierigen Blicken',
    ],
  },
  en: {
    sayings: [
      'Actions speak louder than words', 'The early bird catches the worm', 'Too many cooks spoil the broth', 'Practice makes perfect', 'A rolling stone gathers no moss',
      'Do not count your chickens before they are hatched', 'When in Rome, do as the Romans do', 'Every cloud has a silver lining', 'Better late than never', 'Where there is smoke, there is fire',
      'You cannot judge a book by its cover', 'All that glitters is not gold', 'Birds of a feather flock together', 'Curiosity killed the cat', 'Still waters run deep', 'The pen is mightier than the sword',
      'Where there is a will, there is a way', 'People in glass houses should not throw stones', 'Do not bite the hand that feeds you', 'A chain is only as strong as its weakest link',
      'Strike while the iron is hot', 'Two heads are better than one', 'Many hands make light work', 'Do not put all your eggs in one basket', 'Rome was not built in a day',
    ],
    it: [
      'A good password is long and used only once', 'Without a backup every mistake costs twice', 'A switch connects devices in the same network', 'The router forwards packets to other networks',
      'One byte consists of eight bits', 'Have you tried turning it off and on again', 'Main memory forgets everything when the power is gone', 'A firewall decides which packets may pass',
      'First find the bug, then fix the bug', 'Every program has at least one bug', 'Open ports are like open windows', 'Updates close known holes', 'Good comments explain why and not what',
      'There are only two digits in the binary system', 'Encryption protects data from curious eyes', 'A name server turns names into addresses',
    ],
  },
};
