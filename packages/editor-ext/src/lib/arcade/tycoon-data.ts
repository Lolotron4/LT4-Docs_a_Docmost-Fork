// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Zahlen für "Hardware-Tycoon": Technik mit Jahreszahlen, Gerätearten, Märkte, Konkurrenz, Zeitgeschehen.
// Technik-Bezeichnungen und Nachrichten sind Übersetzungsschlüssel. Alle Firmen sind erfunden.

/** Technik-Reihen. Stufe: [ab Jahr üblich, Bezeichnung] */
export const TYCOON_LINES = {
  // Zugekaufte Chips: ab dem Jahr für alle erhältlich, ohne Forschung
  cpu: [
    [1975, "8 bit, 1 MHz"], [1979, "8 bit, 4 MHz"], [1982, "16 bit, 8 MHz"], [1986, "32 bit, 16 MHz"], [1989, "32 bit, 33 MHz"], [1993, "32 bit, 66 MHz"],
    [1997, "32 bit, 300 MHz"], [2000, "32 bit, 1 GHz"], [2004, "64 bit, 3 GHz"], [2006, "2 cores, 65 nm"], [2009, "4 cores, 45 nm"], [2013, "4 cores, 22 nm"],
    [2017, "8 cores, 14 nm"], [2020, "12 cores, 7 nm"], [2023, "16 cores, 5 nm"], [2026, "24 cores, 3 nm"],
  ],
  gpu: [
    [1975, "Text only"], [1978, "8 colors"], [1981, "16 colors, 160 × 200"], [1984, "16 colors, 640 × 350"], [1987, "256 colors"], [1991, "True color, 1 MB"],
    [1996, "3D, 4 MB"], [1999, "3D, 32 MB"], [2002, "Shaders, 128 MB"], [2006, "Shaders, 512 MB"], [2009, "Tessellation, 1 GB"], [2013, "Tessellation, 3 GB"],
    [2016, "4K, 8 GB"], [2018, "Ray tracing, 8 GB"], [2020, "Ray tracing, 12 GB"], [2022, "AI upscaling, 16 GB"], [2025, "AI frames, 24 GB"], [2027, "Path tracing, 32 GB"],
  ],
  soc: [
    [1992, "Mobile chip, 16 MHz"], [1996, "Mobile chip, 40 MHz"], [2000, "Mobile chip, 200 MHz"], [2004, "Mobile chip, 400 MHz"], [2007, "Mobile chip, 600 MHz"],
    [2010, "Mobile chip, 1 GHz"], [2012, "Mobile chip, 4 cores"], [2014, "Mobile chip, 64 bit"], [2017, "Mobile chip, 8 cores"], [2020, "Mobile chip, 5 nm"],
    [2023, "Mobile chip, 3 nm"], [2026, "Mobile chip, 2 nm"],
  ],
  // Eigene Forschung
  ram: [
    [1975, "1 KB"], [1977, "4 KB"], [1980, "16 KB"], [1982, "64 KB"], [1985, "512 KB"], [1988, "1 MB"], [1991, "4 MB"], [1995, "16 MB"], [1998, "64 MB"],
    [2001, "256 MB"], [2004, "1 GB"], [2007, "2 GB"], [2010, "4 GB"], [2014, "8 GB"], [2018, "16 GB"], [2022, "32 GB"], [2026, "64 GB"],
  ],
  storage: [
    [1975, "Punched tape"], [1977, "Cassette"], [1979, "5.25-inch floppy"], [1984, "3.5-inch floppy"], [1987, "Hard disk, 20 MB"], [1991, "Hard disk, 100 MB"],
    [1995, "Hard disk 1 GB, CD-ROM"], [1998, "Hard disk 8 GB, CD-RW"], [2001, "Hard disk 40 GB, DVD"], [2005, "Hard disk, 250 GB"], [2008, "Hard disk, 1 TB"],
    [2011, "SSD, 128 GB"], [2015, "SSD, 512 GB"], [2019, "NVMe SSD, 1 TB"], [2023, "NVMe SSD, 2 TB"], [2027, "NVMe SSD, 8 TB"],
  ],
  flash: [
    [1992, "Flash, 1 MB"], [1996, "Flash, 8 MB"], [2000, "Flash, 64 MB"], [2004, "Flash, 512 MB"], [2007, "Flash, 8 GB"], [2010, "Flash, 32 GB"], [2013, "Flash, 64 GB"],
    [2016, "Flash, 128 GB"], [2019, "Flash, 256 GB"], [2022, "Flash, 512 GB"], [2026, "Flash, 1 TB"],
  ],
  screen: [
    [1980, "Monochrome LCD"], [1988, "Backlit LCD"], [1992, "Color LCD"], [1996, "TFT, 640 × 480"], [2001, "TFT, 1024 × 768"], [2005, "Widescreen TFT"],
    [2008, "Multi-touch"], [2011, "High pixel density"], [2014, "Full HD, laminated"], [2017, "OLED"], [2020, "OLED, 120 Hz"], [2023, "OLED, 1 to 120 Hz"], [2026, "Tandem OLED"],
  ],
  battery: [
    [1980, "Nickel-cadmium"], [1990, "Nickel-metal hydride"], [1995, "Lithium-ion"], [2002, "Lithium polymer"], [2008, "Lithium polymer, slim"], [2013, "Fast charging"],
    [2018, "Wireless charging"], [2023, "Silicon-carbon"], [2027, "Solid-state battery"],
  ],
  radio: [
    [1980, "Serial port"], [1985, "Modem, 1200 bit/s"], [1991, "Modem, 14.4 kbit/s"], [1996, "Modem 56k, 2G"], [2000, "Wi-Fi 11 Mbit/s, GPRS"], [2004, "Wi-Fi 54 Mbit/s, 3G"],
    [2009, "Wi-Fi 4, 3G+"], [2013, "Wi-Fi 5, 4G"], [2019, "Wi-Fi 6, 5G"], [2024, "Wi-Fi 7, 5G+"], [2028, "Wi-Fi 8, 6G test"],
  ],
  camera: [
    [1992, "No camera"], [2001, "Camera, 0.3 MP"], [2004, "Camera, 1.3 MP"], [2007, "Camera, 3 MP"], [2010, "Camera, 8 MP"], [2013, "Camera, 13 MP"], [2016, "Dual camera"],
    [2019, "Triple camera, 48 MP"], [2022, "Triple camera, 108 MP"], [2025, "AI camera, 200 MP"],
  ],
  os: [
    [1975, "Switches and lamps"], [1977, "BASIC in ROM"], [1981, "Command line"], [1985, "Windows and mouse"], [1990, "Multitasking"], [1995, "Plug and play"],
    [2001, "Internet built in"], [2007, "Touch gestures"], [2010, "App store"], [2014, "Cloud sync"], [2018, "Voice assistant"], [2023, "AI assistant"], [2027, "AI agents"],
  ],
  case: [
    [1975, "Sheet metal"], [1978, "Plastic case"], [1984, "Compact case"], [1990, "Rounded case"], [1998, "Colorful plastic"], [2003, "Aluminum"], [2008, "Milled from one piece"],
    [2013, "Glass and metal"], [2018, "Almost no frame"], [2023, "Titanium"], [2027, "Recycled titanium"],
  ],
  process: [
    [1975, "10 µm"], [1978, "3 µm"], [1982, "1.5 µm"], [1987, "1 µm"], [1991, "800 nm"], [1995, "350 nm"], [1998, "250 nm"], [2000, "180 nm"], [2002, "130 nm"], [2004, "90 nm"],
    [2006, "65 nm"], [2008, "45 nm"], [2010, "32 nm"], [2012, "22 nm"], [2015, "14 nm"], [2018, "7 nm"], [2020, "5 nm"], [2023, "3 nm"], [2026, "2 nm"],
  ],
  arch: [
    [1975, "8-bit design"], [1979, "16-bit design"], [1985, "32-bit design"], [1989, "Pipeline and cache"], [1993, "Superscalar"], [1996, "Vector units"], [1999, "Out-of-order"],
    [2003, "64-bit design"], [2006, "Two cores"], [2009, "Many cores"], [2012, "Power saving states"], [2017, "Chiplets"], [2021, "Hybrid cores"], [2024, "AI units"], [2027, "3D stacking"],
  ],
  monitor: [
    [1975, "Green tube, 12 inch"], [1981, "Color tube, 13 inch"], [1987, "Color tube, 14 inch"], [1993, "Tube, 17 inch"], [1998, "Flat tube, 19 inch"], [2002, "LCD monitor, 17 inch"],
    [2006, "Widescreen LCD, 22 inch"], [2010, "Full HD, LED light"], [2014, "QHD, 27 inch"], [2017, "4K with HDR"], [2020, "QHD, 165 Hz"], [2023, "OLED monitor"], [2026, "OLED monitor, 480 Hz"],
  ],
  psu: [
    [1975, "Heavy transformer"], [1978, "Switching power supply"], [1983, "150 watts"], [1989, "200 watts"], [1995, "250 watts, soft power switch"], [2000, "350 watts"], [2005, "500 watts, 80 % efficient"],
    [2009, "650 watts, 90 % efficient"], [2013, "750 watts, modular cables"], [2018, "850 watts, 94 % efficient"], [2022, "1000 watts, load spikes"], [2026, "1200 watts, gallium nitride"],
  ],
  periphery: [
    [1975, "Toggle switches"], [1977, "Simple keyboard"], [1980, "Keyboard and joystick"], [1984, "Keyboard and ball mouse"], [1988, "Keyboard with 102 keys"], [1992, "Mouse and speakers"], [1996, "Scroll wheel, USB"],
    [2000, "Optical mouse"], [2004, "Wireless set"], [2009, "Mechanical keys, laser mouse"], [2014, "RGB lighting"], [2018, "Fast radio for gamers"], [2022, "Magnetic switches"], [2026, "Tactile feedback"],
  ],
  engine: [
    [1975, "Text and dots"], [1978, "Sprites"], [1982, "Scrolling levels"], [1986, "Parallax and sound chips"], [1990, "Digitized sound"], [1993, "Textured 3D rooms"], [1996, "3D acceleration"],
    [1999, "Skeletal animation"], [2003, "Physics and shaders"], [2007, "Detailed HD worlds"], [2011, "Open worlds"], [2015, "Scanned real objects"], [2019, "Ray-traced light"], [2023, "AI characters"], [2027, "Generated worlds"],
  ],
  code: [
    [1975, "Machine code"], [1977, "Assembler"], [1980, "BASIC and Pascal"], [1983, "C"], [1987, "Graphical interfaces"], [1991, "Object-oriented"], [1995, "Visual editors"], [1998, "Web applications"],
    [2002, "Managed runtimes"], [2006, "Agile teams"], [2010, "App frameworks"], [2014, "Cloud services"], [2018, "Machine learning"], [2022, "AI helps coding"], [2026, "AI agents write code"],
  ],
} satisfies Record<string, [number, string][]>;
export type TycoonLine = keyof typeof TYCOON_LINES;
/** Diese Reihen kauft man zu, der Rest wird erforscht */
export const TYCOON_BOUGHT: TycoonLine[] = ["cpu", "gpu", "soc"];
export const TYCOON_RESEARCH = (Object.keys(TYCOON_LINES) as TycoonLine[]).filter((l) => !TYCOON_BOUGHT.includes(l));

export const TYCOON_FOCUS = ["power", "design", "quality", "software"] as const;
export const TYCOON_FOCUS_POINTS = 10;
export type Curve = [number, number][];
export interface TycoonCategory {
  from: number;
  /** Bauteile und ihr Gewicht (Summe 1), für Technikstand und Kosten */
  parts: Partial<Record<TycoonLine, number>>;
  /** übliche Preise in Euro */
  price: Curve;
  /** verkaufte Geräte pro Quartal in Tausend, alle Firmen zusammen */
  size: Curve;
  /** worauf die Kundschaft achtet (Summe 10), Reihenfolge wie TYCOON_FOCUS */
  wants: [number, number, number, number];
  /** Entwicklungskosten (1975) und Dauer in Quartalen */
  dev: number;
  time: number;
  /** Einnahmen je Gerät im Umlauf und Quartal (Spiele, Apps), als Anteil am üblichen Preis */
  eco: number;
  /** Komponente: steckt in eigenen Geräten und lässt sich ab einem Forschungsstand auch einzeln verkaufen */
  component?: true;
  /** nötiger eigener Forschungsstand für den Einzelverkauf */
  sell?: { line: TycoonLine; level: number };
  /** Herstellungskosten als Anteil am üblichen Preis, sonst 0,5 */
  making?: number;
}
export const TYCOON_CATS = {
  desktop: {
    from: 1975, parts: { cpu: 0.24, gpu: 0.14, ram: 0.13, storage: 0.13, monitor: 0.07, case: 0.09, os: 0.11, psu: 0.05, periphery: 0.04 }, wants: [3, 2, 3, 2], dev: 16_000, time: 2, eco: 0,
    price: [[1975, 900], [1980, 1200], [1990, 1500], [1995, 1500], [2000, 1100], [2005, 800], [2010, 650], [2020, 800], [2028, 950]],
    size: [[1975, 3], [1977, 20], [1980, 150], [1983, 900], [1985, 1500], [1990, 5000], [1995, 14000], [2000, 28000], [2005, 38000], [2010, 38000], [2015, 28000], [2020, 22000], [2028, 20000]],
  },
  cpu: {
    from: 1975, component: true, sell: { line: "process", level: 1 }, parts: { process: 0.5, arch: 0.5 }, wants: [6, 0, 3, 1], dev: 34_000, time: 4, eco: 0,
    price: [[1975, 150], [1985, 120], [1995, 250], [2005, 200], [2015, 220], [2028, 300]],
    size: [[1975, 8], [1980, 200], [1985, 1200], [1990, 5000], [1995, 14000], [2000, 30000], [2010, 60000], [2020, 55000], [2028, 65000]],
  },
  console: {
    from: 1976, parts: { cpu: 0.18, gpu: 0.32, ram: 0.12, storage: 0.11, case: 0.08, os: 0.09, psu: 0.04, periphery: 0.06 }, wants: [4, 1, 1, 4], dev: 26_000, time: 3, eco: 0.045,
    price: [[1976, 170], [1990, 190], [2000, 300], [2010, 320], [2020, 480], [2028, 600]],
    size: [[1976, 30], [1978, 250], [1982, 1500], [1983.5, 900], [1985, 300], [1988, 2500], [1995, 4500], [2000, 7000], [2008, 13000], [2015, 9000], [2020, 10000], [2028, 11000]],
  },
  laptop: {
    from: 1982, parts: { cpu: 0.2, ram: 0.12, storage: 0.12, screen: 0.18, battery: 0.14, radio: 0.08, os: 0.08, case: 0.08 }, wants: [2, 3, 3, 2], dev: 24_000, time: 3, eco: 0,
    price: [[1982, 2500], [1990, 3000], [1995, 2500], [2000, 1900], [2005, 1200], [2010, 750], [2020, 850], [2028, 1000]],
    size: [[1982, 5], [1988, 250], [1995, 2500], [2000, 6500], [2005, 16000], [2010, 50000], [2020, 55000], [2028, 58000]],
  },
  server: {
    from: 1984, parts: { cpu: 0.33, ram: 0.24, storage: 0.19, radio: 0.11, os: 0.07, psu: 0.06 }, wants: [3, 0, 6, 1], dev: 30_000, time: 3, eco: 0,
    price: [[1984, 12000], [2000, 7000], [2010, 6000], [2020, 8000], [2024, 12000], [2028, 15000]],
    size: [[1984, 5], [1990, 60], [1995, 350], [2000, 1000], [2010, 2200], [2020, 3200], [2024, 4500], [2028, 6500]],
  },
  gpu: {
    from: 1987, component: true, sell: { line: "arch", level: 2 }, parts: { process: 0.45, arch: 0.55 }, wants: [6, 0, 2, 2], dev: 30_000, time: 3, eco: 0,
    price: [[1987, 200], [2000, 180], [2010, 200], [2020, 450], [2028, 700]],
    size: [[1987, 500], [1995, 6000], [2000, 20000], [2010, 20000], [2020, 11000], [2028, 12000]],
  },
  phone: {
    from: 1993, parts: { soc: 0.18, flash: 0.12, screen: 0.18, battery: 0.12, radio: 0.1, camera: 0.12, os: 0.11, case: 0.07 }, wants: [2, 4, 1, 3], dev: 26_000, time: 3, eco: 0.012,
    price: [[1993, 600], [2000, 450], [2007, 350], [2015, 330], [2028, 480]],
    size: [[1993, 50], [1996, 300], [2000, 1500], [2004, 6000], [2007, 30000], [2010, 75000], [2015, 330000], [2028, 310000]],
  },
  tablet: {
    from: 2001, parts: { soc: 0.2, flash: 0.12, screen: 0.28, battery: 0.15, radio: 0.05, os: 0.13, case: 0.07 }, wants: [2, 4, 1, 3], dev: 22_000, time: 2, eco: 0.01,
    price: [[2001, 1500], [2010, 500], [2020, 400], [2028, 480]],
    size: [[2001, 20], [2009, 200], [2010.5, 5000], [2013, 55000], [2020, 40000], [2028, 38000]],
  },
  watch: {
    from: 2012, parts: { soc: 0.15, flash: 0.05, screen: 0.22, battery: 0.25, radio: 0.08, os: 0.13, case: 0.12 }, wants: [1, 5, 2, 2], dev: 20_000, time: 2, eco: 0.008,
    price: [[2012, 180], [2028, 300]],
    size: [[2012, 300], [2015, 5000], [2020, 28000], [2028, 45000]],
  },
  ram: {
    component: true, sell: { line: "ram", level: 1 },
    from: 1977, parts: { ram: 0.6, process: 0.4 }, wants: [5, 0, 4, 1], dev: 14_000, time: 2, eco: 0,
    price: [[1977, 90], [1985, 120], [1995, 150], [2005, 70], [2015, 65], [2024, 90], [2028, 130]],
    size: [[1977, 9], [1982, 450], [1990, 4500], [1995, 15000], [2000, 36000], [2010, 75000], [2020, 66000], [2028, 72000]],
  },
  storage: {
    component: true, sell: { line: "storage", level: 2 },
    from: 1978, parts: { storage: 0.75, process: 0.25 }, wants: [4, 0, 5, 1], dev: 16_000, time: 2, eco: 0,
    price: [[1978, 400], [1985, 450], [1995, 220], [2005, 80], [2015, 75], [2028, 110]],
    size: [[1978, 5], [1983, 250], [1990, 2500], [1995, 9000], [2000, 20000], [2010, 55000], [2020, 40000], [2028, 38000]],
  },
  display: {
    component: true, sell: { line: "monitor", level: 1 },
    from: 1978, parts: { monitor: 0.8, process: 0.2 }, wants: [3, 4, 3, 0], dev: 16_000, time: 2, eco: 0,
    price: [[1978, 250], [1985, 350], [1995, 400], [2003, 350], [2010, 160], [2020, 190], [2028, 260]],
    size: [[1978, 8], [1983, 500], [1990, 3500], [1995, 10000], [2000, 22000], [2010, 40000], [2020, 34000], [2028, 33000]],
  },
  case: {
    component: true, sell: { line: "case", level: 2 },
    from: 1981, parts: { case: 1 }, wants: [1, 6, 3, 0], dev: 7_000, time: 1, eco: 0,
    price: [[1981, 60], [1995, 50], [2010, 55], [2028, 90]],
    size: [[1981, 30], [1990, 2700], [2000, 21000], [2010, 30000], [2028, 33000]],
  },
  os: {
    component: true, sell: { line: "os", level: 2 }, making: 0.3,
    from: 1977, parts: { os: 0.7, arch: 0.3 }, wants: [2, 2, 2, 4], dev: 36_000, time: 3, eco: 0,
    price: [[1977, 50], [1985, 80], [1995, 90], [2010, 100], [2028, 110]],
    size: [[1977, 5], [1983, 500], [1990, 4500], [1995, 15000], [2000, 29000], [2010, 65000], [2028, 65000]],
  },
  psu: {
    component: true, sell: { line: "psu", level: 1 },
    from: 1981, parts: { psu: 0.8, process: 0.2 }, wants: [3, 1, 6, 0], dev: 6_000, time: 1, eco: 0,
    price: [[1981, 60], [2000, 45], [2010, 60], [2028, 110]],
    size: [[1981, 30], [1990, 2700], [2000, 24000], [2010, 36000], [2028, 39000]],
  },
  periphery: {
    component: true, sell: { line: "periphery", level: 2 },
    from: 1979, parts: { periphery: 0.8, case: 0.2 }, wants: [2, 4, 3, 1], dev: 6_000, time: 1, eco: 0,
    price: [[1979, 60], [1990, 50], [2000, 30], [2010, 35], [2028, 60]],
    size: [[1979, 30], [1985, 1500], [1995, 27000], [2000, 75000], [2010, 135000], [2028, 180000]],
  },
  // Software: passt in kein Gerät, macht aber eigene Plattformen attraktiver
  software: {
    component: true, making: 0.12,
    from: 1977, parts: { code: 0.75, os: 0.25 }, wants: [2, 2, 3, 3], dev: 26_000, time: 3, eco: 0,
    price: [[1977, 60], [1985, 250], [1995, 180], [2005, 120], [2015, 80], [2028, 100]],
    size: [[1977, 3], [1983, 300], [1990, 7600], [1995, 29000], [2000, 63000], [2010, 116000], [2020, 166000], [2028, 187000]],
  },
  game: {
    component: true, making: 0.12,
    from: 1976, parts: { engine: 0.7, code: 0.3 }, wants: [2, 3, 1, 4], dev: 30_000, time: 3, eco: 0,
    price: [[1976, 30], [1985, 35], [1995, 45], [2010, 45], [2020, 55], [2028, 65]],
    size: [[1976, 5], [1980, 560], [1983, 2100], [1985, 1000], [1990, 10000], [1995, 31000], [2000, 70000], [2010, 185000], [2020, 320000], [2028, 370000]],
  },
} satisfies Record<string, TycoonCategory>;
export type TycoonCat = keyof typeof TYCOON_CATS;
export const TYCOON_CAT_IDS = Object.keys(TYCOON_CATS) as TycoonCat[];
export const TYCOON_COMPONENTS: TycoonCat[] = ["cpu", "gpu", "ram", "storage", "display", "case", "os", "psu", "periphery"];
export const TYCOON_SOFTWARE: TycoonCat[] = ["software", "game"];
export const TYCOON_DEVICES = TYCOON_CAT_IDS.filter((c) => !TYCOON_COMPONENTS.includes(c) && !TYCOON_SOFTWARE.includes(c));

/** Richtungen für Software und Spiele: worauf die Kundschaft achtet (Summe 10), Reihenfolge wie TYCOON_FOCUS */
export interface TycoonGenre {
  name: string;
  icon: string;
  wants: [number, number, number, number];
}
export const TYCOON_GENRES: Partial<Record<TycoonCat, TycoonGenre[]>> = {
  software: [
    { name: "Office", icon: "📝", wants: [1, 2, 4, 3] }, { name: "Graphics and video", icon: "🖌️", wants: [4, 3, 1, 2] }, { name: "Music", icon: "🎹", wants: [3, 2, 2, 3] },
    { name: "Security and tools", icon: "🛡️", wants: [3, 0, 6, 1] }, { name: "Learning", icon: "🎓", wants: [0, 3, 2, 5] },
  ],
  game: [
    { name: "Action game", icon: "💥", wants: [4, 3, 1, 2] }, { name: "Adventure", icon: "🗺️", wants: [1, 3, 1, 5] }, { name: "Role-playing", icon: "🐉", wants: [1, 2, 2, 5] }, { name: "Strategy", icon: "♟️", wants: [2, 1, 3, 4] },
    { name: "Racing and sports", icon: "🏁", wants: [5, 3, 1, 1] }, { name: "Puzzle", icon: "🧩", wants: [0, 3, 3, 4] }, { name: "Simulation", icon: "🏗️", wants: [3, 1, 3, 3] },
  ],
};
/** Wofür Programme gemacht sind, Reihenfolge = Nummer im Spielstand. share = Gewicht je Zeit, cats = Geräte dafür */
export interface TycoonSystem {
  name: string;
  icon: string;
  from: number;
  /** ab dann verschwunden */
  to?: number;
  cats: TycoonCat[];
  share: Partial<Record<TycoonCat, Curve>>;
  /** Nummer des Systems, mit dem es sich nicht verträgt */
  not?: number;
}
export const TYCOON_SYSTEMS: TycoonSystem[] = [
  { name: "Computers", icon: "🖥️", from: 1975, cats: ["desktop", "laptop", "os"], share: { game: [[1975, 1]], software: [[1975, 1]] }, not: 4 },
  { name: "Consoles", icon: "🎮", from: 1977, cats: ["console"], share: { game: [[1977, 0.8], [1985, 1.2], [1995, 1.3], [2028, 1.1]] } },
  { name: "Mobile app (phone, tablet)", icon: "📱", from: 1993, cats: ["phone", "tablet"], share: { game: [[1993, 0.03], [2000, 0.06], [2007, 0.2], [2012, 1], [2028, 1.6]], software: [[1993, 0.03], [2000, 0.06], [2007, 0.2], [2012, 0.8], [2028, 1.1]] } },
  { name: "Web", icon: "🌐", from: 1996, cats: ["server"], share: { software: [[1996, 0.1], [2005, 0.5], [2015, 0.9], [2028, 1.1]] } },
  // Programme für Server sind etwas Eigenes und laufen nicht auf Computern
  { name: "Servers", icon: "🗄️", from: 1984, cats: ["server"], share: { software: [[1984, 0.15], [1995, 0.4], [2010, 0.5], [2028, 0.6]] }, not: 0 },
  { name: "Smartwatches", icon: "⌚", from: 2012, cats: ["watch"], share: { software: [[2012, 0.02], [2016, 0.08], [2028, 0.18]] } },
  // Prozessorfamilien für Betriebssysteme. In Handys, Tablets und Uhren stecken nur die sparsamen.
  { name: "8-bit chips", icon: "🔲", from: 1975, to: 1995, cats: ["desktop", "console", "laptop"], share: { os: [[1975, 1], [1983, 0.6], [1988, 0.15], [1995, 0.02]] } },
  { name: "ix86", icon: "🔷", from: 1978, cats: ["desktop", "laptop", "server", "console"], share: { os: [[1978, 0.1], [1983, 0.6], [1990, 1.1], [2005, 1.4], [2028, 1]] } },
  { name: "M68", icon: "🔶", from: 1979, to: 2005, cats: ["desktop", "laptop", "server", "console"], share: { os: [[1979, 0.1], [1986, 0.4], [1993, 0.25], [2005, 0.02]] } },
  { name: "ARN", icon: "💪", from: 1985, cats: ["desktop", "laptop", "server", "console", "phone", "tablet", "watch"], share: { os: [[1985, 0.03], [2000, 0.08], [2007, 0.3], [2012, 1], [2028, 1.4]] } },
  { name: "PowerRISC", icon: "⚡", from: 1991, to: 2020, cats: ["desktop", "laptop", "server", "console"], share: { os: [[1991, 0.04], [1997, 0.25], [2006, 0.15], [2020, 0.02]] } },
  { name: "RISC-5", icon: "🌱", from: 2014, cats: ["desktop", "laptop", "server", "console", "phone", "tablet", "watch"], share: { os: [[2014, 0.01], [2022, 0.08], [2028, 0.3]] } },
];
/** Worauf Programme laufen. Anteil der Lizenzgebühren je Gerät im Umlauf und Quartal, wo eco null ist */
export const TYCOON_PLATFORMS: Partial<Record<TycoonCat, number>> = { desktop: 0.004, laptop: 0.004, server: 0.004, os: 0.02, console: 0, phone: 0, tablet: 0, watch: 0 };
/** Welche eigene Komponente an die Stelle einer Technik-Reihe tritt */
export const TYCOON_FITS: Partial<Record<TycoonLine, TycoonCat>> = {
  cpu: "cpu", soc: "cpu", gpu: "gpu", ram: "ram", storage: "storage", flash: "storage", monitor: "display", screen: "display", case: "case", os: "os", psu: "psu", battery: "psu", periphery: "periphery",
};

/** Käufergruppen: Anteil am Markt, üblicher Preis, wie wichtig Technik, Preis und Marke sind */
export const TYCOON_SEGMENTS = [
  { id: "budget", part: 0.4, price: 0.55, tech: 0.22, cost: 3, brand: 0.9, wants: [-1, -1, 2, 0] },
  { id: "main", part: 0.45, price: 1, tech: 0.35, cost: 2.5, brand: 1.4, wants: [0, 0, 0, 0] },
  { id: "premium", part: 0.15, price: 1.9, tech: 0.5, cost: 1.9, brand: 2, wants: [1, 1, -1, -1] },
] as const;

/** Wie teuer Entwicklung, Forschung und Gebäude gegenüber 1975 sind */
export const TYCOON_SCALE: Curve = [
  [1975, 1], [1980, 9], [1985, 60], [1990, 220], [1995, 800], [2000, 2600], [2005, 5000], [2010, 10000], [2015, 20000], [2020, 30000], [2028, 45000],
];

export const TYCOON_BUILDINGS = {
  lab: { min: 1, max: 10, cost: 40_000 },
  studio: { min: 1, max: 10, cost: 45_000 },
  factory: { min: 0, max: 10, cost: 80_000 },
  service: { min: 0, max: 8, cost: 25_000 },
} as const;
export type TycoonBuilding = keyof typeof TYCOON_BUILDINGS;

/** Erfundene Konkurrenz: angelehnt an bekannte Firmen, aber mit eigenen Namen. skill = Technik in Jahren vor dem Üblichen */
export interface TycoonRivalInfo {
  name: string;
  color: string;
  from: number;
  to: number;
  cats: TycoonCat[];
  skill: number;
  brand: number;
  /** Preislage gegenüber dem üblichen Preis */
  price: number;
  /** Gerätearten, die erst später dazukommen */
  since?: Partial<Record<TycoonCat, number>>;
  /** Modellreihe für Produktnamen */
  series: string;
}
export const TYCOON_RIVALS: TycoonRivalInfo[] = [
  // Neue Firmen nur anhängen: Spielstände merken sich die Nummer
  { name: "Büromaschinen BMI", color: "#1c5fb8", from: 1975, to: 2006, cats: ["desktop", "server", "laptop"], skill: 0.2, brand: 60, price: 1.5, series: "BMI" },
  { name: "Intellix", color: "#0b7bc1", from: 1975, to: 2099, cats: ["cpu"], skill: 0.6, brand: 62, price: 1.25, series: "Ix" },
  { name: "Atarix", color: "#c92a2a", from: 1976, to: 1997, cats: ["console", "desktop"], skill: 0, brand: 45, price: 0.9, series: "Atarix" },
  { name: "Apfello", color: "#5c940d", from: 1977, to: 2099, cats: ["desktop", "laptop", "phone", "tablet", "watch"], skill: 0.5, brand: 58, price: 1.7, series: "Fello" },
  { name: "Kommodero", color: "#7048e8", from: 1977, to: 1995, cats: ["desktop"], skill: 0, brand: 44, price: 0.6, series: "Kommo" },
  { name: "Tendy Radio", color: "#a61e4d", from: 1977, to: 1993, cats: ["desktop"], skill: -0.6, brand: 32, price: 0.75, series: "TR" },
  { name: "MAD Micro", color: "#2b8a3e", from: 1979, to: 2099, cats: ["cpu", "gpu"], skill: 0.1, brand: 42, price: 0.85, series: "MAD" },
  { name: "Sinklar", color: "#495057", from: 1980, to: 1989, cats: ["desktop"], skill: -0.8, brand: 34, price: 0.4, series: "SX" },
  { name: "Hewlard-Packett", color: "#1098ad", from: 1980, to: 2099, cats: ["desktop", "server", "laptop"], skill: 0, brand: 48, price: 1, series: "Pavilo" },
  { name: "Nintaro", color: "#e03131", from: 1983, to: 2099, cats: ["console", "game"], since: { game: 1984 }, skill: -0.8, brand: 66, price: 0.8, series: "Nintaro" },
  { name: "Kompaqt", color: "#d9480f", from: 1983, to: 2002, cats: ["desktop", "laptop", "server"], skill: 0.1, brand: 42, price: 1, series: "Kompaqt" },
  { name: "Zegga", color: "#1864ab", from: 1985, to: 2001, cats: ["console"], skill: 0.3, brand: 48, price: 0.95, series: "Mega" },
  { name: "Dellaro", color: "#1971c2", from: 1986, to: 2099, cats: ["desktop", "laptop", "server"], skill: 0, brand: 46, price: 0.9, series: "Dimenso" },
  { name: "Toshibo", color: "#e8590c", from: 1986, to: 2018, cats: ["laptop"], skill: 0.2, brand: 44, price: 1.1, series: "Portego" },
  { name: "ATX Grafik", color: "#c2255c", from: 1987, to: 2009, cats: ["gpu"], skill: 0.3, brand: 44, price: 1, series: "Radeo" },
  { name: "Azer", color: "#74b816", from: 1990, to: 2099, cats: ["laptop", "desktop"], skill: -0.4, brand: 34, price: 0.65, series: "Aspiro" },
  { name: "Nokiro", color: "#1c7ed6", from: 1993, to: 2013, cats: ["phone"], skill: 0.2, brand: 58, price: 0.8, series: "N" },
  { name: "Zonny", color: "#343a40", from: 1994, to: 2099, cats: ["console", "laptop", "phone"], skill: 0.4, brand: 60, price: 1.15, series: "Playo" },
  { name: "Envidio", color: "#66a80f", from: 1995, to: 2099, cats: ["gpu", "server"], skill: 0.7, brand: 56, price: 1.3, series: "Geo" },
  { name: "Dreidefux", color: "#ae3ec9", from: 1996, to: 2001, cats: ["gpu"], skill: 0.5, brand: 46, price: 1.2, series: "Fux" },
  { name: "Samsong", color: "#364fc7", from: 1997, to: 2099, cats: ["phone", "tablet", "laptop", "watch"], skill: 0.4, brand: 55, price: 1.05, series: "Galaxo" },
  { name: "Brombeer", color: "#5f3dc4", from: 1999, to: 2015, cats: ["phone"], skill: 0.1, brand: 48, price: 1.2, series: "Brombeer" },
  { name: "Macrosoft", color: "#0ca678", from: 1980, to: 2099, cats: ["os", "console", "tablet", "software"], since: { console: 2001, tablet: 2012, software: 1989 }, skill: 0.4, brand: 56, price: 1, series: "Box" },
  { name: "Lenuvo", color: "#e03131", from: 2004, to: 2099, cats: ["laptop", "desktop", "server"], skill: 0, brand: 44, price: 0.85, series: "Denkblock" },
  { name: "Azuz", color: "#15aabf", from: 2001, to: 2099, cats: ["laptop", "gpu"], skill: 0.2, brand: 42, price: 0.95, series: "Zeno" },
  { name: "Gugello", color: "#fab005", from: 2008, to: 2099, cats: ["phone", "tablet", "watch"], skill: 0.3, brand: 54, price: 1, series: "Pixello" },
  { name: "Huaweo", color: "#f03e3e", from: 2010, to: 2099, cats: ["phone", "server", "watch"], skill: 0.3, brand: 42, price: 0.8, series: "Mato" },
  { name: "Schaomi", color: "#fd7e14", from: 2012, to: 2099, cats: ["phone", "tablet", "watch"], skill: 0, brand: 38, price: 0.5, series: "Rotmi" },
  { name: "Digitalis", color: "#5c7cfa", from: 1977, to: 1994, cats: ["os"], skill: 0, brand: 44, price: 0.9, series: "KP/M" },
  { name: "Pinguin Linux", color: "#f59f00", from: 1994, to: 2099, cats: ["os"], skill: 0.1, brand: 38, price: 0.35, series: "Pingu" },
  { name: "Mikrono", color: "#3b5bdb", from: 1977, to: 2099, cats: ["ram", "storage"], since: { storage: 2011 }, skill: 0.3, brand: 44, price: 1, series: "MK" },
  { name: "Kingsten", color: "#c92a2a", from: 1988, to: 2099, cats: ["ram", "storage"], since: { storage: 2010 }, skill: 0, brand: 42, price: 0.8, series: "HX" },
  { name: "Siegate", color: "#37b24d", from: 1979, to: 2099, cats: ["storage"], skill: 0.2, brand: 48, price: 1, series: "Barra" },
  { name: "Westlich Digital", color: "#1c7ed6", from: 1988, to: 2099, cats: ["storage"], skill: 0.1, brand: 46, price: 0.9, series: "Kaviaro" },
  { name: "Nekko", color: "#0c8599", from: 1978, to: 2012, cats: ["display"], skill: 0.3, brand: 46, price: 1.2, series: "Synk" },
  { name: "Elgee", color: "#a61e4d", from: 1995, to: 2099, cats: ["display"], skill: 0.2, brand: 48, price: 0.95, series: "Ultra" },
  { name: "Chieftank", color: "#495057", from: 1981, to: 2099, cats: ["case", "psu"], skill: -0.3, brand: 36, price: 0.8, series: "Tank" },
  { name: "Seesonik", color: "#e8590c", from: 1981, to: 2099, cats: ["psu"], skill: 0.4, brand: 42, price: 1.2, series: "SE" },
  { name: "Korsar", color: "#fab005", from: 1996, to: 2099, cats: ["ram", "psu", "case", "periphery"], since: { psu: 2006, case: 2009, periphery: 2011 }, skill: 0.4, brand: 46, price: 1.3, series: "Korsar" },
  { name: "Cherrio", color: "#e03131", from: 1979, to: 2099, cats: ["periphery"], skill: 0, brand: 40, price: 1.1, series: "G" },
  { name: "Logitex", color: "#22b8cf", from: 1983, to: 2099, cats: ["periphery"], skill: 0.3, brand: 50, price: 1.2, series: "LX" },
  { name: "Aktivizion", color: "#495057", from: 1979, to: 2099, cats: ["game"], skill: 0.2, brand: 46, price: 1.05, series: "Pitfell" },
  { name: "Orakel", color: "#e03131", from: 1980, to: 2099, cats: ["software"], skill: 0.2, brand: 44, price: 1.5, series: "Delfi" },
  { name: "Elektra Arts", color: "#1864ab", from: 1983, to: 2099, cats: ["game"], skill: 0.3, brand: 52, price: 1.15, series: "Fiffa" },
  { name: "Lotis", color: "#f59f00", from: 1983, to: 2001, cats: ["software"], skill: 0.1, brand: 48, price: 1.1, series: "1-2-4" },
  { name: "Adobo", color: "#c92a2a", from: 1986, to: 2099, cats: ["software"], skill: 0.4, brand: 52, price: 1.4, series: "Fotoshob" },
  { name: "Squarix", color: "#5f3dc4", from: 1987, to: 2099, cats: ["game"], skill: 0.2, brand: 46, price: 1.1, series: "Finale" },
  { name: "Ubisanft", color: "#1c7ed6", from: 1989, to: 2099, cats: ["game"], skill: 0, brand: 44, price: 0.95, series: "Assassino" },
  { name: "Korell", color: "#2b8a3e", from: 1989, to: 2012, cats: ["software"], skill: -0.2, brand: 38, price: 0.8, series: "Zeichner" },
  { name: "Blizzart", color: "#15aabf", from: 1994, to: 2099, cats: ["game"], skill: 0.3, brand: 54, price: 1.1, series: "Kriegskunst" },
  { name: "Ventilo", color: "#e8590c", from: 1998, to: 2099, cats: ["game"], skill: 0.5, brand: 52, price: 0.8, series: "Halbwert" },
];

/** Namen für eigene Firmen, wenn niemand einen eintippt */
export const TYCOON_FIRM_NAMES = ["Garagen-Byte", "Silikata", "Nordlicht Computer", "Bitwerk", "Lötstelle & Co.", "Pixelschmiede", "Volta Systems", "Kupferkern"];
export const TYCOON_COLORS = ["#e8590c", "#1971c2", "#2f9e44", "#9c36b5", "#e03131", "#0c8599", "#f08c00", "#343a40", "#e64980", "#adb5bd",
  "#f1f3f5", "#ffd43b", "#94d82d", "#38d9a9", "#74c0fc", "#364fc7", "#b197fc", "#ffa8a8", "#862e2e", "#7f5539", "#d4af37", "#c0c7ce"];

/** Zeitgeschehen: von Quartal bis Quartal (Jahr + 0, 0.25, 0.5, 0.75), wirkt auf Nachfrage oder Kosten */
export interface TycoonEvent {
  at: number;
  until: number;
  text: string;
  demand?: number;
  cost?: number;
  cats?: TycoonCat[];
}
export const TYCOON_EVENTS: TycoonEvent[] = [
  { at: 1977.25, until: 1978.5, text: "Computers move into living rooms: everyone wants a home computer.", demand: 1.25, cats: ["desktop"] },
  { at: 1980.5, until: 1981.5, text: "Arcade halls are packed, consoles sell like never before.", demand: 1.2, cats: ["console"] },
  { at: 1983.5, until: 1985.25, text: "Video game crash: too many bad games, shops send consoles back.", demand: 0.6, cats: ["console"] },
  { at: 1985.75, until: 1986.75, text: "Memory chips are scarce, parts become more expensive.", cost: 1.12 },
  { at: 1987.75, until: 1988.5, text: "Stock market crash: companies buy less.", demand: 0.88 },
  { at: 1990.75, until: 1991.75, text: "Recession: customers hold on to their money.", demand: 0.9 },
  { at: 1993.5, until: 1995, text: "The World Wide Web gets pictures. Suddenly everyone wants to go online.", demand: 1.12, cats: ["desktop", "laptop", "server"] },
  { at: 1995.5, until: 1996.5, text: "A new graphical operating system: people queue for PCs at midnight.", demand: 1.2, cats: ["desktop", "laptop", "cpu"] },
  { at: 1999, until: 2000, text: "Fear of the year 2000 bug: companies replace all their computers.", demand: 1.25, cats: ["desktop", "server", "laptop"] },
  { at: 2000.5, until: 2002.25, text: "The dot-com bubble bursts: demand collapses.", demand: 0.82 },
  { at: 2004, until: 2005, text: "LAN parties everywhere: gamers want fast graphics.", demand: 1.2, cats: ["gpu", "cpu"] },
  { at: 2007.5, until: 2008.5, text: "Phones without keys change everything.", demand: 1.25, cats: ["phone"] },
  { at: 2008.75, until: 2010, text: "Global financial crisis: customers save.", demand: 0.8 },
  { at: 2011.75, until: 2012.5, text: "Floods stop hard disk factories, parts become more expensive.", cost: 1.1 },
  { at: 2017.5, until: 2018.5, text: "Crypto miners buy up all graphics cards.", demand: 1.45, cats: ["gpu"] },
  { at: 2020.25, until: 2021.5, text: "Pandemic: everyone works, learns and plays at home.", demand: 1.35, cats: ["laptop", "desktop", "tablet", "console"] },
  { at: 2020.75, until: 2022.75, text: "Chip shortage: suppliers cannot keep up.", cost: 1.15 },
  { at: 2022.75, until: 2023.75, text: "After the boom everyone has a computer: warehouses are full.", demand: 0.82, cats: ["laptop", "desktop", "tablet", "gpu"] },
  { at: 2023.25, until: 2026, text: "AI boom: data centers buy everything that computes.", demand: 1.4, cats: ["server", "gpu"] },
  { at: 2025.75, until: 2027.25, text: "Memory becomes scarce because of AI, parts become more expensive.", cost: 1.12 },
];
/** Wer Aufträge vergibt */
export const TYCOON_CLIENTS = ["School authority", "University", "Bank", "Hospital", "Airport", "TV station", "Town hall", "Research institute", "Mail-order company", "Railway"];
