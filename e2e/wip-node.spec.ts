import { execFileSync } from "node:child_process";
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

const row = (page: Page, summary: string | RegExp) =>
  page.locator('[role="listitem"]:has([data-trait])').filter({ hasText: summary });

async function open(page: Page, script: "wip-crossing" | "simple" | "branches", checkout?: string) {
  const repo = ws.repo(script);
  if (checkout) execFileSync("git", ["-C", repo, "checkout", "-q", checkout]);
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await expect(page.locator("[data-trait]").first()).toBeVisible();
  return repo;
}

for (const size of sizes) {
  for (const theme of ["dark", "light"] as const) {
    test(`explorer-l-historique CA-39 : le trait WIP en pointillés passe devant la lane croisée, qui s'interrompt (${size.width}x${size.height}, ${theme})`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme: theme });
      await open(page, "wip-crossing");

      const node = page.locator("[data-node][data-wip]");
      await expect(node).toHaveCount(1);
      expect(await node.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe("dashed");
      await expect(node).toHaveText("");

      const link = page.locator("[data-wip-link]");
      await expect(link).toHaveCount(1);
      const line = link.locator("path.wip-link-line");
      expect(await line.evaluate((el) => getComputedStyle(el).strokeDasharray)).not.toBe("none");
      // Même couleur que le nœud : celle de la lane de la courante.
      const [lineColor, nodeColor] = await Promise.all([
        line.evaluate((el) => getComputedStyle(el).stroke),
        node.evaluate((el) => getComputedStyle(el).borderTopColor),
      ]);
      expect(lineColor).toBe(nodeColor);

      // Tracé après toutes les lignes : il passe devant leurs lanes ; son contour de la couleur du fond les interrompt.
      const order = await link.evaluate((el) => {
        const last = [...document.querySelectorAll(".spacer > .row")].pop()!;
        return last.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING;
      });
      expect(order).toBeTruthy();
      const gap = link.locator("path.wip-link-gap");
      const [gapColor, background, gapWidth] = await Promise.all([
        gap.evaluate((el) => getComputedStyle(el).stroke),
        page.locator(".spacer").evaluate((el) => getComputedStyle(el).backgroundColor),
        gap.evaluate((el) => Number.parseFloat(getComputedStyle(el).strokeWidth)),
      ]);
      expect(gapColor).toBe(background);
      expect(gapWidth).toBeGreaterThan(2);

      // Une autre lane traverse bien le trait : la ligne du merge a un tronçon horizontal au-delà de sa lane.
      const x = Number(((await line.getAttribute("d")) ?? "").match(/^M([\d.]+)/)![1]);
      const reach = await row(page, "Merge a and b")
        .locator("svg path")
        .evaluateAll((paths) =>
          paths.map((p) =>
            [...(p.getAttribute("d") ?? "").matchAll(/H([\d.]+)/g)].map((m) => +m[1]),
          ),
        );
      expect(reach.flat().some((h) => h > x)).toBe(true);

      // Le trait relie le nœud WIP au nœud du dernier commit (« Work a »).
      const [linkBox, headBox, wipBox] = await Promise.all([
        link.boundingBox(),
        row(page, /Work a/)
          .locator("[data-node]")
          .boundingBox(),
        node.boundingBox(),
      ]);
      expect(linkBox!.y + linkBox!.height).toBeCloseTo(headBox!.y, 0);
      expect(Math.abs(wipBox!.x - headBox!.x)).toBeLessThan(1);
    });
  }

  test(`explorer-l-historique CA-39 : un arbre propre n'a ni nœud WIP ni trait (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await open(page, "simple");
    await expect(page.locator("[data-node][data-wip]")).toHaveCount(0);
    await expect(page.locator("[data-wip-link]")).toHaveCount(0);
  });

  test(`explorer-l-historique CA-40 : la RefLabel de la courante porte la cible et un nom en gras, les autres non (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await open(page, "branches", "feature/profiles");

    const current = row(page, "Add profiles").locator("[data-ref]");
    await expect(current).toHaveText("feature/profiles");
    await expect(current).toHaveAttribute("data-current", "");
    await expect(current.locator("[data-icon=current]")).toHaveCount(1);
    await expect(current.locator("[data-icon=local]")).toHaveCount(0);
    // `origin/feature/profiles` est sur le même commit : l'étiquette ne porte que le nuage en plus.
    await expect(current.locator("[data-icon=remote]")).toHaveCount(1);
    const weight = (locator: ReturnType<Page["locator"]>) =>
      locator.evaluate((el) => Number(getComputedStyle(el).fontWeight));
    expect(await weight(current.locator(".name"))).toBeGreaterThanOrEqual(600);

    const other = row(page, "Merge feature/profiles").locator("[data-ref]").first();
    await expect(other).toHaveText("main");
    await expect(other).not.toHaveAttribute("data-current");
    await expect(other.locator("[data-icon=local]")).toHaveCount(1);
    await expect(other.locator("[data-icon=current]")).toHaveCount(0);
    expect(await weight(other.locator(".name"))).toBeLessThan(600);

    // BranchSidebar : l'entrée de la courante est celle d'une branche non courante (pas de cible).
    const nav = page.getByRole("navigation", { name: "Branches" });
    await expect(nav.locator("[data-icon=current], .lucide-crosshair")).toHaveCount(0);
  });
}
