import { expect, test, type Page } from "@playwright/test";
import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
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

const graphRow = (page: Page, summary: string) =>
  page.locator('[role="listitem"]').filter({ hasText: summary }).first();
const section = (page: Page, index: number) =>
  page.getByRole("navigation", { name: "Branches" }).locator(".items").nth(index);
const menuItem = (page: Page, name: string) => page.getByRole("menuitem", { name, exact: true });
const sync = (page: Page) => page.getByRole("group", { name: "Synchronize" });

/** Modification non commitée d'un fichier suivi, indexée ou non. */
function makeDirty(repo: string, staged: boolean) {
  const file = ws.git(repo, "ls-files").split("\n")[0];
  appendFileSync(join(repo, file), "dirty\n");
  if (staged) ws.git(repo, "add", file);
}

const state = (repo: string) => ({
  heads: ws.git(repo, "for-each-ref", "--format=%(refname) %(objectname)"),
  head: ws.git(repo, "rev-parse", "HEAD"),
  status: ws.git(repo, "status", "--porcelain=v2"),
  cached: ws.git(repo, "diff", "--cached"),
  worktree: ws.git(repo, "diff"),
});

const WORK = { userName: "Jag Work", userEmail: "jag@work.fr" };

for (const size of sizes) {
  for (const staged of [false, true]) {
    test(`revenir-en-arriere CA-7 : cherry-pick et revert refusés avec une modification ${staged ? "indexée" : "non indexée"}, rien ne change (${size.width}x${size.height})`, async ({
      page,
    }) => {
      await page.clock.install();
      await page.setViewportSize(size);
      const repo = ws.pullRepo("behind");
      ws.attachWork(repo, WORK);
      ws.rememberRecent([repo]);
      await page.goto(ws.urlWithFetchInterval(3_600_000));
      await expect(graphRow(page, "Remote one")).toBeVisible();
      makeDirty(repo, staged);
      const before = state(repo);

      for (const [entry, verb] of [
        ["Cherry-pick", "cherry-picking"],
        ["Revert", "reverting"],
      ]) {
        await graphRow(page, "Remote one").click({ button: "right" });
        await menuItem(page, entry).click();
        await expect(toasts(page)).toHaveCount(1);
        await expect(toasts(page).first()).toContainText(
          `Commit or stash your changes before ${verb}.`,
        );
        await expect(toasts(page).first().getByRole("button", { name: "Details" })).toHaveCount(0);
        await expect(page.locator("main.history p.error")).toHaveCount(0);
        await page.clock.fastForward(12_000);
        await expect(toasts(page)).toHaveCount(1);
        await toasts(page).first().getByRole("button", { name: "Close notification" }).click();
        await expect(toasts(page)).toHaveCount(0);
        expect(state(repo)).toEqual(before);
      }
    });
  }

  test(`synchroniser CA-9 : Pull refusé avec une modification, branche, index et arbre inchangés (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = ws.pullRepo("behind");
    ws.rememberRecent([repo]);
    ws.rememberSyncAction("pull_ff_only");
    await page.goto(ws.urlWithFetchInterval(3_600_000));
    await expect(sync(page).getByRole("button", { name: "Pull", exact: true })).toBeVisible();
    makeDirty(repo, false);
    const before = state(repo);

    await sync(page).getByRole("button", { name: "Pull", exact: true }).click();

    await expect(toasts(page)).toHaveCount(1);
    await expect(toasts(page).first()).toContainText(
      "Commit or stash your changes before pulling.",
    );
    expect(state(repo)).toEqual(before);
  });
}

for (const gesture of [
  { verb: "merging", entry: "Merge develop into feature/profiles" },
  { verb: "rebasing", entry: "Rebase feature/profiles onto develop" },
]) {
  test(`integrer-une-branche CA-12, CA-18 : ${gesture.entry} refusé avec une modification indexée, Toast sans Details qui reste, rien ne change`, async ({
    page,
  }) => {
    await page.clock.install();
    const repo = ws.forcePushRepo("pushed");
    for (const file of ["extra1.txt"]) {
      ws.git(repo, "checkout", "-q", "feature/profiles");
      writeFileSync(join(repo, file), "one\n");
      ws.git(repo, "add", file);
      ws.git(
        repo,
        "-c",
        "user.name=Carol Dev",
        "-c",
        "user.email=carol@example.com",
        "commit",
        "-q",
        "-m",
        "Profiles extra",
      );
      ws.git(repo, "checkout", "-q", "develop");
    }
    ws.attachWork(repo, FIXTURE_IDENTITY);
    ws.rememberRecent([repo]);
    await page.goto(ws.urlWithFetchInterval(3_600_000));
    await expect(graphRow(page, "Local two")).toBeVisible();
    makeDirty(repo, true);
    // L'écran doit avoir vu la modification (surveillance) : sinon le menu tente un checkout avant l'opération.
    await expect(page.getByRole("button", { name: "WIP 1 changed file" })).toBeVisible();
    const before = state(repo);

    await section(page, 0).getByRole("button", { name: "profiles" }).click();
    await section(page, 0).getByRole("button", { name: "develop" }).click({ button: "right" });
    await menuItem(page, gesture.entry).click();

    await expect(toasts(page)).toHaveCount(1);
    await expect(toasts(page).first()).toContainText(
      `Commit or stash your changes before ${gesture.verb}.`,
    );
    await expect(toasts(page).first().getByRole("button", { name: "Details" })).toHaveCount(0);
    await expect(page.locator("main.history p.error")).toHaveCount(0);
    await expect(page.getByRole("alert").filter({ hasNot: page.locator("button") })).toHaveCount(0);
    await page.clock.fastForward(12_000);
    await expect(toasts(page)).toHaveCount(1);
    await toasts(page).first().getByRole("button", { name: "Close notification" }).click();
    await expect(toasts(page)).toHaveCount(0);
    expect(state(repo)).toEqual(before);
    expect(ws.git(repo, "branch", "--show-current")).toBe("develop");
  });
}

test("nettoyer-une-branche CA-11 : Start rebase refusé avec une modification, le message le dit et rien ne change", async ({
  page,
}) => {
  await page.clock.install();
  const repo = ws.repo("rebase-interactive");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberLastRepository(repo);
  await page.goto(ws.url);
  await expect(graphRow(page, "Add profile list")).toBeVisible();
  makeDirty(repo, false);
  const before = state(repo);
  const log = ws.git(repo, "log", "--all", "--format=%H %s");

  await graphRow(page, "Add profile model").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Interactive rebase from here" }).click();
  await page.getByRole("button", { name: "Start rebase" }).click();

  await expect(toasts(page)).toHaveCount(1);
  await expect(toasts(page).first()).toContainText("Commit or stash your changes before rebasing.");
  await expect(toasts(page).first().getByRole("button", { name: "Details" })).toHaveCount(0);
  // Aucune ligne dans l'écran : ni message ni alerte dans le pied, l'écran reste ouvert et Start rebase utilisable.
  const rebase = page.getByRole("region", { name: "Interactive rebase" });
  await expect(rebase).toBeVisible();
  await expect(rebase.getByRole("alert")).toHaveCount(0);
  await expect(rebase.getByText("Commit or stash your changes before rebasing.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Start rebase" })).not.toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await page.clock.fastForward(12_000);
  await expect(toasts(page)).toHaveCount(1);
  expect(state(repo)).toEqual(before);
  expect(ws.git(repo, "log", "--all", "--format=%H %s")).toBe(log);
});
