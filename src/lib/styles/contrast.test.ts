import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BUILT_IN, contrasts, contrastText, ratio, TINTS } from "../palette";
import { SYNTAX_KINDS } from "../syntax";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

const LANES = [1, 2, 3, 4, 5, 6].map((n) => `lane-${n}`);
const SYNTAX = SYNTAX_KINDS.map((kind) => `syntax-${kind}`);

/**
 * Ce que les specs garantissent : `[critère, textes ou traits, fonds, seuil]`. La liste de `contrasts` doit le contenir ;
 * les valeurs elles-mêmes sont mesurées plus bas, sur toute la liste.
 */
const GUARANTEED: [string, string[], string[], number][] = [
  [
    "choisir-l-apparence CA-13, text",
    ["ink", "muted", "link", "success", "warning", "danger"],
    ["surface", "surface-raised"],
    4.5,
  ],
  ["choisir-l-apparence CA-13, action button", ["on-brand"], ["brand"], 4.5],
  ["choisir-l-apparence CA-1, active theme icon", ["brand"], ["surface-raised"], 3],
  ["synchroniser CA-16, armed Force push", ["on-label"], ["danger"], 4.5],
  ["explorer-l-historique CA-12, CA-30, labels and nodes", ["on-label"], LANES, 4.5],
  [
    "choisir-l-apparence CA-13, graphics",
    [...LANES, "border-strong", "focus"],
    ["surface", "surface-raised", "selection"],
    3,
  ],
  [
    "choisir-l-apparence CA-13, lane rows",
    ["ink", "muted"],
    LANES.map((lane) => `${lane} row`),
    4.5,
  ],
  [
    "choisir-l-apparence CA-13, conflicting identity on a lane row or a selected row",
    ["danger"],
    [...LANES.map((lane) => `${lane} row`), "selection"],
    4.5,
  ],
  [
    "choisir-l-apparence CA-13, explorer-l-historique CA-50, hovered rows",
    ["ink"],
    LANES.map((lane) => `${lane} hovered row`),
    4.5,
  ],
  ["choisir-l-apparence CA-13, search result", ["ink"], ["search result row"], 4.5],
  [
    "choisir-l-apparence CA-13, focus ring in a row",
    ["focus"],
    [...LANES.flatMap((lane) => [`${lane} row`, `${lane} hovered row`]), "search result row"],
    3,
  ],
  [
    "choisir-l-apparence CA-18, file status icons of the WIP row",
    ["warning", "success", "danger", "link", "muted"],
    LANES.flatMap((lane) => [`${lane} row`, `${lane} hovered row`]),
    3,
  ],
  ["identity banner", ["ink", "success"], ["matching identity banner"], 4.5],
  ["choisir-l-apparence CA-13, selection", ["ink", "muted", "link"], ["selection"], 4.5],
  [
    "choisir-l-apparence CA-18, file status icons",
    ["warning", "success", "danger", "link", "muted"],
    ["surface", "surface-raised", "selection"],
    3,
  ],
  ["choisir-l-apparence CA-26", ["rebase-squash"], ["surface", "surface-raised", "selection"], 4.5],
  ["explorer-l-historique CA-67, modified word", ["ink"], ["added word", "removed word"], 4.5],
  [
    "explorer-l-historique CA-77, diff",
    [...SYNTAX, "ink"],
    ["surface", "added line", "removed line"],
    4.5,
  ],
  ["choisir-l-apparence CA-13, line numbers of an added line", ["muted"], ["added line"], 4.5],
  [
    "choisir-l-apparence CA-13, focus ring and selected line in a diff",
    ["focus"],
    ["added line", "removed line"],
    3,
  ],
  [
    "resoudre-les-conflits CA-29, conflict",
    [...SYNTAX, "ink"],
    ["surface-raised", ...LANES.map((lane) => `${lane} conflict block`)],
    4.5,
  ],
];

describe("WCAG AA contrast of Neon and Kraken", () => {
  it("computes the WCAG ratio", () => {
    expect(ratio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(ratio([119, 119, 119], [255, 255, 255])).toBeCloseTo(4.48, 1);
  });

  for (const { name, colors } of BUILT_IN) {
    it(`personnaliser-les-palettes CA-5: ${name} holds every pair required from a personal palette`, () => {
      const low = contrasts(colors).filter((pair) => pair.ratio < pair.min);
      expect(low.map(contrastText)).toEqual([]);
    });
  }

  it("each lane keeps 3:1 on its own row", () => {
    const pairs = contrasts(BUILT_IN[0].colors);
    for (const lane of LANES)
      expect(pairs.find((p) => p.front === lane && p.on === `${lane} row`)?.min).toBe(3);
  });

  for (const [criterion, fronts, backs, min] of GUARANTEED) {
    it(`requires from every palette what the specs guarantee: ${criterion}`, () => {
      const pairs = contrasts(BUILT_IN[0].colors);
      for (const front of fronts) {
        for (const on of backs) {
          const pair = pairs.find((p) => p.front === front && p.on === on);
          expect(pair, `${front} on ${on}`).toBeDefined();
          expect(pair!.min, `${front} on ${on}`).toBeGreaterThanOrEqual(min);
        }
      }
    });
  }

  it("measures the tints that the components really draw", () => {
    const percent = (path: string, rule: RegExp) => {
      const found = rule.exec(read(path))?.[1];
      expect(found, `${path} ${rule}`).toBeDefined();
      return Number(found) / 100;
    };
    const graph = "src/lib/components/CommitGraph.svelte";
    expect(percent(graph, /\.row \{[^}]*--band-message: (\d+)%/)).toBe(TINTS.row.dark);
    expect(percent(graph, /data-theme="light"\]\) \.row \{[^}]*--band-message: (\d+)%/)).toBe(
      TINTS.row.light,
    );
    expect(percent(graph, /\n {2}\.row:hover \{[^}]*--band-message: (\d+)%/)).toBe(
      TINTS.hover.dark,
    );
    expect(percent(graph, /data-theme="light"\]\) \.row:hover \{[^}]*--band-message: (\d+)%/)).toBe(
      TINTS.hover.light,
    );
    expect(
      percent(graph, /\.row\.match \.band \{[^}]*var\(--focus\) (\d+)%, var\(--surface\)/),
    ).toBe(TINTS.match);
    const pane = "src/lib/components/ConflictPane.svelte";
    expect(percent(pane, /\.ln\.hl \{[^}]*var\(--tint\) (\d+)%, transparent/)).toBe(TINTS.conflict);
    const diff = "src/lib/screens/DiffView.svelte";
    for (const [kind, token] of [
      ["added", "success"],
      ["removed", "danger"],
    ]) {
      const line = new RegExp(
        `\\.ln\\[data-kind="${kind}"\\] \\{[^}]*var\\(--${token}\\) (\\d+)%, transparent`,
      );
      const word = new RegExp(
        `\\.ln\\[data-kind="${kind}"\\] \\.word \\{[^}]*var\\(--${token}\\) (\\d+)%, transparent`,
      );
      expect(percent(diff, line)).toBe(TINTS.line);
      expect(percent(diff, word)).toBe(TINTS.word);
    }
  });
});
