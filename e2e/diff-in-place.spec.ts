import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { Workspace } from "./helpers";

// `DiffView` à la place du graphe : ce qui se mesure dans un vrai navigateur (place, débordements, défilement, focus).

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

test.use({ viewport: { width: 1280, height: 720 }, timezoneId: "UTC" });

const diffView = (page: Page) => page.getByRole("region", { name: "File diff" });
const working = (page: Page) => page.getByRole("region", { name: "Working changes" });
const commitPanel = (page: Page) => page.getByRole("region", { name: "Commit detail" });
const sidebar = (page: Page) => page.getByRole("navigation", { name: "Branches" });
const wip = (page: Page) => page.getByRole("button", { name: /^WIP/ });
const fileRow = (page: Page, group: "Unstaged" | "Staged", file: RegExp) =>
  working(page).getByRole("list", { name: group, exact: true }).getByRole("button", { name: file });

const LONG_NAME = `${"a-rather-long-folder-name/".repeat(5)}notes-with-a-long-file-name.txt`;
const LONG_TITLE = `Rework ${"every long word of this title ".repeat(8)}end`;
const LONG_LINE = "x".repeat(2000);

/** `stage`, plus un fichier au long chemin et à la ligne trop longue : dans le dernier commit, indexé et modifié. */
async function openLong(page: Page) {
  const repo = ws.repo("stage");
  const write = (text: string) => writeFileSync(join(repo, LONG_NAME), text);
  ws.git(repo, "stash", "-q");
  const folder = LONG_NAME.slice(0, LONG_NAME.lastIndexOf("/"));
  mkdirSync(join(repo, folder), { recursive: true });
  write(`one\n${LONG_LINE}\nthree\n`);
  ws.stage(repo, LONG_NAME);
  const alice = ["-c", "user.name=Alice Martin", "-c", "user.email=alice@example.com"];
  ws.git(repo, ...alice, "commit", "-q", "-m", LONG_TITLE);
  ws.git(repo, "stash", "pop", "-q", "--index");
  write(`one\n${LONG_LINE} staged\nthree\n`);
  ws.stage(repo, LONG_NAME);
  write(`one\n${LONG_LINE} edited\nthree\n`);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(wip(page)).toBeVisible();
  return repo;
}

type Mode = "commit" | "work" | "staged";
async function openMode(page: Page, mode: Mode) {
  if (mode === "commit") {
    await page.locator("[data-commit]", { hasText: "Rework every" }).click();
    await commitPanel(page)
      .getByRole("button", { name: /notes-with/ })
      .click();
  } else {
    await fileRow(page, mode === "work" ? "Unstaged" : "Staged", /notes-with/).click();
  }
  await expect(diffView(page).locator("[data-kind=added]").first()).toBeVisible();
}

const around = (page: Page) =>
  Promise.all(
    [
      page.locator("main.history > header"),
      sidebar(page),
      page.locator("aside.panel"),
      page.locator(".center"),
    ].map((zone) => zone.boundingBox()),
  );

/** Aucun élément visible de l'en-tête n'en recouvre un autre, ni ne sort de la zone du diff. */
async function expectNoOverlap(view: Locator) {
  const problems = await view.evaluate((root) => {
    const zone = root.getBoundingClientRect();
    const out: string[] = [];
    for (const line of root.querySelectorAll("header .line")) {
      const items = [...line.children].filter((el) => el.getBoundingClientRect().width > 0);
      items.forEach((el, i) => {
        const box = el.getBoundingClientRect();
        const name = el.textContent?.trim().slice(0, 30) ?? "";
        if (box.left < zone.left || box.right > zone.right + 0.5) out.push(`hors zone : ${name}`);
        const next = items[i + 1]?.getBoundingClientRect();
        if (next && box.right > next.left + 0.5) out.push(`recouvre le suivant : ${name}`);
      });
    }
    for (const button of root.querySelectorAll<HTMLElement>("header button")) {
      const box = button.getBoundingClientRect();
      const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      if (!button.contains(top)) out.push(`caché : ${button.textContent?.trim()}`);
      if (button.scrollWidth > button.clientWidth + 1) out.push(`rogné : ${button.textContent}`);
    }
    return out;
  });
  expect(problems).toEqual([]);
}

for (const mode of ["commit", "work", "staged"] as const) {
  test(`explorer-l-historique CA-57, CA-61, CA-62 : en mode ${mode} à 1 280 × 720, le diff prend la place du graphe seulement, son en-tête tient et une longue ligne défile dans sa zone`, async ({
    page,
  }) => {
    await openLong(page);
    if (mode === "commit") {
      await page.locator("[data-commit]", { hasText: "Rework every" }).click();
      await expect(commitPanel(page)).toBeVisible();
    }
    const before = await around(page);
    await openMode(page, mode);
    const view = diffView(page);
    expect(await around(page)).toEqual(before);
    expect(await view.boundingBox()).toEqual(before[3]);
    await expect(page.getByRole("group", { name: "Column headers" })).toBeHidden();
    await expectNoOverlap(view);

    // Texte entier au survol et au focus.
    const path = view.locator(".path");
    await path.hover();
    await expect(page.getByRole("tooltip")).toHaveText(LONG_NAME);
    // La souris traverse l'écart entre le texte et l'infobulle, puis se pose dessus : elle reste affichée.
    const text = (await path.boundingBox())!;
    const tip = (await page.getByRole("tooltip").boundingBox())!;
    await page.mouse.move(text.x + 20, text.y + text.height / 2);
    await page.mouse.move(tip.x + 20, tip.y + tip.height / 2, { steps: 20 });
    await expect(page.getByRole("tooltip")).toHaveText(LONG_NAME);
    await view.getByRole("button", { name: /^Back to graph/ }).hover();
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await path.focus();
    await expect(page.getByRole("tooltip")).toHaveText(LONG_NAME);
    // Échap ferme l'infobulle, pas le diff.
    await page.keyboard.press("Escape");
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await expect(view).toBeVisible();
    if (mode === "commit") {
      await view.locator(".summary .text").focus();
      await expect(page.getByRole("tooltip")).toHaveText(LONG_TITLE);
    }

    const layouts = mode === "commit" ? ["Unified", "Side by side"] : [null];
    for (const layout of layouts) {
      if (layout) await view.getByRole("radio", { name: layout }).click();
      const scroller = view.locator(layout === "Side by side" ? "[data-side=after]" : ".scroller");
      const scrolled = await scroller.evaluate((el) => {
        el.scrollLeft = 400;
        const line = el.querySelector("[data-kind=added]")!.getBoundingClientRect();
        return { left: el.scrollLeft, covers: line.right >= el.getBoundingClientRect().right };
      });
      expect(scrolled).toEqual({ left: 400, covers: true });
      expect(await around(page)).toEqual(before);
      await expectNoOverlap(view);
    }
    if (mode !== "commit") {
      // Le bouton du bloc reste à l'écran quand le code défile.
      await expect(view.getByRole("button", { name: /tage hunk$/ }).first()).toBeInViewport();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1280);
  });
}

test("explorer-l-historique CA-57 : la barre et les panneaux restent utilisables à la souris et au clavier", async ({
  page,
}) => {
  await openLong(page);
  await openMode(page, "work");
  const view = diffView(page);

  const local = sidebar(page).locator("button[aria-expanded]").first();
  const open = await local.getAttribute("aria-expanded");
  await local.click();
  await expect(local).not.toHaveAttribute("aria-expanded", open!);
  await local.click();

  await working(page).getByLabel("Summary").fill("Typed next to the diff");
  await working(page).getByLabel("Amend last commit").check();
  await expect(working(page).getByLabel("Summary")).toHaveValue(LONG_TITLE);
  await working(page).getByLabel("Amend last commit").uncheck();
  await expect(working(page).getByLabel("Summary")).toHaveValue("Typed next to the diff");

  await fileRow(page, "Unstaged", /lines\.txt/).focus();
  await page.keyboard.press("Enter");
  await expect(view).toContainText("L02 changed");
  await expect(fileRow(page, "Unstaged", /lines\.txt/)).toHaveAttribute("aria-current", "true");
  await expect(fileRow(page, "Unstaged", /lines\.txt/)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(view).toContainText("L02 changed");
  await expect(working(page)).toBeVisible();

  await page.getByRole("button", { name: "Stash", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(view).toBeVisible();
});

for (const mode of ["commit", "work", "staged"] as const) {
  for (const layout of mode === "commit"
    ? (["unified", "split"] as const)
    : (["unified"] as const)) {
    test(`explorer-l-historique CA-92, CA-37, CA-29 : en mode ${mode} (${layout}), Page suivante et Page précédente défilent le diff dès son ouverture, ↑ et ↓ gardent la sélection, Échap ferme`, async ({
      page,
    }) => {
      const repo = ws.repo("simple");
      const write = (word: string) =>
        writeFileSync(
          join(repo, "tall.txt"),
          Array.from({ length: 300 }, (_, i) => (i % 50 ? `row ${i}\n` : `${word} ${i}\n`)).join(
            "",
          ),
        );
      const alice = ["-c", "user.name=Alice Martin", "-c", "user.email=alice@example.com"];
      for (const word of ["first", "second"]) {
        write(word);
        ws.stage(repo, "tall.txt");
        ws.git(repo, ...alice, "commit", "-q", "-m", `Write ${word}`);
      }
      write("third");
      ws.stage(repo, "tall.txt");
      write("fourth");
      ws.rememberDiffLayout(layout);
      ws.rememberRecent([repo]);
      await page.goto(ws.urlWithFetchInterval(3_600_000));
      const commit = page.locator("[data-commit]", { hasText: "Write second" });
      if (mode === "commit") {
        await commit.click();
        await commitPanel(page)
          .getByRole("button", { name: /tall\.txt/ })
          .click();
      } else {
        await fileRow(page, mode === "work" ? "Unstaged" : "Staged", /tall\.txt/).click();
      }
      const view = diffView(page);
      await expect(view.locator("[data-kind=added]").first()).toBeVisible();

      const top = () => view.locator(".scroller").evaluate((el) => el.scrollTop);
      const opened = await top();
      await page.keyboard.press("PageDown");
      await expect.poll(top).toBeGreaterThan(opened + 300);
      await page.keyboard.press("PageUp");
      await expect.poll(top).toBeLessThanOrEqual(opened);

      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowUp");
      await expect(view).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(view).toHaveCount(0);
      await expect(mode === "commit" ? commit : wip(page)).toHaveAttribute("aria-current", "true");
    });
  }
}

test("explorer-l-historique CA-92, choisir-l-apparence CA-8 : en sombre, la zone du diff qui a le focus porte son contour et la lueur de focus avec Halo ; Halo décoché, le contour seul", async ({
  page,
}) => {
  for (const halo of [true, false]) {
    ws.rememberAppearance({ theme: "dark", palette: "neon", halo });
    ws.rememberRecent([ws.repo("stage", `glow-${halo}`)]);
    await page.goto(ws.urlWithFetchInterval(3_600_000));
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.halo))
      .toBe(halo ? "on" : "off");
    await working(page)
      .getByRole("list", { name: "Unstaged", exact: true })
      .getByRole("button")
      .first()
      .press("Enter");
    const content = diffView(page).getByRole("group", { name: "Diff content" });
    await expect(content).toBeFocused();
    const { outline, shadow, glow } = await content.evaluate((el) => {
      const probe = document.createElement("span");
      probe.style.boxShadow = "var(--halo-focus)";
      document.body.append(probe);
      const glow = getComputedStyle(probe).boxShadow;
      probe.remove();
      const style = getComputedStyle(el);
      return { outline: style.outlineStyle, shadow: style.boxShadow, glow };
    });
    expect(outline).toBe("solid");
    expect(shadow).toBe(glow);
    if (halo) expect(shadow).not.toBe("none");
    else expect(shadow).toBe("none");
  }
});

test("explorer-l-historique CA-29 : Échap ferme d'abord chaque menu ou saisie ouvert, puis le diff", async ({
  page,
}) => {
  await openLong(page);
  await openMode(page, "work");
  const view = diffView(page);
  const menus = page.locator("[role=menu], [role=listbox], [role=dialog]");
  const openers: (() => Promise<void>)[] = [
    () => page.locator(".picker .trigger").click(),
    () => page.getByRole("button", { name: /Switch branch/ }).click(),
    () => page.locator("header [aria-haspopup=menu]").first().click(),
    () => page.locator("header [aria-haspopup=menu]").last().click(),
    () => fileRow(page, "Unstaged", /lines\.txt/).click({ button: "right" }),
    () => sidebar(page).locator("[data-ref-name]").first().click({ button: "right" }),
    () => page.getByRole("button", { name: "Discard all changes" }).click(),
  ];
  for (const [i, opener] of openers.entries()) {
    await opener();
    await expect(menus.first(), `menu ${i}`).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menus, `menu ${i}`).toHaveCount(0);
    await expect(view, `menu ${i}`).toBeVisible();
  }
  await working(page).getByLabel("Summary").fill("Kept");
  await page.keyboard.press("Escape");
  await expect(view).toBeVisible();
  await expect(working(page).getByLabel("Summary")).toHaveValue("Kept");
  await page.keyboard.press("Escape");
  await expect(view).toHaveCount(0);
  await expect(wip(page)).toHaveAttribute("aria-current", "true");
});

test("explorer-l-historique CA-59 : un clic sur une branche de BranchSidebar ou un résultat de recherche ferme le diff et amène la ligne en vue", async ({
  page,
}) => {
  const repo = ws.repo("diff");
  ws.git(repo, "branch", "old-notes", "HEAD~61");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await page.getByRole("button", { name: "Filler 60" }).click();
  await page.getByRole("searchbox", { name: "Search history" }).fill("Rework notes");
  const rework = page.locator("[data-commit]", { hasText: "Rework notes and logo" });
  await expect(rework).toHaveAttribute("aria-current", "true");
  const openNotes = async () => {
    await commitPanel(page)
      .getByRole("button", { name: /notes\.txt/ })
      .click();
    await expect(diffView(page)).toBeVisible();
  };

  await openNotes();
  await sidebar(page).getByRole("button", { name: "old-notes" }).click();
  await expect(diffView(page)).toHaveCount(0);
  const old = page.locator("[data-commit]", { hasText: "Add notes and logo" });
  await expect(old).toHaveAttribute("aria-current", "true");
  await expect(old).toBeInViewport();

  await openNotes();
  await page.getByRole("searchbox", { name: "Search history" }).fill("Filler 60");
  await expect(diffView(page)).toHaveCount(0);
  const top = page.locator("[data-commit]", { hasText: "Filler 60" });
  await expect(top).toHaveAttribute("aria-current", "true");
  await expect(top).toBeInViewport();
});

test("explorer-l-historique CA-59 : Branch ferme le diff et la saisie du nom reçoit le focus dans le graphe", async ({
  page,
}) => {
  await openLong(page);
  await openMode(page, "commit");
  await page.getByRole("button", { name: "Branch", exact: true }).click();
  await expect(diffView(page)).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Branch name" })).toBeFocused();
});

test("explorer-l-historique CA-60 : unifié la première fois, le choix côte à côte tient dans un autre dépôt et après relance", async ({
  page,
}) => {
  const [first, second] = [ws.repo("diff"), ws.repo("rename")];
  ws.rememberAppearance({ theme: "light", palette: "kraken", halo: false });
  ws.rememberRecent([first, second]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await page.getByRole("searchbox", { name: "Search history" }).fill("Rework notes");
  await commitPanel(page)
    .getByRole("button", { name: /notes\.txt/ })
    .click();
  await expect(page.getByRole("radio", { name: "Unified" })).toBeChecked();
  await page.getByRole("radio", { name: "Side by side" }).click();
  await expect
    .poll(() => ws.storedPreferences())
    .toMatchObject({
      diff_layout: "split",
      theme: "light",
      dark_palette: "kraken",
      light_palette: "kraken",
      halo: false,
    });

  ws.rememberRecent([second]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await page.getByRole("button", { name: "Move files" }).click();
  await commitPanel(page)
    .getByRole("button", { name: /report-v2/ })
    .click();
  await expect(page.getByRole("radio", { name: "Side by side" })).toBeChecked();
  await expect(diffView(page).locator("[data-side=before]")).toBeVisible();
});

test("preparer-un-commit CA-52 : Commit, Discard et un geste de terminal ferment le diff du fichier qui quitte sa liste", async ({
  page,
}) => {
  const repo = ws.repo("stage");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));

  await fileRow(page, "Unstaged", /lines\.txt/).click();
  await expect(diffView(page)).toContainText("L02 changed");
  ws.git(repo, "checkout", "--", "logo.bin");
  await expect(fileRow(page, "Unstaged", /logo\.bin/)).toHaveCount(0);
  await expect(diffView(page)).toContainText("File 3 / 3");
  ws.stage(repo, "lines.txt");
  await expect(diffView(page)).toHaveCount(0);
  await expect(wip(page)).toHaveAttribute("aria-current", "true");

  await fileRow(page, "Unstaged", /ProfileBadge/).click();
  await expect(diffView(page)).toBeVisible();
  await fileRow(page, "Unstaged", /ProfileBadge/).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Discard this file" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard" }).click();
  await expect(diffView(page)).toHaveCount(0);
});
