import { execFileSync } from "node:child_process";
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

const LANE = 26;

const row = (page: Page, summary: string | RegExp) =>
  page.locator('[role="listitem"]:has([data-band])').filter({ hasText: summary });

async function open(page: Page, script: "wip-lanes" | "simple" | "branches", checkout?: string) {
  const repo = ws.repo(script);
  if (checkout) execFileSync("git", ["-C", repo, "checkout", "-q", checkout]);
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await expect(page.locator("[data-band]").first()).toBeVisible();
  return repo;
}

const centreX = async (locator: ReturnType<Page["locator"]>) => {
  const box = (await locator.boundingBox())!;
  return box.x + box.width / 2;
};

for (const size of sizes) {
  for (const theme of ["dark", "light"] as const) {
    test(`explorer-l-historique CA-39 : la lane du WIP s'insère à gauche de la courante, trait pointillé et coude sans croisement (${size.width}x${size.height}, ${theme})`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme: theme });
      await open(page, "wip-lanes");

      const node = page.locator("[data-node][data-wip]");
      await expect(node).toHaveCount(1);
      expect(await node.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe("dashed");
      await expect(node).toHaveText("");

      // A (« Work main ») reste en première lane, le WIP prend la deuxième, la courante (« Work a ») la troisième, B la quatrième.
      const [aX, wipX, currentX, bX] = await Promise.all([
        centreX(row(page, "Work main").locator("[data-node]")),
        centreX(node),
        centreX(row(page, "Work a").locator("[data-node]")),
        centreX(row(page, "Work b").locator("[data-node]")),
      ]);
      expect(wipX - aX).toBeCloseTo(LANE, 0);
      expect(currentX - wipX).toBeCloseTo(LANE, 0);
      expect(bX - currentX).toBeCloseTo(LANE, 0);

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
      // Plus de contour de croisement : rien à interrompre.
      await expect(link.locator("path.wip-link-gap")).toHaveCount(0);

      // Le trait descend dans la lane du WIP, puis un coude rejoint le nœud de la courante.
      const d = (await line.getAttribute("d")) ?? "";
      expect(d).toMatch(/^M[\d.]+ 0V[\d.]+Q[\d.]+ [\d.]+ [\d.]+ [\d.]+H[\d.]+$/);
      const [linkBox, headBox, graphBox] = await Promise.all([
        link.boundingBox(),
        row(page, "Work a").boundingBox(),
        page.locator("[data-lanes]").first().boundingBox(),
      ]);
      const lineX = Number(d.match(/^M([\d.]+)/)![1]);
      expect(graphBox!.x + lineX).toBeCloseTo(wipX, 0);
      expect(Number(d.match(/H([\d.]+)$/)![1]) + graphBox!.x).toBeLessThan(currentX);
      expect(linkBox!.y + linkBox!.height).toBeCloseTo(headBox!.y + headBox!.height, 0);

      // Aucune lane ne passe dans la lane du WIP entre la ligne WIP et la ligne de la courante.
      const lanePaths = await page.locator(".spacer > .row").evaluateAll((rows, summary) => {
        const rowsUpToHead: Element[] = [];
        for (const r of rows) {
          rowsUpToHead.push(r);
          if (r.textContent?.includes(summary)) break;
        }
        return rowsUpToHead.flatMap((r) =>
          [...r.querySelectorAll("[data-lanes] svg path")].map((p) => p.getAttribute("d") ?? ""),
        );
      }, "Work a");
      for (const path of lanePaths) {
        const xs = [...path.matchAll(/[MH]([\d.]+)/g)].map((m) => Number(m[1]));
        expect(xs, path).not.toContain(lineX);
      }

      // Tracé après toutes les lignes.
      const order = await link.evaluate((el) => {
        const last = [...document.querySelectorAll(".spacer > .row")].pop()!;
        return last.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING;
      });
      expect(order).toBeTruthy();
    });
  }

  test(`explorer-l-historique CA-39 : l'arbre redevenu propre n'a ni lane WIP, ni nœud, ni trait, et les lanes reprennent leur place (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = await open(page, "wip-lanes");
    const current = row(page, "Work a").locator("[data-node]");
    await expect(page.locator("[data-node][data-wip]")).toHaveCount(1);
    const withWip = await centreX(current);
    const aX = await centreX(row(page, "Work main").locator("[data-node]"));

    execFileSync("git", ["-C", repo, "checkout", "-q", "--", "file.txt"]);
    await expect(page.locator("[data-node][data-wip]")).toHaveCount(0, { timeout: 2000 });
    await expect(page.locator("[data-wip-link]")).toHaveCount(0);
    expect(withWip - (await centreX(current))).toBeCloseTo(LANE, 0);
    expect(await centreX(row(page, "Work main").locator("[data-node]"))).toBeCloseTo(aX, 0);
    expect(await centreX(current)).toBeCloseTo(aX + LANE, 0);
    expect(await centreX(row(page, "Work b").locator("[data-node]"))).toBeCloseTo(aX + 2 * LANE, 0);
  });

  test(`explorer-l-historique CA-39 : un arbre propre n'a ni nœud WIP ni trait (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await open(page, "simple");
    await expect(page.locator("[data-node][data-wip]")).toHaveCount(0);
    await expect(page.locator("[data-wip-link]")).toHaveCount(0);
  });

  test(`explorer-l-historique CA-54 : la largeur du graphe et le séparateur ne bougent pas quand la ligne WIP apparaît, le double-clic recalcule avec la lane du WIP (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = ws.repo("wip-lanes");
    execFileSync("git", ["-C", repo, "checkout", "-q", "--", "file.txt"]);
    ws.rememberRecent([repo]);
    await page.goto(ws.url);
    const separator = page.getByRole("separator", { name: "Resize graph" });
    await expect(separator).toBeVisible();
    await expect(page.locator("[data-node][data-wip]")).toHaveCount(0);
    const before = {
      width: await separator.getAttribute("aria-valuenow"),
      box: await separator.boundingBox(),
      column: await page.locator("[data-lanes]").first().boundingBox(),
    };
    await expect(page.locator("[data-fade]")).toHaveCount(0);

    writeFileSync(join(repo, "from-an-editor.txt"), "typed in an editor\n");
    await expect(page.locator("[data-node][data-wip]")).toHaveCount(1, { timeout: 2000 });
    await expect(separator).toHaveAttribute("aria-valuenow", before.width!);
    expect(await separator.boundingBox()).toEqual(before.box);
    expect((await page.locator("[data-lanes]").first().boundingBox())!.width).toBe(
      before.column!.width,
    );
    // La lane de B (désormais la quatrième) n'y tient plus : coupée avec le fondu.
    await expect(page.locator("[data-fade]").first()).toBeVisible();

    await separator.dblclick();
    await expect(separator).toHaveAttribute("aria-valuenow", String(Number(before.width) + LANE));
    await expect(page.locator("[data-fade]")).toHaveCount(0);
    rmSync(join(repo, "from-an-editor.txt"));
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
