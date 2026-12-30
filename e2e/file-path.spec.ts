import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { FIXTURE_IDENTITY, Workspace } from "./helpers";

// Chemins coupés (`FilePath`) : ce qui se mesure dans un vrai navigateur, à 1 280 × 720, panneaux ouverts.

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

test.use({ viewport: { width: 1280, height: 720 }, timezoneId: "UTC" });

const NAME = "CommitGraphHeader.svelte";
const LONG = `packages/desktop/src/lib/components/graph/${NAME}`;
/** Son nom seul ne tient dans aucun panneau. */
const LONG_NAME = `src/${"a-name-that-never-ends-".repeat(8)}.svelte`;
const ALICE = ["-c", "user.name=Alice Martin", "-c", "user.email=alice@example.com"];

function write(repo: string, file: string, text: string) {
  mkdirSync(dirname(join(repo, file)), { recursive: true });
  writeFileSync(join(repo, file), text);
}
function commit(repo: string, message: string) {
  ws.git(repo, "add", "-A");
  ws.git(repo, ...ALICE, "commit", "-q", "-m", message);
}

/**
 * Bloc du chemin `path` dans `scope` : son texte complet et ce qui en est affiché. La coupure se fait juste avant
 * l'image qui montre le chemin : `shown` se lit avec `expect.poll`.
 */
const pathIn = (scope: Locator, path: string) =>
  scope.locator(".wrap", { has: scope.page().getByText(path, { exact: true }) });
const shown = (block: Locator) =>
  block.evaluate((el) =>
    [...el.querySelectorAll<HTMLElement>("[data-text]")].map((part) => part.dataset.text).join(""),
  );
const tip = (page: Page) => page.locator('[role="tooltip"].mono');

/** Une seule ligne, et rien de ce qui est affiché ne dépasse du bloc. */
async function expectOneLine(block: Locator) {
  await expect(async () => {
    const size = await block.evaluate((el) => {
      const parts = [...el.querySelectorAll("[data-text]")].map((p) => p.getBoundingClientRect());
      const box = el.getBoundingClientRect();
      return { height: box.height, over: Math.max(...parts.map((p) => p.right)) - box.right };
    });
    expect(size.height).toBeLessThan(24);
    expect(size.over).toBeLessThanOrEqual(1);
  }).toPass({ timeout: 5000 });
}

/** Les enfants visibles de `row` se suivent sans se recouvrir et restent dans `zone`. */
async function expectNoOverlap(row: Locator, zone: Locator) {
  const area = (await zone.boundingBox())!;
  const boxes = await row.evaluate((el) =>
    [...el.children]
      .map((child) => child.getBoundingClientRect())
      .filter((box) => box.width > 0)
      .map(({ left, right, top }) => ({ left, right, top })),
  );
  boxes.forEach((box, i) => {
    expect(box.left).toBeGreaterThanOrEqual(area.x);
    expect(box.right).toBeLessThanOrEqual(area.x + area.width + 0.5);
    const next = boxes[i + 1];
    if (next && next.top < box.top + 12) expect(box.right).toBeLessThanOrEqual(next.left + 0.5);
  });
}

/** L'infobulle donne le chemin entier, reste dans la fenêtre et rien ne la recouvre. */
async function expectTip(page: Page, path: string) {
  await expect(tip(page)).toHaveText(path);
  const box = (await tip(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(1280);
  expect(box.y + box.height).toBeLessThanOrEqual(720);
  const covers = await tip(page).evaluate((el) => {
    // Dans une liste, l'infobulle laisse passer la souris : le temps de la mesure, elle la reprend.
    el.style.pointerEvents = "auto";
    const { left, top, width, height } = el.getBoundingClientRect();
    const found = [0.02, 0.25, 0.5, 0.75, 0.98].flatMap((x) =>
      [0.1, 0.5, 0.9]
        .map((y) => document.elementFromPoint(left + width * x, top + height * y))
        .filter((hit) => hit !== el)
        .map((hit) => hit?.outerHTML.slice(0, 120)),
    );
    el.style.pointerEvents = "";
    return found;
  });
  expect(covers).toEqual([]);
}

/** Nom affiché entier, coupure faite dans les dossiers : `packages/…/CommitGraphHeader.svelte`. */
const CUT = new RegExp(`^(packages/(desktop/(src/(lib/(components/)?)?)?)?)?…/${NAME}$`);

test("explorer-l-historique CA-83, preparer-un-commit CA-3 : WorkingChanges, CommitDetail et DiffView coupent un chemin long dans ses dossiers, sur une ligne", async ({
  page,
}) => {
  const repo = ws.repo("simple");
  for (const file of [LONG, LONG_NAME, "root.txt"]) write(repo, file, "one\n");
  commit(repo, "Add long paths");
  write(repo, LONG, "two\n");
  write(repo, "root.txt", "two\n");
  write(repo, LONG_NAME, "two\n");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));

  const list = page
    .getByRole("region", { name: "Working changes" })
    .getByRole("list", { name: "Unstaged", exact: true });
  const row = list.getByRole("button", { name: LONG });
  const block = pathIn(row, LONG);
  await expect.poll(() => shown(block)).toMatch(CUT);
  await expectOneLine(block);
  await expectNoOverlap(row, list);

  // Fichier à la racine : son seul nom, sans infobulle.
  const root = list.getByRole("button", { name: "root.txt" });
  await expect.poll(() => shown(pathIn(root, "root.txt"))).toBe("root.txt");
  await pathIn(root, "root.txt").hover();
  await expect(tip(page)).toHaveCount(0);

  // Nom trop long : coupé en son milieu, extension gardée.
  const endless = pathIn(list, LONG_NAME);
  await expect.poll(() => shown(endless)).toMatch(/^a-name[^…/]*…[^…/]*\.svelte$/);
  await expectOneLine(endless);

  // Survol, puis focus clavier de la ligne : aucun arrêt de tabulation en plus.
  await block.hover();
  await expectTip(page, LONG);
  // L'infobulle ne prend pas la souris : la ligne du dessous reste cliquable.
  await expect(tip(page)).toHaveCSS("pointer-events", "none");
  await page.mouse.move(0, 0);
  await expect(tip(page)).toHaveCount(0);
  await row.focus();
  await page.keyboard.press("Tab");
  await expect(list.getByRole("button").nth(1)).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(row).toBeFocused();
  await expectTip(page, LONG);
  // Fenêtre rétrécie : l'infobulle ouverte suit sa ligne.
  const gap = async () => (await tip(page).boundingBox())!.x - (await block.boundingBox())!.x;
  const before = await gap();
  await page.setViewportSize({ width: 1180, height: 720 });
  await expect.poll(async () => Math.abs((await gap()) - before)).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1280, height: 720 });

  // En-tête de DiffView : un autre fichier recalcule la coupure.
  await row.click();
  const header = page.getByRole("region", { name: "File diff" }).locator("header");
  await expectNoOverlap(header.locator(".line").nth(1), header);
  const title = pathIn(header, LONG);
  await expectOneLine(title);
  // Fenêtre rétrécie, puis élargie : la coupure se recalcule.
  const atFirst = (await shown(title)).length;
  await page.setViewportSize({ width: 1180, height: 720 });
  await expect.poll(async () => (await shown(title)).length).toBeLessThan(atFirst);
  await expectOneLine(title);
  await page.setViewportSize({ width: 1700, height: 720 });
  await expect.poll(() => shown(title)).toBe(LONG);
  await page.setViewportSize({ width: 1280, height: 720 });
  await list.getByRole("button", { name: LONG_NAME }).click();
  await expect(header.getByText(LONG_NAME, { exact: true })).toBeAttached();
  await expect
    .poll(() => shown(pathIn(header, LONG_NAME)))
    .toMatch(/^a-name[^…/]*…[^…/]*\.svelte$/);
  await expectNoOverlap(header.locator(".line").nth(1), header);
  await list.getByRole("button", { name: "root.txt" }).click();
  await expect.poll(() => shown(header.locator(".line .wrap").last())).toBe("root.txt");

  await page.keyboard.press("Escape");
  await page.locator("[data-commit]", { hasText: "Add long paths" }).click();
  const detail = page.getByRole("region", { name: "Commit detail" });
  await expectOneLine(pathIn(detail, LONG));
  await expectOneLine(pathIn(detail, LONG_NAME));
  await expectNoOverlap(detail.getByRole("button", { name: LONG_NAME }), detail);
  await pathIn(detail, LONG_NAME).hover();
  await expectTip(page, LONG_NAME);
});

test("explorer-l-historique CA-83 : une ligne qui a le focus disparaît de la liste sans erreur, infobulle comprise", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const repo = ws.repo("simple");
  write(repo, LONG, "one\n");
  commit(repo, "Add a long path");
  write(repo, LONG, "two\n");
  write(repo, "root.txt", "one\n");
  ws.rememberRecent([repo]);
  await page.goto(ws.url);

  const list = page
    .getByRole("region", { name: "Working changes" })
    .getByRole("list", { name: "Unstaged", exact: true });
  const row = list.getByRole("button", { name: LONG });
  await list.getByRole("button", { name: "root.txt" }).focus();
  await row.focus();
  await expectTip(page, LONG);
  // Annulé dans un terminal : la ligne est retirée, et le navigateur émet « blur » pendant le retrait.
  ws.git(repo, "checkout", "--", LONG);
  await expect(row).toHaveCount(0);
  await expect(tip(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("resoudre-les-conflits CA-1, preparer-un-commit CA-3 : les trois groupes de ConflictResolver, ConflictPane et la mention « Conflict » tiennent avec un chemin long", async ({
  page,
}) => {
  const repo = ws.repo("conflict-merge");
  const both = LONG.replace(NAME, "BothSidesOfTheGraph.svelte");
  const gone = LONG.replace(NAME, "GoneOnOneSideOfTheGraph.svelte");
  const lines = (first: string, last: string) => `${first}\n1\n2\n3\n4\n5\n6\n7\n${last}\n`;
  ws.git(repo, "checkout", "-q", "main");
  for (const file of [LONG, both, gone]) write(repo, file, lines("a", "z"));
  commit(repo, "Add long paths");
  for (const branch of ["develop", "feature/profiles"]) {
    ws.git(repo, "checkout", "-q", branch);
    ws.git(repo, ...ALICE, "merge", "-q", "main", "-m", `Main into ${branch}`);
    write(repo, LONG, lines(branch, "z"));
    write(repo, both, branch === "develop" ? lines(branch, "z") : lines("a", branch));
    if (branch === "develop") rmSync(join(repo, gone));
    else write(repo, gone, lines(branch, "z"));
    commit(repo, `Long paths in ${branch}`);
  }
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await page
    .getByRole("navigation", { name: "Branches" })
    .locator(".items")
    .first()
    .getByRole("button", { name: "develop" })
    .click({ button: "right" });
  await page
    .getByRole("menuitem", { name: "Merge develop into feature/profiles", exact: true })
    .click();
  const resolver = page.getByRole("region", { name: "Resolve conflicts" });
  await expect(resolver).toBeVisible();
  const files = resolver.getByRole("navigation", { name: "Files in conflict" });
  const main = resolver.locator(".main");

  const conflicted = files.getByRole("button", { name: LONG });
  await expect.poll(() => shown(pathIn(conflicted, LONG))).toBe(`…/${NAME}`);
  await expectOneLine(pathIn(conflicted, LONG));
  await expectNoOverlap(conflicted, files);
  expect(await files.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

  // Fichier effacé d'un côté : le chemin et sa mention.
  await files.getByRole("button", { name: gone }).click();
  await expect(main.getByText("deleted on one side")).toBeVisible();
  await expectOneLine(pathIn(main, gone));
  await expectNoOverlap(main.locator(".bar").first(), main);

  // Barre de ConflictPane : le chemin prend la place que laissent les boutons.
  await conflicted.click();
  const block = pathIn(main, LONG);
  await expect.poll(() => shown(block)).toMatch(CUT);
  await expectOneLine(block);
  await expectNoOverlap(main.locator(".bar").first(), main);
  await expect(main.getByRole("button", { name: "Take all theirs" })).toBeInViewport({ ratio: 1 });
  await block.hover();
  await expectTip(page, LONG);

  // Auto-merged et Resolved : des lignes sans focus, le chemin coupé est leur arrêt de tabulation.
  const merged = pathIn(files.getByRole("group", { name: /^Auto-merged/ }), both);
  await expectOneLine(merged);
  await page.mouse.move(0, 0);
  await merged.locator(".path").focus();
  await expectTip(page, both);
  await main.getByRole("button", { name: "Take all theirs" }).click();
  await main.getByRole("button", { name: "Mark as resolved" }).click();
  const resolved = pathIn(files.getByRole("group", { name: /^Resolved/ }), LONG);
  await expectOneLine(resolved);
  await resolved.hover();
  await expectTip(page, LONG);

  // Retour à History : « Conflict » reste visible au bout de la ligne.
  await page.mouse.move(0, 0);
  await page.keyboard.press("Escape");
  const row = page
    .getByRole("region", { name: "Working changes" })
    .getByRole("button", { name: gone })
    .first();
  await expect(row.getByText("Conflict", { exact: true })).toBeInViewport({ ratio: 1 });
  await expectOneLine(pathIn(row, gone));
  await expectNoOverlap(row, page.getByRole("region", { name: "Working changes" }));
});

test("revenir-en-arriere CA-13 : ResetHardDialog coupe un chemin long, entier au survol et au clavier", async ({
  page,
}) => {
  const repo = ws.repo("simple");
  const long = `packages/desktop/${LONG}`;
  write(repo, long, "one\n");
  commit(repo, "Add long paths");
  write(repo, long, "two\n");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await page.locator("[data-commit]", { hasText: "Add long paths" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: /^Reset/ }).click();
  await page.getByRole("menuitem", { name: /^Hard/ }).click();
  const dialog = page.getByRole("dialog");
  const block = pathIn(dialog, long);
  await expect.poll(() => shown(block)).toMatch(new RegExp(`^packages/.*…/${NAME}$`));
  await expectOneLine(block);
  await expectNoOverlap(dialog.getByRole("list", { name: "Files" }).locator("li"), dialog);
  await block.hover();
  await expectTip(page, long);
  await page.mouse.move(0, 0);
  await page.keyboard.press("Shift+Tab");
  await expect(block.locator(".path")).toBeFocused();
  await expectTip(page, long);
});

test("demarrer-un-depot CA-32 : Welcome et RepoPicker coupent le chemin d'un dépôt récent, dernier dossier gardé, tout en muted", async ({
  page,
}) => {
  const folder = "a-folder-with-a-rather-long-name/".repeat(6);
  mkdirSync(join(ws.root, folder), { recursive: true });
  const long = ws.repo("simple", `${folder}octogit`);
  // D'autres chemins longs sous celui qui est survolé : l'infobulle passe au-dessus d'eux.
  const below = ["second", "third"].map((name) => ws.repo("simple", `${folder}${name}`));
  ws.rememberRecent([ws.repo("simple"), long, ...below]);
  // Dernier dépôt introuvable : `Welcome` s'affiche, avec ses récents.
  rmSync(join(ws.root, "my-repo"), { recursive: true });
  await page.goto(ws.url);
  const welcome = page.locator("ul.recent");
  const row = welcome.getByRole("button", { name: long });
  const block = pathIn(row, long);
  await expect.poll(() => shown(block)).toMatch(/^\/.*\/…\/octogit$/);
  await expectOneLine(block);
  for (const part of [".folders", ".name"]) {
    await expect(block.locator(part)).toHaveCSS(
      "color",
      await welcome
        .locator(".date")
        .first()
        .evaluate((el) => getComputedStyle(el).color),
    );
  }
  await block.hover();
  await expectTip(page, long);
  await page.mouse.move(0, 0);
  await expect(tip(page)).toHaveCount(0);
  await welcome.getByRole("button").first().focus();
  await page.keyboard.press("Tab");
  await expect(row).toBeFocused();
  await expectTip(page, long);
  await page.locator(".picker .trigger").click();
  const item = page
    .getByRole("menu", { name: "Recent repositories" })
    .getByRole("menuitem", { name: long });
  const picked = pathIn(item, long);
  await expect.poll(() => shown(picked)).toMatch(/^\/.*…\/octogit$/);
  await expectOneLine(picked);
  await expectNoOverlap(item, page.locator(".picker .menu"));
  const menu = (await page.locator(".picker .menu").boundingBox())!;
  expect(menu.x + menu.width).toBeLessThanOrEqual(1280);
  await page.keyboard.press("Tab");
  await item.focus();
  await expectTip(page, long);
  // Un clic sur le chemin lui-même ouvre le dépôt.
  await page.keyboard.press("Escape");
  await block.click();
  await expect(page.locator("[data-commit]").first()).toBeVisible();
});
