import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { FIXTURE_IDENTITY, toasts, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const sidebar = (page: Page) => page.getByRole("navigation", { name: "Branches" });
const section = (page: Page, index: number) => sidebar(page).locator(".items").nth(index);
const graphRow = (page: Page, summary: string) =>
  page.locator('[role="listitem"]').filter({ hasText: summary }).first();
const menuItem = (page: Page, name: string | RegExp) => page.getByRole("menuitem", { name });
const closeToast = (page: Page) =>
  toasts(page).getByRole("button", { name: "Close notification" }).click();
const current = (repo: string) => ws.git(repo, "branch", "--show-current");
/** Modification non commitée d'un fichier suivi. */
const makeDirty = (repo: string) =>
  appendFileSync(join(repo, ws.git(repo, "ls-files").split("\n")[0]), "dirty\n");

const state = (repo: string) => ({
  log: ws.git(repo, "log", "--all", "--format=%H %s"),
  branches: ws.git(repo, "branch", "-a", "--format=%(refname) %(objectname)"),
  status: ws.git(repo, "status", "--porcelain"),
  current: current(repo),
});

async function expectOnlyToast(page: Page, text: string | RegExp) {
  await expect(toasts(page)).toHaveCount(1);
  await expect(toasts(page)).toContainText(text);
  await expect(toasts(page).getByRole("button", { name: "Details" })).toHaveCount(0);
}

/** `refs` : `develop` (courante), `main`, `feature/profiles`, `origin/…`. */
async function openRefs(page: Page, identity: "mismatch" | "none") {
  const repo = ws.repo("refs");
  if (identity === "mismatch") {
    ws.attachWork(repo, FIXTURE_IDENTITY);
    ws.setLocalConfig(repo, "user.email", "perso@example.org");
  }
  ws.rememberLastRepository(repo);
  await page.goto(ws.url);
  if (identity === "mismatch") {
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  }
  await expect(sidebar(page).locator("h2", { hasText: "Local" })).toBeVisible();
  return repo;
}

for (const [identity, text] of [
  ["mismatch", "Identity does not match profile Work."],
  ["none", "No profile"],
] as const) {
  for (const dirty of [false, true]) {
    const where = `${identity}${dirty ? ", modifications non commitées" : ""}`;

    test(`integrer-une-branche CA-19 : merge et rebase sont refusés par un seul Toast d'identité, rien ne change (${where})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1500, height: 900 });
      await page.clock.install();
      const repo = await openRefs(page, identity);
      if (dirty) makeDirty(repo);
      const before = state(repo);

      const gestures: [() => Promise<void>, RegExp][] = [
        [
          () =>
            section(page, 0).getByRole("button", { name: "profiles" }).click({ button: "right" }),
          /^Merge feature\/profiles into develop$/,
        ],
        [
          () =>
            section(page, 0).getByRole("button", { name: "profiles" }).click({ button: "right" }),
          /^Rebase develop onto feature\/profiles$/,
        ],
      ];
      for (const [open, name] of gestures) {
        await open();
        await expect(menuItem(page, name)).not.toHaveAttribute("aria-disabled", "true");
        await menuItem(page, name).click();
        await expectOnlyToast(page, text);
        // Un `Toast` d'erreur reste jusqu'à son bouton de fermeture.
        await page.clock.fastForward(12_000);
        await expect(toasts(page)).toHaveCount(1);
        await closeToast(page);
        await expect(toasts(page)).toHaveCount(0);
      }
      expect(state(repo)).toEqual(before);
      expect(ws.git(repo, "status", "--short", "--branch")).not.toMatch(/rebas|merg/i);
    });
  }
}

test("integrer-une-branche CA-19 : une branche déjà à jour est refusée aussi, sans checkout ; corrigée, le refus ordinaire revient", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  const repo = await openRefs(page, "mismatch");
  makeDirty(repo);
  const before = state(repo);

  await section(page, 0).getByRole("button", { name: "develop" }).click({ button: "right" });
  await menuItem(page, /^Checkout/).waitFor();
  await page.keyboard.press("Escape");
  await section(page, 0).getByRole("button", { name: "main" }).click({ button: "right" });
  await menuItem(page, /^Merge main into develop$/).click();
  await expectOnlyToast(page, "Identity does not match profile Work.");
  expect(state(repo)).toEqual(before);
  await closeToast(page);

  const fix = page
    .getByRole("region", { name: "Working changes" })
    .getByRole("button", { name: "Fix repository identity" });
  await fix.click();
  await expect(fix).toHaveCount(0);
  await expect(toasts(page)).toHaveCount(0);
  await section(page, 0).getByRole("button", { name: "main" }).click({ button: "right" });
  await menuItem(page, /^Merge main into develop$/).click();
  await expect(toasts(page)).toHaveCount(1);
  await expect(toasts(page)).not.toContainText("Identity");
});

test("nettoyer-une-branche CA-19 : Start rebase d'un écran ouvert dont l'identité est devenue non conforme ne lance pas le rebase, un seul Toast d'identité", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  const repo = ws.repo("rebase-interactive");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberLastRepository(repo);
  await page.goto(ws.url);
  await expect(graphRow(page, "Add profile list")).toBeVisible();
  await graphRow(page, "Add profile model").click({ button: "right" });
  await menuItem(page, "Interactive rebase from here").click();
  const screen = page.getByRole("region", { name: "Interactive rebase" });
  await expect(screen).toBeVisible();
  const before = state(repo);

  ws.setLocalConfig(repo, "user.email", "perso@example.org");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const start = screen.getByRole("button", { name: "Start rebase" });
  await expect(start).not.toHaveAttribute("aria-disabled", "true");
  await start.click();
  await expectOnlyToast(page, "Identity does not match profile Work.");
  await expect(screen).toBeVisible();
  expect(state(repo)).toEqual(before);
  expect(ws.git(repo, "status", "--short", "--branch")).not.toMatch(/rebas/i);
});

test("nettoyer-une-branche CA-19 : « Interactive rebase from here » reste active, l'écran ne s'ouvre pas, un seul Toast d'identité (« No profile »)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  const repo = ws.repo("rebase-interactive");
  ws.rememberLastRepository(repo);
  await page.goto(ws.url);
  await expect(graphRow(page, "Add profile list")).toBeVisible();
  makeDirty(repo);
  const before = state(repo);

  await graphRow(page, "Add profile model").click({ button: "right" });
  const entry = menuItem(page, "Interactive rebase from here");
  await expect(entry).not.toHaveAttribute("aria-disabled", "true");
  await expect(entry).toHaveText("Interactive rebase from here");
  await entry.click();
  await expectOnlyToast(page, /^No profile/);
  await expect(page.getByRole("region", { name: "Interactive rebase" })).toHaveCount(0);
  expect(state(repo)).toEqual(before);
  expect(ws.git(repo, "status", "--short", "--branch")).not.toMatch(/rebas/i);
});
