import { expect, test, type Locator, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { FIXTURE_IDENTITY, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

test.use({ timezoneId: "UTC" });

type Appearance = Parameters<Workspace["rememberAppearance"]>[0];

const ACTIONS = ["Fetch", "Push", "Branch", "Stash", "Pop"] as const;
const action = (page: Page, name: (typeof ACTIONS)[number] | "Pull") =>
  page.getByRole("group", { name: "Actions" }).getByRole("button", { name, exact: true });

/** Dépôt à pousser (Push actif), arbre sale et un stash : les cinq boutons sont actifs. */
function activeRepo() {
  const repo = ws.pushRepo("ahead");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  writeFileSync(join(repo, "parked.txt"), "parked\n");
  ws.git(repo, "stash", "push", "-u", "-m", "parked");
  writeFileSync(join(repo, "dirty.txt"), "dirty\n");
  return repo;
}

async function open(page: Page, repo: string, appearance?: Appearance) {
  if (appearance) ws.rememberAppearance(appearance);
  ws.rememberRecent([repo]);
  await page.emulateMedia({ colorScheme: appearance?.theme ?? "dark" });
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(action(page, "Push")).toHaveAttribute("aria-disabled", "false");
  await expect(action(page, "Stash")).toHaveAttribute("aria-disabled", "false");
  await expect(action(page, "Pop")).toHaveAttribute("aria-disabled", "false");
}

/** Géométrie d'un bouton : côtés, marges, icône (taille, trait, remplissage) devant le libellé (taille, position). */
const geometry = (button: Locator) =>
  button.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const label = el.querySelector(".label") as HTMLElement;
    const svg = el.querySelector("svg") as SVGElement;
    const l = label.getBoundingClientRect();
    const i = svg.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {
      x: box.x,
      width: box.width,
      height: box.height,
      labelSize: getComputedStyle(label).fontSize,
      labelText: label.textContent?.trim(),
      labelLeft: l.left,
      labelMid: l.top + l.height / 2,
      labelHeight: l.height,
      iconRight: i.right,
      iconMid: i.top + i.height / 2,
      iconWidth: i.width,
      iconHeight: i.height,
      stroke: svg.getAttribute("stroke-width"),
      fill: svg.getAttribute("fill"),
      radius: style.borderTopLeftRadius,
      paddingLeft: style.paddingLeft,
      paddingRight: style.paddingRight,
    };
  });

/**
 * Lueur calculée d'un bouton : flou, étalement et opacité au bord, ou `null` sans ombre. Un flou gaussien donne
 * 50 % de l'opacité de chaque couche au bord ; les couches se composent.
 */
async function glow(
  button: Locator,
): Promise<{ blur: number; spread: number; layers: number; alpha: number } | null> {
  const shadow = await button.evaluate((el) => getComputedStyle(el).boxShadow);
  if (shadow === "none") return null;
  // `rgba(r, g, b, a)` : les virgules des parenthèses ne séparent pas les couches.
  const layers = shadow.split(/,\s(?=rgb|color)/).map((layer) => {
    const px = layer.match(/(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px(?:\s+(-?[\d.]+)px)?/);
    const alpha =
      layer.match(/\/\s*([\d.]+)\s*\)/)?.[1] ??
      layer.match(/rgba\([^)]*,\s*([\d.]+)\)/)?.[1] ??
      "1";
    return { blur: Number(px?.[3] ?? NaN), spread: Number(px?.[4] ?? 0), alpha: Number(alpha) };
  });
  return {
    blur: Math.max(...layers.map((l) => l.blur)),
    spread: Math.max(...layers.map((l) => Math.abs(l.spread))),
    layers: layers.length,
    alpha: 1 - layers.reduce((rest, l) => rest * (1 - l.alpha / 2), 1),
  };
}

for (const size of [
  { width: 1500, height: 900 },
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
]) {
  test(`synchroniser CA-26, preparer-un-commit CA-32, choisir-l-apparence CA-24 : la ligne 2 porte Fetch, Push, Branch, Stash, Pop en rectangles de 32 px de haut, icône de 16 px devant un libellé de 12 px sur une ligne, centrés, et la ligne 1 tient (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = activeRepo();
    await open(page, repo);

    const geos = [];
    for (const name of ACTIONS) geos.push(await geometry(action(page, name)));
    const searchHeight = (await page.locator(".row2 > .search").boundingBox())!.height;
    for (const [i, g] of geos.entries()) {
      const name = ACTIONS[i];
      expect(g.height, `hauteur de ${name}`).toBe(32);
      expect(g.height, `hauteur de ${name} = celle de SearchBox`).toBe(searchHeight);
      expect(g.radius, `rayon de ${name}`).toBe("7px");
      expect(g.labelText).toBe(name);
      expect(g.labelSize, `libellé de ${name}`).toBe("12px");
      expect(g.labelHeight, `libellé de ${name} sur une ligne`).toBeLessThanOrEqual(16);
      expect(g.iconWidth, `icône de ${name}`).toBe(16);
      expect(g.iconHeight).toBe(16);
      expect(g.stroke, `trait de ${name}`).toBe("1.8");
      expect(g.fill).toBe("none");
      expect(g.paddingLeft, `marge gauche de ${name}`).toBe("10px");
      // Fetch réserve la place de son chevron à droite du libellé.
      if (name !== "Fetch") expect(g.paddingRight, `marge droite de ${name}`).toBe("10px");
      expect(g.iconRight, `icône de ${name} devant le libellé`).toBeLessThanOrEqual(g.labelLeft);
      expect(Math.abs(g.iconMid - g.labelMid), `${name} : icône et libellé alignés`).toBeLessThan(
        1.5,
      );
    }
    // Ordre de gauche à droite, 6 px entre eux.
    for (let i = 1; i < geos.length; i++)
      expect(geos[i].x - (geos[i - 1].x + geos[i - 1].width)).toBe(6);
    // Groupe centré sur la fenêtre.
    const center = geos[0].x + (geos[4].x + geos[4].width - geos[0].x) / 2;
    // À 1 280 px la recherche (min-content) élargit la colonne de droite : le groupe, plus large qu'avec des carrés de
    // 56 px, reste centré à une vingtaine de pixels.
    expect(Math.abs(center - size.width / 2)).toBeLessThanOrEqual(size.width === 1280 ? 24 : 2);
    // La recherche ne recouvre aucun bouton.
    const search = await page.locator(".row2 > .search").boundingBox();
    expect(search!.x).toBeGreaterThanOrEqual(geos[4].x + geos[4].width);
    // La ligne 2 n'est pas plus haute que SearchBox.
    const row2Height = (await page.locator(".row2").boundingBox())!.height;
    expect(row2Height).toBeLessThanOrEqual(searchHeight);

    // Ligne 1 : RepoPicker, branche, puis à droite ThemeSwitch ; sur une seule ligne, sans débordement.
    const row = await page.locator(".row1").evaluate((row) => {
      const kids = [...row.querySelectorAll("button")].map((b) => b.getBoundingClientRect());
      const own = row.getBoundingClientRect();
      return {
        // Une seule ligne : chaque bouton est dans la hauteur de la ligne, qui ne dépasse pas celle d'un bouton + marge.
        tops: [
          ...new Set(kids.map((k) => (k.top >= own.top - 1 && k.bottom <= own.bottom + 1 ? 0 : 1))),
          own.height <= 48 ? 0 : 1,
        ],
        rightmost: Math.max(...kids.map((k) => k.right)),
        right: own.right,
        scroll: document.documentElement.scrollWidth,
      };
    });
    expect(new Set(row.tops).size, "une seule ligne").toBe(1);
    expect(row.rightmost).toBeLessThanOrEqual(row.right + 1);
    expect(row.scroll).toBeLessThanOrEqual(size.width);
    // La ligne 2 est sous la ligne 1.
    const row1 = await page.locator(".row1").boundingBox();
    const row2 = await page.locator(".row2").boundingBox();
    expect(row2!.y).toBeGreaterThanOrEqual(row1!.y + row1!.height);
  });
}

test("synchroniser CA-1, CA-2 : le bouton porte « Fetch » puis « Pull », un chevron à droite du libellé, hors du bouton", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  const repo = activeRepo();
  await open(page, repo);
  const main = action(page, "Fetch");
  const chevron = page.getByRole("button", { name: "Choose the default action" });
  const [m, c, l] = await Promise.all([
    main.boundingBox(),
    chevron.boundingBox(),
    main.locator(".label").boundingBox(),
  ]);
  // À droite du libellé, dans le rectangle, centré en hauteur.
  expect(c!.x).toBeGreaterThanOrEqual(l!.x + l!.width);
  expect(c!.x + c!.width).toBeLessThanOrEqual(m!.x + m!.width + 0.5);
  expect(Math.abs(c!.y + c!.height / 2 - (m!.y + m!.height / 2))).toBeLessThan(1);
  await chevron.click();
  await page.getByRole("menuitemradio", { name: /Pull \(rebase\)/ }).click();
  await expect(action(page, "Pull")).toBeVisible();
  await expect(action(page, "Pull")).toHaveText("Pull");
});

test("explorer-l-historique CA-10 : « ↑2 ↓0 » est en ligne 1, à droite, entre FetchStatus et ProfileBadge, jamais sur Push", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  const repo = activeRepo();
  await open(page, repo);
  const row1 = page.locator(".row1");
  const tracking = row1.getByRole("group", { name: "Ahead and behind" });
  await expect(tracking).toHaveText(/^↑2\s*↓0$/);
  await expect(action(page, "Push")).toHaveText("Push");
  const x = async (l: Locator) => (await l.boundingBox())!.x;
  const fetched = row1.getByRole("status");
  const badge = row1.getByRole("button", { name: "Work" });
  const theme = row1.getByRole("button", { name: "Appearance" });
  expect(await x(fetched)).toBeLessThan(await x(tracking));
  expect(await x(tracking)).toBeLessThan(await x(badge));
  expect(await x(badge)).toBeLessThan(await x(theme));
});

for (const theme of ["dark", "light"] as const) {
  for (const palette of ["neon", "kraken"] as const) {
    test(`choisir-l-apparence CA-8, CA-17 : Halo coché en sombre, une lueur de 8 px à 60 % entoure les cinq boutons ; décoché ou en clair, aucune (${palette} ${theme})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1500, height: 900 });
      const repo = activeRepo();
      await open(page, repo, { theme, palette, halo: true });
      for (const name of ACTIONS) {
        const g = await glow(action(page, name));
        if (theme === "dark") {
          expect(g, `lueur de ${name}`).not.toBeNull();
          expect(g!.blur, `étendue de ${name}`).toBe(8);
          expect(g!.spread, `étalement de ${name}`).toBe(0);
          expect(g!.layers, `couches de ${name}`).toBe(2);
          expect(g!.alpha, `opacité au bord de ${name}`).toBeCloseTo(0.6, 2);
        } else {
          expect(g, `aucune lueur de ${name} en clair`).toBeNull();
        }
      }
      if (theme === "dark") {
        ws.rememberAppearance({ theme, palette, halo: false });
        await page.reload();
        await expect(action(page, "Push")).toHaveAttribute("aria-disabled", "false");
        for (const name of ACTIONS)
          expect(await glow(action(page, name)), `Halo décoché : ${name}`).toBeNull();
      }
    });
  }
}

test("synchroniser CA-27 : le point danger de Push bloqué par l'identité est sur le coin haut droit du bouton, à l'intérieur", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  const repo = ws.pushRepo("ahead");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.setLocalConfig(repo, "user.email", "perso@example.org");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  const push = action(page, "Push");
  await expect(push).toHaveAttribute("aria-disabled", "true");
  const dot = push.locator("[data-danger-dot]");
  await expect(dot).toBeVisible();
  const b = (await push.boundingBox())!;
  const d = (await dot.boundingBox())!;
  // Contenu dans le rectangle du bouton.
  expect(d.x).toBeGreaterThanOrEqual(b.x);
  expect(d.y).toBeGreaterThanOrEqual(b.y);
  expect(d.x + d.width).toBeLessThanOrEqual(b.x + b.width);
  expect(d.y + d.height).toBeLessThanOrEqual(b.y + b.height);
  // Centre dans le quart haut droit.
  const cx = d.x + d.width / 2;
  const cy = d.y + d.height / 2;
  expect(cx, "centre du point à droite").toBeGreaterThanOrEqual(b.x + b.width * 0.75);
  expect(cy, "centre du point en haut").toBeLessThanOrEqual(b.y + b.height * 0.25);
});

test("preparer-un-commit CA-34 : Stash et Pop désactivés donnent leur raison en infobulle, au survol et au focus, sans ligne de message", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  // Arbre propre et aucun stash.
  const repo = ws.repo("simple");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(action(page, "Branch")).toHaveAttribute("aria-disabled", "false");
  const stash = action(page, "Stash");
  const pop = action(page, "Pop");
  await expect(stash).toHaveAttribute("aria-disabled", "true");
  await expect(pop).toHaveAttribute("aria-disabled", "true");
  await expect(stash).not.toHaveAttribute("title");
  await stash.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Nothing to stash.");
  await page.mouse.move(0, 0);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await pop.focus();
  await expect(page.getByRole("tooltip")).toHaveText("No stash to pop.");
  await stash.click({ force: true });
  await expect(page.getByRole("textbox", { name: "Stash message" })).toHaveCount(0);
  // Aucune ligne de message sous la barre d'outils : hors survol et focus, la raison n'est écrite nulle part.
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(page.getByText("Nothing to stash.")).toHaveCount(0);
  await expect(page.getByText("No stash to pop.")).toHaveCount(0);
});
