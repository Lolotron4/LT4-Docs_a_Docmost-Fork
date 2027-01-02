import { describe, expect, it } from "vitest";
import { unconfirmed } from "./use-live-world";

describe("unbestätigte Eingaben", () => {
  const order = (k: number, r = 0) => ({ c: "train", r, k, s: 0 });
  it("fallen weg, sobald der Server sie kennt", () => {
    expect(unconfirmed([order(5)], [order(5)], 3)).toEqual([]);
    // zweimal dasselbe im selben Schritt, erst einmal bestätigt
    expect(unconfirmed([order(5), order(5)], [order(5)], 3)).toHaveLength(1);
  });
  it("bleiben, bis ihr Schritt gesichert ist", () => {
    expect(unconfirmed([order(5), order(9)], [], 7)).toEqual([order(9)]);
    expect(unconfirmed([order(5, 1)], [order(5, 2)], 3)).toHaveLength(1);
  });
});
