// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Kaltgang: Namen und kurze Erklärungen (Übersetzungsschlüssel).
export const DEVICES: Record<string, [string, string, string]> = {
  feed: ["Mains connection", "⚡", "All power comes from here. Connect power distributors to it."],
  router: ["Router", "🌐", "The line to the internet. Connect switches to it."],
  rack: ["Rack", "🗄️", "6 slots for modules. Draws in cold air at the front and blows out hot air at the back."],
  bigrack: ["Large rack", "🗄️", "10 slots for modules."],
  cooler: ["Air conditioner", "❄️", "Blows cold air 6 fields far and 3 fields wide. Racks should face this aisle."],
  bigcooler: ["Large air conditioner", "❄️", "Blows cold air 10 fields far and 5 fields wide."],
  chiller: ["Liquid cooling", "💧", "Cools up to 8 racks directly through coolant hoses."],
  pdu: ["Power distributor", "🔌", "6 outlets. The fuse trips if too much power is drawn."],
  bigpdu: ["Large power distributor", "🔌", "8 outlets for thirsty racks."],
  busbar: ["Busbar", "🔌", "14 outlets, also for other distributors."],
  switch: ["Network switch", "🔀", "8 ports. Needs power and a network cable from the router."],
  bigswitch: ["Large switch", "🔀", "24 ports. Needs power and a network cable."],
  ups: ["Battery backup", "🔋", "Goes between mains connection and distributor, then it covers everything behind that distributor. Or in front of a single device. Bridges a power outage for 75 seconds at full load, longer at less."],
  bigups: ["Large battery backup", "🔋", "Bridges a power outage for whole rows of racks."],
  generator: ["Emergency generator", "⛽", "Connect it to the mains connection and start it during a power outage. Diesel costs four times as much."],
  biggenerator: ["Large generator", "⛽", "Supplies a whole hall during a power outage."],
};
export const GROUPS: [string, string][] = [["rack", "Racks"], ["power", "Electricity"], ["net", "Network"], ["cool", "Cooling"]];
export const CABLES: [string, string][] = [["Power cable", "1"], ["Network cable", "2"], ["Coolant hose", "3"]];
export const MODULES = ["Processor", "Graphics", "Memory", "Power supply", "Dual power supply", "Rack switch"];
export const USES: [string, string, string][] = [
  ["Hosting", "🌐", "Processors and graphics modules work for your contracts."],
  ["Frostcoin", "🪙", "Graphics modules mine Frostcoin. You sell them when the rate is good."],
  ["AI", "🧠", "Graphics modules train your AI products and answer their users."],
];
export const PLACES = ["Garage", "Workshop", "Hall", "Data center"];
export const STAFF: [string, string, string][] = [
  ["Technician", "🔧", "Replaces defective modules and repairs air conditioners and hoses."],
  ["Administrator", "💻", "Resets fuses, restarts switches and starts the generator."],
  ["Cleaner", "🧹", "Cleans dusty racks. Dust makes cooling worse."],
  ["Salesperson", "🤝", "Accepts requests for which there is still room."],
];
export const CLIENT_KINDS = ["Website", "Online shop", "Game server", "Database", "3D rendering", "Simulation"];
export const AI_TYPES: [string, string][] = [["Chat assistant", "💬"], ["Image generator", "🖼️"], ["Translator", "🌍"], ["Voice assistant", "🎙️"], ["Coding assistant", "👩‍💻"], ["Video generator", "🎬"]];
export const SIZES = ["Small", "Medium", "Large"];
export const BALANCE = ["Contracts", "Frostcoin", "AI", "Electricity", "Wages and interest", "Repairs"];
