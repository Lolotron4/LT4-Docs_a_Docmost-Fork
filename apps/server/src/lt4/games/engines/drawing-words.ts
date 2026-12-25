// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Wörter für "Malen und Raten": Dinge, die sich zeichnen lassen.
const list = (s: string) => s.split(/[,\n]/).map((w) => w.trim()).filter(Boolean);

export const DRAWING_WORDS: Record<string, Record<string, string[]>> = {
  mixed: {
    de: list(`Achterbahn, Adler, Ampel, Angel, Apfel, Autobahn, Badewanne, Bagger, Ballon, Banane, Baumhaus, Berg, Biene, Bleistift, Blitz,
Blumentopf, Brille, Brücke, Burg, Bus, Clown, Dinosaurier, Drachen, Dusche, Eichhörnchen, Eimer, Einkaufswagen, Eisbär, Eistüte, Elefant, Ente,
Erdbeere, Eule, Fahrrad, Fallschirm, Fenster, Fernglas, Feuerwehr, Fisch, Flasche, Flugzeug, Frosch, Fußball, Gabel, Geist, Geschenk, Gewitter, Giraffe,
Gitarre, Glühbirne, Hai, Hamburger, Hammer, Hängematte, Haus, Herz, Hubschrauber, Hund, Igel, Insel, Kaktus, Kamel, Kamera, Kamin, Känguru, Karotte,
Katze, Kerze, Kirsche, Klavier, Koffer, Kran, Krokodil, Krone, Kuchen, Kuh, Lagerfeuer, Leiter, Leuchtturm, Löffel, Löwe, Lupe, Marienkäfer, Mond, Motorrad,
Mülleimer, Nase, Osterei, Palme, Papagei, Pferd, Pfannkuchen, Pilz, Pinguin, Pirat, Pizza, Pyramide, Rakete, Regenbogen, Regenschirm, Rucksack, Rutsche,
Schaf, Schal, Schaukel, Schere, Schiff, Schildkröte, Schlange, Schloss, Schlüssel, Schmetterling, Schnecke, Schneemann, Schuh, Schwein, Schwert, Segelboot,
Sofa, Sonne, Sonnenblume, Spiegelei, Spinne, Stern, Stuhl, Tannenbaum, Tasse, Teddybär, Telefon, Tiger, Tisch, Tomate, Traktor, Treppe, Trommel, U-Boot,
Uhr, Vogel, Vulkan, Wal, Wecker, Weihnachtsmann, Weintrauben, Windmühle, Wolke, Würfel, Zahnbürste, Zauberer, Zebra, Zelt, Zirkus, Zitrone, Zug`),
    en: list(`roller coaster, eagle, traffic light, fishing rod, apple, motorway, bathtub, excavator, balloon, banana, tree house, mountain, bee, pencil, lightning,
flowerpot, glasses, bridge, castle, bus, clown, dinosaur, kite, shower, squirrel, bucket, shopping cart, polar bear, ice cream, elephant, duck, strawberry, owl,
bicycle, parachute, window, binoculars, fire engine, fish, bottle, airplane, frog, football, fork, ghost, present, thunderstorm, giraffe, guitar, light bulb,
shark, hamburger, hammer, hammock, house, heart, helicopter, dog, hedgehog, island, cactus, camel, camera, fireplace, kangaroo, carrot, cat, candle, cherry,
piano, suitcase, crane, crocodile, crown, cake, cow, campfire, ladder, lighthouse, spoon, lion, magnifying glass, ladybird, moon, motorcycle, dustbin, nose,
Easter egg, palm tree, parrot, horse, pancake, mushroom, penguin, pirate, pizza, pyramid, rocket, rainbow, umbrella, backpack, slide, sheep, scarf, swing,
scissors, ship, turtle, snake, key, butterfly, snail, snowman, shoe, pig, sword, sailing boat, sofa, sun, sunflower, fried egg, spider, star, chair,
fir tree, cup, teddy bear, telephone, tiger, table, tomato, tractor, stairs, drum, submarine, clock, bird, volcano, whale, alarm clock, Santa Claus, grapes,
windmill, cloud, dice, toothbrush, wizard, zebra, tent, circus, lemon, train`),
  },
  it: {
    de: list(`Akku, Antenne, App, Batterie, Beamer, Bildschirm, Cloud, CD, Datenbank, Diskette, Drohne, Drucker, Emoji, Fernbedienung, Festplatte, Firewall, Funkmast,
Gamepad, Glasfaser, Grafikkarte, Handy, Headset, Joystick, Kabelsalat, Kopfhörer, Ladekabel, Laptop, Lautsprecher, Lüfter, Maus, Mauszeiger, Mikrofon, Mikroskop,
Netzwerkkabel, Ordner, Papierkorb, Passwort, Pixel, Prozessor, QR-Code, Roboter, Router, Satellit, Scanner, Schaltung, Schloss, Server, Serverschrank,
Smartwatch, Spam, Steckdose, Stecker, Stromausfall, Switch, Tablet, Taschenrechner, Tastatur, Trojaner, USB-Stick, Videokonferenz, Virus, Webcam, Widerstand,
WLAN, Würfel, Zahnrad, 3D-Drucker, Lötkolben, Schraubenzieher, Kondensator, Leuchtdiode, Überwachungskamera, Bluetooth, Download, Update, Hacker`),
    en: list(`rechargeable battery, antenna, app, battery, projector, screen, cloud, CD, database, floppy disk, drone, printer, emoji, remote control, hard drive, firewall,
radio mast, gamepad, fiber optics, graphics card, mobile phone, headset, joystick, headphones, charging cable, laptop, loudspeaker, fan, mouse, cursor, microphone,
microscope, network cable, folder, recycle bin, password, pixel, processor, QR code, robot, router, satellite, scanner, circuit, padlock, server, server rack,
smartwatch, spam, socket, plug, power cut, switch, tablet, calculator, keyboard, Trojan horse, USB stick, video conference, virus, webcam, resistor, Wi-Fi, gear,
3D printer, soldering iron, screwdriver, capacitor, light-emitting diode, security camera, Bluetooth, download, update, hacker`),
  },
};
