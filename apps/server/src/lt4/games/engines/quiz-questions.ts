// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eingebaute Fragen für das Quizduell. Je Zeile: deutsch | englisch, jeweils Frage; richtig; falsch …
// Steht nur ein Teil da, gilt er für beide Sprachen.
const RAW: Record<string, string> = {
  it: `Wie viele Bits hat eine IPv4-Adresse?;32;16;64;128 | How many bits does an IPv4 address have?;32;16;64;128
Wie viele Bits hat eine IPv6-Adresse?;128;32;64;256 | How many bits does an IPv6 address have?;128;32;64;256
Welche Subnetzmaske gehört zu /24?;255.255.255.0;255.255.0.0;255.0.0.0;255.255.255.128 | Which subnet mask belongs to /24?;255.255.255.0;255.255.0.0;255.0.0.0;255.255.255.128
Wie viele nutzbare Hosts hat ein /26-Netz?;62;64;30;126 | How many usable hosts does a /26 network have?;62;64;30;126
Wie viele nutzbare Hosts hat ein /30-Netz?;2;4;6;1 | How many usable hosts does a /30 network have?;2;4;6;1
Welcher Port ist der Standard für HTTPS?;443;80;22;8080 | Which port is the default for HTTPS?;443;80;22;8080
Welcher Port ist der Standard für SSH?;22;21;23;25 | Which port is the default for SSH?;22;21;23;25
Welcher Port ist der Standard für DNS?;53;67;80;110 | Which port is the default for DNS?;53;67;80;110
Was übersetzt DNS?;Namen in IP-Adressen;MAC-Adressen in Namen;Dateien in Pakete;IPv4 in Binärzahlen | What does DNS translate?;Names into IP addresses;MAC addresses into names;Files into packets;IPv4 into binary numbers
Wozu dient DHCP?;IP-Adressen automatisch vergeben;Dateien übertragen;Webseiten verschlüsseln;E-Mails abholen | What is DHCP for?;Assigning IP addresses automatically;Transferring files;Encrypting websites;Fetching emails
Auf welcher OSI-Schicht arbeitet ein Router hauptsächlich?;Schicht 3;Schicht 1;Schicht 2;Schicht 7 | On which OSI layer does a router mainly work?;Layer 3;Layer 1;Layer 2;Layer 7
Womit entscheidet ein einfacher Switch, wohin ein Rahmen geht?;MAC-Adresse;IP-Adresse;Port-Nummer;Domainname | What does a simple switch use to forward a frame?;MAC address;IP address;Port number;Domain name
Welcher Bereich ist privat (RFC 1918)?;192.168.0.0/16;8.8.8.0/24;193.168.0.0/16;172.64.0.0/12 | Which range is private (RFC 1918)?;192.168.0.0/16;8.8.8.0/24;193.168.0.0/16;172.64.0.0/12
Was ist 127.0.0.1?;Der eigene Rechner (Loopback);Der Router;Eine Broadcast-Adresse;Der DNS-Server | What is 127.0.0.1?;Your own computer (loopback);The router;A broadcast address;The DNS server
Welches Protokoll baut eine Verbindung auf und bestätigt Pakete?;TCP;UDP;ICMP;ARP | Which protocol sets up a connection and acknowledges packets?;TCP;UDP;ICMP;ARP
Welches Protokoll nutzt der Befehl „ping“?;ICMP;TCP;FTP;SMTP | Which protocol does the “ping” command use?;ICMP;TCP;FTP;SMTP
Was ermittelt ARP in einem IPv4-Netz?;Die MAC-Adresse zu einer IP-Adresse;Den Namen zu einer IP-Adresse;Den kürzesten Weg;Die Subnetzmaske | What does ARP find in an IPv4 network?;The MAC address for an IP address;The name for an IP address;The shortest path;The subnet mask
Wie viele Werte passen in ein Byte?;256;128;255;512 | How many values fit into one byte?;256;128;255;512
Welche Dezimalzahl ist 1010 binär?;10;8;12;5 | Which decimal number is binary 1010?;10;8;12;5
Welche Dezimalzahl ist FF hexadezimal?;255;256;240;15 | Which decimal number is hexadecimal FF?;255;256;240;15
Wofür steht RAM?;Random Access Memory;Read Access Mode;Rapid Array Module;Remote Access Machine | What does RAM stand for?;Random Access Memory;Read Access Mode;Rapid Array Module;Remote Access Machine
Welcher Speicher verliert ohne Strom seinen Inhalt?;Arbeitsspeicher (RAM);SSD;USB-Stick;Festplatte | Which memory loses its content without power?;Main memory (RAM);SSD;USB stick;Hard drive
Welches RAID spiegelt die Daten auf zwei Platten?;RAID 1;RAID 0;RAID 5;JBOD | Which RAID mirrors data on two drives?;RAID 1;RAID 0;RAID 5;JBOD
Welches RAID bietet keine Ausfallsicherheit?;RAID 0;RAID 1;RAID 5;RAID 6 | Which RAID offers no redundancy?;RAID 0;RAID 1;RAID 5;RAID 6
Mit welchem SQL-Befehl liest man Daten?;SELECT;INSERT;UPDATE;DROP | Which SQL command reads data?;SELECT;INSERT;UPDATE;DROP
Was ist Phishing?;Betrug mit gefälschten Nachrichten;Ein Verschlüsselungsverfahren;Ein Netzwerkkabel;Eine Programmiersprache | What is phishing?;Fraud with fake messages;An encryption method;A network cable;A programming language
Welche Formel ist das Ohmsche Gesetz?;U = R · I;P = U · I;R = U · I;I = U · R | Which formula is Ohm's law?;V = R · I;P = V · I;R = V · I;I = V · R
Welches Gatter liefert nur 1, wenn beide Eingänge 1 sind?;UND;ODER;NICHT;NOR | Which gate outputs 1 only if both inputs are 1?;AND;OR;NOT;NOR
Welche Farbe hat bei T568B die erste Ader?;Weiß-Orange;Weiß-Grün;Blau;Braun | What color is the first wire with T568B?;White-orange;White-green;Blue;Brown
Wie lang darf eine Kupfer-Netzwerkstrecke (Cat 5e) höchstens sein?;100 m;10 m;500 m;1 km | How long may a copper network link (Cat 5e) be at most?;100 m;10 m;500 m;1 km`,
  general: `Welches ist der größte Planet im Sonnensystem?;Jupiter;Saturn;Erde;Neptun | Which is the largest planet in the solar system?;Jupiter;Saturn;Earth;Neptune
Wie viele Bundesländer hat Deutschland?;16;14;15;18 | How many federal states does Germany have?;16;14;15;18
Wie heißt die Hauptstadt von Australien?;Canberra;Sydney;Melbourne;Perth | What is the capital of Australia?;Canberra;Sydney;Melbourne;Perth
Wie heißt die Hauptstadt von Kanada?;Ottawa;Toronto;Montreal;Vancouver | What is the capital of Canada?;Ottawa;Toronto;Montreal;Vancouver
Wann fiel die Berliner Mauer?;1989;1987;1990;1991 | When did the Berlin Wall fall?;1989;1987;1990;1991
Wer malte die Mona Lisa?;Leonardo da Vinci;Michelangelo;Raffael;Rembrandt | Who painted the Mona Lisa?;Leonardo da Vinci;Michelangelo;Raphael;Rembrandt
Welcher Ozean ist der größte?;Pazifik;Atlantik;Indischer Ozean;Arktischer Ozean | Which ocean is the largest?;Pacific;Atlantic;Indian Ocean;Arctic Ocean
Wie viele Beine hat eine Spinne?;8;6;10;12 | How many legs does a spider have?;8;6;10;12
Welches Tier ist das größte der Welt?;Blauwal;Elefant;Walhai;Giraffe | Which animal is the largest in the world?;Blue whale;Elephant;Whale shark;Giraffe
Welches Land hat die Form eines Stiefels?;Italien;Spanien;Griechenland;Portugal | Which country is shaped like a boot?;Italy;Spain;Greece;Portugal
Wie viele Tasten hat ein normales Klavier?;88;76;92;100 | How many keys does a standard piano have?;88;76;92;100
Wie viele Spielende stehen beim Fußball pro Team auf dem Feld?;11;10;9;12 | How many players per team are on the field in football?;11;10;9;12
In welchem Jahr landeten Menschen zum ersten Mal auf dem Mond?;1969;1959;1972;1965 | In which year did humans first land on the Moon?;1969;1959;1972;1965
Welcher Berg ist der höchste über dem Meeresspiegel?;Mount Everest;K2;Mont Blanc;Kilimandscharo | Which mountain is the highest above sea level?;Mount Everest;K2;Mont Blanc;Kilimanjaro
Welcher Berg ist der höchste in Deutschland?;Zugspitze;Watzmann;Brocken;Feldberg | Which mountain is the highest in Germany?;Zugspitze;Watzmann;Brocken;Feldberg
Wer schrieb „Faust“?;Goethe;Schiller;Kafka;Lessing | Who wrote “Faust”?;Goethe;Schiller;Kafka;Lessing
Welche Farbe entsteht aus Blau und Gelb beim Malen?;Grün;Orange;Lila;Braun | Which color do blue and yellow paint make?;Green;Orange;Purple;Brown
Wie viele Kontinente gibt es nach der Einteilung mit getrenntem Nord- und Südamerika?;7;5;6;8 | How many continents are there if North and South America count separately?;7;5;6;8
In welcher Stadt steht der Eiffelturm?;Paris;London;Rom;Brüssel | In which city is the Eiffel Tower?;Paris;London;Rome;Brussels
Welche Währung gilt in Japan?;Yen;Won;Yuan;Dollar | Which currency is used in Japan?;Yen;Won;Yuan;Dollar
Wie viele Farben hat die deutsche Flagge?;3;2;4;5 | How many colors does the German flag have?;3;2;4;5
Woraus wird Tofu gemacht?;Sojabohnen;Milch;Weizen;Reis | What is tofu made from?;Soybeans;Milk;Wheat;Rice
Welches Instrument hat normalerweise vier Saiten?;Geige;Gitarre;Harfe;Klavier | Which instrument normally has four strings?;Violin;Guitar;Harp;Piano
Welches Meer liegt zwischen Europa und Afrika?;Mittelmeer;Ostsee;Schwarzes Meer;Nordsee | Which sea lies between Europe and Africa?;Mediterranean Sea;Baltic Sea;Black Sea;North Sea
Wie viele Tage hat ein Schaltjahr?;366;365;364;367 | How many days does a leap year have?;366;365;364;367`,
  science: `Welches Element hat das Zeichen O?;Sauerstoff;Gold;Osmium;Silber | Which element has the symbol O?;Oxygen;Gold;Osmium;Silver
Welches Element hat das Zeichen Fe?;Eisen;Fluor;Blei;Francium | Which element has the symbol Fe?;Iron;Fluorine;Lead;Francium
Welches Element hat das Zeichen Na?;Natrium;Stickstoff;Nickel;Neon | Which element has the symbol Na?;Sodium;Nitrogen;Nickel;Neon
Welche Formel hat Wasser?;H₂O;CO₂;O₂;H₂O₂ | What is the formula of water?;H₂O;CO₂;O₂;H₂O₂
Bei wie viel Grad Celsius kocht Wasser auf Meereshöhe?;100;90;80;120 | At how many degrees Celsius does water boil at sea level?;100;90;80;120
Welches Gas hat den größten Anteil an der Luft?;Stickstoff;Sauerstoff;Kohlendioxid;Argon | Which gas makes up most of the air?;Nitrogen;Oxygen;Carbon dioxide;Argon
Welche Einheit hat die Kraft?;Newton;Joule;Watt;Pascal | What is the unit of force?;Newton;Joule;Watt;Pascal
Welche Einheit hat die Leistung?;Watt;Volt;Joule;Ampere | What is the unit of power?;Watt;Volt;Joule;Ampere
Welche Einheit hat der elektrische Widerstand?;Ohm;Volt;Ampere;Farad | What is the unit of electrical resistance?;Ohm;Volt;Ampere;Farad
Wie schnell ist Licht im Vakuum ungefähr?;300.000 km/s;30.000 km/s;3.000 km/s;1.000 km/s | About how fast is light in a vacuum?;300,000 km/s;30,000 km/s;3,000 km/s;1,000 km/s
Wie groß ist die Winkelsumme im Dreieck?;180°;90°;360°;270° | What is the sum of the angles in a triangle?;180°;90°;360°;270°
Was ist 12 · 12?;144;124;132;156 | What is 12 · 12?;144;124;132;156
Was ist die Wurzel aus 169?;13;12;14;17 | What is the square root of 169?;13;12;14;17
Was ist 2 hoch 10?;1024;512;1000;2048 | What is 2 to the power of 10?;1024;512;1000;2048
Was sind 15 % von 200?;30;15;35;45 | What is 15 % of 200?;30;15;35;45
Welche Zahl ist eine Primzahl?;17;15;21;27 | Which number is a prime number?;17;15;21;27
Welche Zahl ist keine Primzahl?;51;53;47;59 | Which number is not a prime number?;51;53;47;59
Wie heißt die längste Seite im rechtwinkligen Dreieck?;Hypotenuse;Ankathete;Gegenkathete;Höhe | What is the longest side of a right triangle called?;Hypotenuse;Adjacent;Opposite;Height
Womit berechnet man die Fläche eines Kreises?;π · r²;2 · π · r;π · d;r² | How do you calculate the area of a circle?;π · r²;2 · π · r;π · d;r²
Was ist 3/4 als Prozent?;75 %;34 %;70 %;80 % | What is 3/4 as a percentage?;75 %;34 %;70 %;80 %
Welches Organ pumpt das Blut durch den Körper?;Herz;Lunge;Leber;Niere | Which organ pumps blood through the body?;Heart;Lung;Liver;Kidney
Was brauchen Pflanzen für die Fotosynthese aus der Luft?;Kohlendioxid;Stickstoff;Helium;Methan | What do plants need from the air for photosynthesis?;Carbon dioxide;Nitrogen;Helium;Methane
Welcher Planet ist der Sonne am nächsten?;Merkur;Venus;Mars;Erde | Which planet is closest to the Sun?;Mercury;Venus;Mars;Earth
Was misst ein Barometer?;Luftdruck;Temperatur;Windstärke;Luftfeuchte | What does a barometer measure?;Air pressure;Temperature;Wind speed;Humidity`,
};

export interface QuizItem {
  q: string;
  /** Antworten, noch in fester Reihenfolge */
  o: string[];
  /** Nummern der richtigen Antworten */
  c: number[];
  /** Erklärung zur Lösung */
  e?: string;
}
const parse = (text: string): QuizItem => {
  const [q, ...o] = text.split(';').map((x) => x.trim());
  return { q, o, c: [0] };
};
export const QUIZ_TOPICS = Object.keys(RAW);
export function builtInQuestions(topic: string, lang: string): QuizItem[] {
  const topics = topic === 'mixed' ? QUIZ_TOPICS : [topic];
  return topics.flatMap((k) => RAW[k].split('\n').map((line) => parse(line.split(' | ')[lang === 'en' ? 1 : 0])));
}
