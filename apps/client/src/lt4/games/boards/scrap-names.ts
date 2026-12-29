// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Namen und Texte für "Schrott & Schulden" (Übersetzungsschlüssel).
import { ScrapBillKind, ScrapPerk, ScrapSkill } from "@docmost/editor-ext";

export const TOOL_NAMES = ["Wrench", "Sledgehammer", "Cordless screwdriver", "Angle grinder", "Wrecking ball"];
export const TOOL_TEXTS = [
  "Was still in the shed", "Hits hard and wide, but slowly", "Very fast and gentle on your strength, with many critical hits", "Eats through everything in its way", "One hit and half the yard is flat",
];
export const BRANCHES = ["Arm", "Body", "Yard"];
export const SKILL_TEXTS: Record<ScrapSkill, [name: string, effect: string]> = {
  power: ["Muscles", "25 % more damage"],
  speed: ["Rhythm", "8 % more hits per second"],
  reach: ["Long arm", "9 % more reach"],
  crit: ["Weak spot", "5 % more critical hits (3 × damage)"],
  zap: ["Short circuit", "8 % chance of lightning hitting up to 4 more devices"],
  energy: ["Stamina", "9 more strength"],
  rest: ["Good posture", "Hits cost 7 % less strength"],
  coffee: ["Thermos flask", "2.5 % chance of coffee (5 strength) per device"],
  count: ["More deliveries", "2 more devices in the yard"],
  tier: ["Better scrap", "New, more valuable devices"],
  value: ["Bargaining", "14 % more money per device"],
  luck: ["Gold nose", "1 % more golden devices"],
  crane: ["Crane", "Drops a weight every few seconds"],
};
export const PERK_TEXTS: Record<ScrapPerk, [name: string, effect: string]> = {
  arm: ["Strong arm", "20 % more damage"],
  lungs: ["Deep breath", "6 more strength"],
  nose: ["Regular customers", "15 % more money per device"],
  purse: ["Emergency cash", "More money at every new start"],
  advice: ["Debt counseling", "All new bills 5 % lower"],
  patience: ["Patient creditors", "One more day to pay each bill"],
  course: ["Journeyman's certificate", "Every new start with one more level of muscles, stamina and deliveries; from level 2 with a sledgehammer"],
  deal: ["Debt settlement", "10 % of the loan is waived at every new start"],
};
export const BILL_TEXTS: Record<ScrapBillKind, [icon: string, name: string, bonus: string]> = {
  power: ["⚡", "Electricity", "5 % more damage"],
  phone: ["📱", "Phone contract", "1 % more critical hits"],
  rent: ["🏚️", "Yard rent", "1 more device in the yard"],
  water: ["🚿", "Water", "3 more strength"],
  internet: ["🌐", "Internet", "4 % more money per device"],
  gym: ["🏋️", "Gym (never been there)", "2 % more hits per second"],
  car: ["🚗", "Car repair", "5 % more damage"],
  broadcast: ["📺", "Broadcasting fee", "No bonus. It has to be paid anyway."],
  dentist: ["🦷", "Dentist", "2 % more reach"],
  streaming: ["🎬", "Forgotten subscription", "0.3 % more golden devices"],
  insurance: ["☂️", "Insurance", "15 % more finds"],
  tax: ["🏛️", "Tax office", "Twice as many trust points"],
};
export const FIND_TEXTS = [
  "💾 Floppy disk", "📻 Electron tube", "📞 Brick phone", "🎧 Cassette player", "🕹️ Game cartridge", "🔲 8-bit processor", "🗂️ Punch card", "📠 Acoustic coupler", "⏰ Flip clock", "☎️ Rotary dial", "🧮 Mechanical calculator", "🖱️ Wooden mouse",
];
