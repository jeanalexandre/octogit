import { expect, test, type Locator, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { FIXTURE_IDENTITY, toasts, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const sizes = [
  { width: 1500, height: 900 },
  { width: 1280, height: 720 },
];

/** Fixture `rebase-interactive` : `feature/cleanup` (courante), 6 commits au-dessus de « Add parser » (main). */
const SUMMARIES = [
  "Add profile model",
  "wip ssh",
  "fix typo in ssh command",
  "debug: print args",
  "Add signing",
  "Add profile list",
];

const graphRow = (page: Page, summary: string) =>
  page.locator('[role="listitem"]').filter({ hasText: summary }).first();
const list = (page: Page) => page.getByRole("list", { name: "Commits to rebase" });
const rows = (page: Page) => list(page).getByRole("listitem");
const row = (page: Page, summary: string) => rows(page).filter({ hasText: summary });
const pick = (page: Page, summary: string) => row(page, summary).locator("button.pick");
const action = (page: Page, summary: string) => row(page, summary).getByRole("combobox");
const title = (page: Page) =>
  page.getByRole("region", { name: "Interactive rebase" }).getByRole("heading", { level: 1 });
const afterItems = (page: Page) =>
  page.getByRole("region", { name: /^After/ }).getByRole("listitem");

async function openRepo(page: Page) {
  const repo = ws.repo("rebase-interactive");
  // Dépôt conforme : sans profil, l'entrée et Start rebase seraient refusés par un `Toast` « No profile » (S-91).
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberLastRepository(repo);
  await page.goto(ws.url);
  await expect(graphRow(page, "Add profile list")).toBeVisible();
  return repo;
}

async function openRebase(page: Page, summary = "Add profile model") {
  await graphRow(page, summary).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Interactive rebase from here" }).click();
  await expect(title(page)).toBeVisible();
}

/** Ouvre un rebase de huit lignes, toutes en reword : la liste dépasse la zone visible, qui est rendue. */
async function openLongList(page: Page) {
  const repo = ws.rebaseRepo("conflict");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberLastRepository(repo);
  await page.goto(ws.url);
  await expect(graphRow(page, "Edit notes two")).toBeVisible();
  await openRebase(page);
  await expect(rows(page)).toHaveCount(8);
  for (const menu of await rows(page).getByRole("combobox").all()) {
    await menu.selectOption("reword");
  }
  return page.locator(".rebase .main");
}

/** Enfonce le bouton de la souris au centre de `target`. */
async function hold(page: Page, target: Locator) {
  await target.hover();
  await page.mouse.down();
}

/** Bouton enfoncé, amène la souris sur `target`, à `ratio` de sa hauteur. */
async function over(page: Page, target: Locator, ratio: number) {
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * ratio, { steps: 5 });
}

const repoState = (repo: string) => ({
  log: ws.git(repo, "log", "--all", "--format=%H %s"),
  status: ws.git(repo, "status", "--porcelain"),
  branches: ws.git(repo, "branch", "--format=%(refname:short) %(objectname)"),
  head: ws.git(repo, "symbolic-ref", "HEAD"),
});

for (const size of sizes) {
  test(`nettoyer-une-branche CA-1 : le menu d'un commit ouvre InteractiveRebase, titre, base et lignes en pick (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = await openRepo(page);
    await openRebase(page, "wip ssh");
    await expect(title(page)).toContainText("feature/cleanup");
    // Le plus ancien en haut, du commit cliqué au sommet : le premier commit n'est pas dans la plage.
    await expect(rows(page)).toHaveCount(5);
    await expect(rows(page).first()).toContainText("wip ssh");
    await expect(rows(page).last()).toContainText("Add profile list");
    for (let i = 0; i < 5; i++) {
      await expect(rows(page).nth(i).getByRole("combobox")).toHaveValue("pick");
    }
    const sha = ws.git(repo, "rev-parse", "--short=7", "feature/cleanup~4").trim();
    await expect(rows(page).first()).toContainText(sha);
    await expect(rows(page).first()).toContainText("VO");
    // Le titre nomme la base : le parent de « wip ssh » est « Add profile model », pas main.
    await expect(title(page)).toContainText(
      ws.git(repo, "rev-parse", "--short=7", "feature/cleanup~5").trim(),
    );
  });

  test(`nettoyer-une-branche CA-1 : un commit hors de la branche courante a l'entrée désactivée (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = ws.repo("rebase-interactive");
    ws.git(repo, "checkout", "-q", "main");
    ws.rememberLastRepository(repo);
    await page.goto(ws.url);
    await expect(graphRow(page, "Add profile list")).toBeVisible();
    await graphRow(page, "wip ssh").click({ button: "right" });
    await expect(page.getByRole("menuitem", { name: "Create branch here" })).toBeVisible();
    // S-52 : l'entrée reste affichée, désactivée sans raison (la spec n'en fixe pas).
    const entry = page.getByRole("menuitem", { name: "Interactive rebase from here" });
    await expect(entry).toHaveAttribute("aria-disabled", "true");
    await expect(entry.locator(".reason")).toHaveCount(0);
  });

  test(`nettoyer-une-branche CA-4, CA-5, CA-6 et CA-8 : actions, messages, déplacements et aperçu suivent chaque geste (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openRepo(page);
    await openRebase(page);
    await expect(rows(page)).toHaveCount(6);
    await expect(page.getByRole("heading", { name: "Before · 6 commits" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "After · 6 commits" })).toBeVisible();

    // squash : indenté, messages combinés éditables ; fixup : indenté ; drop : barré.
    await pick(page, "wip ssh").click();
    await page.keyboard.press("s");
    await expect(action(page, "wip ssh")).toHaveValue("squash");
    await expect(row(page, "wip ssh")).toHaveAttribute("data-indented", "");
    const combined = page.getByRole("textbox", { name: "Combined message" });
    await expect(combined).toHaveValue(/Add profile model[\s\S]*Stores the name[\s\S]*wip ssh$/);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("f");
    await expect(row(page, "fix typo").getByRole("combobox")).toHaveValue("fixup");
    await expect(row(page, "fix typo")).toHaveAttribute("data-indented", "");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("d");
    await expect(row(page, "debug: print args").locator("s")).toHaveText("debug: print args");
    await expect(page.getByRole("heading", { name: "After · 3 commits" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Before · 6 commits" })).toBeVisible();

    // L'édition du message combiné change le résumé produit.
    await combined.fill("One commit for the model");
    await expect(afterItems(page).first()).toContainText("One commit for the model");

    // reword : « New message » pré-rempli du message d'origine.
    await pick(page, "Add signing").click();
    await page.keyboard.press("r");
    const message = row(page, "Add signing").getByRole("textbox", { name: "New message" });
    await expect(message).toHaveValue("Add signing\n\nUses gpg.format=ssh.");
    await message.fill("Add SSH signing");
    await expect(afterItems(page).nth(1)).toContainText("Add SSH signing");
    // Dans un champ, les lettres ne changent pas l'action.
    await message.press("d");
    await expect(action(page, "Add signing")).toHaveValue("reword");

    // Alt+↑ échange avec la voisine, la ligne reste sélectionnée ; ↑ seul ne déplace pas les lignes.
    await pick(page, "Add profile list").click();
    await page.keyboard.press("Alt+ArrowUp");
    await expect(rows(page).nth(4)).toContainText("Add profile list");
    await expect(rows(page).nth(5)).toContainText("Add signing");
    await expect(pick(page, "Add profile list")).toHaveAttribute("aria-current", "true");
    await expect(afterItems(page).nth(1)).toContainText("Add profile list");
    await page.keyboard.press("ArrowUp");
    await expect(pick(page, "Add profile list")).not.toHaveAttribute("aria-current", "true");
    await expect(rows(page).nth(4)).toContainText("Add profile list");

    // Boutons ↑ ↓ de la ligne.
    await row(page, "Add profile list")
      .getByRole("button", { name: /Move .* down/ })
      .click();
    await expect(rows(page).nth(5)).toContainText("Add profile list");
    await expect(pick(page, "Add profile list")).toHaveAttribute("aria-current", "true");

    // Reset : tout revient à l'ouverture.
    await page.getByRole("button", { name: "Reset" }).click();
    for (let i = 0; i < 6; i++) {
      await expect(rows(page).nth(i)).toContainText(SUMMARIES[i]);
      await expect(rows(page).nth(i).getByRole("combobox")).toHaveValue("pick");
    }
    await expect(page.getByRole("heading", { name: "After · 6 commits" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "New message" })).toHaveCount(0);
  });

  test(`nettoyer-une-branche CA-21 à CA-26 et CA-13 : glisser une ligne la déplace au lâcher, Échap et un lâcher dehors ne changent rien, le rebase suit l'ordre obtenu (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = await openRepo(page);
    await openRebase(page);
    const start = page.getByRole("button", { name: /Start rebase/ });
    const order = () => rows(page).locator("[data-summary]").allTextContents();
    const line = (summary: string) =>
      row(page, summary).evaluate((el) => {
        const s = getComputedStyle(el, "::after");
        return s.content === "none" ? null : { height: s.height, color: s.backgroundColor };
      });

    // Prise par le résumé, vers le bas : rien ne bouge avant le lâcher.
    await hold(page, row(page, "wip ssh").locator("[data-summary]"));
    await over(page, row(page, "Add signing"), 0.75);
    await expect(row(page, "wip ssh")).toHaveCSS("opacity", "0.5");
    expect(await line("Add profile list")).toEqual({
      height: "2px",
      color: await page.evaluate(() => {
        const probe = document.createElement("i");
        probe.style.color = "var(--focus)";
        document.body.append(probe);
        const { color } = getComputedStyle(probe);
        probe.remove();
        return color;
      }),
    });
    expect(await order()).toEqual(SUMMARIES);
    await expect(afterItems(page).nth(1)).toContainText("wip ssh");
    expect(await page.evaluate(() => getSelection()?.toString())).toBe("");
    await page.mouse.up();
    await expect(rows(page).nth(4)).toContainText("wip ssh");
    await expect(rows(page).nth(3)).toContainText("Add signing");
    await expect(pick(page, "wip ssh")).toHaveAttribute("aria-current", "true");
    await expect(afterItems(page).nth(4)).toContainText("wip ssh");
    // Le clavier continue sur la ligne lâchée.
    await page.keyboard.press("Alt+ArrowDown");
    await expect(rows(page).nth(5)).toContainText("wip ssh");

    // Échap annule le geste, l'écran reste ouvert ; un lâcher hors de la liste ne change rien.
    const moved = await order();
    await hold(page, row(page, "wip ssh").locator("[data-summary]"));
    await over(page, rows(page).first(), 0.25);
    await expect(row(page, "wip ssh")).toHaveCSS("opacity", "0.5");
    await page.keyboard.press("Escape");
    await expect(row(page, "wip ssh")).toHaveCSS("opacity", "1");
    await page.mouse.up();
    await expect(title(page)).toBeVisible();
    expect(await order()).toEqual(moved);
    await hold(page, row(page, "wip ssh").locator("[data-summary]"));
    await over(page, page.getByRole("complementary", { name: "Preview" }), 0.5);
    await page.mouse.up();
    expect(await order()).toEqual(moved);

    // Les contrôles gardent leur comportement : tirer depuis ↑ ne prend pas la ligne.
    await hold(page, row(page, "wip ssh").getByRole("button", { name: /Move .* up/ }));
    await over(page, rows(page).first(), 0.25);
    await expect(row(page, "wip ssh")).toHaveCSS("opacity", "1");
    await page.mouse.up();
    expect(await order()).toEqual(moved);

    // Une ligne haute (reword) garde son message ; prise par sa marge, elle va en dernière place.
    await pick(page, "Add profile model").click();
    await page.keyboard.press("r");
    const message = page.getByRole("textbox", { name: "New message" });
    await message.fill("Add the model");
    const box = (await row(page, "Add profile model").boundingBox())!;
    await page.mouse.move(box.x + 40, box.y + box.height - 10);
    await page.mouse.down();
    await over(page, rows(page).last(), 0.75);
    await page.mouse.up();
    await expect(rows(page).last()).toContainText("Add profile model");
    await expect(message).toHaveValue("Add the model");

    // Un fixup lâché en première ligne désactive Start rebase ; remis plus bas, il le rend.
    await pick(page, "fix typo").click();
    await page.keyboard.press("f");
    await expect(start).toHaveAttribute("aria-disabled", "true");
    await hold(page, row(page, "wip ssh").locator("[data-summary]"));
    await over(page, rows(page).first(), 0.25);
    await page.mouse.up();
    await expect(rows(page).first()).toContainText("wip ssh");
    await expect(start).not.toHaveAttribute("aria-disabled", "true");
    await expect(row(page, "fix typo")).toHaveAttribute("data-indented", "");

    // CA-10 : Reset rend l'ordre d'ouverture.
    await page.getByRole("button", { name: "Reset" }).click();
    expect(await order()).toEqual(SUMMARIES);

    // CA-13 : la branche réécrite suit la colonne « After ».
    await hold(page, row(page, "Add signing").locator("[data-summary]"));
    await over(page, rows(page).first(), 0.25);
    await page.mouse.up();
    const expected = await order();
    expect(expected).toEqual(["Add signing", ...SUMMARIES.filter((s) => s !== "Add signing")]);
    for (const [i, summary] of expected.entries()) {
      await expect(afterItems(page).nth(i)).toContainText(summary);
    }
    await start.click();
    await expect(page.getByText(/✓ Rebase complete · 6 → 6 commits\./)).toBeVisible();
    expect(ws.git(repo, "log", "--reverse", "--format=%s", "main..HEAD").split("\n")).toEqual(
      expected,
    );
  });

  test(`nettoyer-une-branche CA-27 : près du bord de la zone visible, la liste défile pendant le glisser, dans les deux sens (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const zone = await openLongList(page);
    const scrollTop = () => zone.evaluate((el) => el.scrollTop);
    const max = await zone.evaluate((el) => el.scrollHeight - el.clientHeight);
    expect(max).toBeGreaterThan(0);
    await zone.evaluate((el) => (el.scrollTop = 0));
    const area = (await zone.boundingBox())!;

    await hold(page, row(page, "Add profile model").locator("[data-summary]"));
    await page.mouse.move(area.x + 200, area.y + area.height - 16, { steps: 5 });
    // La souris ne bouge plus : la liste défile jusqu'en bas.
    await expect.poll(scrollTop).toBeGreaterThanOrEqual(max - 1);
    await page.mouse.up();
    await expect(rows(page).last()).toContainText("Add profile model");
    await expect(rows(page).first()).toContainText("wip ssh");

    await zone.evaluate((el) => (el.scrollTop = el.scrollHeight));
    await hold(page, row(page, "Add profile model").locator("[data-summary]"));
    await page.mouse.move(area.x + 200, area.y + 8, { steps: 5 });
    await expect.poll(scrollTop).toBe(0);
    await over(page, rows(page).first(), 0.25);
    await page.mouse.up();
    await expect(rows(page).first()).toContainText("Add profile model");
    // Le geste fini, plus rien ne défile.
    const rest = await scrollTop();
    await page.waitForTimeout(100);
    expect(await scrollTop()).toBe(rest);
  });

  test(`nettoyer-une-branche CA-23 : le trait d'insertion reste visible quand un bord de la zone coupe une ligne haute (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const zone = await openLongList(page);
    const order = () => rows(page).locator("[data-summary]").allTextContents();
    // Deux champs agrandis à la souris : leur ligne a son milieu loin du bord qui la coupe.
    for (const i of [1, 5]) {
      await rows(page)
        .nth(i)
        .getByRole("textbox")
        .evaluate((el) => (el.style.height = "240px"));
    }
    const area = (await zone.boundingBox())!;
    /** Fait défiler jusqu'à ce que `edge` de la ligne `i` dépasse de 60 px ce même bord de la zone. */
    const cut = async (i: number, edge: "top" | "bottom") => {
      const bounds = (await rows(page).nth(i).boundingBox())!;
      const by =
        edge === "top"
          ? bounds.y - (area.y - 60)
          : bounds.y + bounds.height - (area.y + area.height + 60);
      const scrolled = await zone.evaluate((el, by) => (el.scrollTop += by), by);
      expect(scrolled).toBeGreaterThan(0);
      const now = (await rows(page).nth(i).boundingBox())!;
      const beyond = edge === "top" ? area.y - now.y : now.y + now.height - (area.y + area.height);
      expect(Math.abs(beyond - 60)).toBeLessThan(2);
    };
    /** Haut et bas du trait à l'écran, ou `null` sans trait. */
    const line = () =>
      list(page).evaluate((el) => {
        const target = el.querySelector("[data-insert]");
        if (target === null) return null;
        const s = getComputedStyle(target, "::after");
        const top =
          target.getBoundingClientRect().top +
          parseFloat(s.top) +
          new DOMMatrixReadOnly(s.transform).m42;
        return { top, bottom: top + parseFloat(s.height) };
      });
    const expectVisibleLine = async () => {
      const seen = await line();
      expect(seen).not.toBeNull();
      expect(seen!.top).toBeGreaterThanOrEqual(area.y);
      expect(seen!.bottom).toBeLessThanOrEqual(area.y + area.height);
    };

    // Bord bas : la souris est sous le milieu de la ligne, trop loin du bord pour défiler.
    const opening = await order();
    await cut(5, "bottom");
    await hold(page, rows(page).nth(4).locator("[data-summary]"));
    await page.mouse.move(area.x + 200, area.y + area.height - 60, { steps: 5 });
    await expectVisibleLine();
    await page.mouse.up();
    const lowered = [...opening];
    lowered.splice(5, 0, ...lowered.splice(4, 1));
    expect(await order()).toEqual(lowered);

    // Bord haut : la souris est au-dessus du milieu de la ligne.
    await cut(1, "top");
    await hold(page, rows(page).nth(2).locator("[data-summary]"));
    await page.mouse.move(area.x + 200, area.y + 60, { steps: 5 });
    await expectVisibleLine();
    await page.mouse.up();
    const raised = [...lowered];
    raised.splice(1, 0, ...raised.splice(2, 1));
    expect(await order()).toEqual(raised);
  });

  test(`nettoyer-une-branche CA-20 : couleur d'action du sélecteur, barre de 3 px de la ligne et de « Before », suivies après p r s f d, Alt+↑ ↓ et Reset (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    ws.rememberAppearance({ theme: "dark", palette: "neon", halo: true });
    await openRepo(page);
    await openRebase(page);
    const before = (summary: string) =>
      page
        .getByRole("region", { name: /^Before/ })
        .getByRole("listitem")
        .filter({ hasText: summary });
    const bar = (loc: Locator) =>
      loc.evaluate((el) => {
        const s = getComputedStyle(el, "::before");
        return { content: s.content, width: s.width, color: s.backgroundColor };
      });
    // Neon sombre : ink, link, rebase-squash, danger, lane-1.
    const INK = "rgb(232, 233, 236)";
    const LINK = "rgb(110, 160, 255)";
    const SQUASH = "rgb(192, 132, 252)";
    const DANGER = "rgb(248, 113, 113)";
    const LANE = "rgb(107, 156, 255)";
    const half = /^color\(srgb [\d. ]+ \/ 0\.5\)$/;

    const expectBar = async (loc: Locator, kind: string) => {
      if (kind === "pick") {
        expect((await bar(loc)).content).toBe("none");
        return;
      }
      const got = await bar(loc);
      expect(got.width).toBe("3px");
      if (kind === "fixup") expect(got.color).toMatch(half);
      else expect(got.color).toBe({ reword: LINK, squash: SQUASH, drop: DANGER }[kind]);
    };
    const expectSelect = async (summary: string, kind: string) => {
      const color = { pick: INK, reword: LINK, squash: SQUASH, fixup: SQUASH, drop: DANGER }[kind]!;
      await expect(action(page, summary)).toHaveCSS("color", color);
      await expect(action(page, summary)).toHaveCSS("border-top-color", color);
    };

    const picked: [string, string][] = [
      ["Add profile model", "pick"],
      ["wip ssh", "reword"],
      ["fix typo", "squash"],
      ["debug: print args", "fixup"],
      ["Add signing", "drop"],
    ];
    for (const [summary, kind] of picked) {
      await action(page, summary).selectOption(kind);
    }
    for (const [summary, kind] of picked) {
      await expectSelect(summary, kind);
      await expectBar(row(page, summary), kind);
      await expectBar(before(summary), kind);
      // La bande de lane garde sa couleur, quelle que soit l'action.
      await expect(row(page, summary)).toHaveCSS("border-left-color", LANE);
      await expect(row(page, summary)).toHaveCSS("border-left-width", "3px");
    }
    // La colonne « After » n'a pas de barre.
    for (const item of await afterItems(page).all()) {
      expect((await bar(item.locator("xpath=."))).content).toBe("none");
    }
    // Lisible sans la couleur : libellé, indentation, résumé barré.
    await expect(action(page, "fix typo")).toHaveValue("squash");
    await expect(row(page, "fix typo")).toHaveAttribute("data-indented", "");
    await expect(row(page, "debug: print args")).toHaveAttribute("data-indented", "");
    await expect(row(page, "Add signing").locator("s")).toHaveText("Add signing");

    // Touches p r s f d.
    await pick(page, "Add profile list").click();
    for (const [key, kind] of [
      ["r", "reword"],
      ["s", "squash"],
      ["f", "fixup"],
      ["d", "drop"],
      ["p", "pick"],
    ]) {
      await page.keyboard.press(key);
      await expectSelect("Add profile list", kind);
      await expectBar(row(page, "Add profile list"), kind);
      await expectBar(before("Add profile list"), kind);
    }

    // Déplacement : la barre de « Before » reste celle de l'action de sa ligne.
    await page.keyboard.press("d");
    await page.keyboard.press("Alt+ArrowUp");
    await expect(rows(page).nth(4)).toContainText("Add profile list");
    await expectBar(row(page, "Add profile list"), "drop");
    await expectBar(before("Add profile list"), "drop");
    await page.keyboard.press("Alt+ArrowDown");
    await expectBar(before("Add profile list"), "drop");
    await expectBar(before("Add signing"), "drop");

    // Reset : tout revient en pick, sans barre.
    await page.getByRole("button", { name: "Reset" }).click();
    for (const summary of SUMMARIES) {
      await expectSelect(summary, "pick");
      await expectBar(row(page, summary), "pick");
      await expectBar(before(summary), "pick");
    }
  });

  test(`nettoyer-une-branche CA-10 : Cancel, Échap et Back to graph rendent History sans rien écrire (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = await openRepo(page);
    const before = repoState(repo);
    for (const leave of ["Cancel", "Escape", "Back to graph"]) {
      await openRebase(page);
      await pick(page, "wip ssh").click();
      await page.keyboard.press("d");
      await page.keyboard.press("Alt+ArrowDown");
      if (leave === "Escape") await page.keyboard.press("Escape");
      else await page.getByRole("button", { name: new RegExp(`^${leave}`) }).click();
      await expect(title(page)).toHaveCount(0);
      await expect(graphRow(page, "Add profile list")).toBeVisible();
      expect(repoState(repo)).toEqual(before);
      expect(existsSync(join(repo, ".git", "rebase-merge"))).toBe(false);
      expect(existsSync(join(repo, ".git", "rebase-apply"))).toBe(false);
    }
    // History est rendue utilisable : un clic droit y rouvre le menu.
    await graphRow(page, "wip ssh").click({ button: "right" });
    await expect(
      page.getByRole("menuitem", { name: "Interactive rebase from here" }),
    ).toBeVisible();
  });

  test(`nettoyer-une-branche CA-7 : Start rebase est désactivé avec sa raison, puis actif quand la cause disparaît (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openRepo(page);
    await openRebase(page);
    const start = page.getByRole("button", { name: /Start rebase/ });
    await expect(start).toBeVisible();
    await expect(start).not.toHaveAttribute("aria-disabled", "true");
    const footer = page.getByRole("region", { name: "Interactive rebase" }).locator("footer");
    await pick(page, "Add profile model").click();
    await page.keyboard.press("s");
    await expect(start).toHaveAttribute("aria-disabled", "true");
    // Aucun texte de raison dans le pied ; l'infobulle au survol et au focus clavier.
    await expect(footer.locator(".reason")).toHaveCount(0);
    await start.hover();
    await expect(page.getByRole("tooltip")).toHaveText(
      "A squash or fixup cannot be the first line.",
    );
    await page.mouse.move(0, 0);
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await start.focus();
    await expect(page.getByRole("tooltip")).toHaveText(
      "A squash or fixup cannot be the first line.",
    );
    await start.click({ force: true });
    await expect(page.getByText("Rebase in progress…")).toHaveCount(0);
    await pick(page, "Add profile model").click();
    await page.keyboard.press("f");
    await expect(start).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("p");
    await expect(start).not.toHaveAttribute("aria-disabled", "true");
    await start.hover();
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await page.mouse.move(0, 0);
    await pick(page, "wip ssh").click();
    await page.keyboard.press("r");
    await row(page, "wip ssh").getByRole("textbox", { name: "New message" }).fill("");
    await expect(start).toHaveAttribute("aria-disabled", "true");
    await start.focus();
    await expect(page.getByRole("tooltip")).toHaveText("A message is empty.");
    await row(page, "wip ssh").getByRole("textbox", { name: "New message" }).fill("wip ssh 2");
    await expect(start).not.toHaveAttribute("aria-disabled", "true");
    const box = await start.boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(size.width);
    expect(box!.y + box!.height).toBeLessThanOrEqual(size.height);
  });

  test(`nettoyer-une-branche CA-9, CA-12 à CA-15 : alerte déjà poussé, résultat conforme à l'aperçu, auteurs gardés, rien de poussé, Force push (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = ws.rebaseRepo("pushed");
    // Rattaché à Work : « Force push » n'est pas masqué par « No profile » (Start rebase refuse aussi « No profile », S-91).
    ws.attachWork(repo, FIXTURE_IDENTITY);
    ws.rememberRecent([repo]);
    await page.goto(ws.urlWithFetchInterval(3_600_000));
    await expect(graphRow(page, "Add profile list")).toBeVisible();
    const bare = ws.originOf(repo);
    const bareBefore = ws.git(bare, "for-each-ref", "--format=%(refname) %(objectname)");
    const originalTip = ws.git(repo, "rev-parse", "HEAD");
    const base = ws.git(repo, "rev-parse", "main");
    await openRebase(page);
    await expect(
      page.getByText(
        "3 commits already pushed to origin/feature/cleanup: a force push will be needed.",
      ),
    ).toBeVisible();

    await pick(page, "wip ssh").click();
    await page.keyboard.press("s");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("f");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("d");
    await pick(page, "Add signing").click();
    await page.keyboard.press("r");
    await row(page, "Add signing")
      .getByRole("textbox", { name: "New message" })
      .fill("Add SSH signing");
    const expected = await afterItems(page).allTextContents();
    await expect(page.getByRole("heading", { name: "After · 3 commits" })).toBeVisible();

    await page.getByRole("button", { name: /Start rebase/ }).click();
    await expect(page.getByText(/✓ Rebase complete · 6 → 3 commits\./)).toBeVisible();
    // CA-18 : la ligne est dans l'écran, aucun `Toast`.
    await expect(toasts(page)).toHaveCount(0);
    // Aucun éditeur ni fichier todo : rien n'est resté ouvert.
    expect(existsSync(join(repo, ".git", "rebase-merge"))).toBe(false);
    expect(existsSync(join(repo, ".git", "octogit-rebase-todo"))).toBe(false);
    expect(ws.git(repo, "status", "--porcelain")).toBe("");
    expect(ws.git(repo, "status")).not.toContain("rebase");

    // `git log` de la base au sommet = colonne « After » (ordre, messages).
    const subjects = ws.git(repo, "log", "--reverse", "--format=%s", `${base}..HEAD`).split("\n");
    expect(subjects).toEqual(["Add profile model", "Add SSH signing", "Add profile list"]);
    for (const [i, subject] of subjects.entries()) expect(expected[i]).toContain(subject);

    // Auteur d'origine gardé, y compris pour le commit qui réunit trois commits ; committer = identité du dépôt.
    const authors = ws
      .git(repo, "log", "--reverse", "--format=%an%x09%ae%x09%aI%x09%cn%x09%ce", `${base}..HEAD`)
      .split("\n");
    expect(authors).toEqual([
      "Victor Olivier\tvictor@example.com\t2024-01-12T09:00:00Z\tAlice Martin\talice@example.com",
      "Alice Martin\talice@example.com\t2024-01-13T09:00:00Z\tAlice Martin\talice@example.com",
      "Chloe Petit\tchloe@example.com\t2024-01-13T10:00:00Z\tAlice Martin\talice@example.com",
    ]);
    // Arbre : debug.txt supprimé, les fichiers des autres commits restent.
    expect(ws.git(repo, "ls-tree", "-r", "--name-only", "HEAD").split("\n")).not.toContain(
      "debug.txt",
    );
    expect(ws.git(repo, "ls-tree", "-r", "--name-only", "HEAD").split("\n")).toContain("ssh.txt");

    // Rien n'a été poussé : le bare est inchangé.
    expect(ws.git(bare, "for-each-ref", "--format=%(refname) %(objectname)")).toBe(bareBefore);
    expect(ws.git(repo, "rev-parse", "HEAD")).not.toBe(originalTip);

    // History montre la branche réécrite ; des commits poussés sont réécrits : « Force push ».
    await page.getByRole("button", { name: /Back to graph/ }).click();
    await expect(title(page)).toHaveCount(0);
    await expect(graphRow(page, "Add SSH signing")).toBeVisible();
    await expect(graphRow(page, "debug: print args")).toHaveCount(0);
    // Même libellé et même couleur : c'est `ForcePushDialog`, ouvert au clic, qui nomme l'opération.
    const push = page.locator("[data-rewrite]").getByRole("button", { name: "Push", exact: true });
    await expect(push).toHaveAttribute("aria-disabled", "false");
    await push.click();
    await expect(
      page.getByRole("dialog").getByRole("heading", { name: /^Force push / }),
    ).toBeVisible();
  });

  test(`nettoyer-une-branche CA-9 : sans commit poussé ni branche suivie, aucune alerte (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openRepo(page);
    await openRebase(page);
    await expect(page.getByText(/already pushed/)).toHaveCount(0);
  });

  test(`nettoyer-une-branche CA-12 : un conflit à l'étape 2 ouvre ConflictResolver, le bandeau donne l'étape, Abort remet la branche (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = ws.rebaseRepo("conflict");
    ws.attachWork(repo, FIXTURE_IDENTITY);
    ws.rememberLastRepository(repo);
    await page.goto(ws.url);
    await expect(graphRow(page, "Edit notes two")).toBeVisible();
    const tip = ws.git(repo, "rev-parse", "HEAD");
    await openRebase(page);
    await expect(rows(page)).toHaveCount(8);
    // « Edit notes two » passe avant « Edit notes one » : il modifie un fichier que l'autre crée.
    await pick(page, "Edit notes two").click();
    for (let i = 0; i < 6; i++) await page.keyboard.press("Alt+ArrowUp");
    await expect(rows(page).nth(1)).toContainText("Edit notes two");
    await page.getByRole("button", { name: /Start rebase/ }).click();

    const banner = page.getByRole("region", { name: "Operation in progress" });
    await expect(page.getByRole("region", { name: "Resolve conflicts" })).toBeVisible();
    await expect(banner).toContainText("Rebase in progress");
    await expect(banner).toContainText("2 / 8");
    await expect(toasts(page)).toHaveCount(0);
    expect(existsSync(join(repo, ".git", "rebase-merge"))).toBe(true);
    // Décision 1 : à l'arrêt sur conflit, Abort est actif.
    const abort = banner.getByRole("button", { name: "Abort rebase" });
    await expect(abort).toBeEnabled();
    await abort.click();
    await expect(banner).toHaveCount(0);
    expect(existsSync(join(repo, ".git", "rebase-merge"))).toBe(false);
    expect(ws.git(repo, "rev-parse", "HEAD")).toBe(tip);
  });

  test(`nettoyer-une-branche CA-12 : pendant l'exécution, le bandeau donne l'étape, sans Resolve, Continue et Abort désactivés, puis le rebase se termine (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = ws.rebaseRepo("slow");
    ws.attachWork(repo, FIXTURE_IDENTITY);
    ws.rememberLastRepository(repo);
    await page.goto(ws.url);
    await expect(graphRow(page, "Add profile list")).toBeVisible();
    await openRebase(page);
    // Un reword en première ligne : le hook post-commit (2 s) ralentit le rebase.
    await pick(page, "Add profile model").click();
    await page.keyboard.press("r");
    await row(page, "Add profile model")
      .getByRole("textbox", { name: "New message" })
      .fill("Add the profile model");
    await page.getByRole("button", { name: /Start rebase/ }).click();

    const banner = page.getByRole("region", { name: "Operation in progress" });
    await expect(banner).toContainText("Rebase in progress");
    await expect(banner).toContainText(/\d+ \/ \d+/);
    await expect(banner.getByRole("button", { name: "Resolve" })).toHaveCount(0);
    await expect(banner.getByRole("button", { name: "Abort rebase" })).toBeDisabled();
    await expect(banner.getByRole("button", { name: "Continue rebase" })).toBeDisabled();
    await expect(page.getByRole("region", { name: "Resolve conflicts" })).toHaveCount(0);

    await expect(page.getByText(/✓ Rebase complete · 6 → 6 commits\./)).toBeVisible();
    await expect(banner).toHaveCount(0);
    expect(existsSync(join(repo, ".git", "rebase-merge"))).toBe(false);
    expect(ws.git(repo, "log", "--format=%s", "-6").split("\n")).toContain("Add the profile model");
  });
}
