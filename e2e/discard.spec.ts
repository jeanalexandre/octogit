import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const sizes = [
  { width: 1500, height: 900 },
  { width: 1920, height: 1080 },
];

const wip = (page: Page) => page.getByRole("button", { name: /WIP/ });
const panel = (page: Page) => page.getByRole("region", { name: "Working changes" });
const group = (page: Page, name: "Unstaged" | "Staged") =>
  panel(page).getByRole("list", { name, exact: true });
const row = (page: Page, name: "Unstaged" | "Staged", file: RegExp) =>
  group(page, name).getByRole("button", { name: file });

function git(repo: string, ...args: string[]): string {
  return execFileSync("git", ["-C", repo, ...args], {
    encoding: "utf8",
    env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
  });
}

async function open(page: Page) {
  const repo = ws.repo("discard");
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await expect(wip(page)).toBeVisible();
  return repo;
}

/** Clic droit sur un fichier d'un groupe : le menu n'a que « Discard this file », qui ouvre le dialogue. */
async function discardMenu(page: Page, from: "Unstaged" | "Staged", file: RegExp) {
  await row(page, from, file).click({ button: "right" });
  const items = page.getByRole("menuitem");
  await expect(items).toHaveCount(1);
  await expect(items).toHaveText("Discard this file");
  await items.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
}

async function confirm(page: Page) {
  await page.getByRole("dialog").getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

for (const size of sizes) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test("preparer-un-commit CA-25 : Discard sur Unstaged garde la partie indexée, Cancel ne change rien", async ({
      page,
    }) => {
      const repo = await open(page);
      const cached = git(repo, "diff", "--cached", "--", "git/command.rs");
      await discardMenu(page, "Unstaged", /command\.rs/);
      await expect(page.getByRole("dialog", { name: "Discard command.rs?" })).toContainText(
        "Unstaged changes will be lost.",
      );
      await page.getByRole("button", { name: "Cancel" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(git(repo, "diff", "--", "git/command.rs")).toContain("C09 edited");

      await discardMenu(page, "Unstaged", /command\.rs/);
      await confirm(page);
      await expect(row(page, "Unstaged", /command\.rs/)).toHaveCount(0);
      expect(git(repo, "diff", "--", "git/command.rs")).toBe("");
      expect(git(repo, "diff", "--cached", "--", "git/command.rs")).toBe(cached);
      await expect(row(page, "Staged", /command\.rs/)).toBeVisible();
    });

    test("preparer-un-commit CA-26 : Discard d'un fichier non suivi le supprime, Escape ne change rien", async ({
      page,
    }) => {
      const repo = await open(page);
      const file = join(repo, "lib", "ProfileBadge.svelte");
      await discardMenu(page, "Unstaged", /ProfileBadge\.svelte/);
      await expect(
        page.getByRole("dialog", { name: "Discard ProfileBadge.svelte?" }),
      ).toContainText("ProfileBadge.svelte will be deleted.");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(existsSync(file)).toBe(true);

      await discardMenu(page, "Unstaged", /ProfileBadge\.svelte/);
      await confirm(page);
      await expect(row(page, "Unstaged", /ProfileBadge\.svelte/)).toHaveCount(0);
      expect(existsSync(file)).toBe(false);
    });

    test("preparer-un-commit CA-39 : Discard sur Staged rend le fichier à HEAD, Cancel et Escape ne changent rien", async ({
      page,
    }) => {
      const repo = await open(page);
      const head = git(repo, "show", "HEAD:git/command.rs");
      const keep = git(repo, "diff", "--", "keep.txt");
      await discardMenu(page, "Staged", /command\.rs/);
      await expect(page.getByRole("dialog", { name: "Discard command.rs?" })).toContainText(
        "Staged and unstaged changes will be lost.",
      );
      await page.getByRole("button", { name: "Cancel" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await discardMenu(page, "Staged", /command\.rs/);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(git(repo, "diff", "--cached", "--", "git/command.rs")).toContain("C02 staged");
      await expect(row(page, "Staged", /command\.rs/)).toBeVisible();

      await discardMenu(page, "Staged", /command\.rs/);
      await confirm(page);
      await expect(row(page, "Staged", /command\.rs/)).toHaveCount(0);
      await expect(row(page, "Unstaged", /command\.rs/)).toHaveCount(0);
      expect(readFileSync(join(repo, "git", "command.rs"), "utf8")).toBe(head);
      expect(git(repo, "diff", "--", "git/command.rs")).toBe("");
      expect(git(repo, "diff", "--cached", "--", "git/command.rs")).toBe("");
      expect(git(repo, "diff", "--", "keep.txt")).toBe(keep);
      await expect(row(page, "Staged", /Toast\.svelte/)).toBeVisible();
    });

    test("preparer-un-commit CA-39 : Discard d'un fichier ajouté à l'index le supprime du disque", async ({
      page,
    }) => {
      const repo = await open(page);
      const file = join(repo, "lib", "Toast.svelte");
      await discardMenu(page, "Staged", /Toast\.svelte/);
      await expect(page.getByRole("dialog", { name: "Discard Toast.svelte?" })).toContainText(
        "Toast.svelte will be deleted.",
      );
      await page.keyboard.press("Escape");
      expect(existsSync(file)).toBe(true);

      await discardMenu(page, "Staged", /Toast\.svelte/);
      await confirm(page);
      await expect(row(page, "Staged", /Toast\.svelte/)).toHaveCount(0);
      await expect(row(page, "Unstaged", /Toast\.svelte/)).toHaveCount(0);
      expect(existsSync(file)).toBe(false);
    });

    test("preparer-un-commit CA-42 : Discard d'un renommage indexé le défait sur ses deux chemins", async ({
      page,
    }) => {
      const repo = await open(page);
      await discardMenu(page, "Staged", /src\/b\.ts/);
      await expect(page.getByRole("dialog", { name: "Discard b.ts?" })).toContainText(
        "The rename and its changes will be lost.",
      );
      await page.getByRole("button", { name: "Cancel" }).click();
      expect(existsSync(join(repo, "src", "b.ts"))).toBe(true);

      await discardMenu(page, "Staged", /src\/b\.ts/);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(existsSync(join(repo, "src", "b.ts"))).toBe(true);

      await discardMenu(page, "Staged", /src\/b\.ts/);
      await confirm(page);
      await expect(row(page, "Staged", /src\/b\.ts/)).toHaveCount(0);
      expect(existsSync(join(repo, "src", "b.ts"))).toBe(false);
      expect(readFileSync(join(repo, "src", "a.ts"), "utf8")).toBe(
        git(repo, "show", "HEAD:src/a.ts"),
      );
      expect(git(repo, "status", "--porcelain", "--", "src")).toBe("");
    });

    test("preparer-un-commit CA-42 : Discard d'un fichier supprimé puis indexé le rend depuis HEAD", async ({
      page,
    }) => {
      const repo = await open(page);
      const file = join(repo, "gone.txt");
      await discardMenu(page, "Staged", /gone\.txt/);
      await expect(page.getByRole("dialog", { name: "Discard gone.txt?" })).toContainText(
        "Staged and unstaged changes will be lost.",
      );
      await page.keyboard.press("Escape");
      expect(existsSync(file)).toBe(false);

      await discardMenu(page, "Staged", /gone\.txt/);
      await confirm(page);
      await expect(row(page, "Staged", /gone\.txt/)).toHaveCount(0);
      expect(readFileSync(file, "utf8")).toBe(git(repo, "show", "HEAD:gone.txt"));
    });
  });
}
