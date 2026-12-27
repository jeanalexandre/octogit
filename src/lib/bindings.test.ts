import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

it("pnpm gen:bindings leaves the committed src/lib/bindings.ts unchanged, on every run", () => {
  const file = join(process.cwd(), "src/lib/bindings.ts");
  const committed = readFileSync(file, "utf8");
  // Sous Windows, `pnpm` est un script `.cmd` : il ne se lance que par le shell.
  const shell = process.platform === "win32";
  const run = () =>
    execFileSync("pnpm", ["gen:bindings"], { cwd: process.cwd(), stdio: "pipe", shell });
  run();
  expect(readFileSync(file, "utf8")).toBe(committed);
  run();
  expect(readFileSync(file, "utf8")).toBe(committed);
  expect(committed).toContain("getLaunchState");
  expect(committed).toContain("installCommandLineTools");
  expect(committed).toContain("recheckGit");
  expect(committed).toContain("openGitInstallPage");
  expect(committed).toContain("copyGitInstallAddress");
}, 120_000);
