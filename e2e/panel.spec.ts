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
  { width: 1280, height: 720 },
];

const sidebar = (page: Page) => page.getByRole("navigation", { name: "Branches" });
const icon = (page: Page, title: string) => sidebar(page).getByRole("button", { name: title });
const pane = (page: Page, title: string) => page.getByRole("region", { name: title });

function stored(): { version?: number; panel_collapsed?: boolean } {
  const file = join(ws.dataDir, "preferences.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
}

async function openRepo(page: Page, repos: string[]) {
  ws.rememberRecent(repos);
  await page.goto(ws.url);
  await expect(sidebar(page).locator("h2", { hasText: "Local" })).toHaveText("Local · 23");
}

/** Largeurs par défaut des colonnes refs, auteur, date et SHA (CA-14, CA-23). */
const DEFAULT_WIDTHS = [180, 160, 110, 76];

/** Boîte du graphe, position de chaque colonne (en-têtes) et de chaque cellule de sa première ligne. */
async function graphGeometry(page: Page) {
  return page.locator("section.graph").evaluate((graph) => {
    const box = graph.getBoundingClientRect();
    const spans = (parent: Element) =>
      Array.from(parent.children).map((cell) => {
        const r = cell.getBoundingClientRect();
        return [r.x, r.width];
      });
    return {
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      columns: spans(graph.querySelector('[aria-label="Column headers"]')!),
      cells: spans(graph.querySelector("[role=listitem]")!),
    };
  });
}

/** Largeurs affichées des colonnes refs, auteur, date et SHA (sans le graphe ni le message). */
async function sizedWidths(page: Page) {
  const [refs, , , ...others] = (await graphGeometry(page)).columns.map(([, width]) => width);
  return [refs, ...others];
}

test("organiser-l-espace CA-9 : le bouton replie le panneau en bande d'icônes avec infobulle, un nouveau clic le rétablit, l'état survit à un relancement et vaut pour tous les dépôts", async ({
  page,
}) => {
  const alpha = ws.repo("layout", "alpha");
  const beta = ws.repo("layout", "beta");
  await openRepo(page, [alpha, beta]);

  await sidebar(page).getByRole("button", { name: "Collapse branches panel" }).click();
  await expect(sidebar(page).locator("h2")).toHaveCount(0);
  for (const title of ["Local", "Worktrees", "origin", "Tags", "Stashes"]) {
    await expect(icon(page, title)).toHaveAttribute("title", title);
    await expect(icon(page, title).locator("svg")).toBeVisible();
  }
  await expect.poll(() => stored().panel_collapsed).toBe(true);
  expect(stored().version).toBe(9);

  await page.reload();
  await expect(icon(page, "Local")).toBeVisible();
  await expect(sidebar(page).locator("h2")).toHaveCount(0);

  await page.getByRole("button", { name: /^alpha/ }).click();
  await page.getByRole("menuitem", { name: /beta/ }).click();
  await expect(page.getByRole("button", { name: /^beta/ })).toBeVisible();
  await expect(icon(page, "Local")).toBeVisible();

  // Aucun raccourci clavier ne le déplie.
  await page.keyboard.press("Meta+b");
  await page.keyboard.press("Control+b");
  await expect(icon(page, "Local")).toBeVisible();

  await sidebar(page).getByRole("button", { name: "Expand branches panel" }).click();
  await expect(sidebar(page).locator("h2", { hasText: "Local" })).toHaveText("Local · 23");
  await expect.poll(() => stored().panel_collapsed).toBe(false);
});

test("organiser-l-espace CA-10 : un double-clic sur une branche du volet fait le checkout et ferme le volet, le focus revient à l'icône", async ({
  page,
}) => {
  const repo = ws.repo("layout");
  await openRepo(page, [repo]);
  await sidebar(page).getByRole("button", { name: "Collapse branches panel" }).click();

  await icon(page, "origin").click();
  await expect(pane(page, "origin")).toBeVisible();
  expect(ws.git(repo, "branch", "--show-current")).toBe("zlast");
  await pane(page, "origin").getByRole("button", { name: "release" }).dblclick();

  await expect.poll(() => ws.git(repo, "branch", "--show-current")).toBe("release");
  expect(ws.git(repo, "rev-parse", "--abbrev-ref", "release@{upstream}")).toBe("origin/release");
  await expect(pane(page, "origin")).toHaveCount(0);
  await expect(icon(page, "origin")).toBeFocused();

  // Le volet de Local : même geste sur une branche locale.
  await icon(page, "Local").click();
  await pane(page, "Local").getByRole("button", { name: "main" }).dblclick();
  await expect.poll(() => ws.git(repo, "branch", "--show-current")).toBe("main");
  await expect(pane(page, "Local")).toHaveCount(0);
  await expect(icon(page, "Local")).toBeFocused();
});

test("organiser-l-espace CA-10 : un checkout lancé par Maj+F10 puis Entrée dans le volet le ferme, le focus revient à l'icône", async ({
  page,
}) => {
  const repo = ws.repo("layout");
  await openRepo(page, [repo]);
  await sidebar(page).getByRole("button", { name: "Collapse branches panel" }).click();

  await icon(page, "Local").click();
  await expect(pane(page, "Local")).toBeVisible();
  await pane(page, "Local").getByRole("button", { name: "main" }).focus();
  await page.keyboard.press("Shift+F10");
  await expect(page.getByRole("menuitem", { name: "Checkout" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect.poll(() => ws.git(repo, "branch", "--show-current")).toBe("main");
  await expect(pane(page, "Local")).toHaveCount(0);
  await expect(icon(page, "Local")).toBeFocused();
});

test("organiser-l-espace CA-10 : un double-clic sur une branche du panneau déplié ne ferme ni ne replie rien", async ({
  page,
}) => {
  const repo = ws.repo("layout");
  await openRepo(page, [repo]);
  await sidebar(page).locator(".items").first().getByRole("button", { name: "main" }).dblclick();
  await expect.poll(() => ws.git(repo, "branch", "--show-current")).toBe("main");
  await expect(sidebar(page).locator("h2", { hasText: "Local" })).toBeVisible();
  await expect(
    sidebar(page).getByRole("button", { name: "Collapse branches panel" }),
  ).toBeVisible();
});

for (const size of sizes) {
  test(`organiser-l-espace CA-10 : une icône ouvre le volet sans déplacer ni redimensionner le graphe, Échap et un clic hors du volet le ferment (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openRepo(page, [ws.repo("layout")]);
    // Arbre propre : le CommitDetail du dernier commit s'affiche, la mesure attend sa place.
    await expect(page.getByRole("region", { name: "Commit detail" })).toBeVisible();
    await sidebar(page).getByRole("button", { name: "Collapse branches panel" }).click();
    await expect(icon(page, "Local")).toBeVisible();
    // Replier le panneau élargit le graphe aussitôt, mais les colonnes ne suivent qu'au passage du
    // `ResizeObserver` de `CommitGraph`. On attend leur largeur finale, pas deux mesures égales : avant ce
    // passage, elles sont égales et périmées. Panneau replié, les colonnes ont la place d'être à leur défaut.
    await expect.poll(() => sizedWidths(page)).toEqual(DEFAULT_WIDTHS);
    const before = await graphGeometry(page);

    await icon(page, "Local").click();
    await expect(pane(page, "Local")).toBeVisible();
    await expect(pane(page, "Local")).toContainText("zlast");
    expect(await graphGeometry(page)).toEqual(before);

    // Le volet recouvre le graphe : il est posé sur le bord de la bande.
    const paneBox = (await pane(page, "Local").boundingBox())!;
    const stripBox = (await sidebar(page).boundingBox())!;
    expect(paneBox.x).toBeGreaterThanOrEqual(stripBox.x + stripBox.width - 1);
    expect(paneBox.x).toBeLessThan(before.x + before.width);

    await page.keyboard.press("Escape");
    await expect(pane(page, "Local")).toHaveCount(0);
    await expect(icon(page, "Local")).toBeFocused();
    expect(await graphGeometry(page)).toEqual(before);

    await icon(page, "origin").click();
    await expect(pane(page, "origin")).toBeVisible();
    expect(await graphGeometry(page)).toEqual(before);
    // Un clic hors du volet, dans un espace libre de la ligne 2 de la `Toolbar`.
    await page.locator("header .row2").click({ position: { x: 20, y: 20 } });
    await expect(pane(page, "origin")).toHaveCount(0);
    expect(await graphGeometry(page)).toEqual(before);
  });
}
