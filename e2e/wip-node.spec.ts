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

async function open(
  page: Page,
  script: "wip-lanes" | "wip-lane-taken" | "wip-lane-above" | "simple" | "branches",
  checkout?: string,
) {
  const repo = ws.repo(script);
  if (checkout) execFileSync("git", ["-C", repo, "checkout", "-q", checkout]);
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await expect(page.locator("[data-band]").first()).toBeVisible();
  return repo;
}

/** Ouvre le dépôt sur arbre propre (le fichier modifié par la fixture est rétabli). */
async function openClean(page: Page, script: "wip-lanes" | "wip-lane-taken" | "wip-lane-above") {
  const repo = ws.repo(script);
  execFileSync("git", ["-C", repo, "checkout", "-q", "--", "file.txt"]);
  ws.rememberRecent([repo]);
  // L'interface lit l'arbre une fois la surveillance active. Dans le pont, ce sont deux processus sans mémoire
  // commune : un fichier écrit avant cette lecture puis effacé aussitôt ne serait jamais signalé.
  const treeRead = page.waitForResponse((r) => r.url().endsWith("/__bridge/get_working_tree"));
  await page.goto(ws.url);
  await treeRead;
  await expect(page.locator("[data-band]").first()).toBeVisible();
  await expect(page.locator("[data-node][data-wip]")).toHaveCount(0);
  return repo;
}

const centreX = async (locator: ReturnType<Page["locator"]>) => {
  const box = (await locator.boundingBox())!;
  return box.x + box.width / 2;
};

const nodeX = (page: Page, summary: string) => centreX(row(page, summary).locator("[data-node]"));

for (const size of sizes) {
  for (const theme of ["dark", "light"] as const) {
    test(`explorer-l-historique CA-39 : le WIP est sur la lane de la courante, trait pointillé droit sans coude, aucune lane ne bouge (${size.width}x${size.height}, ${theme})`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme: theme });
      const repo = await openClean(page, "wip-lanes");
      const summaries = ["Work main", "Work a", "Work b"];
      const before = await Promise.all(summaries.map((s) => nodeX(page, s)));
      // A, la courante et B sont en première, deuxième et troisième lane.
      expect(before[1] - before[0]).toBeCloseTo(LANE, 0);
      expect(before[2] - before[1]).toBeCloseTo(LANE, 0);

      writeFileSync(join(repo, "from-an-editor.txt"), "typed in an editor\n");
      const node = page.locator("[data-node][data-wip]");
      await expect(node).toHaveCount(1, { timeout: 2000 });
      expect(await node.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe("dashed");
      await expect(node).toHaveText("");

      // Le nœud WIP est sur la lane de la courante ; personne ne bouge.
      await expect(page.locator("[data-wip-link]")).toHaveCount(1);
      const after = await Promise.all(summaries.map((s) => nodeX(page, s)));
      for (const [i, x] of after.entries()) expect(x, summaries[i]).toBeCloseTo(before[i], 0);
      expect(await centreX(node)).toBeCloseTo(before[1], 0);

      const link = page.locator("[data-wip-link]");
      const line = link.locator("path.wip-link-line");
      expect(await line.evaluate((el) => getComputedStyle(el).strokeDasharray)).not.toBe("none");
      // Même couleur que le nœud : celle de la lane de la courante.
      const [lineColor, nodeColor] = await Promise.all([
        line.evaluate((el) => getComputedStyle(el).stroke),
        node.evaluate((el) => getComputedStyle(el).borderTopColor),
      ]);
      expect(lineColor).toBe(nodeColor);
      await expect(link.locator("path.wip-link-gap")).toHaveCount(0);

      // Segment droit et vertical dans la lane de la courante, de la ligne WIP au centre du nœud de son dernier commit : aucun coude.
      const d = (await line.getAttribute("d")) ?? "";
      expect(d).toMatch(/^M[\d.]+ 0V[\d.]+$/);
      const [linkBox, headBox, graphBox] = await Promise.all([
        link.boundingBox(),
        row(page, "Work a").boundingBox(),
        page.locator("[data-lanes]").first().boundingBox(),
      ]);
      const lineX = Number(d.match(/^M([\d.]+)/)![1]);
      expect(graphBox!.x + lineX).toBeCloseTo(before[1], 0);
      expect(linkBox!.y + linkBox!.height).toBeCloseTo(headBox!.y + headBox!.height / 2, 0);

      // Tracé après toutes les lignes.
      const order = await link.evaluate((el) => {
        const last = [...document.querySelectorAll(".spacer > .row")].pop()!;
        return last.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING;
      });
      expect(order).toBeTruthy();
    });
  }

  test(`explorer-l-historique CA-39 : une branche qui occupe la lane de la courante passe sur la lane libre suivante, la lane réservée ne porte que le trait, et tout revient à l'arbre propre (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = await openClean(page, "wip-lane-taken");
    const others = ["Work main", "Work b", "Work a"];
    const cs = ["Work c2", "Work c1"];
    const clean = await Promise.all([...others, ...cs].map((s) => nodeX(page, s)));
    const [mainX, bX, aX] = clean;
    // Sans WIP, la branche C et la courante occupent la même lane.
    expect(clean[3]).toBeCloseTo(aX, 0);
    expect(aX - bX).toBeCloseTo(LANE, 0);

    writeFileSync(join(repo, "from-an-editor.txt"), "typed in an editor\n");
    await expect(page.locator("[data-node][data-wip]")).toHaveCount(1, { timeout: 2000 });
    await expect(page.locator("[data-wip-link]")).toHaveCount(1);
    const wipX = await centreX(page.locator("[data-node][data-wip]"));
    expect(wipX).toBeCloseTo(aX, 0);
    // Main, B et la courante ne bougent pas ; C passe sur la lane libre suivante.
    expect(await nodeX(page, "Work main")).toBeCloseTo(mainX, 0);
    expect(await nodeX(page, "Work b")).toBeCloseTo(bX, 0);
    expect(await nodeX(page, "Work a")).toBeCloseTo(aX, 0);
    for (const s of cs) expect(await nodeX(page, s)).toBeCloseTo(aX + LANE, 0);

    // Entre la ligne WIP et « Work a », la lane réservée ne contient ni nœud ni tronçon vertical d'une autre branche.
    const graphX = (await page.locator("[data-lanes]").first().boundingBox())!.x;
    const reserved = String(aX - graphX);
    const upToHead = await page.locator(".spacer > .row").evaluateAll((rows, summary) => {
      const kept: Element[] = [];
      for (const r of rows) {
        if (r.textContent?.includes(summary)) break;
        kept.push(r);
      }
      return kept.map((r) => ({
        nodes: [...r.querySelectorAll("[data-node]")].map((n) => n.getBoundingClientRect().x),
        paths: [...r.querySelectorAll("[data-lanes] svg path")].map(
          (p) => p.getAttribute("d") ?? "",
        ),
      }));
    }, "Work a");
    expect(upToHead.length).toBeGreaterThan(0);
    for (const { nodes, paths } of upToHead) {
      for (const x of nodes) expect(x + 12 - graphX).not.toBeCloseTo(Number(reserved), 0);
      for (const path of paths) {
        const xs = [...path.matchAll(/[MH]([\d.]+)/g)].map((m) => Number(m[1]));
        expect(xs, path).not.toContain(Number(reserved));
      }
    }

    // Arbre redevenu propre : ni nœud WIP ni trait, la lane n'est plus réservée.
    rmSync(join(repo, "from-an-editor.txt"));
    await expect(page.locator("[data-node][data-wip]")).toHaveCount(0, { timeout: 2000 });
    await expect(page.locator("[data-wip-link]")).toHaveCount(0);
    for (const [i, s] of [...others, ...cs].entries())
      await expect.poll(() => nodeX(page, s), { message: s }).toBeCloseTo(clean[i], 0);
  });

  test(`explorer-l-historique CA-39 : la courante garde sa lane quand une branche descend de son dernier commit au-dessus de lui, la lane réservée ne porte que le trait (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = await openClean(page, "wip-lane-above");
    const clean = await Promise.all(["Work x", "Work a"].map((s) => nodeX(page, s)));
    // Sans WIP, la branche `x` et la courante sont sur la même lane.
    expect(clean[0]).toBeCloseTo(clean[1], 0);

    writeFileSync(join(repo, "from-an-editor.txt"), "typed in an editor\n");
    await expect(page.locator("[data-node][data-wip]")).toHaveCount(1, { timeout: 2000 });
    await expect(page.locator("[data-wip-link]")).toHaveCount(1);
    // La courante garde sa lane, le WIP est dans cette lane, `x` passe sur la lane suivante (lues jusqu'à ce
    // que le graphe soit recalculé : il suit l'apparition du WIP).
    await expect.poll(() => nodeX(page, "Work a")).toBeCloseTo(clean[1], 0);
    await expect
      .poll(() => centreX(page.locator("[data-node][data-wip]")))
      .toBeCloseTo(clean[1], 0);
    await expect.poll(() => nodeX(page, "Work x")).toBeCloseTo(clean[1] + LANE, 0);

    // Entre la ligne WIP et « Work a », la lane réservée ne contient aucun nœud de branche ni tronçon vertical.
    const graphX = (await page.locator("[data-lanes]").first().boundingBox())!.x;
    const reserved = clean[1] - graphX;
    const above = await page.locator(".spacer > .row").evaluateAll((rows, summary) => {
      const kept: Element[] = [];
      for (const r of rows) {
        if (r.textContent?.includes(summary)) break;
        kept.push(r);
      }
      return kept.map((r) => ({
        nodes: [...r.querySelectorAll("[data-node]")].map((n) => n.getBoundingClientRect().x),
        paths: [...r.querySelectorAll("[data-lanes] svg path")].map(
          (p) => p.getAttribute("d") ?? "",
        ),
      }));
    }, "Work a");
    expect(above.length).toBeGreaterThan(0);
    for (const { nodes, paths } of above) {
      for (const x of nodes) expect(x + 12 - graphX).not.toBeCloseTo(reserved, 0);
      for (const path of paths) {
        const xs = [...path.matchAll(/[MH]([\d.]+)/g)].map((m) => Number(m[1]));
        expect(xs, path).not.toContain(reserved);
      }
    }

    rmSync(join(repo, "from-an-editor.txt"));
    await expect(page.locator("[data-node][data-wip]")).toHaveCount(0, { timeout: 2000 });
    await expect.poll(() => nodeX(page, "Work x")).toBeCloseTo(clean[0], 0);
  });

  test(`explorer-l-historique CA-39 : l'arbre redevenu propre n'a ni nœud, ni trait, et les lanes sont à leur place (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = await open(page, "wip-lanes");
    await expect(page.locator("[data-node][data-wip]")).toHaveCount(1);
    const withWip = await Promise.all(["Work main", "Work a", "Work b"].map((s) => nodeX(page, s)));

    execFileSync("git", ["-C", repo, "checkout", "-q", "--", "file.txt"]);
    await expect(page.locator("[data-node][data-wip]")).toHaveCount(0, { timeout: 2000 });
    await expect(page.locator("[data-wip-link]")).toHaveCount(0);
    const clean = await Promise.all(["Work main", "Work a", "Work b"].map((s) => nodeX(page, s)));
    for (const [i, x] of clean.entries()) expect(x).toBeCloseTo(withWip[i], 0);
    expect(clean[1]).toBeCloseTo(clean[0] + LANE, 0);
    expect(clean[2]).toBeCloseTo(clean[0] + 2 * LANE, 0);
  });

  test(`explorer-l-historique CA-39 : un arbre propre n'a ni nœud WIP ni trait (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await open(page, "simple");
    await expect(page.locator("[data-node][data-wip]")).toHaveCount(0);
    await expect(page.locator("[data-wip-link]")).toHaveCount(0);
  });

  test(`explorer-l-historique CA-54 : la largeur du graphe et le séparateur ne bougent pas quand la ligne WIP apparaît, la lane poussée est coupée avec le fondu, le double-clic recalcule avec elle (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = await openClean(page, "wip-lane-taken");
    const separator = page.getByRole("separator", { name: "Resize graph" });
    await expect(separator).toBeVisible();
    const before = {
      width: await separator.getAttribute("aria-valuenow"),
      box: await separator.boundingBox(),
      column: await page.locator("[data-lanes]").first().boundingBox(),
    };
    await expect(page.locator("[data-fade]")).toHaveCount(0);

    writeFileSync(join(repo, "from-an-editor.txt"), "typed in an editor\n");
    await expect(page.locator("[data-node][data-wip]")).toHaveCount(1, { timeout: 2000 });
    // C, poussée à droite de toutes les lanes, n'y tient plus : coupée avec le fondu.
    await expect(page.locator("[data-fade]").first()).toBeVisible();
    await expect(separator).toHaveAttribute("aria-valuenow", before.width!);
    expect(await separator.boundingBox()).toEqual(before.box);
    expect((await page.locator("[data-lanes]").first().boundingBox())!.width).toBe(
      before.column!.width,
    );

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
