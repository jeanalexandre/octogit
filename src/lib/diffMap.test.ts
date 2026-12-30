import { describe, expect, it } from "vitest";
import { BAR, LINE, blockAround, diffMap, marksOf, type Row } from "./diffMap";

/** « . » : inchangée, « - » : supprimée, « + » : ajoutée, « * » : les deux, côte à côte. */
const rows = (kinds: string): Row[] =>
  [...kinds].map((k) => ({ removed: "-*".includes(k), added: "+*".includes(k) }));

describe("diffMap: where each row and each hunk of a diff is", () => {
  it("a hunk is a run of changed rows, whatever their kind", () => {
    expect(diffMap(rows(".-+..+.*"), "none").blocks).toEqual([
      { start: 1, end: 3 },
      { start: 5, end: 6 },
      { start: 7, end: 8 },
    ]);
    expect(diffMap(rows("..."), "none").blocks).toEqual([]);
  });

  it("the bar of a hunk pushes its rows and those below, the side header pushes them all", () => {
    const kinds = rows(".-+..+.");
    expect([0, 1, 3, 5, 7].map(diffMap(kinds, "none").topOf)).toEqual(
      [0, 1, 3, 5, 7].map((row) => row * LINE),
    );
    expect([0, 1, 3, 5, 7].map(diffMap(kinds, "header").topOf)).toEqual(
      [0, 1, 3, 5, 7].map((row) => BAR + row * LINE),
    );
    expect([0, 1, 3, 5, 7].map(diffMap(kinds, "hunks").topOf)).toEqual([
      0,
      LINE + BAR,
      3 * LINE + BAR,
      5 * LINE + 2 * BAR,
      7 * LINE + 2 * BAR,
    ]);
  });

  it("rowAt gives back the row, a bar belongs to the start of its hunk, and stays inside the diff", () => {
    for (const bars of ["none", "header", "hunks"] as const) {
      const map = diffMap(rows(".-+..+."), bars);
      for (const row of [0, 0.5, 1, 2.25, 4, 5, 6.75, 7])
        expect(map.rowAt(map.topOf(row)), `${bars} ${row}`).toBeCloseTo(row);
      expect(map.rowAt(-50)).toBe(0);
      expect(map.rowAt(10_000)).toBe(7);
    }
    expect(diffMap(rows(".-+..+."), "hunks").rowAt(LINE + BAR / 2)).toBe(1);
  });

  it("a hunk is aligned on the 3rd row above it, its bar included, or on the top of the diff", () => {
    const map = diffMap(rows("...-....+"), "hunks");
    expect(map.alignTop(0)).toBe(0);
    expect(map.alignTop(1)).toBe(5 * LINE + BAR);
    expect(diffMap(rows("....-"), "header").alignTop(0)).toBe(BAR + LINE);
  });
});

describe("blockAround: the current hunk after a scroll by hand", () => {
  // Blocs aux rangs 10, 30 et 50 ; 60 lignes.
  const map = diffMap(
    Array.from({ length: 60 }, (_, i) => ({ removed: false, added: [10, 30, 50].includes(i) })),
    "none",
  );
  const from = (row: number, count: number) => blockAround(map, row * LINE, count * LINE);

  it("is the first visible hunk", () => {
    expect(from(5, 10)).toEqual({ current: 0, previous: -1, next: 1 });
    expect(from(10, 45)).toEqual({ current: 0, previous: -1, next: 1 });
    expect(from(11, 45)).toEqual({ current: 1, previous: 0, next: 2 });
    expect(from(45, 15)).toEqual({ current: 2, previous: 1, next: 3 });
  });

  it("without a visible hunk, is the last one above, or the first; Previous and Next go to the nearest", () => {
    expect(from(15, 10)).toEqual({ current: 0, previous: 0, next: 1 });
    expect(from(52, 8)).toEqual({ current: 2, previous: 2, next: 3 });
    expect(from(0, 8)).toEqual({ current: 0, previous: -1, next: 0 });
  });
});

describe("marksOf: the marks of the overview band", () => {
  it("puts removed rows and added rows at their place, on their own side", () => {
    expect(marksOf(rows("..-+......"), 100)).toEqual({
      removed: [{ top: 20, height: 10 }],
      added: [{ top: 30, height: 10 }],
    });
    expect(marksOf(rows("*"), 100)).toEqual({
      removed: [{ top: 0, height: 100 }],
      added: [{ top: 0, height: 100 }],
    });
  });

  it("covers the whole band for a file only added", () => {
    expect(marksOf(rows("+".repeat(7)), 100).added).toEqual([{ top: 0, height: 100 }]);
  });

  it("keeps a single changed row visible in a diff of 5 000 rows, at both ends too", () => {
    for (const at of [0, 2500, 4999]) {
      const kinds = Array.from({ length: 5000 }, (_, i) => (i === at ? "+" : ".")).join("");
      const [mark] = marksOf(rows(kinds), 600).added;
      expect(mark.height).toBeGreaterThanOrEqual(2);
      expect(mark.top).toBeCloseTo((at / 5000) * 600, -1);
      expect(mark.top + mark.height).toBeLessThanOrEqual(600);
    }
  });

  it("never has more marks than the band has pixels", () => {
    const { removed, added } = marksOf(rows(".-.+".repeat(25_000)), 600);
    expect(removed.length + added.length).toBeLessThanOrEqual(600);
  });

  it("has no mark before the band is measured", () => {
    expect(marksOf(rows("+"), 0)).toEqual({ removed: [], added: [] });
    expect(marksOf([], 100)).toEqual({ removed: [], added: [] });
  });
});
