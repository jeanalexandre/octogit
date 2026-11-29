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

const NEW_TOKENS = ["--halo-node", "--halo-row", "--halo-refs", "--halo-frame"];
const ALL_TOKENS = ["--halo-lane", "--halo-brand", "--halo-danger", "--halo-focus", ...NEW_TOKENS];

describe("Halo tokens (choisir-l-apparence CA-8, explorer-l-historique CA-41)", () => {
  it("every Halo token is none by default (light theme or Halo off)", () => {
    const base = haloBlock(":root");
    for (const t of ALL_TOKENS) expect(base[t], t).toBe("none");
  });

  it("every Halo token is a glow only with dark theme and Halo on", () => {
    const on = haloBlock(':root[data-halo="on"][data-theme="dark"]');
    for (const t of ALL_TOKENS) {
      expect(on[t], t).toBeDefined();
      expect(on[t], t).not.toBe("none");
    }
  });

  it("danger glow starts at 60 % opacity or more (CA-17)", () => {
    const on = haloBlock(':root[data-halo="on"][data-theme="dark"]');
    const pct = (v: string) => Number(/(\d+)%, transparent/.exec(v)?.[1]);
    expect(pct(on["--halo-danger"])).toBeGreaterThanOrEqual(60);
    expect(pct(on["--halo-brand"])).toBeGreaterThanOrEqual(60);
    for (const t of ["--halo-brand", "--halo-danger", "--halo-focus"]) {
      expect(Number(/0 0 (\d+)px/.exec(on[t])?.[1]), t).toBeGreaterThanOrEqual(8);
    }
  });
});

describe("Halo on graph elements (explorer-l-historique CA-41)", () => {
  const graph = read("src/lib/components/CommitGraph.svelte");
  const node = read("src/lib/components/CommitNode.svelte");

  it("lanes and the WIP link (paths) use --halo-lane", () => {
    expect(graph).toMatch(/path\s*\{[^}]*filter:\s*var\(--halo-lane\)/);
  });

  it("commit, WIP and stash nodes use --halo-node", () => {
    expect(node).toMatch(/box-shadow:\s*var\(--halo-node\)/);
  });

  it("commit lines use --halo-row", () => {
    expect(graph).toMatch(/\.trait\s*\{[^}]*box-shadow:\s*var\(--halo-row\)/);
  });

  it("refs column uses --halo-refs", () => {
    expect(graph).toMatch(/\.refs::before\s*\{[^}]*box-shadow:\s*var\(--halo-refs\)/);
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
