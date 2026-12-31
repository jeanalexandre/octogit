import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const tokens = read("src/lib/styles/tokens.css");

/** Déclarations `--halo-*` d'un bloc dont le sélecteur est exactement `selector`. */
function haloBlock(selector: string): Record<string, string> {
  const start = tokens.indexOf(`${selector} {`);
  expect(start, `bloc ${selector}`).toBeGreaterThanOrEqual(0);
  const body = tokens.slice(start, tokens.indexOf("}", start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--halo-[a-z-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

/** Couches d'une valeur `box-shadow`, séparées par les virgules hors des parenthèses. */
function splitLayers(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === "(") depth++;
    else if (value[i] === ")") depth--;
    else if (value[i] === "," && depth === 0) {
      out.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(value.slice(start).trim());
  return out;
}

const NEW_TOKENS = ["--halo-node", "--halo-refs", "--halo-frame"];
const ALL_TOKENS = ["--halo-brand", "--halo-danger", "--halo-focus", ...NEW_TOKENS];

describe("Halo tokens (choisir-l-apparence CA-8, explorer-l-historique CA-41)", () => {
  it("every Halo token is none by default (light theme or Halo off)", () => {
    const base = haloBlock(":root");
    for (const t of ALL_TOKENS) expect(base[t], t).toBe("none");
  });

  it("personnaliser-les-palettes CA-7: the preview takes its own glow or none, whatever the root shows", () => {
    // Le bloc sans lueur vaut aussi pour un élément qui porte `data-halo` ; celui de la lueur n'exige pas la racine.
    expect(tokens).toContain("[data-halo],\n:root {");
    expect(tokens).not.toContain(':root[data-halo="on"]');
    const base = haloBlock(":root");
    expect(base["--halo-blur"]).toBe("0px");
    expect(base["--halo-soft"]).toBe("0%");
  });

  it("every Halo token is a glow only with dark theme and Halo on", () => {
    const on = haloBlock('[data-halo="on"][data-theme="dark"]');
    for (const t of ALL_TOKENS) {
      expect(on[t], t).toBeDefined();
      expect(on[t], t).not.toBe("none");
    }
  });

  // Un flou gaussien donne 50 % de l'opacité de la couche au bord : une couche pleine et une couche à `soft` %,
  // donnent 1 - 0,5 × (1 - soft / 2) au bord. Il doit valoir 60 %.
  const edgeOpacity = (soft: number) => 1 - 0.5 * (1 - soft / 200);

  it("brand, danger, focus and node glows: 8 px blur, 60 % at the edge, no spread (CA-17, CA-24, CA-25)", () => {
    const on = haloBlock('[data-halo="on"][data-theme="dark"]');
    for (const t of [
      "--halo-brand",
      "--halo-danger",
      "--halo-focus",
      "--halo-node",
      "--halo-refs",
    ]) {
      const layers = splitLayers(on[t]);
      expect(layers, t).toHaveLength(2);
      for (const l of layers) expect(l, t).toMatch(/^0 0 8px (?!\d)/);
      expect(layers[0], t).toMatch(/^0 0 8px (var\(--[a-z]+\)|currentColor)$/);
      expect(layers[1], t).toMatch(/^0 0 8px color-mix\(in srgb, .+ 40%, transparent\)$/);
      expect(edgeOpacity(40), t).toBeCloseTo(0.6, 5);
    }
  });

  it("no lane glow token: the graph strokes carry no glow (CA-41)", () => {
    expect(tokens).not.toMatch(/--halo-lane/);
    expect(tokens).not.toMatch(/drop-shadow\(/);
  });

  it("the Halo values are shared by the labels : 8 px and 40 % (CA-25)", () => {
    const on = haloBlock('[data-halo="on"][data-theme="dark"]');
    expect(on["--halo-blur"]).toBe("8px");
    expect(on["--halo-soft"]).toBe("40%");
  });

  it("no changed glow token has an inset or a spread above 1 px (CA-25)", () => {
    const on = haloBlock('[data-halo="on"][data-theme="dark"]');
    for (const t of [
      "--halo-brand",
      "--halo-danger",
      "--halo-focus",
      "--halo-node",
      "--halo-refs",
    ]) {
      expect(on[t], t).not.toMatch(/inset/);
      expect(on[t], t).not.toMatch(/0 0 \d+px \d+px/);
    }
  });

  it("the RefLabel glow is composed from the tokens, outside only (CA-25)", () => {
    const label = read("src/lib/components/RefLabel.svelte");
    expect(label).not.toMatch(/55%/);
    expect(label).not.toMatch(/inset/);
    expect(label).toMatch(/0 0 var\(--halo-blur\) var\(--lane\)/);
    expect(label).toMatch(/var\(--lane\) var\(--halo-soft\), transparent/);
  });
});

describe("Halo on graph elements (explorer-l-historique CA-41)", () => {
  const graph = read("src/lib/components/CommitGraph.svelte");
  const node = read("src/lib/components/CommitNode.svelte");

  /** Feuille de style du composant, sans ses commentaires. */
  const style = graph.slice(graph.indexOf("<style>")).replace(/\/\*[\s\S]*?\*\//g, "");

  /** Corps de chaque règle CSS du composant dont le sélecteur cible un `path` ou le trait du WIP. */
  const strokeRules = () =>
    [...style.matchAll(/([^{}]*)\{([^}]*)\}/g)]
      .filter(([, selector]) => /(^|[\s,])path\b|\.link\b|wip-link/.test(selector))
      .map(([, selector, body]) => ({ selector: selector.trim(), body }));

  it("lanes and the WIP stroke (WIP row and list) carry no glow (CA-41)", () => {
    const rules = strokeRules();
    expect(rules.map((r) => r.selector)).toEqual(
      expect.arrayContaining(["path", ".link", ".wip-link-layer", "path.wip-link-line"]),
    );
    for (const { selector, body } of rules) {
      expect(body, selector).not.toMatch(/filter|box-shadow|--halo/);
    }
    expect(graph).not.toMatch(/--halo-lane/);
  });

  it("lane strokes keep their colour, width and dashes (CA-41)", () => {
    const rule = (selector: string) =>
      strokeRules().find((r) => r.selector === selector)?.body ?? "";
    expect(rule("path")).toMatch(/stroke:\s*var\(--lane\);/);
    expect(rule("path")).toMatch(/stroke-width:\s*2;/);
    expect(rule("path")).toMatch(/fill:\s*none;/);
    expect(rule(".link")).toMatch(/stroke-dasharray:\s*3 3;/);
    expect(rule("path.wip-link-line")).toMatch(/stroke-dasharray:\s*3 3;/);
  });

  it("the node glow is not cut at the top or bottom of the row: 8 px clip margin (CA-41)", () => {
    const lanes = graph.match(/\n {2}\.lanes\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(lanes).toMatch(/overflow:\s*clip;/);
    expect(lanes).toMatch(/overflow-clip-margin:\s*8px;/);
  });

  it("commit, WIP and stash nodes use --halo-node", () => {
    expect(node).toMatch(/box-shadow:\s*var\(--halo-node\)/);
  });

  it("the line band and the hovered line carry no glow, no frame (CA-50)", () => {
    expect(graph).not.toMatch(/--halo-row/);
    expect(graph).not.toMatch(/\.trait\b/);
    for (const selector of [".band", ".band-graph", ".row:hover"]) {
      const body = graph.match(
        new RegExp(`${selector.replace(".", "\\.")}[^{}]*\\{([^}]*)\\}`),
      )?.[1];
      expect(body, selector).toBeDefined();
      expect(body, selector).not.toMatch(/box-shadow|outline|border|filter/);
    }
  });

  it("the refs column links (the wire to the node) use --halo-refs, outside only", () => {
    expect(graph).toMatch(/\.wire\s*\{[^}]*box-shadow:\s*var\(--halo-refs\)/);
    expect(graph).not.toMatch(/\.refs::before/);
  });

  it("selection frame uses --halo-frame", () => {
    expect(graph).toMatch(/\.frame\s*\{[^}]*box-shadow:\s*var\(--halo-frame\)/);
  });

  it("action buttons with their own glow keep the focus glow (brand + focus)", () => {
    expect(read("src/lib/components/WorkingChanges.svelte")).toMatch(
      /\.commit:not\(\[aria-disabled="true"\]\):focus-visible\s*\{[^}]*var\(--halo-brand\), var\(--halo-focus\)/,
    );
    expect(read("src/lib/screens/Welcome.svelte")).toMatch(
      /\.open-folder:focus-visible\s*\{[^}]*var\(--halo-brand\), var\(--halo-focus\)/,
    );
  });

  it("no component writes its own glow colour for the graph (tokens only)", () => {
    for (const src of [graph, node]) expect(src).not.toMatch(/drop-shadow\(/);
  });
});
