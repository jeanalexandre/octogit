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

const SQUARES = ["Fetch", "Push", "Branch", "Stash", "Pop"] as const;
const square = (page: Page, name: (typeof SQUARES)[number] | "Pull") =>
  page.getByRole("group", { name: "Actions" }).getByRole("button", { name, exact: true });

/** Dépôt à pousser (Push actif), arbre sale et un stash : les cinq carrés sont actifs. */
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
  await expect(square(page, "Push")).toHaveAttribute("aria-disabled", "false");
  await expect(square(page, "Stash")).toHaveAttribute("aria-disabled", "false");
  await expect(square(page, "Pop")).toHaveAttribute("aria-disabled", "false");
}

/** Géométrie d'un carré : côtés, libellé (taille, position) au-dessus de l'icône (taille, trait, remplissage). */
const geometry = (button: Locator) =>
  button.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const label = el.querySelector(".label") as HTMLElement;
    const svg = el.querySelector("svg") as SVGElement;
    const l = label.getBoundingClientRect();
    const i = svg.getBoundingClientRect();
    return {
      x: box.x,
      width: box.width,
      height: box.height,
      labelSize: getComputedStyle(label).fontSize,
      labelText: label.textContent?.trim(),
      labelBottom: l.bottom,
      iconTop: i.top,
      iconWidth: i.width,
      iconHeight: i.height,
      stroke: svg.getAttribute("stroke-width"),
      fill: svg.getAttribute("fill"),
      radius: getComputedStyle(el).borderTopLeftRadius,
    };
  });

/** Lueur calculée d'un carré : flou et opacité de départ de sa première ombre, ou `null` sans ombre. */
async function glow(button: Locator): Promise<{ blur: number; alpha: number } | null> {
  const shadow = await button.evaluate((el) => getComputedStyle(el).boxShadow);
  if (shadow === "none") return null;
  const first = shadow.split(/,(?![^(]*\))/)[0];
  const px = first.match(/(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px/);
  const alpha =
    first.match(/\/\s*([\d.]+)\s*\)/)?.[1] ?? first.match(/rgba\([^)]*,\s*([\d.]+)\)/)?.[1] ?? "1";
  return px ? { blur: Number(px[3]), alpha: Number(alpha) } : null;
}

for (const size of [
  { width: 1500, height: 900 },
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
]) {
  test(`synchroniser CA-26, preparer-un-commit CA-32, choisir-l-apparence CA-24 : la ligne 2 porte Fetch, Push, Branch, Stash, Pop en carrés de 56 px, libellé de 10 px au-dessus d'une icône de 24 px, centrés, et la ligne 1 tient (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = activeRepo();
    await open(page, repo);

    const geos = [];
    for (const name of SQUARES) geos.push(await geometry(square(page, name)));
    for (const [i, g] of geos.entries()) {
      const name = SQUARES[i];
      expect(g.width, `largeur de ${name}`).toBe(56);
      expect(g.height, `hauteur de ${name}`).toBe(56);
      expect(g.radius, `rayon de ${name}`).toBe("7px");
      expect(g.labelText).toBe(name);
      expect(g.labelSize, `libellé de ${name}`).toBe("10px");
      expect(g.iconWidth, `icône de ${name}`).toBe(24);
      expect(g.iconHeight).toBe(24);
      expect(g.stroke, `trait de ${name}`).toBe("1.8");
      expect(g.fill).toBe("none");
      expect(g.labelBottom, `libellé de ${name} au-dessus de l'icône`).toBeLessThanOrEqual(
        g.iconTop,
      );
    }
    // Ordre de gauche à droite, 6 px entre eux.
    for (let i = 1; i < geos.length; i++) expect(geos[i].x - geos[i - 1].x).toBe(62);
    // Groupe centré sur la fenêtre.
    const center = geos[0].x + (geos[4].x + 56 - geos[0].x) / 2;
    // À 1 280 px la recherche (min-content) élargit les colonnes latérales : le groupe reste centré à quelques pixels.
    expect(Math.abs(center - size.width / 2)).toBeLessThanOrEqual(size.width === 1280 ? 12 : 2);
    // La recherche ne recouvre aucun carré.
    const search = await page.locator(".row2 > .search").boundingBox();
    expect(search!.x).toBeGreaterThanOrEqual(geos[4].x + 56);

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

test("synchroniser CA-1, CA-2 : le carré porte « Fetch » puis « Pull », un chevron dans son coin bas droit, hors du bouton", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  const repo = activeRepo();
  await open(page, repo);
  const main = square(page, "Fetch");
  const chevron = page.getByRole("button", { name: "Choose the default action" });
  const [m, c] = await Promise.all([main.boundingBox(), chevron.boundingBox()]);
  // Dans le coin bas droit du carré.
  expect(c!.x + c!.width).toBeLessThanOrEqual(m!.x + m!.width + 0.5);
  expect(c!.y + c!.height).toBeLessThanOrEqual(m!.y + m!.height + 0.5);
  expect(c!.x).toBeGreaterThan(m!.x + m!.width / 2);
  expect(c!.y).toBeGreaterThan(m!.y + m!.height / 2);
  await chevron.click();
  await page.getByRole("menuitemradio", { name: /Pull \(rebase\)/ }).click();
  await expect(square(page, "Pull")).toBeVisible();
  await expect(square(page, "Pull")).toHaveText("Pull");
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
  await expect(square(page, "Push")).toHaveText("Push");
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
    test(`choisir-l-apparence CA-8, CA-17 : Halo coché en sombre, une lueur de 8 px à 60 % entoure les cinq carrés ; décoché ou en clair, aucune (${palette} ${theme})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1500, height: 900 });
      const repo = activeRepo();
      await open(page, repo, { theme, palette, halo: true });
      for (const name of SQUARES) {
        const g = await glow(square(page, name));
        if (theme === "dark") {
          expect(g, `lueur de ${name}`).not.toBeNull();
          expect(g!.blur, `étendue de ${name}`).toBeGreaterThanOrEqual(8);
          expect(g!.alpha, `opacité de ${name}`).toBeGreaterThanOrEqual(0.6);
        } else {
          expect(g, `aucune lueur de ${name} en clair`).toBeNull();
        }
      }
      if (theme === "dark") {
        ws.rememberAppearance({ theme, palette, halo: false });
        await page.reload();
        await expect(square(page, "Push")).toHaveAttribute("aria-disabled", "false");
        for (const name of SQUARES)
          expect(await glow(square(page, name)), `Halo décoché : ${name}`).toBeNull();
      }
    });
  }
}

test("preparer-un-commit CA-34 : Stash et Pop désactivés donnent leur raison en infobulle, au survol et au focus, sans ligne de message", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  // Arbre propre et aucun stash.
  const repo = ws.repo("simple");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(square(page, "Branch")).toHaveAttribute("aria-disabled", "false");
  const stash = square(page, "Stash");
  const pop = square(page, "Pop");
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
