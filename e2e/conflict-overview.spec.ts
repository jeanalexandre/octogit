import { expect, test, type Locator, type Page } from "@playwright/test";
import { FIXTURE_IDENTITY, Workspace } from "./helpers";

// La bande d'aperçu de `ConflictPane`, dans la mise en page réelle.

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

test.use({
  // Playwright cache toutes les barres de défilement : sans elles, rien ne prouverait que la bande remplace les verticales.
  launchOptions: [
    async ({ launchOptions }, use) => {
      await use({ ...launchOptions, ignoreDefaultArgs: ["--hide-scrollbars"] });
    },
    { scope: "worker" },
  ],
});

const resolver = (page: Page) => page.getByRole("region", { name: "Resolve conflicts" });
const resultBox = (page: Page) => resolver(page).getByRole("textbox", { name: "Result" });
const button = (page: Page, name: string) =>
  resolver(page).getByRole("button", { name, exact: true });

/** Fixture `conflict-merge-long` : `long.txt`, en conflit aux lignes 40, 90 et 120 d'Ours et de Theirs. */
async function openLong(page: Page) {
  const repo = ws.repo("conflict-merge-long");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  const branches = page.getByRole("navigation", { name: "Branches" }).locator(".items").first();
  await branches.getByRole("button", { name: "develop" }).click({ button: "right" });
  await page
    .getByRole("menuitem", { name: "Merge develop into feature/profiles", exact: true })
    .click();
  await expect(resolver(page)).toBeVisible();
}

/** Première ligne visible (depuis 1) d'Ours, de Theirs puis de Result, d'après le décalage et la hauteur de ligne. */
const firstVisibleLines = (page: Page) =>
  resolver(page).evaluate((root) => {
    const zones = [
      root.querySelector('[aria-label="Ours"] pre'),
      root.querySelector('[aria-label="Theirs"] pre'),
      root.querySelector('textarea[aria-label="Result"]'),
    ] as HTMLElement[];
    return zones.map(
      (z) => Math.round(z.scrollTop / parseFloat(getComputedStyle(z).lineHeight)) + 1,
    );
  });

for (const size of [
  { width: 1500, height: 900 },
  { width: 1280, height: 720 },
]) {
  test(`resoudre-les-conflits CA-36, CA-37 : la bande d'aperçu longe les trois zones, remplace leurs barres verticales et les fait défiler ensemble (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openLong(page);
    const band = resolver(page).locator(".overview");
    const mark = (kind: string) => band.locator(`[data-mark="${kind}"]`);
    const box = async (target: Locator) => (await target.boundingBox())!;
    const ours = resolver(page).getByRole("region", { name: "Ours" });
    const theirs = resolver(page).getByRole("region", { name: "Theirs" });
    // L'écran s'affiche avant le contenu du fichier : sans cette attente, les zones n'existent pas encore.
    await expect(resolver(page).getByText("Conflict 1 / 3")).toBeVisible();
    await expect.poll(() => firstVisibleLines(page)).toEqual([37, 37, 37]);

    // Du haut d'Ours au bas de Result, à droite de Theirs et de Result.
    const strip = await box(band);
    const result = await box(resultBox(page));
    expect(strip.y).toBeCloseTo((await box(ours)).y, 0);
    expect(strip.y + strip.height).toBeCloseTo(result.y + result.height, 0);
    const right = await box(theirs);
    expect(strip.x).toBeGreaterThanOrEqual(right.x + right.width);
    expect(strip.x).toBeGreaterThanOrEqual(result.x + result.width);

    // Aucune barre verticale, alors que chaque zone défile ; une ligne trop longue garde sa barre horizontale.
    const bars = (zone: Locator) =>
      zone.evaluate((el: HTMLElement) => ({
        scrolls: el.scrollHeight > el.clientHeight,
        vertical: el.offsetWidth - el.clientWidth - 2 * el.clientLeft,
        horizontal: el.offsetHeight - el.clientHeight - 2 * el.clientTop,
      }));
    for (const zone of [ours.locator("pre"), theirs.locator("pre")])
      expect(await bars(zone)).toEqual({ scrolls: true, vertical: 0, horizontal: 0 });
    await resultBox(page).evaluate((el: HTMLTextAreaElement) => {
      el.value = el.value.replace("line 37\n", `line 37 ${"x".repeat(500)}\n`);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(await bars(resultBox(page))).toEqual({ scrolls: true, vertical: 0, horizontal: 12 });

    // À résoudre sur toute la largeur, résolu sur la moitié droite, à la place du bloc.
    await expect(mark("todo")).toHaveCount(3);
    await button(page, "Take ours").click();
    await expect(mark("todo")).toHaveCount(2);
    const done = await box(mark("resolved"));
    expect((await box(mark("todo").first())).width).toBeCloseTo(strip.width, 0);
    expect(done.width).toBeCloseTo(strip.width / 2, 0);
    expect(done.x).toBeCloseTo(strip.x + strip.width / 2, 0);
    // Ligne 40 sur les 159 de Result (150, 2 blocs de 5 lignes, la dernière vide).
    expect(done.y - strip.y).toBeCloseTo((39 / 159) * strip.height, -0.5);

    // Un clic sur la marque du bloc 3 en fait le bloc courant.
    const third = await box(mark("todo").last());
    await page.mouse.click(third.x + 4, third.y + third.height / 2);
    await expect(resolver(page).getByText("Conflict 3 / 3")).toBeVisible();
    await expect.poll(() => firstVisibleLines(page)).toEqual([117, 117, 121]);

    // Un clic ailleurs, puis un glissé : les trois zones suivent, le bloc courant reste.
    await page.mouse.click(strip.x + 4, strip.y + 1);
    await expect.poll(() => firstVisibleLines(page)).toEqual([1, 1, 1]);
    const frame = await box(band.locator(".frame"));
    await page.mouse.move(frame.x + 4, frame.y + 4);
    await page.mouse.down();
    await page.mouse.move(frame.x + 4, frame.y + 4 + strip.height / 3, { steps: 5 });
    await expect.poll(async () => (await firstVisibleLines(page))[2]).toBeGreaterThan(45);
    expect(new Set(await firstVisibleLines(page)).size).toBe(1);
    await page.mouse.up();
    await expect(resolver(page).getByText("Conflict 3 / 3")).toBeVisible();
  });
}
