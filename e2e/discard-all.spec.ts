import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { FIXTURE_IDENTITY, toasts, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const sizes = [
  { width: 1500, height: 900 },
  { width: 1920, height: 1080 },
];

const REASON = "Operation in progress.";

const wip = (page: Page) => page.getByRole("button", { name: /WIP/ });
const panel = (page: Page) => page.getByRole("region", { name: "Working changes" });
const discardAll = (page: Page) => panel(page).getByRole("button", { name: "Discard all changes" });
const dialog = (page: Page) => page.getByRole("dialog", { name: "Discard all changes?" });
const banner = (page: Page) => page.getByRole("region", { name: "Operation in progress" });
const resolver = (page: Page) => page.getByRole("region", { name: "Resolve conflicts" });
const section = (page: Page, index: number) =>
  page.getByRole("navigation", { name: "Branches" }).locator(".items").nth(index);
const stashRow = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Branches" }).getByRole("button", { name });
const detail = (page: Page) => page.getByRole("region", { name: "Commit detail" });

/** `git status --porcelain` brut (jamais rogné) : ce qui est comparé avant et après. */
function porcelain(repo: string): string {
  return execFileSync("git", ["-C", repo, "status", "--porcelain"], {
    encoding: "utf8",
    env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
  });
}

async function open(page: Page, script: "discard-all" | "empty", prepare?: (repo: string) => void) {
  const repo = ws.repo(script);
  prepare?.(repo);
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await expect(wip(page)).toBeVisible();
  return repo;
}

/** Un dépôt sans commit : `lib/new.txt` indexé, `loose.txt` non suivi. */
function withoutCommit(repo: string) {
  mkdirSync(join(repo, "lib"));
  writeFileSync(join(repo, "lib", "new.txt"), "new\n");
  writeFileSync(join(repo, "loose.txt"), "loose\n");
  ws.terminal(repo, "add", "lib/new.txt");
}

for (const size of sizes) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test("preparer-un-commit CA-36 : « Discard all » est un petit bouton sans texte, actif, avec une infobulle au survol et au focus", async ({
      page,
    }) => {
      await open(page, "discard-all");
      const button = discardAll(page);
      await expect(button).toBeVisible();
      await expect(button).toHaveText("");
      await expect(button).toHaveAttribute("aria-disabled", "false");
      await button.hover();
      await expect(page.getByRole("tooltip")).toHaveText("Discard all changes");
      await page.mouse.move(0, 0);
      await button.focus();
      await expect(page.getByRole("tooltip")).toHaveText("Discard all changes");
      // Infobulle entière dans la fenêtre : ni coupée au bord droit, ni passée sous le bord gauche.
      const box = await page.getByRole("tooltip").boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(size.width);
      expect(box!.y + box!.height).toBeLessThanOrEqual(size.height);
    });

    test("preparer-un-commit CA-36 : sur un dépôt sans commit et propre, le bouton est atténué (Nothing to discard.), sans ligne de message, un clic n'ouvre rien", async ({
      page,
    }) => {
      await open(page, "empty");
      await expect(panel(page)).toContainText("Working tree clean.");
      const off = discardAll(page);
      await expect(off).toHaveAttribute("aria-disabled", "true");
      await off.hover();
      await expect(page.getByRole("tooltip")).toHaveText("Nothing to discard.");
      await page.mouse.move(0, 0);
      await off.focus();
      await expect(page.getByRole("tooltip")).toHaveText("Nothing to discard.");
      await expect(panel(page).locator("p", { hasText: "Nothing to discard." })).toHaveCount(0);
      await off.click({ force: true });
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });

    test("preparer-un-commit CA-37 : le dialogue compte les fichiers distincts, Cancel, Échap et Entrée ne changent rien", async ({
      page,
    }) => {
      const repo = await open(page, "discard-all");
      const before = porcelain(repo);
      await discardAll(page).click();
      await expect(dialog(page)).toBeVisible();
      await expect(dialog(page)).toContainText(
        "2 staged, 1 unstaged and 1 untracked files will be lost. Untracked files will be deleted.",
      );
      await expect(dialog(page)).toContainText("This cannot be undone.");
      await expect(dialog(page).getByRole("button", { name: "Cancel" })).toBeFocused();
      await expect(dialog(page).getByRole("button", { name: "Discard all" })).toBeVisible();

      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(porcelain(repo)).toBe(before);

      await discardAll(page).click();
      await dialog(page).getByRole("button", { name: "Cancel" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(porcelain(repo)).toBe(before);

      // Entrée sans déplacer le focus : Cancel le tient, le dialogue se ferme.
      await discardAll(page).click();
      await expect(dialog(page).getByRole("button", { name: "Cancel" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(porcelain(repo)).toBe(before);
    });

    test("preparer-un-commit CA-37 : un seul fichier suivi modifié, sans phrase sur les fichiers non suivis", async ({
      page,
    }) => {
      await open(page, "discard-all", (repo) => {
        // Il ne reste que `keep.txt`, suivi et modifié non indexé.
        ws.terminal(repo, "reset", "-q");
        ws.terminal(repo, "checkout", "--", "git");
        rmSync(join(repo, "lib", "ProfileBadge.svelte"));
      });
      await discardAll(page).click();
      await expect(dialog(page)).toContainText(
        "1 unstaged file will be lost. This cannot be undone.",
      );
      await expect(dialog(page)).not.toContainText("Untracked files will be deleted.");
    });

    test("preparer-un-commit CA-38 : Discard all remet l'arbre propre, garde le fichier ignoré, sélectionne le dernier commit", async ({
      page,
    }) => {
      const repo = await open(page, "discard-all");
      await discardAll(page).click();
      await dialog(page).getByRole("button", { name: "Discard all" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(wip(page)).toHaveCount(0);
      await expect(detail(page)).toContainText(ws.git(repo, "rev-parse", "HEAD"));
      expect(porcelain(repo)).toBe("");
      expect(existsSync(join(repo, "lib", "ProfileBadge.svelte"))).toBe(false);
      expect(readFileSync(join(repo, "build.log"), "utf8")).toBe("ignored\n");
      expect(readFileSync(join(repo, "git", "command.rs"), "utf8")).not.toContain("C0");
      await expect(toasts(page)).toHaveCount(0);
    });

    test("preparer-un-commit CA-38 : dépôt sans commit, les fichiers disparaissent du disque et la ligne WIP reste sélectionnée", async ({
      page,
    }) => {
      const repo = await open(page, "empty", withoutCommit);
      await discardAll(page).click();
      await expect(dialog(page)).toContainText(
        "1 staged and 1 untracked files will be lost. Untracked files will be deleted.",
      );
      await dialog(page).getByRole("button", { name: "Discard all" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(panel(page)).toContainText("Working tree clean.");
      await expect(wip(page)).toBeVisible();
      expect(existsSync(join(repo, "lib", "new.txt"))).toBe(false);
      expect(existsSync(join(repo, "loose.txt"))).toBe(false);
      expect(porcelain(repo)).toBe("");
    });
  });
}

/** Chaque fichier de `WorkingChanges` : « Discard this file » atténué avec la raison, ni clic ni Entrée ne l'ouvrent. */
async function expectEntriesBlocked(page: Page, repo: string) {
  const before = porcelain(repo);
  const files = panel(page).locator("button.file");
  const count = await files.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    await files.nth(i).click({ button: "right" });
    const entry = page.getByRole("menuitem", { name: "Discard this file" });
    await expect(entry).toHaveAttribute("aria-disabled", "true");
    await expect(entry).not.toContainText(REASON);
    await entry.focus();
    await expect(page.getByRole("tooltip")).toHaveText(REASON);
    await entry.click({ force: true });
    await entry.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menuitem")).toHaveCount(0);
  }
  const button = discardAll(page);
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await expect(button).toHaveText("");
  await button.hover();
  await expect(page.getByRole("tooltip")).toHaveText(REASON);
  await page.mouse.move(0, 0);
  await button.focus();
  await expect(page.getByRole("tooltip")).toHaveText(REASON);
  await button.click({ force: true });
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(panel(page).locator("p", { hasText: REASON })).toHaveCount(0);
  expect(porcelain(repo)).toBe(before);
}

test("preparer-un-commit CA-40, resoudre-les-conflits CA-16 : pendant un merge en conflit, « Discard all » et « Discard this file » (indexé, non indexé, non suivi) sont atténués, Abort les réactive", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  const repo = ws.repo("conflict-merge");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await section(page, 0).getByRole("button", { name: "develop" }).click({ button: "right" });
  await page
    .getByRole("menuitem", { name: "Merge develop into feature/profiles", exact: true })
    .click();
  await expect(resolver(page)).toBeVisible();
  await page.keyboard.press("Escape");
  writeFileSync(join(repo, "scratch.txt"), "scratch\n");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(panel(page).locator("button.file")).toHaveCount(4);
  await expect(panel(page).getByRole("list", { name: "Staged", exact: true })).toContainText(
    "readme.txt",
  );
  await expect(panel(page).getByRole("list", { name: "Unstaged", exact: true })).toContainText(
    "scratch.txt",
  );

  await expectEntriesBlocked(page, repo);

  await banner(page).getByRole("button", { name: "Abort merge" }).click();
  await expect(banner(page)).toHaveCount(0);
  await expect(discardAll(page)).toHaveAttribute("aria-disabled", "false");
  await panel(page).locator("button.file", { hasText: "scratch.txt" }).click({ button: "right" });
  await expect(page.getByRole("menuitem", { name: "Discard this file" })).not.toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("preparer-un-commit CA-40, resoudre-les-conflits CA-16 : pendant un Pop en conflit, les deux Discard sont atténués, Abort pop les réactive", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  const repo = ws.repo("conflict-stash");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await stashRow(page, "stash@{0}").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Pop", exact: true }).click();
  await expect(resolver(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toContainText("Conflict");

  await expectEntriesBlocked(page, repo);

  await banner(page).getByRole("button", { name: "Abort pop" }).click();
  await expect(banner(page)).toHaveCount(0);
  // Le Pop abandonné a rendu l'arbre propre : un nouveau fichier non suivi, et le bouton est actif.
  writeFileSync(join(repo, "after-abort.txt"), "x\n");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await wip(page).click();
  await expect(discardAll(page)).toHaveAttribute("aria-disabled", "false");
  await discardAll(page).focus();
  await expect(page.getByRole("tooltip")).toHaveText("Discard all changes");
});
