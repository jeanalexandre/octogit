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

const commits = (page: Page) => page.locator("[data-commit]");
const selected = (page: Page) => page.locator("button.summary[aria-current=true]");
const frames = (page: Page) => page.locator("[data-frame]");
const detail = (page: Page) => page.getByRole("region", { name: "Commit detail" });

async function open(page: Page, fixture: Parameters<Workspace["repo"]>[0]): Promise<string> {
  const repo = ws.repo(fixture);
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await expect(commits(page).first()).toBeVisible();
  return repo;
}

/** Cadre d'une ligne : bords gauche et droit de la boîte, et de ses colonnes de la grille. */
async function measure(page: Page, row: string) {
  return page.evaluate((selector) => {
    const element = document.querySelector(selector)!;
    const edges = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right };
    };
    const columns = [...element.children]
      .filter((el) => !el.hasAttribute("data-frame"))
      .map((el) => edges(el));
    const band = element.querySelector(".band")!;
    const cells = [...band.children];
    return {
      frame: edges(element.querySelector("[data-frame]")!),
      graph: edges(element.querySelector("[data-lanes]")!),
      lastCell: edges(cells[cells.length - 1]),
      band: edges(band),
      columns: columns.length,
    };
  }, row);
}

for (const size of sizes) {
  test(`explorer-l-historique CA-36 : un seul cadre de la colonne Graph à la colonne SHA, sur le commit puis sur la ligne WIP (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await open(page, "wip");
    // Ligne WIP sélectionnée à l'ouverture.
    await expect(frames(page)).toHaveCount(1);
    const wip = await measure(page, ".row.wip");
    expect(Math.abs(wip.frame.left - wip.graph.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(wip.frame.right - wip.band.right)).toBeLessThanOrEqual(1);

    await commits(page).filter({ hasText: "Add parser" }).click();
    await expect(frames(page)).toHaveCount(1);
    const row = await measure(page, '.row:has([data-commit][aria-current="true"])');
    expect(Math.abs(row.frame.left - row.graph.left)).toBeLessThanOrEqual(1);
    // La colonne SHA est la dernière : le cadre s'arrête à son bord droit.
    expect(Math.abs(row.frame.right - row.lastCell.right)).toBeLessThanOrEqual(1);
    expect(row.frame.left).toBeLessThan(row.band.left);
  });
}

test("explorer-l-historique CA-36 : SHA masquée, le cadre s'arrête à la dernière colonne visible", async ({
  page,
}) => {
  await open(page, "wip");
  await commits(page).filter({ hasText: "Add parser" }).click();
  await page.getByRole("group", { name: "Column headers" }).click({ button: "right" });
  await page.getByRole("menuitemcheckbox", { name: "SHA" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".band .sha")).toHaveCount(0);
  await expect(frames(page)).toHaveCount(1);
  const row = await measure(page, '.row:has([data-commit][aria-current="true"])');
  expect(Math.abs(row.frame.right - row.lastCell.right)).toBeLessThanOrEqual(1);
});

test("explorer-l-historique CA-37 : ↓ répété défile le graphe, la ligne sélectionnée reste visible, ↑ revient", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  await open(page, "search");
  await commits(page).first().click();
  await expect(selected(page)).toContainText("Task 120");
  for (let n = 1; n <= 40; n++) {
    await page.keyboard.press("ArrowDown");
    // Le commit 110 porte un résumé propre dans cette fixture.
    await expect(selected(page)).toContainText(n === 10 ? "Drop notify" : `Task ${120 - n}`);
    await expect(selected(page)).toBeInViewport({ ratio: 1 });
  }
  await expect(detail(page)).toContainText("Task 80");
  for (let n = 1; n <= 40; n++) await page.keyboard.press("ArrowUp");
  await expect(selected(page)).toContainText("Task 120");
  await expect(selected(page)).toBeInViewport({ ratio: 1 });
  // ↑ sur la première ligne : rien ne change.
  await page.keyboard.press("ArrowUp");
  await expect(selected(page)).toContainText("Task 120");
  await expect(frames(page)).toHaveCount(1);
});

test("explorer-l-historique CA-37 : de WIP à C1 puis C2, et retour jusqu'à WIP", async ({
  page,
}) => {
  await open(page, "wip");
  await expect(page.getByRole("region", { name: "Working changes" })).toBeVisible();
  await page.locator("button[data-wip]").focus();
  await page.keyboard.press("ArrowDown");
  await expect(selected(page)).toContainText("Add keep");
  await expect(detail(page)).toContainText("Add keep");
  await page.keyboard.press("ArrowDown");
  await expect(selected(page)).toContainText("Add parser");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("button[data-wip][aria-current=true]")).toBeVisible();
  await expect(page.getByRole("region", { name: "Working changes" })).toBeVisible();
});

test("explorer-l-historique CA-38 : dans SearchBox, ↑ / ↓ ne changent pas la sélection", async ({
  page,
}) => {
  await open(page, "search");
  await commits(page).filter({ hasText: "Task 118" }).click();
  await page.keyboard.press("ControlOrMeta+f");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowDown");
  await expect(selected(page)).toContainText("Task 118");
  await expect(detail(page)).toContainText("Task 118");
});

test("explorer-l-historique CA-38 : un RefContextMenu ouvert garde ↑ / ↓, la sélection ne change pas", async ({
  page,
}) => {
  // Fenêtre où les quatre colonnes gardent leurs largeurs par défaut : le nom de la ref n'est pas coupé, donc
  // aucune étiquette flottante ne passe par-dessus celle qu'on clique.
  await page.setViewportSize({ width: 1500, height: 900 });
  await open(page, "branch-delete");
  await commits(page).filter({ hasText: "Add profiles" }).click();
  const before = await selected(page).textContent();
  await commits(page)
    .filter({ hasText: "Add profiles" })
    .locator("xpath=ancestor::*[contains(@class,'row')][1]")
    .locator("[data-ref][title='feature/profiles']")
    .click({ button: "right" });
  await expect(page.getByRole("menuitem").first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("menuitem").first()).toBeVisible();
  expect(await selected(page).textContent()).toBe(before);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem")).toHaveCount(0);
  await expect(selected(page)).toContainText("Add profiles");
});
