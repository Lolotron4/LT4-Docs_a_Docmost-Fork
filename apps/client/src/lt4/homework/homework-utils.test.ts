import { describe, expect, it } from "vitest";
import { byDay, CalendarItem, isDay, monthDays, shiftDays, shiftMonth, subjectColor, weekDays } from "./homework-utils";

describe("Hausaufgaben-Kalender", () => {
  it("rechnet über Monats-, Jahres- und Zeitumstellungsgrenzen", () => {
    expect(shiftDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(shiftDays("2026-10-24", 2)).toBe("2026-10-26");
    expect(shiftMonth("2026-01-31", 1)).toBe("2026-02-01");
    expect(shiftMonth("2026-01-15", -1)).toBe("2025-12-01");
  });

  it("zeigt ganze Wochen, je nach Sprache ab Montag oder Sonntag", () => {
    const monday = monthDays("2026-12-22", 1);
    expect(monday[0]).toBe("2026-11-30");
    expect(monday.at(-1)).toBe("2027-01-03");
    expect(monday.length % 7).toBe(0);
    // Februar 2027 beginnt an einem Montag und passt in genau vier Wochen
    expect(monthDays("2027-02-10", 1)).toHaveLength(28);
    expect(monthDays("2026-12-22", 0)[0]).toBe("2026-11-29");
    expect(weekDays("2026-12-27", 1)[0]).toBe("2026-12-21");
    expect(weekDays("2026-12-27", 0)[0]).toBe("2026-12-27");
  });

  it("erkennt ungültige Tage aus der Adresse", () => {
    expect(isDay("2026-12-22")).toBe(true);
    expect(isDay("2026-02-30")).toBe(false);
    expect(isDay("morgen")).toBe(false);
    expect(isDay(null)).toBe(false);
  });

  it("sortiert Erledigtes nach unten, sonst nach Uhrzeit", () => {
    const item = (title: string, time: string | null, done = false) =>
      ({ key: title, title, time, done, day: "2026-12-22" }) as CalendarItem;
    const list = byDay([item("c", "10:00"), item("fertig", null, true), item("b", "08:00"), item("a", null)]);
    expect(list.get("2026-12-22")!.map((i) => i.title)).toEqual(["a", "b", "c", "fertig"]);
  });

  it("behält die Farbe eines Fachs und nimmt sonst eine freie", () => {
    const subjects = [
      { name: "Mathe", color: "blue" },
      { name: "Deutsch", color: "red" },
    ];
    expect(subjectColor(" mathe ", subjects)).toBe("blue");
    expect(subjectColor("Bio", subjects)).toBe("green");
  });
});
