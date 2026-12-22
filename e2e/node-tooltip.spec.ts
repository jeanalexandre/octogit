import { execFileSync } from "node:child_process";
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

const git = (repo: string, ...args: string[]) =>
  execFileSync("git", ["-C", repo, ...args], {
    encoding: "utf8",
    env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
  });

const row = (page: Page, summary: string) =>
  page.locator('[role="listitem"]:has([data-band])').filter({ hasText: summary });

/** Le nœud et son arrêt de focus (`.node-slot`). */
const slot = (r: Locator) => r.locator(".node-slot");

/** Vérifie l'infobulle du nœud d'une ligne : texte, taille, position, visibilité. */
async function checkTip(page: Page, r: Locator, text: string, shape: "circle" | "dot") {
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toHaveText(text);
  await expect(r.locator(`[data-node][data-shape=${shape}]`)).toHaveCount(1);
  const size = await tooltip.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size).toBeGreaterThanOrEqual(12);
  const tip = (await tooltip.boundingBox())!;
  const node = (await r.locator("[data-node]").boundingBox())!;
  const message = (await r.locator("button.summary").boundingBox())!;
  const head = (await page.getByRole("group", { name: "Column headers" }).boundingBox())!;
  // Au-dessus du nœud, sans recouvrir le message de la ligne.
  expect(tip.y + tip.height).toBeLessThanOrEqual(node.y + 1);
  const apart =
    tip.y + tip.height <= message.y + 1 ||
    tip.x + tip.width <= message.x ||
    tip.x >= message.x + message.width;
  expect(apart).toBe(true);
  // Visible : rien ne la couvre, pas même l'en-tête collant ; elle reste dans la fenêtre sous le haut de l'en-tête.
  expect(await onTop(page, tip)).toBe(true);
  expect(tip.y).toBeGreaterThanOrEqual(head.y);
}

/** Vrai quand l'élément au centre de l'infobulle est l'infobulle elle-même. */
const onTop = (page: Page, tip: { x: number; y: number; width: number; height: number }) =>
  page.evaluate(
    ([x, y]) => document.elementFromPoint(x, y)?.closest('[role="tooltip"]') != null,
    [tip.x + tip.width / 2, tip.y + tip.height / 2],
  );

test("explorer-l-historique CA-56 : le nœud d'un commit a l'infobulle « Nom <adresse> » au survol et au focus clavier", async ({
  page,
}) => {
  ws.rememberRecent([ws.repo("refcolumn")]);
  await page.goto(ws.url);
  await expect(page.locator('[role="listitem"]:has([data-band])')).toHaveCount(14);
  const sso = row(page, "Single sign-on");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await slot(sso).hover();
  await checkTip(page, sso, "Valérie Olivier <v.olivier@pro-company.fr>", "circle");
  await page.mouse.move(0, 0);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await slot(sso).focus();
  await checkTip(page, sso, "Valérie Olivier <v.olivier@pro-company.fr>", "circle");
  await slot(sso).blur();
  await expect(page.getByRole("tooltip")).toHaveCount(0);
});

test("explorer-l-historique CA-56 : le point d'un merge a la même infobulle, au-dessus du point", async ({
  page,
}) => {
  ws.rememberRecent([ws.repo("branches")]);
  await page.goto(ws.url);
  const merge = row(page, "Merge feature/profiles");
  await expect(merge).toBeVisible();
  await slot(merge).hover();
  await checkTip(page, merge, "Alice Martin <alice@example.com>", "dot");
  await page.mouse.move(0, 0);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await slot(merge).focus();
  await checkTip(page, merge, "Alice Martin <alice@example.com>", "dot");
});

test("explorer-l-historique CA-56 : l'infobulle de la première ligne reste visible au-dessus de l'en-tête collant", async ({
  page,
}) => {
  ws.rememberRecent([ws.repo("refcolumn")]);
  await page.goto(ws.url);
  await expect(page.locator('[role="listitem"]:has([data-band])')).toHaveCount(14);
  const first = page.locator('[role="listitem"]:has([data-band])').first();
  await slot(first).hover();
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toHaveCount(1);
  const tip = (await tooltip.boundingBox())!;
  const head = (await page.getByRole("group", { name: "Column headers" }).boundingBox())!;
  // Elle chevauche l'en-tête (la première ligne le touche) et doit pourtant le recouvrir.
  expect(tip.y).toBeLessThan(head.y + head.height);
  expect(await onTop(page, tip)).toBe(true);
});

test("explorer-l-historique CA-56 : ni la ligne WIP ni un stash n'ont d'infobulle ni d'arrêt de focus", async ({
  page,
}) => {
  const repo = ws.repo("wip");
  git(repo, "stash", "push", "--include-untracked", "-m", "parked");
  writeFileSync(join(repo, "again.txt"), "again\n");
  ws.rememberLastRepository(repo);
  await page.goto(ws.url);
  const wip = page.locator("[data-node][data-wip]");
  const stash = page.locator('[role="listitem"]:has([data-variant=stash]) [data-node]');
  await expect(wip).toBeVisible();
  await expect(stash).toHaveCount(1);
  for (const node of [wip, stash]) {
    await node.hover();
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await expect(node.locator("xpath=..")).not.toHaveAttribute("tabindex", /.*/);
    await page.mouse.move(0, 0);
  }
});
