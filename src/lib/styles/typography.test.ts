import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

it("root font is SF Pro 13px", () => {
  const css = read("src/app.css");
  expect(css).toMatch(/font-size:\s*13px/);
  expect(css).toContain("SF Pro");
});

it("distribuer-et-mettre-a-jour CA-3: --font-ui and --font-mono carry the per-system fallbacks, nothing else hardcodes SF Mono", () => {
  const css = read("src/app.css");
  const ui = css.match(/--font-ui:\s*([^;]*);/)?.[1] ?? "";
  const mono = css.match(/--font-mono:\s*([^;]*);/)?.[1] ?? "";
  expect(ui).toContain("SF Pro Text");
  expect(ui).toContain("system-ui");
  expect(ui).toContain('"Segoe UI"');
  for (const font of ['"SF Mono"', "Consolas", '"DejaVu Sans Mono"', '"Liberation Mono"']) {
    expect(mono).toContain(font);
  }
  expect(mono).toMatch(/monospace$/);
  const files = execFileSync("git", ["ls-files", "src"], { encoding: "utf8" })
    .split("\n")
    .filter((f) => /\.(svelte|css)$/.test(f) && f !== "src/app.css");
  expect(files.length).toBeGreaterThan(10);
  const offenders = files.filter((f) => /SF Mono|SFMono|ui-monospace/.test(read(f)));
  expect(offenders).toEqual([]);
});

it("explorer-l-historique CA-12: CommitNode initials are bold, at least 12px, on-label on a 24px circle filled with the lane", () => {
  const node = read("src/lib/components/CommitNode.svelte").match(/\.node\s*{[^}]*}/)?.[0] ?? "";
  expect(Number(node.match(/font-size:\s*(\d+)px/)?.[1])).toBeGreaterThanOrEqual(12);
  expect(node).toMatch(/width:\s*24px/);
  expect(node).toMatch(/height:\s*24px/);
  expect(node).toMatch(/font-weight:\s*700;/);
  expect(node).toMatch(/background:\s*var\(--lane\);/);
  expect(node).toMatch(/[^-]color:\s*var\(--on-label\);/);
});

it("History: commit summary 14px, no repository path in the header (S-78, decision 3a)", () => {
  const svelte = read("src/lib/screens/History.svelte");
  const summary =
    read("src/lib/components/CommitGraph.svelte").match(/\.summary\s*{[^}]*}/)?.[0] ?? "";
  expect(summary).toMatch(/font-size:\s*14px/);
  expect(svelte).not.toMatch(/class="path"/);
});
