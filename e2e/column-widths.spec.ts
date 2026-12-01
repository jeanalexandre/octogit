import { expect, test, type Page } from "@playwright/test";
import { Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());
test.use({ timezoneId: "UTC" });

type Id = "refs" | "author" | "date" | "sha";
const IDS: Id[] = ["refs", "author", "date", "sha"];
const DEFAULTS: Record<Id, number> = { refs: 180, author: 160, date: 110, sha: 76 };

const sizes = [
  { width: 1500, height: 900 },
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
];

const handle = (page: Page, id: Id) => page.locator(`[role="separator"][data-column="${id}"]`);
const graphSeparator = (page: Page) => page.getByRole("separator", { name: "Resize graph" });
const head = (page: Page) => page.getByRole("group", { name: "Column headers" });
/** Largeur affichée d'une colonne : la cellule de son en-tête, qui est dans la grille des lignes. */
const columnWidth = async (page: Page, id: Id) =>
  Math.round((await handle(page, id).locator("xpath=..").boundingBox())!.width);
const messageWidth = async (page: Page) =>
  Math.round((await head(page).getByText("Commit message", { exact: true }).boundingBox())!.width);
const graphWidth = async (page: Page) =>
  Number(await graphSeparator(page).getAttribute("aria-valuenow"));
const widths = async (page: Page) => ({
  refs: await columnWidth(page, "refs"),
  author: await columnWidth(page, "author"),
  date: await columnWidth(page, "date"),
  sha: await columnWidth(page, "sha"),
});
/** Largeur du titre entier (marge de 10 px comprise), mesurée sur l'en-tête. */
const titleWidth = (page: Page, id: Id) =>
  page
    .locator(`[data-title="${id}"]`)
    .evaluate((el) => Math.ceil(el.getBoundingClientRect().width) + 10);

async function open(page: Page, repos = [ws.repo("refcolumn")]) {
  ws.rememberRecent(repos);
  await page.goto(ws.url);
  await expect(page.locator('[role="listitem"]:has([data-band])').first()).toBeVisible();
  await expect(handle(page, "sha")).toBeVisible();
}

/** Glisse le bord droit de l'en-tête de `dx` pixels, souris levée à la fin. */
async function drag(page: Page, id: Id, dx: number, release = true) {
  const box = (await handle(page, id).boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 6 });
  if (release) await page.mouse.up();
}

test.describe("colonnes redimensionnables", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
  });

  test("organiser-l-espace CA-19 : glisser le bord droit d'un en-tête règle cette colonne seule, écrite à la fin du geste, gardée après relance et pour un autre dépôt, le graphe restant propre à chaque dépôt", async ({
    page,
  }) => {
    // Fenêtre large : le graphe par défaut (40 % de la zone) laisse la place aux quatre colonnes par défaut.
    await page.setViewportSize({ width: 1920, height: 1080 });
    const alpha = ws.repo("wide", "alpha");
    const beta = ws.repo("wide", "beta");
    await open(page, [alpha, beta]);
    const before = await widths(page);
    expect(before).toEqual(DEFAULTS);
    const graph = await graphWidth(page);
    expect(graph).toBeGreaterThan(64);
    const reduced = Math.max(64, graph - 26);
    const message = await messageWidth(page);

    await drag(page, "author", 40, false);
    await expect.poll(() => columnWidth(page, "author")).toBe(200);
    // Rien n'est écrit avant la fin du geste ; les autres colonnes et le graphe ne bougent pas.
    expect(ws.storedPreferences().column_widths).toBeUndefined();
    expect(await widths(page)).toEqual({ ...before, author: 200 });
    expect(await graphWidth(page)).toBe(graph);
    expect(await messageWidth(page)).toBe(message - 40);
    await page.mouse.up();
    await expect.poll(() => ws.storedPreferences().column_widths).toEqual({ author: 200 });
    expect(ws.storedPreferences().version).toBe(7);

    // Le graphe de ce dépôt est réglé aussi : il ne suit pas les colonnes d'un dépôt à l'autre.
    await graphSeparator(page).focus();
    await page.keyboard.press("ArrowLeft");
    await expect.poll(() => graphWidth(page)).toBe(reduced);

    await page.reload();
    await expect(handle(page, "sha")).toBeVisible();
    await expect.poll(() => columnWidth(page, "author")).toBe(200);
    expect(await graphWidth(page)).toBe(reduced);

    await page.getByRole("button", { name: /^alpha/ }).click();
    await page.getByRole("menuitem", { name: /beta/ }).click();
    await expect(page.getByRole("button", { name: /^beta/ })).toBeVisible();
    await expect.poll(() => columnWidth(page, "author")).toBe(200);
    expect(await graphWidth(page)).toBe(graph);
  });

  test("organiser-l-espace CA-20 : un double-clic sur le bord droit d'un en-tête ramène la colonne à sa largeur par défaut et efface la largeur mémorisée", async ({
    page,
  }) => {
    ws.rememberColumnWidths({ refs: 260, author: 220, date: 150, sha: 100 });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await open(page);
    expect(await widths(page)).toEqual({ refs: 260, author: 220, date: 150, sha: 100 });
    await handle(page, "refs").dblclick();
    await expect.poll(() => columnWidth(page, "refs")).toBe(180);
    await expect
      .poll(() => ws.storedPreferences().column_widths)
      .toEqual({ author: 220, date: 150, sha: 100 });
    for (const id of ["author", "date", "sha"] as const) {
      await handle(page, id).dblclick();
      await expect.poll(() => columnWidth(page, id)).toBe(DEFAULTS[id]);
    }
    expect(await widths(page)).toEqual(DEFAULTS);
    await expect.poll(() => ws.storedPreferences().column_widths).toBeUndefined();
  });

  test("organiser-l-espace CA-21 : glisser vers la gauche arrête la colonne à son titre entier, vers la droite quand le message atteint 200 px", async ({
    page,
  }) => {
    await open(page);
    for (const id of IDS) {
      await drag(page, id, -1000);
      const title = await titleWidth(page, id);
      await expect.poll(() => columnWidth(page, id)).toBe(title);
      const whole = await page
        .locator(`[data-title="${id}"]`)
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
      expect(whole).toBe(true);
      await expect(handle(page, id)).toHaveAttribute("aria-valuemin", String(title));
      await handle(page, id).dblclick();
      await expect.poll(() => columnWidth(page, id)).toBe(DEFAULTS[id]);

      await drag(page, id, 3000);
      await expect.poll(() => messageWidth(page)).toBe(200);
      await handle(page, id).dblclick();
      await expect.poll(() => columnWidth(page, id)).toBe(DEFAULTS[id]);
    }
  });

  test("organiser-l-espace CA-21 : les flèches règlent aussi une colonne, dans les mêmes bornes", async ({
    page,
  }) => {
    await open(page);
    await handle(page, "date").focus();
    await expect(handle(page, "date")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => columnWidth(page, "date")).toBe(120);
    await expect.poll(() => ws.storedPreferences().column_widths).toEqual({ date: 120 });
    for (let i = 0; i < 30; i++) await page.keyboard.press("ArrowLeft");
    await expect.poll(() => columnWidth(page, "date")).toBe(await titleWidth(page, "date"));
  });

  test("organiser-l-espace CA-19 : une colonne masquée garde sa largeur réglée quand elle est réaffichée", async ({
    page,
  }) => {
    ws.rememberColumnWidths({ sha: 120 });
    await open(page);
    await head(page).click({ button: "right" });
    await page.getByRole("menuitemcheckbox", { name: "SHA" }).click();
    await expect(handle(page, "sha")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await head(page).click({ button: "right" });
    await page.getByRole("menuitemcheckbox", { name: "SHA" }).click();
    await expect.poll(() => columnWidth(page, "sha")).toBe(120);
  });
});

for (const size of sizes) {
  test(`organiser-l-espace CA-23 : fenêtre rétrécie, le message reste à 200 px et les quatre colonnes rétrécissent ensemble, aucune sous son titre, sans défilement horizontal ; rélargie, les largeurs réglées reviennent (${size.width}x${size.height})`, async ({
    page,
  }) => {
    const set = { refs: 260, author: 220, date: 150, sha: 100 };
    ws.rememberColumnWidths(set);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await open(page);
    expect(await widths(page)).toEqual(set);

    await page.setViewportSize(size);
    const rows = page.locator(".rows");
    const noScroll = async () => rows.evaluate((el) => el.scrollWidth <= el.clientWidth);
    await expect.poll(async () => (await messageWidth(page)) >= 200).toBe(true);
    expect(await noScroll()).toBe(true);
    const shown = await widths(page);
    for (const id of IDS) expect(shown[id]).toBeGreaterThanOrEqual(await titleWidth(page, id));
    if (IDS.some((id) => shown[id] < set[id])) {
      // Rétrécies ensemble : le message est tombé à son plancher.
      expect(await messageWidth(page)).toBe(200);
    } else {
      expect(shown).toEqual(set);
    }
    // Le rétrécissement n'a rien écrit : les largeurs réglées sont celles du fichier.
    expect(ws.storedPreferences().column_widths).toEqual(set);

    await page.setViewportSize({ width: 1920, height: 1080 });
    await expect.poll(() => widths(page)).toEqual(set);
    expect(await noScroll()).toBe(true);

    // Fermer puis rouvrir Octogit, fenêtre étroite : mêmes largeurs réglées, même affichage contraint.
    await page.setViewportSize(size);
    await page.reload();
    await expect(handle(page, "sha")).toBeVisible();
    expect(await messageWidth(page)).toBeGreaterThanOrEqual(200);
    expect(await noScroll()).toBe(true);
    expect(ws.storedPreferences().column_widths).toEqual(set);
  });
}

test("organiser-l-espace CA-23 : à 1280 px, panneau de droite ouvert, les colonnes réglées larges rétrécissent jusqu'à leurs titres et le message garde 200 px", async ({
  page,
}) => {
  ws.rememberColumnWidths({ refs: 500, author: 500, date: 500, sha: 500 });
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page);
  await page.locator('[role="listitem"] .summary').first().click();
  await expect(page.getByRole("region", { name: "Commit detail" })).toBeVisible();
  await expect.poll(() => messageWidth(page)).toBe(200);
  const shown = await widths(page);
  for (const id of IDS) expect(shown[id]).toBeGreaterThanOrEqual(await titleWidth(page, id));
  expect(await page.locator(".rows").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});
