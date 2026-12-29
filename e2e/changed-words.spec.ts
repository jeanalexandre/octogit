import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

test.use({ timezoneId: "UTC" });

const diffView = (page: Page) => page.getByRole("region", { name: "File diff" });
const changes = (page: Page) => page.getByRole("region", { name: "Working changes" });
const file = (page: Page, group: "Unstaged" | "Staged") =>
  changes(page)
    .getByRole("list", { name: group, exact: true })
    .getByRole("button", { name: /user\.ts/ });

const BEFORE = ["// été", "  return getUser(id);", "old();", "end"];
const AFTER = ["// été", "    return getUsers(id);", "const fresh = await load(all);", "end"];

/** Texte exact et mots surlignés des lignes modifiées, dans l'ordre d'affichage. */
const EXPECTED = [
  { text: BEFORE[1], words: ["getUser"] },
  { text: BEFORE[2], words: [] },
  { text: AFTER[1], words: ["  ", "getUsers"] },
  { text: AFTER[2], words: [] },
];

const marked = (page: Page) =>
  diffView(page)
    .locator("[data-kind]:not([data-kind=context])")
    .evaluateAll((rows) =>
      rows.map((row) => ({
        text: row.querySelector(".t")!.textContent,
        words: [...row.querySelectorAll(".word")].map((w) => w.textContent),
      })),
    );

/** `user.ts` commité avec `before`, puis réécrit avec `after` dans l'arbre de travail. */
function repoWith(before: string[], after: string[]): string {
  const repo = ws.repo("simple");
  writeFileSync(join(repo, "user.ts"), before.join("\n") + "\n");
  ws.git(repo, "add", "user.ts");
  commit(repo, "Add user");
  writeFileSync(join(repo, "user.ts"), after.join("\n") + "\n");
  return repo;
}

function commit(repo: string, message: string) {
  const identity = ["-c", "user.name=Alice Martin", "-c", "user.email=alice@example.com"];
  ws.git(repo, ...identity, "commit", "-q", "-m", message);
}

/** Glisse du début du texte de `from` à la fin du texte de `to` ; rend le texte surligné. */
async function dragText(page: Page, from: Locator, to: Locator): Promise<string> {
  // Un glissé qui part d'un texte déjà surligné le déplacerait.
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  const start = (await from.boundingBox())!;
  // Fin du texte, pas de la cellule : celle-ci va jusqu'au bord du panneau.
  const end = await to.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const box = range.getBoundingClientRect();
    return { x: box.right, y: box.top + box.height / 2 };
  });
  await page.mouse.move(start.x + 1, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + 6, end.y, { steps: 8 });
  await page.mouse.up();
  return page.evaluate(() => window.getSelection()?.toString() ?? "");
}

test("explorer-l-historique CA-63 à CA-67 : mêmes mots surlignés en modes travail, indexé et commit, en unifié et côte à côte ; le bloc s'indexe toujours", async ({
  page,
}) => {
  const repo = repoWith(BEFORE, AFTER);
  ws.rememberRecent([repo]);
  await page.goto(ws.url);

  await file(page, "Unstaged").click();
  await expect(diffView(page).locator(".word")).toHaveCount(3);
  expect(await marked(page)).toEqual(EXPECTED);
  await diffView(page).getByRole("button", { name: "Stage hunk" }).click();
  await expect(diffView(page)).toContainText("No more changes in this file");
  // `ws.git` ôte le dernier saut de ligne.
  expect(ws.git(repo, "show", ":user.ts")).toBe(AFTER.join("\n"));
  await page.keyboard.press("Escape");

  await file(page, "Staged").click();
  await expect(diffView(page).locator(".word")).toHaveCount(3);
  expect(await marked(page)).toEqual(EXPECTED);
  await page.keyboard.press("Escape");

  commit(repo, "Rename getUser");
  // Un commit fait hors d'Octogit n'apparaît dans le graphe qu'à la réouverture du dépôt.
  await page.goto(ws.url);
  await page.getByRole("button", { name: "Rename getUser" }).click();
  await page
    .getByRole("region", { name: "Commit detail" })
    .getByRole("button", { name: /user\.ts/ })
    .click();
  await expect(page.locator("[data-layout=unified] .word")).toHaveCount(3);
  expect(await marked(page)).toEqual(EXPECTED);
  await diffView(page).getByRole("radio", { name: "Side by side" }).click();
  await expect(page.locator("[data-side=before] .word")).toHaveCount(1);
  expect(await marked(page)).toEqual(EXPECTED);
});

test("explorer-l-historique CA-67 : le texte copié depuis une ligne aux mots surlignés est exactement celui de la ligne", async ({
  page,
}) => {
  ws.rememberRecent([repoWith(BEFORE, AFTER)]);
  await page.goto(ws.url);
  await file(page, "Unstaged").click();
  await expect(diffView(page).locator(".word")).toHaveCount(3);

  const added = diffView(page).locator("[data-kind=added] .t");
  expect(await dragText(page, added.nth(0), added.nth(0))).toBe(AFTER[1]);
  // Plusieurs lignes : un seul saut de ligne entre deux lignes.
  expect(await dragText(page, added.nth(0), added.nth(1))).toBe(`${AFTER[1]}\n${AFTER[2]}`);
});

test("explorer-l-historique CA-69 : un diff de longues lignes très remaniées s'ouvre sans surligner ses milliers de mots", async ({
  page,
}) => {
  // 1 000 lignes d'environ 990 caractères, une valeur sur deux changée : près de 500 000 mots modifiés.
  const rows = (shift: number) =>
    Array.from({ length: 1000 }, (_, row) =>
      Array.from({ length: 495 }, (_, i) => (row + i * i + (i % 2) * shift) % 10).join(","),
    );
  ws.rememberRecent([repoWith(["getUser(id)", "", ...rows(0)], ["getUsers(id)", "", ...rows(3)])]);
  await page.goto(ws.url);
  await file(page, "Unstaged").click();
  await expect(diffView(page).locator("[data-kind=added]")).toHaveCount(1001);
  await expect(diffView(page).locator(".word")).toHaveText(["getUser", "getUsers"]);
  // Le choix de lignes répond toujours.
  await diffView(page).getByRole("button", { name: "Select added line 1", exact: true }).click();
  await expect(diffView(page).locator("[data-selected=true]")).toHaveCount(1);
});

test("explorer-l-historique CA-68 : un diff de plus de 5 000 lignes reste replié, puis affiche les mots surlignés après Show diff", async ({
  page,
}) => {
  const lines = (name: string) => Array.from({ length: 2600 }, (_, i) => `${name}(row, ${i});`);
  ws.rememberRecent([repoWith(lines("getUser"), lines("getUsers"))]);
  await page.goto(ws.url);
  await file(page, "Unstaged").click();
  await expect(diffView(page)).toContainText("Diff too large to display (5 200 lines).");
  await expect(diffView(page).locator(".word")).toHaveCount(0);
  await diffView(page).getByRole("button", { name: "Show diff" }).click();
  await expect(diffView(page).locator("[data-kind=removed] .word")).toHaveCount(2600);
  await expect(diffView(page).locator("[data-kind=added] .word").last()).toHaveText("getUsers");
});
