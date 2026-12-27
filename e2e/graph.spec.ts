import { expect, test, type Locator, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const sizes = [
  { width: 1500, height: 900 },
  { width: 1920, height: 1080 },
];

// Les dates des dépôts d'exemple sont en UTC : l'heure absolue affichée ne dépend pas du poste.
test.use({ timezoneId: "UTC" });

async function openBranches(page: Page) {
  ws.rememberRecent([ws.repo("branches")]);
  await page.goto(ws.url);
  await expect(graphRows(page)).toHaveCount(6);
}

// Seulement les lignes du graphe : le panneau de détail du commit sélectionné a aussi des listitem.
const graphRows = (page: Page) => page.locator(".spacer").getByRole("listitem");

const row = (page: Page, summary: string) =>
  page.getByRole("listitem").filter({ hasText: summary });

type Theme = "dark" | "light";
/** Parts de la couleur de la lane (en %) : message / graphe, au repos puis au survol. */
const SHARES = {
  dark: { rest: { message: 14, graph: 7 }, hover: { message: 24, graph: 12 } },
  light: { rest: { message: 10, graph: 5 }, hover: { message: 18, graph: 9 } },
};

async function openAppearance(page: Page, theme: Theme, halo: boolean, repo: string) {
  ws.rememberAppearance({ theme, palette: "neon", halo });
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
}

/**
 * Bande d'une ligne : couleurs calculées des deux segments, couleurs attendues (la lane de la ligne à `share` %
 * sur le fond, lues par un élément témoin), bord gauche du segment du graphe et centre du nœud dans la colonne.
 */
async function band(row: Locator, share: { message: number; graph: number }) {
  return row.evaluate((el, share) => {
    const mix = (percent: number) => {
      const probe = document.createElement("span");
      probe.style.backgroundColor = `color-mix(in srgb, var(--lane) ${percent}%, var(--surface))`;
      el.append(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    };
    const message = el.querySelector("[data-band]") as HTMLElement;
    const graph = el.querySelector("[data-band-graph]") as HTMLElement | null;
    const lanes = el.querySelector("[data-lanes]")!.getBoundingClientRect();
    const node = el.querySelector("[data-node]")!.getBoundingClientRect();
    return {
      message: getComputedStyle(message).backgroundColor,
      graph: graph ? getComputedStyle(graph).backgroundColor : null,
      expectedMessage: mix(share.message),
      expectedGraph: mix(share.graph),
      graphLeft: graph ? graph.getBoundingClientRect().left - lanes.left : null,
      graphRight: graph ? graph.getBoundingClientRect().right - lanes.right : null,
      nodeCentre: node.left + node.width / 2 - lanes.left,
      messageLeft: message.getBoundingClientRect().left - lanes.right,
      shadows: [message, graph, el as HTMLElement].map((n) =>
        n ? `${getComputedStyle(n).boxShadow}|${getComputedStyle(n).outlineStyle}` : "none|none",
      ),
      traits: el.querySelectorAll(".trait, [data-trait]").length,
    };
  }, share);
}

for (const size of sizes) {
  for (const theme of ["dark", "light"] as const) {
    test(`explorer-l-historique CA-9 : bande teintée depuis le centre du nœud (graphe ${SHARES[theme].rest.graph} %, message ${SHARES[theme].rest.message} %), sans trait ouvrant, deux lanes voisines de couleurs différentes (${theme}, ${size.width}x${size.height})`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await openAppearance(page, theme, false, ws.repo("branches"));
      await expect(graphRows(page)).toHaveCount(6);
      // Ligne non sélectionnée : une autre est sélectionnée.
      await row(page, "Initial commit").getByRole("button").click();
      const rest = SHARES[theme].rest;
      const main = await band(row(page, "Main work"), rest);
      const feature = await band(row(page, "Add profiles"), rest);
      const merge = await band(row(page, "Merge feature/profiles"), rest);
      for (const b of [main, feature, merge]) {
        expect(b.message).toBe(b.expectedMessage);
        expect(b.graph).toBe(b.expectedGraph);
        expect(b.traits).toBe(0);
        // Le segment du graphe part du centre du nœud et va au bord droit de la colonne ; le message commence là.
        expect(Math.abs(b.graphLeft! - b.nodeCentre)).toBeLessThanOrEqual(1);
        expect(Math.abs(b.graphRight!)).toBeLessThanOrEqual(1);
        expect(Math.abs(b.messageLeft)).toBeLessThanOrEqual(1);
      }
      expect(main.message).not.toBe(feature.message);
      expect(main.graph).not.toBe(feature.graph);
      // Les lignes d'une même branche portent la même couleur de lane.
      expect(merge.message).toBe(main.message);
      expect((await band(row(page, "Fix parser bug"), rest)).message).toBe(main.message);
      // Les lanes du graphe passent au-dessus de la bande.
      const order = await row(page, "Add profiles").evaluate((el) => {
        const graph = el.querySelector("[data-band-graph]")!;
        const svg = el.querySelector("[data-lanes] svg")!;
        return graph.compareDocumentPosition(svg) & Node.DOCUMENT_POSITION_FOLLOWING;
      });
      expect(order).toBeTruthy();
    });
  }
}

test("explorer-l-historique CA-9 : la ligne WIP et la ligne d'un stash ont aussi leur bande depuis le centre de leur nœud", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  writeFileSync(join(repo, "wip-note.txt"), "work in progress\n");
  await openAppearance(page, "dark", false, repo);
  await expect(page.locator("[data-node][data-wip]")).toBeVisible();
  await row(page, "Signed work").getByRole("button").click();
  const rest = SHARES.dark.rest;
  const wip = await band(page.locator(".row.wip"), rest);
  const stash = await band(page.locator('[role="listitem"]:has([data-variant=stash])'), rest);
  for (const b of [wip, stash]) {
    expect(b.message).toBe(b.expectedMessage);
    expect(b.graph).toBe(b.expectedGraph);
    expect(Math.abs(b.graphLeft! - b.nodeCentre)).toBeLessThanOrEqual(1);
  }
  await expect(page.locator(".trait, [data-trait]")).toHaveCount(0);
});

test("explorer-l-historique CA-9 : colonne SHA visible puis masquée, la bande va jusqu'à la dernière colonne", async ({
  page,
}) => {
  await openAppearance(page, "dark", false, ws.repo("branches"));
  await expect(graphRows(page)).toHaveCount(6);
  const reach = () =>
    row(page, "Main work").evaluate((el) => {
      const cells = [...el.querySelector("[data-band]")!.children];
      return Math.abs(
        el.querySelector("[data-band]")!.getBoundingClientRect().right -
          cells[cells.length - 1].getBoundingClientRect().right,
      );
    });
  expect(await reach()).toBeLessThanOrEqual(1);
  await page.getByText("Commit message", { exact: true }).click({ button: "right" });
  await page.getByRole("menuitemcheckbox", { name: "SHA" }).click();
  await page.keyboard.press("Escape");
  await expect(row(page, "Main work").locator(".sha")).toHaveCount(0);
  expect(await reach()).toBeLessThanOrEqual(1);
});

for (const theme of ["dark", "light"] as const) {
  test(`explorer-l-historique CA-50 : au survol la bande passe à ${SHARES[theme].hover.message} % (message) et ${SHARES[theme].hover.graph} % (graphe), sans cadre ni lueur même avec Halo, et revient à la sortie (${theme})`, async ({
    page,
  }) => {
    await openAppearance(page, theme, true, ws.repo("branches"));
    await expect(graphRows(page)).toHaveCount(6);
    await row(page, "Initial commit").getByRole("button").click();
    const target = row(page, "Main work");
    const rest = SHARES[theme].rest;
    const hover = SHARES[theme].hover;
    const before = await band(target, rest);
    expect(before.message).toBe(before.expectedMessage);

    await target.hover();
    const over = await band(target, hover);
    expect(over.message).toBe(over.expectedMessage);
    expect(over.graph).toBe(over.expectedGraph);
    expect(over.message).not.toBe(before.message);
    // Ni lueur ni cadre : la bande, son segment et la ligne n'ont ni `box-shadow` ni contour.
    expect(over.shadows).toEqual(["none|none", "none|none", "none|none"]);

    await page.mouse.move(2, 2);
    const after = await band(target, rest);
    expect(after.message).toBe(after.expectedMessage);
    expect(after.graph).toBe(after.expectedGraph);
  });
}

test("explorer-l-historique CA-50 : la ligne sélectionnée garde le même aspect avec ou sans survol", async ({
  page,
}) => {
  await openAppearance(page, "dark", true, ws.repo("branches"));
  await expect(graphRows(page)).toHaveCount(6);
  const target = row(page, "Main work");
  await target.getByRole("button").click();
  await page.mouse.move(2, 2);
  const look = () =>
    target.evaluate((el) => {
      const frame = getComputedStyle(el.querySelector("[data-frame]")!);
      return [
        getComputedStyle(el.querySelector("[data-band]")!).backgroundColor,
        getComputedStyle(el.querySelector("[data-band-graph]")!).backgroundColor,
        frame.backgroundColor,
        frame.borderTopColor,
        frame.boxShadow,
      ];
    });
  const rest = await look();
  await target.hover();
  expect(await look()).toEqual(rest);
});

test("explorer-l-historique CA-12 : initiales cerclées de la couleur de la lane, aucune image chargée", async ({
  page,
}) => {
  const images: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "image") images.push(request.url());
  });
  await openBranches(page);
  await expect(row(page, "Main work").locator("[data-node]")).toHaveText("BD");
  await expect(row(page, "Add profiles").locator("[data-node]")).toHaveText("AM");
  const node = await row(page, "Add profiles")
    .locator("[data-node]")
    .evaluate((el) => {
      const style = getComputedStyle(el);
      // Couleur de la lane de la ligne, lue par un élément témoin.
      const probe = document.createElement("span");
      probe.style.color = "var(--lane)";
      el.closest("[role=listitem]")!.append(probe);
      const lane = getComputedStyle(probe).color;
      probe.remove();
      return {
        border: style.borderTopColor,
        radius: style.borderTopLeftRadius,
        width: style.borderTopWidth,
        lane,
      };
    });
  expect(node.border).toBe(node.lane);
  expect(node.width).toBe("2px");
  expect(node.radius).toBe("50%");
  await expect(page.locator("img")).toHaveCount(0);
  expect(images).toEqual([]);
});

test("explorer-l-historique CA-55 : un commit de merge est un disque plein de 12 px sans initiales, de la couleur de sa lane, et un commit simple reste un cercle de 24 px", async ({
  page,
}) => {
  await openBranches(page);
  const merge = row(page, "Merge feature/profiles");
  const dot = merge.locator("[data-node]");
  await expect(dot).toHaveAttribute("data-shape", "dot");
  await expect(dot).toHaveText("");
  await expect(merge).toContainText("Alice Martin");
  const look = await dot.evaluate((el) => {
    const disc = getComputedStyle(el, "::before");
    const probe = document.createElement("span");
    probe.style.color = "var(--lane)";
    el.append(probe);
    const lane = getComputedStyle(probe).color;
    probe.remove();
    const box = el.getBoundingClientRect();
    return {
      width: disc.width,
      height: disc.height,
      radius: disc.borderTopLeftRadius,
      background: disc.backgroundColor,
      lane,
      boxWidth: box.width,
      images: el.querySelectorAll("img, svg").length,
    };
  });
  expect(look).toMatchObject({
    width: "12px",
    height: "12px",
    radius: "50%",
    boxWidth: 24,
    images: 0,
  });
  expect(look.background).toBe(look.lane);
  const simple = row(page, "Main work").locator("[data-node]");
  await expect(simple).toHaveAttribute("data-shape", "circle");
  await expect(simple).toHaveText("BD");
  expect((await simple.boundingBox())!.width).toBe(24);
  await expect(page.locator("img")).toHaveCount(0);
});

for (const [theme, halo, glowing] of [
  ["dark", true, true],
  ["dark", false, false],
  ["light", true, false],
] as const) {
  test(`explorer-l-historique CA-55 : le point de merge ${glowing ? "porte" : "ne porte aucune"} lueur (${theme}, Halo ${halo ? "coché" : "décoché"})`, async ({
    page,
  }) => {
    await openAppearance(page, theme, halo, ws.repo("branches"));
    const dot = row(page, "Merge feature/profiles").locator("[data-node]");
    await expect(dot).toHaveAttribute("data-shape", "dot");
    const shadow = await dot.evaluate((el) => getComputedStyle(el, "::after").boxShadow);
    if (glowing) expect(shadow).not.toBe("none");
    else expect(shadow).toBe("none");
  });
}

test("explorer-l-historique CA-13 : un clic droit sur l'en-tête masque ou réaffiche chaque colonne séparément", async ({
  page,
}) => {
  await openBranches(page);
  const head = (name: string) => page.getByText(name, { exact: true });
  for (const name of ["Author", "Date", "SHA"]) await expect(head(name)).toBeVisible();
  await expect(row(page, "Main work")).toContainText("Bob Durand");
  await expect(row(page, "Main work")).toContainText("ago");

  const toggle = async (name: string) => {
    await page.getByText("Commit message", { exact: true }).click({ button: "right" });
    await page.getByRole("menuitemcheckbox", { name }).click();
    await page.keyboard.press("Escape");
  };

  await toggle("Author");
  await expect(head("Author")).toHaveCount(0);
  await expect(head("Date")).toBeVisible();
  await expect(head("SHA")).toBeVisible();
  await expect(row(page, "Main work")).not.toContainText("Bob Durand");
  await expect(row(page, "Main work")).toContainText("ago");

  await toggle("SHA");
  await expect(head("SHA")).toHaveCount(0);
  await expect(head("Date")).toBeVisible();

  await toggle("Author");
  await expect(head("Author")).toBeVisible();
  await expect(head("SHA")).toHaveCount(0);
  await toggle("SHA");
  await expect(head("SHA")).toBeVisible();
  await expect(row(page, "Main work")).toContainText("Bob Durand");
});

test("explorer-l-historique CA-13 : le menu des colonnes s'ouvre et se manœuvre au clavier", async ({
  page,
}) => {
  await openBranches(page);
  await page.getByRole("group", { name: "Column headers" }).focus();
  await page.keyboard.press("Shift+F10");
  await expect(page.getByRole("menuitemcheckbox", { name: "Author" })).toBeFocused();
  const message = page.getByRole("menuitemcheckbox", { name: "Commit message" });
  await expect(message).toHaveAttribute("aria-checked", "true");
  await expect(message).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByRole("menu")).toContainText("Graph is always shown.");
  await message.click({ force: true });
  await expect(message).toHaveAttribute("aria-checked", "true");
  await page.getByRole("menuitemcheckbox", { name: "Author" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitemcheckbox", { name: "Date" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.getByText("Date", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Column headers" })).toBeFocused();
});

test("explorer-l-historique CA-14 : une colonne masquée le reste après fermeture et réouverture", async ({
  page,
}) => {
  await openBranches(page);
  await page.getByText("Commit message", { exact: true }).click({ button: "right" });
  await page.getByRole("menuitemcheckbox", { name: "Date" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Date", { exact: true })).toHaveCount(0);

  await page.goto(ws.url);
  await expect(graphRows(page)).toHaveCount(6);
  await expect(page.getByText("Date", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Author", { exact: true })).toBeVisible();
  await expect(page.getByText("SHA", { exact: true })).toBeVisible();
  await expect(row(page, "Main work")).not.toContainText("ago");

  // Réaffichée, elle l'est aussi après relance.
  await page.getByText("Commit message", { exact: true }).click({ button: "right" });
  await page.getByRole("menuitemcheckbox", { name: "Date" }).click();
  await page.keyboard.press("Escape");
  await page.goto(ws.url);
  await expect(page.getByText("Date", { exact: true })).toBeVisible();
});

test("explorer-l-historique CA-15 : date relative, absolue « 2024-01-14 09:00 » au survol", async ({
  page,
}) => {
  await openBranches(page);
  const time = row(page, "Main work").locator("time");
  await expect(time).toHaveText(/ ago$/);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await time.hover();
  await expect(page.getByRole("tooltip")).toHaveText("2024-01-14 09:00");
  await page.mouse.move(5, 5);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await row(page, "Add profiles").locator("time").hover();
  await expect(page.getByRole("tooltip")).toHaveText("2024-01-13 09:00");
});

test("explorer-l-historique CA-16 : barre d'aide d'une ligne en pied du graphe", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  await openBranches(page);
  const hint = page.getByText(/Click the branch that receives/);
  await expect(hint).toBeVisible();
  await expect(hint).toContainText("right-click");
  const [box, lines, last] = await Promise.all([
    hint.boundingBox(),
    hint.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return { lines: range.getClientRects().length, clipped: el.scrollWidth > el.clientWidth };
    }),
    row(page, "Initial commit").boundingBox(),
  ]);
  expect(lines).toEqual({ lines: 1, clipped: false });
  expect(box!.y).toBeGreaterThan(last!.y);
  expect(box!.y + box!.height).toBeGreaterThan(890);
});

test.describe("dépôt de 10 000 commits", () => {
  test.setTimeout(120_000);

  test("explorer-l-historique CA-23 : affiché en moins de 3 s, seules les lignes visibles existent, défilement continu", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    ws.rememberRecent([ws.repo("large")]);

    const started = Date.now();
    await page.goto(ws.url);
    await expect(row(page, "Commit 10000")).toBeVisible();
    const opened = Date.now() - started;
    expect(opened, `ouverture : ${opened} ms`).toBeLessThan(3000);

    // Virtualisation : une poignée de lignes dans le DOM, pas 10 000.
    const mounted = await page.getByRole("listitem").count();
    expect(mounted).toBeGreaterThan(10);
    expect(mounted).toBeLessThan(80);

    // Défilement du premier au dernier commit, à raison de 12 lignes par image (~400 px, une
    // molette rapide), image par image : à chaque image, aucun trou sous la fenêtre visible.
    // Seuil réaliste : 50 images/s en moyenne et aucune image au-delà de 50 ms, sur Chromium sans GPU.
    const report = await page.evaluate(async () => {
      const list = document.querySelector("[role=list]") as HTMLElement;
      const scroller = list.parentElement as HTMLElement;
      const max = scroller.scrollHeight - scroller.clientHeight;
      const step = 12 * 34;
      const frames: number[] = [];
      const gaps: number[] = [];
      const nextFrame = () => new Promise<number>((r) => requestAnimationFrame(r));
      let previous = await nextFrame();
      for (let top = 0; ; top = Math.min(max, top + step)) {
        scroller.scrollTop = top;
        const now = await nextFrame();
        frames.push(now - previous);
        previous = now;
        const rows = [...list.children] as HTMLElement[];
        const tops = rows.map((r) => parseFloat(r.style.top));
        // Les lignes se placent dans la liste, sous l'en-tête collant de 26 px.
        const from = top;
        const to = top + scroller.clientHeight - 26;
        const covered =
          tops.length > 0 &&
          Math.min(...tops) <= from &&
          Math.max(...tops) + 34 >= Math.min(to, list.offsetHeight);
        if (!covered) gaps.push(top);
        if (top >= max) break;
      }
      const total = frames.reduce((a, b) => a + b, 0);
      return {
        count: frames.length,
        fps: (frames.length / total) * 1000,
        slowest: Math.max(...frames),
        gaps,
        lastTop: scroller.scrollTop,
        max,
      };
    });
    expect(report.gaps).toEqual([]);
    expect(report.lastTop).toBe(report.max);
    // Fluidité mesurée sur un poste seulement : les machines de la CI plafonnent vers 25 images/s.
    if (!process.env.CI) {
      expect(report.fps, `images/s : ${report.fps.toFixed(1)}`).toBeGreaterThanOrEqual(50);
      expect(report.slowest, `image la plus lente : ${report.slowest.toFixed(0)} ms`).toBeLessThan(
        50,
      );
    }
    await expect(page.getByText("Commit 1", { exact: true })).toBeVisible();
    await expect(page.getByRole("listitem").first()).not.toContainText("Commit 10000");
  });
});
