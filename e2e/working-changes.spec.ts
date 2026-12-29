import { rmSync, writeFileSync } from "node:fs";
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
  { width: 1280, height: 720 },
];

const wip = (page: Page) => page.getByRole("button", { name: /WIP/ });
const panel = (page: Page) => page.getByRole("region", { name: "Working changes" });

async function open(page: Page, script: "wip" | "simple" | "empty") {
  const repo = ws.repo(script);
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await expect(wip(page)).toBeVisible();
  return repo;
}

for (const size of sizes) {
  test(`preparer-un-commit CA-1 et CA-3 : ligne WIP en tête, sélectionnée, compteurs par statut, WorkingChanges à droite (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await open(page, "wip");
    await expect(wip(page)).toHaveAttribute("aria-current", "true");
    // file.txt et keep.txt modifiés, notes.txt non suivi : crayon 2, + 1.
    await expect(wip(page)).toHaveAccessibleName("WIP, 2 modified, 1 added");
    await expect(wip(page)).not.toContainText("changed file");
    await expect(
      panel(page).getByRole("heading", { name: "Working changes · 3 files" }),
    ).toBeVisible();

    // En tête du graphe : au-dessus de la première ligne de commit, et son nœud est en pointillés.
    const [wipBox, firstBox] = await Promise.all([
      wip(page).boundingBox(),
      page.getByRole("listitem").first().boundingBox(),
    ]);
    expect(wipBox!.y).toBeLessThan(firstBox!.y);
    const node = page.locator("[data-node][data-wip]");
    await expect(node).toHaveCount(1);
    expect(await node.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe("dashed");

    // WorkingChanges est à droite du graphe et tient dans la fenêtre.
    await expect(panel(page)).toBeVisible();
    const [panelBox, graphBox] = await Promise.all([
      panel(page).boundingBox(),
      page.getByRole("group", { name: "Column headers" }).boundingBox(),
    ]);
    expect(panelBox!.x).toBeGreaterThanOrEqual(graphBox!.x + graphBox!.width - 1);
    expect(panelBox!.x + panelBox!.width).toBeLessThanOrEqual(size.width);

    await expect(panel(page).getByRole("heading", { name: "Unstaged · 2" })).toBeVisible();
    await expect(panel(page).getByRole("heading", { name: "Staged · 1" })).toBeVisible();
    const rows = async (name: string) =>
      (
        await panel(page)
          .getByRole("list", { name, exact: true })
          .getByRole("listitem")
          .allTextContents()
      ).map((t) => t.replace(/\s+/g, " ").trim());
    expect(await rows("Unstaged")).toEqual(["file.txt", "notes.txt"]);
    expect(await rows("Staged")).toEqual(["keep.txt"]);
    const titles = (name: string) =>
      panel(page)
        .getByRole("list", { name, exact: true })
        .getByRole("img")
        .evaluateAll((els) => els.map((el) => el.getAttribute("title")));
    expect(await titles("Unstaged")).toEqual(["Modified", "Untracked"]);
    expect(await titles("Staged")).toEqual(["Modified"]);
  });
}

test("preparer-un-commit CA-3 et CA-31 : un git mv indexé est une seule ligne Renamed dans Staged, un déplacement non indexé reste − et ?", async ({
  page,
}) => {
  ws.rememberRecent([ws.repo("rename")]);
  await page.goto(ws.url);
  await expect(wip(page)).toBeVisible();
  await expect(panel(page).getByRole("heading", { name: "Unstaged · 2" })).toBeVisible();
  await expect(panel(page).getByRole("heading", { name: "Staged · 1" })).toBeVisible();
  const list = (name: string) => panel(page).getByRole("list", { name, exact: true });
  await expect(list("Staged").getByRole("listitem")).toHaveText(["staged-new.txt"]);
  await expect(list("Staged").getByRole("img")).toHaveAttribute("title", "Renamed");
  await expect(list("Unstaged").getByRole("listitem")).toHaveText(["loose.txt", "moved/loose.txt"]);
  const titles = await list("Unstaged")
    .getByRole("img")
    .evaluateAll((els) => els.map((el) => el.getAttribute("title")));
  expect(titles).toEqual(["Deleted", "Untracked"]);

  await list("Staged")
    .getByRole("button", { name: /staged-new\.txt/ })
    .click();
  const view = page.getByRole("region", { name: "File diff" });
  await expect(view.locator("header").getByRole("img")).toHaveAttribute("title", "Renamed");
  await expect(view.locator("header .path")).toHaveText("staged-new.txt");
  await expect(view.getByRole("button", { name: "Unstage file" })).toBeEnabled();
});

test("preparer-un-commit CA-2 : cliquer la ligne WIP remplace CommitDetail par WorkingChanges", async ({
  page,
}) => {
  await open(page, "wip");
  await page.getByRole("button", { name: /Add parser/ }).click();
  await expect(page.getByRole("region", { name: "Commit detail" })).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await expect(wip(page)).not.toHaveAttribute("aria-current", "true");

  await wip(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(page.getByRole("region", { name: "Commit detail" })).toHaveCount(0);
  await expect(wip(page)).toHaveAttribute("aria-current", "true");
});

test("preparer-un-commit CA-4 : un fichier modifié hors d'Octogit change l'affichage et le compteur en moins de 1 s", async ({
  page,
}) => {
  const repo = await open(page, "wip");
  await expect(wip(page)).toHaveAccessibleName("WIP, 2 modified, 1 added");
  await expect(panel(page).getByRole("heading", { name: "Unstaged · 2" })).toBeVisible();

  const started = Date.now();
  writeFileSync(join(repo, "from-an-editor.txt"), "typed in an editor\n");
  await expect(wip(page)).toHaveAccessibleName("WIP, 2 modified, 2 added", { timeout: 1000 });
  await expect(panel(page).getByRole("heading", { name: "Unstaged · 3" })).toBeVisible({
    timeout: 1000,
  });
  await expect(panel(page).getByText("from-an-editor.txt")).toBeVisible({ timeout: 1000 });
  const elapsed = Date.now() - started;
  expect(elapsed, `affichage mis à jour en ${elapsed} ms`).toBeLessThan(1000);
});

test("preparer-un-commit CA-4 : une modification faite au terminal (git add) est suivie aussi, sans geste", async ({
  page,
}) => {
  const repo = await open(page, "wip");
  await expect(panel(page).getByRole("heading", { name: "Staged · 1" })).toBeVisible();
  ws.stage(repo, "notes.txt");
  await expect(panel(page).getByRole("heading", { name: "Staged · 2" })).toBeVisible({
    timeout: 1000,
  });
  await expect(panel(page).getByRole("heading", { name: "Unstaged · 1" })).toBeVisible();
});

test("preparer-un-commit CA-5 : Stage all indexe tout, Unstage all fait l'inverse", async ({
  page,
}) => {
  const repo = await open(page, "wip");
  expect(ws.stagedFiles(repo)).toEqual(["keep.txt"]);

  await panel(page).getByRole("button", { name: "Stage all", exact: true }).click();
  await expect(panel(page).getByRole("heading", { name: "Staged · 3" })).toBeVisible();
  await expect(panel(page).getByRole("heading", { name: "Unstaged · 0" })).toBeVisible();
  expect(ws.stagedFiles(repo)).toEqual(["file.txt", "keep.txt", "notes.txt"]);
  await expect(panel(page).getByRole("button", { name: "Stage all", exact: true })).toBeDisabled();
  // Le geste est d'Octogit : les compteurs ne bougent pas, les 3 fichiers gardent leur statut.
  await expect(wip(page)).toHaveAccessibleName("WIP, 2 modified, 1 added");

  await panel(page).getByRole("button", { name: "Unstage all" }).click();
  await expect(panel(page).getByRole("heading", { name: "Staged · 0" })).toBeVisible();
  await expect(panel(page).getByRole("heading", { name: "Unstaged · 3" })).toBeVisible();
  expect(ws.stagedFiles(repo)).toEqual([]);
  await expect(wip(page)).toHaveAccessibleName("WIP, 2 modified, 1 added");
});

const lastCommit = (page: Page) => page.getByRole("button", { name: /Fix parser bug/ });
const detail = (page: Page) => page.getByRole("region", { name: "Commit detail" });

/** Ouvre un dépôt propre : attend le dernier commit sélectionné (la ligne WIP n'existe pas). */
async function openClean(page: Page) {
  const repo = ws.repo("simple");
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await expect(lastCommit(page)).toHaveAttribute("aria-current", "true");
  return repo;
}

test("explorer-l-historique CA-31 et preparer-un-commit CA-1 : arbre propre, pas de ligne WIP, dernier commit sélectionné avec son CommitDetail", async ({
  page,
}) => {
  await openClean(page);
  await expect(detail(page)).toBeVisible();
  await expect(wip(page)).toHaveCount(0);
  await expect(page.getByText("No changes")).toHaveCount(0);
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator("header").getByRole("button", { name: "Stash" })).toBeDisabled();
});

test("explorer-l-historique CA-32 et preparer-un-commit CA-2 : un fichier modifié hors d'Octogit fait apparaître la ligne WIP en moins de 1 s, sans changer la sélection", async ({
  page,
}) => {
  const repo = await openClean(page);
  await expect(detail(page)).toBeVisible();
  writeFileSync(join(repo, "from-an-editor.txt"), "typed in an editor\n");
  await expect(wip(page)).toHaveAccessibleName("WIP, 1 added", { timeout: 1000 });
  await expect(wip(page)).not.toHaveAttribute("aria-current", "true");
  await expect(lastCommit(page)).toHaveAttribute("aria-current", "true");
  await expect(detail(page)).toBeVisible();
  await expect(panel(page)).toHaveCount(0);

  await wip(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(detail(page)).toHaveCount(0);
});

test("explorer-l-historique CA-33 : Échap garde la ligne WIP sélectionnée et WorkingChanges ; un clic sur un commit affiche son CommitDetail", async ({
  page,
}) => {
  await open(page, "wip");
  await page.keyboard.press("Escape");
  await expect(wip(page)).toHaveAttribute("aria-current", "true");
  await expect(panel(page)).toBeVisible();
  await page.getByRole("button", { name: /Add parser/ }).click();
  await expect(detail(page)).toBeVisible();
});

test("explorer-l-historique CA-35 : un changement externe qui annule les modifications retire la ligne WIP en moins de 1 s et sélectionne le dernier commit", async ({
  page,
}) => {
  const repo = await openClean(page);
  const file = join(repo, "from-an-editor.txt");
  writeFileSync(file, "typed in an editor\n");
  await wip(page).click({ timeout: 2000 });
  await expect(panel(page)).toBeVisible();
  rmSync(file);
  await expect(wip(page)).toHaveCount(0, { timeout: 1000 });
  await expect(lastCommit(page)).toHaveAttribute("aria-current", "true");
  await expect(detail(page)).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
});

test("explorer-l-historique CA-34 et preparer-un-commit CA-11, CA-49 : un dépôt sans commit n'a que la ligne WIP, « Working tree clean. » et Commit désactivé", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  await open(page, "empty");
  await expect(wip(page)).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("listitem")).toHaveCount(0);
  await expect(page.getByText("No commits yet.")).toHaveCount(0);
  await expect(wip(page)).not.toContainText("No changes");
  await expect(panel(page).getByText("Working tree clean.")).toBeVisible();
  await expect(panel(page).getByRole("button", { name: /^Commit/ })).toBeDisabled();
  // preparer-un-commit CA-49 : sans changement, la ligne WIP n'a aucun compteur.
  await expect(wip(page)).toHaveAccessibleName("WIP");
  await expect(wip(page).locator("[data-wip-count]")).toHaveCount(0);
  // Un premier fichier créé hors d'Octogit apparaît tout seul.
  const repo = join(ws.root, "my-repo");
  writeFileSync(join(repo, "first.txt"), "hello\n");
  await expect(wip(page)).toHaveAccessibleName("WIP, 1 added", { timeout: 1000 });
  await expect(panel(page).getByText("first.txt")).toBeVisible();
});

test("preparer-un-commit CA-47 et CA-50 : compteurs nommés au survol, sur une seule ligne dans une colonne du message étroite, sans déborder", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const repo = ws.repo("wip");
  // Les quatre statuts : file.txt modifié, notes.txt et other.txt non suivis, gone.txt supprimé, keep.txt renommé indexé.
  writeFileSync(join(repo, "gone.txt"), "gone\n");
  ws.git(repo, "add", "gone.txt");
  ws.git(
    repo,
    "-c",
    "user.name=Alice",
    "-c",
    "user.email=alice@example.com",
    "commit",
    "-q",
    "-m",
    "Add gone",
    "--",
    "gone.txt",
  );
  ws.git(repo, "reset", "-q", "--", "keep.txt");
  ws.git(repo, "checkout", "--", "keep.txt");
  ws.git(repo, "mv", "keep.txt", "kept.txt");
  rmSync(join(repo, "gone.txt"));
  writeFileSync(join(repo, "other.txt"), "other\n");
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await expect(wip(page)).toHaveAccessibleName(/^WIP, /);
  const counters = wip(page).locator("[data-wip-count]");
  await expect(counters).toHaveCount(4);
  const titles = await counters.evaluateAll((els) => els.map((el) => el.getAttribute("title")));
  expect(titles).toEqual(["1 modified", "2 added", "1 deleted", "1 renamed"]);
  await expect(wip(page)).toHaveAccessibleName("WIP, 1 modified, 2 added, 1 deleted, 1 renamed");

  // Colonne du message à son minimum : les compteurs restent sur une ligne et la ligne garde sa hauteur.
  const row = page.locator(".row.wip");
  const before = (await row.boundingBox())!.height;
  const tops = await counters.evaluateAll((els) =>
    els.map((el) => Math.round(el.getBoundingClientRect().top)),
  );
  expect(new Set(tops).size).toBe(1);
  expect(before).toBe(34);
  const [button, author] = await Promise.all([
    wip(page).boundingBox(),
    page.locator('[data-title="author"]').boundingBox(),
  ]);
  expect(button!.x + button!.width).toBeLessThanOrEqual(author!.x + 1);
  expect(await wip(page).evaluate((el) => getComputedStyle(el).overflow)).toBe("hidden");
  expect(await wip(page).evaluate((el) => getComputedStyle(el).whiteSpace)).toBe("nowrap");
});
