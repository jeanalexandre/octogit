import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { focusRingProblem, FIXTURE_IDENTITY, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

test.use({ timezoneId: "UTC" });

type Appearance = Parameters<Workspace["rememberAppearance"]>[0];

/** Les quatre combinaisons Neon / Kraken × sombre / clair, Halo coché puis décoché. */
const APPEARANCES: Appearance[] = [];
for (const palette of ["neon", "kraken"] as const)
  for (const theme of ["dark", "light"] as const)
    for (const halo of [true, false]) APPEARANCES.push({ theme, palette, halo });

const name = (a: Appearance) => `${a.palette} ${a.theme}, Halo ${a.halo ? "on" : "off"}`;

type Measure = "text" | "border" | "stroke" | "focus-ring" | "fill" | "fill-on-parent";

/**
 * Contraste WCAG d'une couleur réelle de l'élément sur le fond adjacent réel (calque par calque, jusqu'à la racine) :
 * `text` = couleur du texte sur son propre fond ; `border` = couleur de bordure sur le fond du parent ;
 * `stroke` = trait SVG sur le fond du parent ; `focus-ring` = contour de focus sur le fond du parent ;
 * `fill` = fond plein de l'élément sur le fond de la barre d'outils (0 si l'élément n'a pas de fond).
 */
async function contrast(locator: Locator, measure: Measure): Promise<number> {
  return locator.evaluate((el, kind) => {
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgba = (css: string): [number, number, number, number] => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "#000";
      ctx.fillStyle = css;
      ctx.globalCompositeOperation = "copy";
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2], d[3] / 255];
    };
    const over = (front: number[], back: number[]) =>
      [0, 1, 2].map((i) => front[i] * front[3] + back[i] * (1 - front[3]));
    /** Fond opaque derrière `node` (lui compris si `self`). */
    const backdrop = (node: Element | null): number[] => {
      const layers: number[][] = [];
      for (let n = node; n; n = n.parentElement) {
        const c = rgba(getComputedStyle(n).backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] === 1) break;
        // Le cadre de la ligne sélectionnée passe sous sa bande (frère, non ancêtre) : son fond est derrière le texte.
        const frame = n.classList.contains("band")
          ? n.parentElement?.querySelector("[data-frame]")
          : null;
        if (frame) {
          const f = rgba(getComputedStyle(frame).backgroundColor);
          if (f[3] > 0) layers.push(f);
          if (f[3] === 1) break;
        }
      }
      let acc = [255, 255, 255];
      for (const layer of layers.reverse()) acc = over(layer, [...acc, 1]);
      return acc;
    };
    const lum = (c: number[]) => {
      const [r, g, b] = c.map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: number[], b: number[]) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    const style = getComputedStyle(el);
    const opaque = (css: string, back: number[]) => over(rgba(css), [...back, 1]);
    if (kind === "text") {
      const back = backdrop(el);
      return ratio(opaque(style.color, back), back);
    }
    if (kind === "fill") {
      const bar = el.closest(".toolbar")!;
      if (rgba(style.backgroundColor)[3] === 0) return 0;
      const barBack = backdrop(bar);
      return ratio(opaque(style.backgroundColor, barBack), barBack);
    }
    const back = backdrop(el.parentElement);
    if (kind === "fill-on-parent") return ratio(opaque(style.backgroundColor, back), back);
    if (kind === "border") return ratio(opaque(style.borderTopColor, back), back);
    if (kind === "stroke") return ratio(opaque(style.stroke, back), back);
    return ratio(opaque(style.outlineColor, back), back);
  }, measure);
}

const AA_TEXT = 4.5;
const AA_GRAPHIC = 3;

async function openHistory(page: Page, appearance: Appearance) {
  ws.rememberAppearance(appearance);
  ws.rememberRecent([ws.repo("refs")]);
  await page.goto(ws.url);
  await expect(page.locator('[role="listitem"]:has([data-band])')).toHaveCount(13);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.palette))
    .toBe(appearance.palette);
}

for (const appearance of APPEARANCES) {
  test(`choisir-l-apparence CA-13 : History en ${name(appearance)}, texte secondaire, étiquette, lane, bordure de champ et focus tiennent AA sur leur fond réel`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    await openHistory(page, appearance);

    const date = page.locator(".date").first();
    expect(await contrast(date, "text"), "date (muted)").toBeGreaterThanOrEqual(AA_TEXT);
    const label = page.locator('[data-ref][data-variant="synced"]').first();
    expect(await contrast(label, "text"), "étiquette de branche").toBeGreaterThanOrEqual(AA_TEXT);
    const remote = page.locator('[data-ref][data-variant="remote"]').first();
    expect(await contrast(remote, "text"), "étiquette distante").toBeGreaterThanOrEqual(AA_TEXT);
    const lane = page.locator('[role=list] svg > path[style*="--lane"]').first();
    expect(await contrast(lane, "stroke"), "lane").toBeGreaterThanOrEqual(AA_GRAPHIC);

    const search = page.getByRole("searchbox", { name: "Search history" });
    expect(await contrast(search, "border"), "bordure du champ").toBeGreaterThanOrEqual(AA_GRAPHIC);
    await search.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    expect(await focusRingProblem(page)).toBeNull();
    expect(await contrast(search, "focus-ring"), "focus").toBeGreaterThanOrEqual(AA_GRAPHIC);
  });

  test(`explorer-l-historique CA-67 : DiffView en ${name(appearance)}, un mot modifié tient AA et se distingue du fond de sa ligne`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    ws.rememberAppearance(appearance);
    const repo = ws.repo("simple");
    writeFileSync(join(repo, "user.ts"), "return getUser(id);\n");
    ws.git(repo, "add", "user.ts");
    writeFileSync(join(repo, "user.ts"), "return getUsers(id);\n");
    ws.rememberRecent([repo]);
    await page.goto(ws.url);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.palette))
      .toBe(appearance.palette);
    await page
      .getByRole("region", { name: "Working changes" })
      .getByRole("list", { name: "Unstaged", exact: true })
      .getByRole("button", { name: /user\.ts/ })
      .click();
    for (const [kind, sign] of [
      ["removed", "−"],
      ["added", "+"],
    ]) {
      const row = page.locator(`[data-kind=${kind}]`);
      const word = row.locator(".word");
      await expect(word).toHaveCount(1);
      await expect(row.locator(".mark")).toHaveText(sign);
      expect(await contrast(word, "text"), `texte, ${kind}`).toBeGreaterThanOrEqual(AA_TEXT);
      expect(await contrast(word, "fill-on-parent"), `fond, ${kind}`).toBeGreaterThanOrEqual(1.5);
    }
  });

  test(`choisir-l-apparence CA-13 : History en ${name(appearance)}, une ligne sélectionnée (fond selection) tient AA pour son texte, sa date et son focus`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    await openHistory(page, appearance);

    const summary = page.locator('[role="listitem"]:has([data-band]) .summary').first();
    await summary.click();
    await expect(summary).toHaveAttribute("aria-current", "true");
    const band = page.locator(".band:has(.summary[aria-current='true'])");
    // Le fond `--selection` est celui du cadre, qui entoure la ligne de la colonne Graph à SHA.
    const frame = page.locator("[data-frame]");
    await expect(frame).toHaveCount(1);
    const selection = await frame.evaluate((el) => getComputedStyle(el).backgroundColor);
    const root = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.backgroundColor = "var(--selection)";
      document.body.append(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    });
    expect(selection, "fond de la ligne = --selection").toBe(root);

    expect(await contrast(band.locator(".date"), "text"), "date (muted)").toBeGreaterThanOrEqual(
      AA_TEXT,
    );
    expect(await contrast(summary, "text"), "texte (ink)").toBeGreaterThanOrEqual(AA_TEXT);
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(summary).toBeFocused();
    expect(await focusRingProblem(page)).toBeNull();
    expect(await contrast(summary, "focus-ring"), "focus").toBeGreaterThanOrEqual(AA_GRAPHIC);
  });

  test(`choisir-l-apparence CA-26 : le sélecteur d'une ligne squash de InteractiveRebase prend la valeur de rebase-squash et tient 4,5:1 en ${name(appearance)}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    const repo = ws.repo("rebase-interactive");
    ws.attachWork(repo, FIXTURE_IDENTITY);
    ws.rememberLastRepository(repo);
    ws.rememberAppearance(appearance);
    await page.goto(ws.url);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.palette))
      .toBe(appearance.palette);
    await page
      .locator('[role="listitem"]')
      .filter({ hasText: "wip ssh" })
      .first()
      .click({ button: "right" });
    await page.getByRole("menuitem", { name: "Interactive rebase from here" }).click();
    const row = page
      .getByRole("list", { name: "Commits to rebase" })
      .getByRole("listitem")
      .filter({ hasText: "fix typo" });
    const select = row.getByRole("combobox");
    await select.selectOption("squash");
    // Neon sombre #c084fc, Neon clair #7e22ce, Kraken sombre #d8b4fe, Kraken clair #7e22ce.
    const expected = {
      "neon dark": "rgb(192, 132, 252)",
      "neon light": "rgb(126, 34, 206)",
      "kraken dark": "rgb(216, 180, 254)",
      "kraken light": "rgb(126, 34, 206)",
    }[`${appearance.palette} ${appearance.theme}`]!;
    await expect(select).toHaveCSS("color", expected);
    expect(await contrast(select, "text"), "squash (rebase-squash)").toBeGreaterThanOrEqual(
      AA_TEXT,
    );
    // Ligne sélectionnée (fond selection) : le sélecteur garde sa couleur, la ligne a le fond selection.
    await row.locator("button.pick").click();
    await expect(select).toHaveCSS("color", expected);
  });

  test(`explorer-l-historique CA-51 : le nom de l'étiquette de rappel (muted) tient 4,5:1 sur son fond en ${name(appearance)}`, async ({
    page,
  }) => {
    ws.rememberAppearance(appearance);
    ws.rememberRecent([ws.repo("recall")]);
    await page.goto(ws.url);
    await expect(page.locator('[role="listitem"]:has([data-band])')).toHaveCount(9);
    await page
      .locator('[role="listitem"]:has([data-band])')
      .filter({ hasText: "Add profiles" })
      .hover();
    const recall = page.locator("[data-ref-recall]");
    await expect(recall).toHaveText("feature/profiles");
    expect(await contrast(recall, "text"), "rappel de la branche (muted)").toBeGreaterThanOrEqual(
      AA_TEXT,
    );
  });

  test(`choisir-l-apparence CA-13 : ConflictResolver et un dialogue en ${name(appearance)} tiennent AA sur leur fond réel`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    const repo = ws.repo("conflict-merge");
    ws.attachWork(repo, FIXTURE_IDENTITY);
    ws.rememberAppearance(appearance);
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

    const result = resolver.getByRole("textbox", { name: "Result" });
    expect(await contrast(result, "border"), "bordure de Result").toBeGreaterThanOrEqual(
      AA_GRAPHIC,
    );
    expect(await contrast(result, "text"), "texte de Result").toBeGreaterThanOrEqual(AA_TEXT);
    const take = resolver.getByRole("button", { name: "Take all theirs", exact: true });
    expect(await contrast(take, "text"), "Take all theirs").toBeGreaterThanOrEqual(AA_TEXT);
    await take.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    expect(await focusRingProblem(page)).toBeNull();
    expect(await contrast(take, "focus-ring"), "focus").toBeGreaterThanOrEqual(AA_GRAPHIC);

    // Un dialogue : Abort merge avec un fichier résolu demande confirmation.
    await take.click();
    await resolver.getByRole("button", { name: "Mark as resolved", exact: true }).click();
    await expect(resolver.getByText("Resolved · 1")).toBeVisible();
    await page
      .getByRole("region", { name: "Operation in progress" })
      .getByRole("button", { name: "Abort merge", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    expect(
      await contrast(dialog.locator("p, h2, h3").first(), "text"),
      "texte",
    ).toBeGreaterThanOrEqual(AA_TEXT);
    const confirm = dialog.getByRole("button").last();
    expect(await contrast(confirm, "text"), "bouton d'action").toBeGreaterThanOrEqual(AA_TEXT);
    await page.keyboard.press("Tab");
    expect(await focusRingProblem(page)).toBeNull();
    expect(await contrast(page.locator(":focus"), "focus-ring"), "focus").toBeGreaterThanOrEqual(
      AA_GRAPHIC,
    );
  });

  test(`choisir-l-apparence CA-18 : CommitDetail et DiffView en ${name(appearance)}, chaque icône de statut tient 3:1 sur le fond de sa ligne`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    await openHistory(page, appearance);
    await page.getByRole("button", { name: "Rework files" }).click();
    const detail = page.getByRole("region", { name: "Commit detail" });
    await expectIconsContrast(detail, 3);
    await detail.getByRole("button", { name: /file\.txt/ }).click();
    await expectIconsContrast(page.getByRole("region", { name: "File diff" }), 1);
  });

  test(`choisir-l-apparence CA-18 : WorkingChanges et DiffView en mode travail en ${name(appearance)}, chaque icône de statut tient 3:1 sur le fond de sa ligne`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    ws.rememberAppearance(appearance);
    ws.rememberRecent([ws.repo("stage")]);
    await page.goto(ws.url);
    const panel = page.getByRole("region", { name: "Working changes" });
    await expect(panel).toBeVisible();
    await expectIconsContrast(panel, 2);
    // Ligne sous le pointeur : fond selection.
    const row = panel
      .getByRole("list", { name: "Unstaged", exact: true })
      .getByRole("button")
      .first();
    await row.hover();
    await expectIconsContrast(row, 1);
    await panel
      .getByRole("list", { name: "Unstaged", exact: true })
      .getByRole("button", { name: /lines\.txt/ })
      .click();
    await expectIconsContrast(page.getByRole("region", { name: "File diff" }), 1);
  });

  test(`explorer-l-historique CA-73 : un chemin de fichier en ${name(appearance)}, dossiers en muted et nom en ink tiennent AA, ligne sélectionnée comprise`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    ws.rememberAppearance(appearance);
    const repo = ws.repo("simple");
    const folder = "packages/desktop/src/lib/components/graph";
    mkdirSync(join(repo, folder), { recursive: true });
    for (const file of ["CommitGraph.svelte", "CommitNode.svelte"])
      writeFileSync(join(repo, folder, file), "one\n");
    ws.rememberRecent([repo]);
    await page.goto(ws.url);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.palette))
      .toBe(appearance.palette);
    const rows = page
      .getByRole("region", { name: "Working changes" })
      .getByRole("list", { name: "Unstaged", exact: true })
      .getByRole("button");
    await rows.first().click();
    await expect(rows.first()).toHaveAttribute("aria-current", "true");
    const token = (token: string) =>
      page.evaluate((name) => {
        const probe = document.createElement("span");
        probe.style.color = `var(--${name})`;
        document.body.append(probe);
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      }, token);
    const header = page.getByRole("region", { name: "File diff" }).locator("header");
    for (const [place, scope] of [
      ["ligne sélectionnée", rows.first()],
      ["ligne", rows.nth(1)],
      ["DiffView", header],
    ] as const) {
      const folders = scope.locator(".folders");
      const file = scope.locator(".name[data-text]");
      await expect(folders).toHaveCSS("color", await token("muted"));
      await expect(file).toHaveCSS("color", await token("ink"));
      const weight = await folders.evaluate((el) => getComputedStyle(el).fontWeight);
      await expect(file).toHaveCSS("font-weight", weight);
      expect(await contrast(folders, "text"), `dossiers, ${place}`).toBeGreaterThanOrEqual(AA_TEXT);
      expect(await contrast(file, "text"), `nom, ${place}`).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  test(`choisir-l-apparence CA-18 : ConflictResolver en ${name(appearance)}, chaque icône de statut tient 3:1 sur le fond de sa ligne, sélectionnée ou non`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    const repo = ws.repo("conflict-merge");
    ws.attachWork(repo, FIXTURE_IDENTITY);
    ws.rememberAppearance(appearance);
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
    await expectIconsContrast(files, 3);
    // Le premier fichier en conflit est sélectionné : sa ligne a le fond selection.
    await expectIconsContrast(files.locator('button[aria-current="true"]'), 1);
    // Mark as resolved : la ligne passe dans Resolved avec l'icône ✓.
    await resolver.getByRole("button", { name: "Take all theirs", exact: true }).click();
    await resolver.getByRole("button", { name: "Mark as resolved", exact: true }).click();
    await expect(resolver.getByText("Resolved · 1")).toBeVisible();
    await expect(files.getByRole("img", { name: "Resolved" })).toHaveCount(1);
    await expectIconsContrast(files, 3);
  });
}

/** Chaque icône de statut (au moins `min`) atteint 3:1 sur le fond réel de sa ligne. */
async function expectIconsContrast(scope: Locator, min: number) {
  const icons = scope.getByRole("img").locator("svg");
  await expect(icons.first()).toBeVisible();
  const count = await icons.count();
  expect(count).toBeGreaterThanOrEqual(min);
  for (let i = 0; i < count; i++) {
    const icon = icons.nth(i);
    const title = await icon.locator("xpath=..").getAttribute("title");
    expect(await contrast(icon, "stroke"), `icône ${title}`).toBeGreaterThanOrEqual(AA_GRAPHIC);
  }
}

for (const appearance of APPEARANCES) {
  test(`choisir-l-apparence CA-21 : les trois icônes de ThemeSwitch (active sur fond plein comprise) et la loupe de SearchBox en ${name(appearance)} tiennent 3:1 sur leur fond`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    await openHistory(page, appearance);
    const group = page.getByRole("radiogroup", { name: "Theme" });
    const active = group.getByRole("radio", { checked: true });
    await expect(active).toHaveCount(1);
    expect(await contrast(active, "fill"), "fond plein de l'icône active").toBeGreaterThanOrEqual(
      AA_GRAPHIC,
    );
    for (const label of ["Light", "Dark", "System"]) {
      const radio = group.getByRole("radio", { name: label });
      expect(
        await radio.evaluate((el) => getComputedStyle(el.querySelector("svg")!).stroke),
        `trait de ${label}`,
      ).not.toBe("none");
      // Le trait est mesuré sur le fond réel du bouton (le fond plein pour l'actif, le segment sinon).
      expect(
        await contrast(radio.locator("svg"), "stroke"),
        `icône ${label}`,
      ).toBeGreaterThanOrEqual(AA_GRAPHIC);
    }
    const loupe = page.locator('[role="search"] svg').first();
    expect(await contrast(loupe, "stroke"), "loupe").toBeGreaterThanOrEqual(AA_GRAPHIC);
  });

  test(`choisir-l-apparence CA-21 : les cinq boutons actifs de la Toolbar en ${name(appearance)}, libellé de 12 px à 4,5:1 et icône de 16 px à 3:1 sur le fond du bouton`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    // Les cinq boutons actifs : commits à pousser, un stash, puis un arbre sale.
    const repo = ws.pushRepo("ahead");
    ws.attachWork(repo, FIXTURE_IDENTITY);
    writeFileSync(join(repo, "parked.txt"), "parked\n");
    ws.git(repo, "stash", "push", "-u", "-m", "parked");
    writeFileSync(join(repo, "dirty.txt"), "dirty\n");
    ws.rememberAppearance(appearance);
    ws.rememberRecent([repo]);
    await page.goto(ws.urlWithFetchInterval(3_600_000));
    const actions = page.getByRole("group", { name: "Actions" });
    for (const label of ["Fetch", "Push", "Branch", "Stash", "Pop"]) {
      const button = actions.getByRole("button", { name: label, exact: true });
      await expect(button).toHaveAttribute("aria-disabled", "false");
      expect(
        await contrast(button.locator(".label"), "text"),
        `libellé de ${label}`,
      ).toBeGreaterThanOrEqual(AA_TEXT);
      await expect(button.locator(".label")).toHaveCSS("font-size", "12px");
      await expect(button.locator("svg")).toHaveAttribute("width", "16");
      expect(
        await contrast(button.locator("svg"), "stroke"),
        `icône de ${label}`,
      ).toBeGreaterThanOrEqual(AA_GRAPHIC);
    }
  });

  test(`choisir-l-apparence CA-21 : le point danger de Push bloqué par l'identité en ${name(appearance)} tient 3:1 sur le fond du bouton`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    const repo = ws.pushRepo("ahead");
    ws.attachWork(repo, FIXTURE_IDENTITY);
    ws.setLocalConfig(repo, "user.email", "perso@example.org");
    ws.rememberAppearance(appearance);
    ws.rememberRecent([repo]);
    await page.goto(ws.urlWithFetchInterval(3_600_000));
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    const push = page
      .getByRole("group", { name: "Actions" })
      .getByRole("button", { name: "Push", exact: true });
    await expect(push).toHaveAttribute("aria-disabled", "true");
    const dot = push.locator("[data-danger-dot]");
    await expect(dot).toBeVisible();
    expect(await contrast(dot, "fill-on-parent"), "point danger").toBeGreaterThanOrEqual(
      AA_GRAPHIC,
    );
  });
}
