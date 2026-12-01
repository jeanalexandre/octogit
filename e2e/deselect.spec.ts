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

const commits = (page: Page) => page.locator("[data-commit]");
const selected = (page: Page) => page.locator("button.summary[aria-current=true]");
const panel = (page: Page) => page.locator("aside.panel");
const detail = (page: Page) => page.getByRole("region", { name: "Commit detail" });
const working = (page: Page) => page.getByRole("region", { name: "Working changes" });
const wipRow = (page: Page) => page.locator("button[data-wip]");

async function open(page: Page, fixture: Parameters<Workspace["repo"]>[0]): Promise<string> {
  const repo = ws.repo(fixture);
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await expect(commits(page).first()).toBeVisible();
  return repo;
}

/** Clic simple isolé : le geste est reconnu une fois la fenêtre de double-clic écoulée. */
async function lone(page: Page, target: ReturnType<Page["locator"]>) {
  await target.click();
  await expect(selected(page)).toHaveCount(0);
}

/** Largeurs du graphe, des colonnes refs / auteur / date / SHA et du message d'une ligne, bord droit de la zone du graphe. */
async function measure(page: Page) {
  return page.evaluate(() => {
    const width = (el: Element | null) => el?.getBoundingClientRect().width ?? null;
    const row = document.querySelector("[data-commit]")!.closest(".row")!;
    return {
      graph: width(row.querySelector("[data-lanes]")),
      refs: width(row.querySelector(".refs")),
      author: width(row.querySelector(".author")),
      date: width(row.querySelector(".date")),
      sha: width(row.querySelector(".sha")),
      message: width(row.querySelector("button.summary")),
      zoneRight: document.querySelector("section.graph")!.getBoundingClientRect().right,
      panel: width(document.querySelector("aside.panel")),
      handles: document.querySelectorAll("aside.panel [role=separator]").length,
      window: window.innerWidth,
    };
  });
}

for (const size of sizes) {
  test(`organiser-l-espace CA-22 : désélectionnée, le graphe s'étend au bord droit, ses colonnes gardent leurs largeurs, et le panneau revient à 340 px (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await open(page, "wip");
    await commits(page).filter({ hasText: "Add parser" }).click();
    await expect(detail(page)).toBeVisible();
    const before = await measure(page);
    expect(before.panel).toBe(340);
    expect(before.handles).toBe(0);

    await lone(page, selected(page));
    await expect(panel(page)).toHaveCount(0);
    const after = await measure(page);
    expect(after.graph, "graph").toBe(before.graph);
    // Les largeurs réglées ne changent pas. Quand le panneau était ouvert et que les colonnes par défaut ne
    // laissaient pas 200 px au message (1280 px), elles étaient rétrécies ensemble (CA-23) : la place libérée
    // leur rend d'abord leurs largeurs réglées, jamais moins.
    const columns = ["refs", "author", "date", "sha"] as const;
    let regained = 0;
    for (const key of columns) {
      if (size.width >= 1500) expect(after[key], key).toBe(before[key]);
      else expect(after[key]!, key).toBeGreaterThanOrEqual(before[key]!);
      regained += after[key]! - before[key]!;
    }
    expect(after.message! - before.message! + regained).toBeCloseTo(340, 0);
    expect(after.zoneRight).toBe(after.window);

    await commits(page).filter({ hasText: "Add keep" }).click();
    await expect(detail(page)).toBeVisible();
    const back = await measure(page);
    expect(back.panel).toBe(340);
    expect(back.graph).toBe(before.graph);
    expect(back.handles).toBe(0);
  });
}

test("explorer-l-historique CA-48 : un clic simple isolé sur le commit sélectionné retire panneau et cadre ; un clic ou la recherche le ramènent", async ({
  page,
}) => {
  await open(page, "wip");
  await commits(page).filter({ hasText: "Add parser" }).click();
  await expect(detail(page)).toContainText("Add parser");
  await lone(page, selected(page));
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator("[data-frame]")).toHaveCount(0);

  await commits(page).filter({ hasText: "Add keep" }).click();
  await expect(detail(page)).toContainText("Add keep");
  await lone(page, selected(page));
  await page.getByRole("searchbox", { name: "Search history" }).fill("Add parser");
  await expect(selected(page)).toContainText("Add parser");
  await expect(detail(page)).toContainText("Add parser");
});

test("explorer-l-historique CA-48 : un clic simple isolé sur la ligne WIP sélectionnée masque WorkingChanges, un clic le ramène", async ({
  page,
}) => {
  await open(page, "wip");
  await expect(working(page)).toBeVisible();
  await lone(page, wipRow(page));
  await expect(panel(page)).toHaveCount(0);
  await wipRow(page).click();
  await expect(working(page)).toBeVisible();
  await expect(selected(page)).toContainText("WIP");
});

test("explorer-l-historique CA-48 : un double-clic sur la ligne ou sur une RefLabel (checkout) laisse la ligne sélectionnée et le panneau affiché", async ({
  page,
}) => {
  // Fenêtre où les quatre colonnes gardent leurs largeurs par défaut : le nom de la ref n'est pas coupé, donc
  // aucune étiquette flottante ne passe par-dessus celle qu'on clique.
  await page.setViewportSize({ width: 1500, height: 900 });
  await open(page, "refs");
  await commits(page).first().click();
  await expect(selected(page)).toBeVisible();
  const chosen = await selected(page).innerText();
  await expect(detail(page)).toBeVisible();

  await selected(page).dblclick();
  await page.waitForTimeout(800);
  await expect(selected(page)).toHaveText(chosen);
  await expect(detail(page)).toBeVisible();

  const label = page.locator("[data-ref][title='feature/profiles']").first();
  const owner = page.locator(".row", { has: label }).locator("button.summary");
  await owner.click();
  await expect(owner).toHaveAttribute("aria-current", "true");
  await label.dblclick();
  await page.waitForTimeout(800);
  await expect(owner).toHaveAttribute("aria-current", "true");
  await expect(detail(page)).toBeVisible();
});

test("explorer-l-historique CA-49 : ↑ ou ↓ depuis la ligne désélectionnée la resélectionne, la touche suivante marche comme CA-37", async ({
  page,
}) => {
  await open(page, "wip");
  await commits(page).filter({ hasText: "Add parser" }).click();
  await lone(page, selected(page));
  await page.keyboard.press("ArrowUp");
  await expect(selected(page)).toContainText("Add parser");
  await expect(detail(page)).toContainText("Add parser");
  await page.keyboard.press("ArrowUp");
  await expect(selected(page)).toContainText("Add keep");

  await lone(page, selected(page));
  await page.keyboard.press("ArrowDown");
  await expect(selected(page)).toContainText("Add keep");
  await expect(detail(page)).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(selected(page)).toContainText("Add parser");

  await wipRow(page).click();
  await lone(page, wipRow(page));
  await page.keyboard.press("ArrowDown");
  await expect(selected(page)).toContainText("WIP");
  await expect(working(page)).toBeVisible();
});
