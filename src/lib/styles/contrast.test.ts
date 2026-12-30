import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SYNTAX_KINDS } from "../syntax";

const css = readFileSync(join(process.cwd(), "src/lib/styles/tokens.css"), "utf8");

type Rgb = [number, number, number];

/** Déclarations `--nom: #rrggbb` du bloc dont le sélecteur est exactement `selector`. */
function declarations(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  const body = css.slice(css.indexOf("{", start), css.indexOf("}", start));
  const out: Record<string, string> = {};
  for (const [, name, value] of body.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)) {
    out[name] = value;
  }
  return out;
}

const NEON_DARK = declarations(':root[data-theme="dark"]');
const NEON_LIGHT = declarations(':root[data-theme="light"]');

/** Les quatre combinaisons : une palette complète chacune (Neon par défaut, Kraken surcharge tout). */
const COMBINATIONS: Record<string, { tokens: Record<string, string>; dark: boolean }> = {
  "Neon dark": { tokens: NEON_DARK, dark: true },
  "Neon light": { tokens: NEON_LIGHT, dark: false },
  "Kraken dark": {
    tokens: { ...NEON_DARK, ...declarations(':root[data-palette="kraken"][data-theme="dark"]') },
    dark: true,
  },
  "Kraken light": {
    tokens: { ...NEON_LIGHT, ...declarations(':root[data-palette="kraken"][data-theme="light"]') },
    dark: false,
  },
};

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

/** `front` à `alpha` sur `back` (teintes dérivées de `docs/ux/tokens.md`). */
const mix = (front: Rgb, alpha: number, back: Rgb): Rgb =>
  front.map((c, i) => c * alpha + back[i] * (1 - alpha)) as Rgb;

/** Luminance relative WCAG 2. */
function luminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const LANES = [1, 2, 3, 4, 5, 6].map((n) => `lane-${n}`);

describe("WCAG AA contrast of tokens.css", () => {
  it("computes the WCAG ratio", () => {
    expect(ratio(rgb("#000000"), rgb("#ffffff"))).toBeCloseTo(21, 5);
    expect(ratio(rgb("#777777"), rgb("#ffffff"))).toBeCloseTo(4.48, 1);
  });

  for (const [name, { tokens, dark }] of Object.entries(COMBINATIONS)) {
    describe(name, () => {
      const c = (token: string): Rgb => {
        expect(tokens[token], `--${token}`).toBeDefined();
        return rgb(tokens[token]);
      };
      const check = (label: string, front: Rgb, back: Rgb, min: number) => {
        const got = ratio(front, back);
        expect(got, `${label}: ${got.toFixed(2)}:1`).toBeGreaterThanOrEqual(min);
      };

      it("gives text 4.5:1 on surface and surface-raised", () => {
        for (const back of ["surface", "surface-raised"]) {
          for (const text of ["ink", "muted", "link", "success", "warning", "danger"]) {
            check(`${text} on ${back}`, c(text), c(back), 4.5);
          }
        }
      });

      it("gives on-brand 4.5:1 on brand", () => {
        check("on-brand on brand", c("on-brand"), c("brand"), 4.5);
      });

      it("synchroniser CA-16: gives on-label 4.5:1 on danger (armed Force push) and the warning bar 4.5:1 text, 3:1 icon and border", () => {
        check("on-label on danger", c("on-label"), c("danger"), 4.5);
        check("ink on the bar", c("ink"), c("surface-raised"), 4.5);
        check("warning on the bar", c("warning"), c("surface-raised"), 3);
      });

      it("explorer-l-historique CA-12, CA-30: gives on-label (labels, node initials and icon) 4.5:1 on every lane", () => {
        for (const lane of LANES) check(`on-label on ${lane}`, c("on-label"), c(lane), 4.5);
      });

      it("gives lanes, border-strong and focus 3:1 on surface and surface-raised", () => {
        for (const back of ["surface", "surface-raised"]) {
          for (const token of [...LANES, "border-strong", "focus"]) {
            check(`${token} on ${back}`, c(token), c(back), 3);
          }
        }
      });

      it("keeps text 4.5:1 on the derived tints", () => {
        const alpha = dark ? 0.14 : 0.1;
        for (const lane of LANES) {
          const tint = mix(c(lane), alpha, c("surface"));
          for (const text of ["ink", "muted"]) {
            check(`${text} on ${lane} tint`, c(text), tint, 4.5);
          }
        }
        const conforming = mix(c("success"), 0.12, c("surface-raised"));
        check("success on conforming banner", c("success"), conforming, 4.5);
        check("ink on conforming banner", c("ink"), conforming, 4.5);
      });

      it("gives ink, muted and link 4.5:1, focus and border-strong 3:1 on selection", () => {
        for (const text of ["ink", "muted", "link"]) {
          check(`${text} on selection`, c(text), c("selection"), 4.5);
        }
        for (const token of ["focus", "border-strong"]) {
          check(`${token} on selection`, c(token), c("selection"), 3);
        }
      });

      it("choisir-l-apparence CA-18: gives every file status icon 3:1 on surface, surface-raised and selection", () => {
        // Couleurs de FileStatusIcon.svelte : crayon warning, + success, − danger, → link, ? muted, ⚠ danger, ✓ success.
        for (const token of ["warning", "success", "danger", "link", "muted"]) {
          for (const back of ["surface", "surface-raised", "selection"]) {
            check(`${token} on ${back}`, c(token), c(back), 3);
          }
        }
      });

      it("choisir-l-apparence CA-23: gives the Toast message and Details 4.5:1, its close icon and error bar 3:1, on surface-raised", () => {
        check("ink on Toast", c("ink"), c("surface-raised"), 4.5);
        check("link (Details) on Toast", c("link"), c("surface-raised"), 4.5);
        check("muted (close icon) on Toast", c("muted"), c("surface-raised"), 3);
        check("border-strong (close frame) on Toast", c("border-strong"), c("surface-raised"), 3);
        check("danger (error bar and icon) on Toast", c("danger"), c("surface-raised"), 3);
        check("success (bar and icon) on Toast", c("success"), c("surface-raised"), 3);
        check("warning (offline bar and icon) on Toast", c("warning"), c("surface-raised"), 3);
        check("muted (neutral info icon) on Toast", c("muted"), c("surface-raised"), 3);
      });

      it("choisir-l-apparence CA-26: gives rebase-squash 4.5:1 on surface, surface-raised and selection", () => {
        for (const back of ["surface", "surface-raised", "selection"]) {
          check(`rebase-squash on ${back}`, c("rebase-squash"), c(back), 4.5);
        }
      });

      it("explorer-l-historique CA-77: gives every syntax color 4.5:1 on an unchanged, added and removed line", () => {
        const lines = {
          unchanged: c("surface"),
          added: mix(c("success"), 0.18, c("surface")),
          removed: mix(c("danger"), 0.18, c("surface")),
        };
        for (const kind of SYNTAX_KINDS) {
          for (const [line, back] of Object.entries(lines)) {
            check(`syntax-${kind} on an ${line} line`, c(`syntax-${kind}`), back, 4.5);
          }
        }
      });

      it("resoudre-les-conflits CA-29: gives every syntax color 4.5:1 on Ours and Theirs, and on a line to do whatever the lane", () => {
        const pane = readFileSync(
          join(process.cwd(), "src/lib/components/ConflictPane.svelte"),
          "utf8",
        );
        const percent = /\.ln\.hl \{[^}]*var\(--tint\) (\d+)%, transparent/.exec(pane)?.[1];
        expect(percent).toBeDefined();
        for (const kind of SYNTAX_KINDS) {
          const front = c(`syntax-${kind}`);
          check(`syntax-${kind}`, front, c("surface-raised"), 4.5);
          for (const lane of LANES) {
            const back = mix(c(lane), Number(percent) / 100, c("surface-raised"));
            check(`syntax-${kind} on a ${lane} line to do`, front, back, 4.5);
          }
        }
      });

      it("keeps lane, focus and border-strong 3:1 on the derived tints", () => {
        const alpha = dark ? 0.14 : 0.1;
        for (const lane of LANES) {
          const tint = mix(c(lane), alpha, c("surface"));
          check(`${lane} on its tint`, c(lane), tint, 3);
        }
      });
    });
  }
});
