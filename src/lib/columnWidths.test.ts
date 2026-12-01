import { describe, expect, it } from "vitest";
import {
  DEFAULT_COLUMN_WIDTHS,
  FALLBACK_TITLE_WIDTHS,
  clampColumnWidth,
  fitWidths,
  maxColumnWidth,
  widthsFromList,
  widthsToList,
} from "./columnWidths";

describe("defaults (organiser-l-espace CA-14, CA-20)", () => {
  it("are 180 px for the refs and 160, 110 and 76 px for author, date and SHA", () => {
    expect(DEFAULT_COLUMN_WIDTHS).toEqual({ refs: 180, author: 160, date: 110, sha: 76 });
  });

  it("have a title fallback under every default", () => {
    for (const id of ["refs", "author", "date", "sha"] as const)
      expect(FALLBACK_TITLE_WIDTHS[id]).toBeLessThan(DEFAULT_COLUMN_WIDTHS[id]);
  });
});

describe("widths exchanged with Rust (organiser-l-espace CA-19)", () => {
  it("goes from a list to a table and back, in column order", () => {
    const list = [
      { column: "refs" as const, width: 260 },
      { column: "sha" as const, width: 90 },
    ];
    expect(widthsFromList(list)).toEqual({ refs: 260, sha: 90 });
    expect(widthsToList({ sha: 90, refs: 260 })).toEqual(list);
    expect(widthsToList({})).toEqual([]);
  });
});

describe("clampColumnWidth (organiser-l-espace CA-21)", () => {
  it("stops at the title width on the left and at the room on the right, in whole pixels", () => {
    expect(clampColumnWidth(10, 60, 400)).toBe(60);
    expect(clampColumnWidth(900, 60, 400)).toBe(400);
    expect(clampColumnWidth(120.4, 60, 400)).toBe(120);
  });

  it("keeps the title whole even when there is no room", () => {
    expect(clampColumnWidth(200, 60, 40)).toBe(60);
  });
});

describe("maxColumnWidth (organiser-l-espace CA-21)", () => {
  it("leaves 200 px to the message, the graph and the other columns kept", () => {
    expect(maxColumnWidth(1000, 274, 346)).toBe(180);
  });

  it("is unbounded while the zone is not measured", () => {
    expect(maxColumnWidth(0, 274, 346)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("fitWidths (organiser-l-espace CA-23)", () => {
  it("keeps the set widths when they fit", () => {
    expect(fitWidths([180, 160, 110, 76], [100, 60, 40, 40], 600)).toEqual([180, 160, 110, 76]);
  });

  it("shrinks every column together when they do not fit, none under its minimum", () => {
    const fitted = fitWidths([300, 300, 300, 300], [100, 60, 40, 40], 800);
    expect(fitted.reduce((a, b) => a + b, 0)).toBe(800);
    fitted.forEach((w, i) => {
      expect(w).toBeLessThan(300);
      expect(w).toBeGreaterThanOrEqual([100, 60, 40, 40][i]);
    });
  });

  it("goes down to the minimums, never lower, when the room is too small", () => {
    expect(fitWidths([300, 300, 300, 300], [100, 60, 40, 40], 100)).toEqual([100, 60, 40, 40]);
  });

  it("does not shrink a column already at its minimum below it", () => {
    const fitted = fitWidths([100, 300], [100, 60], 250);
    expect(fitted[0]).toBe(100);
    expect(fitted[1]).toBe(150);
  });

  it("changes nothing without a measured room", () => {
    expect(fitWidths([300, 300], [100, 60], Number.POSITIVE_INFINITY)).toEqual([300, 300]);
  });

  it("works on any number of columns, none included", () => {
    expect(fitWidths([], [], 10)).toEqual([]);
    expect(fitWidths([300], [100], 150)).toEqual([150]);
  });
});
