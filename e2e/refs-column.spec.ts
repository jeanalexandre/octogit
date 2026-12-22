import { expect, test, type Page } from "@playwright/test";
import { Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

test.use({ timezoneId: "UTC" });

const sizes = [
  { width: 1500, height: 900 },
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
];

const LONG = "feature/very-long-branch-name-for-sso";

/** Dépôt `refcolumn` : 14 commits ; « Single sign-on » porte `LONG`, `hotfix` et `v2.0.0`. */
async function openRefColumn(page: Page) {
  ws.rememberRecent([ws.repo("refcolumn")]);
  await page.goto(ws.url);
  await expect(page.locator('[role="listitem"]:has([data-band])')).toHaveCount(14);
}

const row = (page: Page, summary: string) =>
  page.locator('[role="listitem"]:has([data-band])').filter({ hasText: summary });

for (const size of sizes) {
  test(`organiser-l-espace CA-14 : la colonne des refs garde 180 px et le nom trop long est coupé en fin par « … » (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openRefColumn(page);
    const sso = row(page, "Single sign-on");
    const cell = sso.locator("[data-refs]");
    const box = await cell.boundingBox();
    if (size.width >= 1500) {
      expect(box!.width).toBe(180);
    } else {
      // À 1280 px, avec BranchSidebar et le panneau de droite, les quatre colonnes par défaut ne laissent pas
      // 200 px au message : elles rétrécissent ensemble (CA-23), la colonne des refs un peu sous 180 px.
      expect(box!.width).toBeLessThan(180);
      const head = page.getByRole("group", { name: "Column headers" });
      const message = await head.getByText("Commit message", { exact: true }).boundingBox();
      expect(Math.round(message!.width)).toBe(200);
    }
    const name = sso.locator("[data-ref] .name");
    await expect(name).toHaveText(LONG);
    const cut = await name.evaluate((el) => ({
      scroll: el.scrollWidth,
      client: el.clientWidth,
      overflow: getComputedStyle(el).textOverflow,
    }));
    expect(cut.overflow).toBe("ellipsis");
    expect(cut.scroll).toBeGreaterThan(cut.client);
    // L'étiquette tient dans la colonne.
    const label = await sso.locator("[data-ref]").boundingBox();
    expect(label!.x + label!.width).toBeLessThanOrEqual(box!.x + box!.width);
  });
}

test("organiser-l-espace CA-15 : une seule étiquette par ligne, suivie de « +n », locale et origin/ à deux icônes", async ({
  page,
}) => {
  await openRefColumn(page);
  const rows = page.locator('[role="listitem"]:has([data-band])');
  // Jamais plus d'une étiquette par ligne ; les lignes sans ref n'en ont aucune.
  const counts = await rows.evaluateAll((all) =>
    all.map((r) => r.querySelectorAll("[data-ref]").length),
  );
  expect(Math.max(...counts)).toBe(1);
  expect(counts.filter((n) => n === 1)).toHaveLength(8);
  const sso = row(page, "Single sign-on");
  await expect(sso.locator("[data-ref]")).toHaveText(LONG);
  await expect(sso.locator("[data-more]")).toHaveText("+2");
  const profiles = row(page, "Add profiles");
  await expect(profiles.locator("[data-ref]")).toHaveText("feature/profiles");
  await expect(profiles.locator("[data-ref] [data-icon]")).toHaveCount(2);
  await expect(profiles.locator("[data-more]")).toHaveCount(0);
  // Merge : « main » (locale) avant le tag v1.1.0.
  const merge = row(page, "Merge feature/profiles");
  await expect(merge.locator("[data-ref]")).toHaveText("main");
  await expect(merge.locator("[data-more]")).toHaveText("+1");
});

for (const size of sizes) {
  test(`organiser-l-espace CA-16 : survol puis focus clavier de l'étiquette, toutes celles de la ligne flottent entières et empilées par-dessus le graphe (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openRefColumn(page);
    const sso = row(page, "Single sign-on");
    const floating = sso.locator("[data-floating]");
    await expect(floating).toHaveCount(0);

    const checkFloating = async () => {
      await expect(floating).toBeVisible();
      await expect(floating.locator("[data-ref]")).toHaveText([LONG, "hotfix", "v2.0.0"]);
      await expect(floating.locator("[data-ref][data-full]")).toHaveCount(3);
      await expect(floating.locator("[data-ref]").first()).toHaveAttribute(
        "data-variant",
        "synced",
      );
      await expect(floating.locator("[data-ref]").last()).toHaveAttribute("data-variant", "tag");
      // Entières : aucun nom coupé.
      for (const name of await floating.locator(".name").all()) {
        const [scroll, client] = await name.evaluate((el) => [el.scrollWidth, el.clientWidth]);
        expect(scroll).toBeLessThanOrEqual(client);
      }
      // Empilées : même bord gauche, de haut en bas.
      const boxes = await Promise.all(
        (await floating.locator("[data-ref]").all()).map((l) => l.boundingBox()),
      );
      expect(boxes[1]!.y).toBeGreaterThanOrEqual(boxes[0]!.y + boxes[0]!.height - 1);
      expect(boxes[2]!.y).toBeGreaterThanOrEqual(boxes[1]!.y + boxes[1]!.height - 1);
      expect(Math.abs(boxes[1]!.x - boxes[0]!.x)).toBeLessThan(1);
      // Par-dessus le graphe : la pile dépasse de la colonne et reçoit les clics au-dessus des lanes.
      const lanes = await sso.locator("[data-lanes]").boundingBox();
      expect(boxes[0]!.x + boxes[0]!.width).toBeGreaterThan(lanes!.x);
      const topmost = await page.evaluate(
        ([x, y]) => document.elementFromPoint(x, y)?.closest("[data-floating]") !== null,
        [lanes!.x + 4, boxes[0]!.y + boxes[0]!.height / 2],
      );
      expect(topmost).toBe(true);
    };

    // Survol.
    const label = await sso.locator("[data-ref]").boundingBox();
    await page.mouse.move(label!.x + label!.width / 2, label!.y + label!.height / 2);
    await checkFloating();
    await page.mouse.move(0, 0);
    await expect(floating).toHaveCount(0);

    // Focus clavier.
    await sso.locator("[data-labels]").focus();
    await checkFloating();
    await page.keyboard.press("Tab");
    await expect(floating).toHaveCount(0);
  });
}

for (const gap of [0, 8, 14]) {
  test(`organiser-l-espace CA-18 : ligne défilée contre l'en-tête collant (${gap} px dessous), l'infobulle de l'auteur reste entière au survol et au focus`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    ws.rememberRecent([ws.repo("search")]);
    await page.goto(ws.url);
    const items = page.locator('[role="listitem"]:has([data-band])');
    await expect(items.first()).toContainText("Task 120");
    // Défile pour que la 6e ligne ait son haut à `gap` px sous l'en-tête collant.
    await page.evaluate((g) => {
      const rows = document.querySelector<HTMLElement>(".rows")!;
      const head = rows.querySelector<HTMLElement>('[aria-label="Column headers"]')!;
      const target = rows.querySelectorAll<HTMLElement>('[role="listitem"]')[5]!;
      rows.scrollTop +=
        target.getBoundingClientRect().top - head.getBoundingClientRect().bottom - g;
    }, gap);
    const head = page.getByRole("group", { name: "Column headers" });
    const headBottom = (await head.boundingBox())!;
    // Première ligne dont le haut est sous l'en-tête.
    const index = await items.evaluateAll(
      (els, bottom) => els.findIndex((el) => el.getBoundingClientRect().top >= bottom - 1),
      headBottom.y + headBottom.height,
    );
    const author = items.nth(index).locator(".author");
    const tooltip = page.getByRole("tooltip");
    const check = async () => {
      await expect(tooltip).toHaveCount(1);
      const tip = (await tooltip.boundingBox())!;
      // Les quatre coins et le centre de la boîte restent sur l'infobulle : ni couverte ni rognée.
      const points = await page.evaluate(
        ([x, y, w, h]) =>
          [
            [x + 2, y + 2],
            [x + w - 2, y + 2],
            [x + w / 2, y + h / 2],
            [x + 2, y + h - 2],
            [x + w - 2, y + h - 2],
          ].map(
            ([px, py]) => document.elementFromPoint(px, py)?.closest('[role="tooltip"]') !== null,
          ),
        [tip.x, tip.y, tip.width, tip.height],
      );
      expect(points).toEqual([true, true, true, true, true]);
    };
    await author.hover();
    await check();
    await page.mouse.move(0, 0);
    await expect(tooltip).toHaveCount(0);
    await author.focus();
    await check();
  });
}

test("organiser-l-espace CA-18 : l'infobulle du nom d'auteur donne l'adresse, au survol et au focus clavier", async ({
  page,
}) => {
  await openRefColumn(page);
  const sso = row(page, "Single sign-on");
  const author = sso.getByText("Valérie Olivier", { exact: true });
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await author.hover();
  const tooltip = page.getByRole("tooltip");
  // Au-dessus du nom, bord gauche sur la colonne Auteur, sans recouvrir le message de la ligne.
  const checkPlacement = async () => {
    await expect(tooltip).toHaveText("Valérie Olivier <v.olivier@pro-company.fr>");
    const size = await tooltip.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size).toBeGreaterThanOrEqual(12);
    const tip = (await tooltip.boundingBox())!;
    const name = (await author.boundingBox())!;
    const message = (await sso.locator("button").first().boundingBox())!;
    const head = (await page.getByRole("group", { name: "Column headers" }).boundingBox())!;
    // La cellule de l'en-tête (le bord gauche de la colonne), pas son titre, que sa marge décale de 10 px.
    const authorHeader = (await page
      .getByRole("group", { name: "Column headers" })
      .getByText("Author", { exact: true })
      .locator("xpath=..")
      .boundingBox())!;
    expect(tip.y + tip.height).toBeLessThanOrEqual(name.y + 1);
    expect(Math.abs(tip.x - authorHeader.x)).toBeLessThanOrEqual(1);
    const apart =
      tip.y + tip.height <= message.y + 1 ||
      tip.x + tip.width <= message.x ||
      tip.x >= message.x + message.width;
    expect(apart).toBe(true);
    // Visible : rien ne la couvre, pas même l'en-tête collant.
    const covered = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.closest('[role="tooltip"]') === null,
      [tip.x + tip.width / 2, tip.y + tip.height / 2],
    );
    expect(covered).toBe(false);
    expect(tip.y).toBeGreaterThanOrEqual(head.y);
  };
  await checkPlacement();
  await page.mouse.move(0, 0);
  await expect(tooltip).toHaveCount(0);
  await author.focus();
  await checkPlacement();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
});

/**
 * Dépôt `recall` : « Add profiles » (premier parent de « Merge feature/profiles ») n'a aucune étiquette et sa
 * lane mène à `feature/profiles` (« Profiles tip ») ; « Main work » mène à `main` ; « Scratch one » n'atteint
 * aucune branche (au-dessus : « Scratch two », qui n'a qu'un tag).
 */
async function openRecall(page: Page) {
  ws.rememberRecent([ws.repo("recall")]);
  await page.goto(ws.url);
  await expect(page.locator('[role="listitem"]:has([data-band])')).toHaveCount(9);
}

const recall = (page: Page) => page.locator("[data-ref-recall]");

test("explorer-l-historique CA-51 : survol puis focus clavier d'une ligne sans étiquette affichent la branche de sa lane en étiquette translucide, retirée ensuite", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  ws.rememberAppearance({ theme: "dark", palette: "neon", halo: true });
  await openRecall(page);
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.halo)).toBe("on");
  const target = row(page, "Add profiles");
  await expect(recall(page)).toHaveCount(0);

  await target.hover();
  await expect(recall(page)).toHaveText("feature/profiles");
  await expect(recall(page)).not.toContainText("origin/");
  // Locale seule : l'ordinateur seul, avant le nom.
  await expect(recall(page).locator("[data-icon]")).toHaveCount(1);
  await expect(recall(page).locator("[data-icon=local]")).toHaveCount(1);
  await expect(recall(page).locator(":scope > *").first()).toHaveAttribute("data-icon", "local");
  await expect(target.locator("[data-refs] [data-ref-recall]")).toHaveCount(1);
  const look = await recall(page).evaluate((el) => {
    const probe = (css: string, property: "color" | "backgroundColor") => {
      const span = document.createElement("span");
      span.style[property] = css;
      el.closest("[role=listitem]")!.append(span);
      const value = getComputedStyle(span)[property];
      span.remove();
      return value;
    };
    const style = getComputedStyle(el);
    return {
      background: style.backgroundColor,
      border: style.borderTopColor,
      expectedBorder: probe("color-mix(in srgb, var(--lane) 25%, transparent)", "backgroundColor"),
      shadow: style.boxShadow,
      ink: style.color,
      expectedInk: probe("var(--muted)", "color"),
      width: style.borderTopWidth,
    };
  });
  expect(look.background).toBe("rgba(0, 0, 0, 0)");
  expect(look.border).toBe(look.expectedBorder);
  expect(look.ink).toBe(look.expectedInk);
  expect(look.width).not.toBe("0px");
  expect(look.shadow).toBe("none");

  await page.mouse.move(2, 2);
  await expect(recall(page)).toHaveCount(0);

  // Focus clavier du résumé de la ligne : même étiquette, retirée au départ du focus.
  await target.getByRole("button").focus();
  await expect(recall(page)).toHaveText("feature/profiles");
  await page.keyboard.press("Tab");
  await expect(recall(page)).toHaveCount(0);

  // Remonter les premiers parents depuis « Main work » mène à `main` (la locale, pas origin/main).
  await row(page, "Main work").hover();
  await expect(recall(page)).toHaveText("main");
});

test("explorer-l-historique CA-51 : un double-clic sur le rappel ne change pas de branche, un clic droit n'ouvre aucun menu de branche", async ({
  page,
}) => {
  await openRecall(page);
  const target = row(page, "Add profiles");
  await target.hover();
  await expect(recall(page)).toHaveText("feature/profiles");
  await recall(page).dblclick();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("[data-ref][data-current]")).toHaveText("main");
  await expect(page.locator("[data-ref][data-current]")).toHaveCount(1);

  await recall(page).click({ button: "right" });
  await expect(
    page.getByRole("menuitem", { name: /check ?out|rename|delete|push|pull|merge .* into/i }),
  ).toHaveCount(0);
  await expect(page.locator("[data-ref][data-current]")).toHaveText("main");
});

test("explorer-l-historique CA-51 : aucune étiquette de rappel sur une ligne qui porte une RefLabel ni sur une ligne qui n'atteint aucune branche", async ({
  page,
}) => {
  await openRecall(page);
  // « Merge feature/profiles » porte `main`, « Scratch two » un tag : une RefLabel chacune.
  for (const summary of ["Merge feature/profiles", "Scratch two", "Profiles tip"]) {
    const target = row(page, summary);
    await expect(target.locator("[data-ref]")).toHaveCount(1);
    await target.hover();
    await expect(recall(page)).toHaveCount(0);
  }
  // « Scratch one » : seul un tag (jamais une branche) se trouve au-dessus.
  const scratch = row(page, "Scratch one");
  await expect(scratch.locator("[data-ref]")).toHaveCount(0);
  await scratch.hover();
  await expect(scratch).toHaveClass(/row/);
  await expect(recall(page)).toHaveCount(0);
  await scratch.getByRole("button").focus();
  await expect(recall(page)).toHaveCount(0);
});
