// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Namen und Schlagzeilen für "Rotes Telefon", deutsch und englisch.
type Text = { de: string; en: string };
const x = (de: string, en: string): Text => ({ de, en });

export const PHONE_NAMES: Record<string, Text> = {
  can: x("Kanada", "Canada"), mex: x("Mexiko", "Mexico"), cuba: x("Kuba", "Cuba"), cam: x("Mittelamerika", "Central America"), ven: x("Venezuela und Kolumbien", "Venezuela and Colombia"),
  bra: x("Brasilien", "Brazil"), chi: x("Chile und Peru", "Chile and Peru"), arg: x("Argentinien", "Argentina"),
  uk: x("Großbritannien", "United Kingdom"), fra: x("Frankreich und Benelux", "France and Benelux"), frg: x("Westdeutschland", "West Germany"), gdr: x("DDR", "East Germany"),
  pol: x("Polen und Tschechoslowakei", "Poland and Czechoslovakia"), bal: x("Ungarn, Rumänien, Bulgarien", "Hungary, Romania, Bulgaria"), yug: x("Jugoslawien", "Yugoslavia"), ita: x("Italien", "Italy"),
  ibe: x("Spanien und Portugal", "Spain and Portugal"), nor: x("Norwegen, Dänemark, Island", "Norway, Denmark, Iceland"), tur: x("Türkei und Griechenland", "Turkey and Greece"),
  egy: x("Ägypten", "Egypt"), irq: x("Irak und Syrien", "Iraq and Syria"), irn: x("Iran", "Iran"), sau: x("Arabische Halbinsel", "Arabian Peninsula"), afg: x("Afghanistan", "Afghanistan"),
  alg: x("Nordafrika", "North Africa"), nig: x("Westafrika", "West Africa"), eth: x("Ostafrika", "East Africa"), con: x("Kongo", "Congo"), ang: x("Angola und Mosambik", "Angola and Mozambique"), zaf: x("Südafrika", "South Africa"),
  pak: x("Pakistan", "Pakistan"), ind: x("Indien", "India"), chn: x("China", "China"), prk: x("Nordkorea", "North Korea"), kor: x("Südkorea", "South Korea"), jpn: x("Japan", "Japan"),
  vie: x("Vietnam, Laos, Kambodscha", "Vietnam, Laos, Cambodia"), tha: x("Thailand und Malaysia", "Thailand and Malaysia"), ino: x("Indonesien", "Indonesia"), phi: x("Philippinen", "Philippines"), aus: x("Australien und Neuseeland", "Australia and New Zealand"),
  america: x("Amerika", "Americas"), europe: x("Europa", "Europe"), orient: x("Naher Osten", "Middle East"), africa: x("Afrika", "Africa"), asia: x("Asien und Pazifik", "Asia and Pacific"),
  newyork: x("New York", "New York"), losangeles: x("Los Angeles", "Los Angeles"), chicago: x("Chicago", "Chicago"), washington: x("Washington", "Washington"), houston: x("Houston", "Houston"),
  sanfrancisco: x("San Francisco", "San Francisco"), miami: x("Miami", "Miami"), seattle: x("Seattle", "Seattle"),
  moscow: x("Moskau", "Moscow"), leningrad: x("Leningrad", "Leningrad"), kiev: x("Kiew", "Kyiv"), tashkent: x("Taschkent", "Tashkent"), sverdlovsk: x("Swerdlowsk", "Sverdlovsk"), novosibirsk: x("Nowosibirsk", "Novosibirsk"),
  minsk: x("Minsk", "Minsk"), vladivostok: x("Wladiwostok", "Vladivostok"),
  silo1: x("Basis Nord", "Base North"), silo2: x("Basis West", "Base West"), silo3: x("Basis Mitte", "Base Center"), silo4: x("Basis Ost", "Base East"),
  satellite: x("Erster Satellit", "First satellite"), animal: x("Tier im All", "Animal in space"), orbit: x("Mensch im All", "Human in space"), walk: x("Weltraumspaziergang", "Spacewalk"),
  moon: x("Mondlandung", "Moon landing"), station: x("Raumstation", "Space station"), shuttle: x("Raumfähre", "Space shuttle"),
};

/** Schlagzeile und was sie im Spiel bewirkt. Beide Lager sind gleich nüchtern beschrieben. */
export const PHONE_NEWS: Record<string, { title: Text; text: Text }> = {
  airlift: { title: x("Luftbrücke nach Berlin", "Airlift to Berlin"), text: x("Westdeutschland ist Brennpunkt, Spannung +6.", "West Germany is a hot spot, tension +6.") },
  korea: { title: x("Krieg in Korea", "War in Korea"), text: x("Südkorea ist Brennpunkt, Spannung +8.", "South Korea is a hot spot, tension +8.") },
  marshall: { title: x("Aufbauhilfe für Westeuropa", "Recovery aid for Western Europe"), text: x("Frankreich und Italien rücken einen Schritt zu den USA.", "France and Italy move one step towards the USA.") },
  pact: { title: x("Der Ostblock schließt ein Bündnis", "The Eastern Bloc forms an alliance"), text: x("Polen und Ungarn rücken einen Schritt zur UdSSR.", "Poland and Hungary move one step towards the USSR.") },
  tehran: { title: x("Machtkampf in Teheran", "Power struggle in Tehran"), text: x("Der Iran löst sich einen Schritt und ist Brennpunkt.", "Iran moves one step towards neutral and is a hot spot.") },
  budapest: { title: x("Aufstand in Budapest", "Uprising in Budapest"), text: x("Ungarn rückt einen Schritt zu den USA und ist Brennpunkt, Spannung +4.", "Hungary moves one step towards the USA and is a hot spot, tension +4.") },
  suez: { title: x("Streit um den Suezkanal", "Dispute over the Suez Canal"), text: x("Ägypten rückt einen Schritt zur UdSSR und ist Brennpunkt, Spannung +4.", "Egypt moves one step towards the USSR and is a hot spot, tension +4.") },
  bandung: { title: x("Die Blockfreien treffen sich", "The non-aligned countries meet"), text: x("Indien, Jugoslawien und Indonesien rücken einen Schritt zur Mitte.", "India, Yugoslavia and Indonesia move one step towards neutral.") },
  race: { title: x("Weltraumfieber", "Space fever"), text: x("Das Weltraumprogramm kostet in dieser Runde 1 weniger.", "The space program costs 1 less this round.") },
  havana: { title: x("Revolution in Havanna", "Revolution in Havana"), text: x("Kuba rückt zwei Schritte zur UdSSR und ist Brennpunkt, Spannung +5.", "Cuba moves two steps towards the USSR and is a hot spot, tension +5.") },
  wall: { title: x("Eine Mauer teilt Berlin", "A wall divides Berlin"), text: x("Die DDR ist Brennpunkt, Spannung +8.", "East Germany is a hot spot, tension +8.") },
  katanga: { title: x("Unabhängigkeit und Unruhen im Kongo", "Independence and unrest in the Congo"), text: x("Der Kongo rückt einen Schritt zur Mitte und ist Brennpunkt.", "The Congo moves one step towards neutral and is a hot spot.") },
  split: { title: x("Peking streitet mit Moskau", "Beijing quarrels with Moscow"), text: x("China rückt einen Schritt von der UdSSR weg.", "China moves one step away from the USSR.") },
  delta: { title: x("Krieg in Vietnam", "War in Vietnam"), text: x("Vietnam ist Brennpunkt, Spannung +5.", "Vietnam is a hot spot, tension +5.") },
  prague: { title: x("Frühling in Prag", "Spring in Prague"), text: x("Polen und die Tschechoslowakei rücken einen Schritt von der UdSSR weg und sind Brennpunkt.", "Poland and Czechoslovakia move one step away from the USSR and are a hot spot.") },
  santiago: { title: x("Umbruch in Santiago", "Upheaval in Santiago"), text: x("Chile rückt einen Schritt zur Mitte und ist Brennpunkt.", "Chile moves one step towards neutral and is a hot spot.") },
  detente: { title: x("Zeit der Entspannung", "A time of détente"), text: x("Spannung −16.", "Tension −16.") },
  oil: { title: x("Ölkrise", "Oil crisis"), text: x("Verbündete mit Öl bringen in dieser Runde 3 statt 1 Geld.", "Allies with oil bring in 3 instead of 1 money this round.") },
  luanda: { title: x("Bürgerkrieg in Angola", "Civil war in Angola"), text: x("Angola ist Brennpunkt, Spannung +3.", "Angola is a hot spot, tension +3.") },
  treaty: { title: x("Abrüstungsvertrag unterschrieben", "Disarmament treaty signed"), text: x("Spannung −10.", "Tension −10.") },
  ayatollah: { title: x("Revolution im Iran", "Revolution in Iran"), text: x("Der Iran rückt einen Schritt zur Mitte und ist Brennpunkt.", "Iran moves one step towards neutral and is a hot spot.") },
  kabul: { title: x("Krieg in Afghanistan", "War in Afghanistan"), text: x("Afghanistan ist Brennpunkt, Spannung +6.", "Afghanistan is a hot spot, tension +6.") },
  boycott: { title: x("Boykott der Olympischen Spiele", "Olympic boycott"), text: x("Spannung +5.", "Tension +5.") },
  gdansk: { title: x("Streik auf der Werft in Danzig", "Strike at the Gdańsk shipyard"), text: x("Polen rückt einen Schritt von der UdSSR weg.", "Poland moves one step away from the USSR.") },
  peace: { title: x("Hunderttausende für den Frieden", "Hundreds of thousands march for peace"), text: x("Raketen kosten in dieser Runde 2 mehr, Spannung −6.", "Missiles cost 2 more this round, tension −6.") },
  alarm: { title: x("Fehlalarm im Frühwarnsystem", "False alarm in the early warning system"), text: x("Spannung +10.", "Tension +10.") },
  debt: { title: x("Das Wettrüsten leert die Kassen", "The arms race empties the coffers"), text: x("Beide Seiten bekommen in dieser Runde 2 Geld weniger.", "Both sides get 2 less money this round.") },
  glasnost: { title: x("Offenheit und Umbau in Moskau", "Openness and reform in Moscow"), text: x("Die DDR und Ungarn rücken einen Schritt von der UdSSR weg, Spannung −8.", "East Germany and Hungary move one step away from the USSR, tension −8.") },
};
