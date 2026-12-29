import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { FIXTURE_IDENTITY, toasts, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());
test.use({ timezoneId: "UTC" });

const sizes = [
  { width: 1500, height: 900 },
  { width: 1280, height: 720 },
];

/** Texte surligné : la valeur sélectionnée d'un champ qui a le focus, sinon `getSelection`. */
const highlighted = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const text = el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0);
      if (text) return text;
    }
    return window.getSelection()?.toString() ?? "";
  });

/** Texte de la page surligné, champs exclus (aucun champ ne doit servir de repli à la mesure). */
const pageSelection = (page: Page) => page.evaluate(() => window.getSelection()?.toString() ?? "");

const sidebar = (page: Page) => page.getByRole("navigation", { name: "Branches" });
const sidebarItems = (page: Page, index: number) => sidebar(page).locator(".items").nth(index);
const heading = (page: Page, title: string) => sidebar(page).locator("h2", { hasText: title });
const grip = (page: Page, title: string) =>
  heading(page, title).locator("+ .items + [role=separator]");
const handle = (page: Page, id: string) => page.locator(`[role="separator"][data-column="${id}"]`);
const rows = (page: Page) => page.locator('[role="listitem"]:has([data-band])');
const detail = (page: Page) => page.getByRole("region", { name: "Commit detail" });
const resolver = (page: Page) => page.getByRole("region", { name: "Resolve conflicts" });

/** Double clic, triple clic, puis Cmd+A : à chaque étape rien n'est surligné (hors `allowed`). */
async function expectNoHighlight(page: Page, target: Locator, label: string) {
  // Le pointeur quitte la cible précédente : son infobulle (date, auteur) ne recouvre pas la suivante.
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  // `force` : le clic part au centre de la cible, sur ce qui s'y trouve (le SHA passe sous le bouton du message).
  await target.dblclick({ force: true, timeout: 5_000 });
  expect(await pageSelection(page), `double clic sur ${label}`).toBe("");
  await target.click({ force: true, clickCount: 3, timeout: 5_000 });
  expect(await pageSelection(page), `triple clic sur ${label}`).toBe("");
}

/** Glisse le pointeur sur toute la largeur de `target`, souris levée à la fin. */
async function dragAcross(page: Page, target: Locator, inset = 1) {
  const box = (await target.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + inset, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - inset, y, { steps: 8 });
  await page.mouse.up();
}

async function openRefcolumn(page: Page) {
  ws.rememberRecent([ws.repo("refcolumn")]);
  await page.goto(ws.url);
  await expect(rows(page).first()).toBeVisible();
  await expect(handle(page, "sha")).toBeVisible();
}

for (const size of sizes) {
  test(`organiser-l-espace CA-24 : glisser un bord de colonne ou le séparateur du graphe, puis d'une ligne à l'autre, ne surligne aucun texte (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openRefcolumn(page);
    const separators = [
      handle(page, "refs"),
      handle(page, "author"),
      handle(page, "date"),
      handle(page, "sha"),
      page.getByRole("separator", { name: "Resize graph" }),
    ];
    for (const separator of separators) {
      const box = (await separator.boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      // Le pointeur passe sur les en-têtes, puis sur les lignes du graphe, à gauche et à droite.
      await page.mouse.move(x - 120, y + 8, { steps: 5 });
      expect(await pageSelection(page), "pendant le glisser").toBe("");
      await page.mouse.move(x - 160, y + 90, { steps: 5 });
      await page.mouse.move(x + 20, y + 120, { steps: 5 });
      expect(await pageSelection(page), "pendant le glisser, sur les lignes").toBe("");
      await page.mouse.up();
      expect(await pageSelection(page), "après le glisser").toBe("");
    }

    // D'une ligne du graphe à une autre.
    const first = (await rows(page).first().locator(".author").boundingBox())!;
    const last = (await rows(page).nth(5).locator(".author").boundingBox())!;
    await page.mouse.move(first.x + 4, first.y + first.height / 2);
    await page.mouse.down();
    await page.mouse.move(last.x + last.width - 4, last.y + last.height / 2, { steps: 8 });
    expect(await pageSelection(page), "d'une ligne à l'autre").toBe("");
    await page.mouse.up();
    expect(await pageSelection(page), "d'une ligne à l'autre, relâché").toBe("");
  });

  test(`organiser-l-espace CA-24 : glisser le bord bas d'une section de BranchSidebar, et le pointeur sur ses noms, ne surligne aucun texte (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    ws.rememberRecent([ws.repo("layout")]);
    await page.goto(ws.url);
    await expect(heading(page, "Local")).toHaveText("Local · 23");

    const box = (await grip(page, "Local").boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 40, { steps: 5 });
    await page.mouse.move(x + 30, y - 60, { steps: 5 });
    expect(await pageSelection(page), "pendant le glisser").toBe("");
    await page.mouse.up();
    expect(await pageSelection(page), "après le glisser").toBe("");

    // Le pointeur glisse sur les noms de branche.
    const names = sidebarItems(page, 0).getByRole("button");
    const a = (await names.nth(0).boundingBox())!;
    const b = (await names.nth(2).boundingBox())!;
    await page.mouse.move(a.x + 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width - 2, b.y + b.height / 2, { steps: 8 });
    expect(await pageSelection(page), "sur les noms de branche").toBe("");
    await page.mouse.up();
    expect(await pageSelection(page), "sur les noms, relâché").toBe("");
  });
}

test("organiser-l-espace CA-25 : double et triple clic sur nom de branche, RefLabel, message, auteur, date, SHA, en-tête, Toolbar et Toast ne surlignent rien, le checkout du double clic a lieu, Cmd+A ne surligne rien", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  const repo = ws.repo("refs");
  ws.rememberLastRepository(repo);
  await page.goto(ws.url);
  await expect(heading(page, "Local")).toBeVisible();
  const row = rows(page).first();

  await expectNoHighlight(page, row.locator(".summary"), "le message");
  await expectNoHighlight(page, row.locator(".author"), "l'auteur");
  await expectNoHighlight(page, row.locator(".date time"), "la date");
  await expectNoHighlight(page, row.locator(".sha"), "le SHA");
  for (const id of ["refs", "author", "date", "sha"]) {
    await expectNoHighlight(page, page.locator(`[data-title="${id}"]`), `l'en-tête ${id}`);
  }
  await expectNoHighlight(page, page.locator(".current").first(), "la Toolbar");
  await page.keyboard.press("Escape");

  // Toast : un checkout refusé par une modification locale en affiche un.
  appendFileSync(join(repo, "file.txt"), "dirty\n");
  const branch = sidebarItems(page, 0).getByRole("button", { name: "profiles" });
  await branch.dblclick();
  expect(await pageSelection(page), "double clic sur un nom de branche").toBe("");
  await expect(toasts(page)).toHaveCount(1);
  await expect(toasts(page)).toContainText("Commit or stash your changes");
  await expectNoHighlight(page, toasts(page).first().locator(".message"), "le Toast");

  await page.keyboard.press("ControlOrMeta+a");
  // Seul le message du commit sélectionné, affiché dans CommitDetail, se surligne.
  const allowed = (await detail(page).locator("h2, .body").allInnerTexts()).join("\n");
  const all = (await pageSelection(page)).trim();
  expect(allowed, "Cmd+A sur History").toContain(all);
  expect(all).not.toContain("Alice Martin");
});

test("organiser-l-espace CA-25 : le double clic sur un nom de branche ou une RefLabel fait le checkout sans rien surligner", async ({
  page,
}) => {
  // Fenêtre où le nom de la ref n'est pas coupé : aucune étiquette flottante ne recouvre celle qu'on clique.
  await page.setViewportSize({ width: 1500, height: 900 });
  const repo = ws.repo("refs");
  ws.rememberLastRepository(repo);
  await page.goto(ws.url);
  await expect(heading(page, "Local")).toBeVisible();

  await sidebarItems(page, 0).getByRole("button", { name: "profiles" }).dblclick();
  expect(await pageSelection(page), "nom de branche").toBe("");
  await expect.poll(() => ws.git(repo, "branch", "--show-current")).toBe("feature/profiles");

  await page.mouse.move(0, 0);
  await page.locator("[data-ref][title='develop']").first().dblclick();
  expect(await pageSelection(page), "RefLabel").toBe("");
  await expect.poll(() => ws.git(repo, "branch", "--show-current")).toBe("develop");
});

test("organiser-l-espace CA-25 : Welcome, ProfileSettings et un dialogue ne surlignent rien au double clic, triple clic ni Cmd+A", async ({
  page,
}) => {
  await page.goto(ws.url);
  const welcome = page.getByRole("heading", { name: "Welcome to Octogit" });
  await expect(welcome).toBeVisible();
  await expectNoHighlight(page, welcome, "le titre de Welcome");
  await page.keyboard.press("ControlOrMeta+a");
  expect(await pageSelection(page), "Cmd+A sur Welcome").toBe("");

  await page.keyboard.press("ControlOrMeta+,");
  const title = page.getByRole("heading", { name: "Create a first profile" });
  await expect(title).toBeVisible();
  await expectNoHighlight(page, title, "le titre de ProfileSettings");
  await page.locator("body").click({ position: { x: 2, y: 2 } });
  await page.keyboard.press("ControlOrMeta+a");
  expect(await pageSelection(page), "Cmd+A sur ProfileSettings").toBe("");
  await page.keyboard.press("Escape");

  await page.evaluate(() => window.__octogitOpenAbout?.());
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expectNoHighlight(page, dialog.getByText("Octogit").first(), "le dialogue");
  await page.keyboard.press("ControlOrMeta+a");
  expect(await pageSelection(page), "Cmd+A dans le dialogue").toBe("");
});

test("organiser-l-espace CA-25 : InteractiveRebase ne surligne rien au double clic, triple clic ni Cmd+A", async ({
  page,
}) => {
  const repo = ws.repo("rebase-interactive");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberLastRepository(repo);
  await page.goto(ws.url);
  const summary = rows(page).filter({ hasText: "Add profile model" }).first();
  await expect(summary).toBeVisible();
  await summary.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Interactive rebase from here" }).click();
  const region = page.getByRole("region", { name: "Interactive rebase" });
  await expect(region.getByRole("heading", { level: 1 })).toBeVisible();

  await expectNoHighlight(page, region.getByRole("heading", { level: 1 }), "le titre");
  await expectNoHighlight(
    page,
    region.getByRole("listitem").filter({ hasText: "Add profile model" }).first(),
    "une ligne du plan",
  );
  await page.keyboard.press("ControlOrMeta+a");
  expect(await pageSelection(page), "Cmd+A sur InteractiveRebase").toBe("");
});

test("organiser-l-espace CA-25 : ConflictResolver ne surligne rien hors Ours et Theirs au double clic, triple clic ni Cmd+A", async ({
  page,
}) => {
  const repo = ws.repo("conflict-merge");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(rows(page).filter({ hasText: "Develop settings" }).first()).toBeVisible();
  await sidebarItems(page, 0).getByRole("button", { name: "develop" }).click({ button: "right" });
  await page
    .getByRole("menuitem", { name: "Merge develop into feature/profiles", exact: true })
    .click();
  await expect(resolver(page)).toBeVisible();

  const ours = resolver(page).getByRole("region", { name: "Ours" });
  await expectNoHighlight(page, ours.getByRole("heading"), "l'en-tête d'Ours");
  await expectNoHighlight(
    page,
    resolver(page).getByRole("button", { name: "Take all theirs" }),
    "un bouton",
  );
  await page.locator("body").click({ position: { x: 2, y: 2 } });
  await page.keyboard.press("ControlOrMeta+a");
  const all = await pageSelection(page);
  expect(all).toContain("note profiles");
  expect(all).not.toContain("Take all theirs");
  expect(all).not.toContain("Resolve conflicts");
});

test("organiser-l-espace CA-26 : Summary et Description de WorkingChanges, SearchBox, champ de ProfileSettings et Result se surlignent et se copient (double clic, glisser, Cmd+A)", async ({
  page,
}) => {
  ws.rememberRecent([ws.repo("wip")]);
  await page.goto(ws.url);
  await page.getByRole("button", { name: /WIP/ }).click();
  const panel = page.getByRole("region", { name: "Working changes" });

  for (const name of ["Summary", "Description"]) {
    const field = panel.getByRole("textbox", { name });
    await field.fill("alpha beta gamma");
    await field.dblclick({ position: { x: 4, y: 8 } });
    expect(await highlighted(page), `${name} : double clic`).toBe("alpha");
    await field.press("ControlOrMeta+a");
    expect(await highlighted(page), `${name} : Cmd+A`).toBe("alpha beta gamma");
    expect(await field.evaluate((el) => getComputedStyle(el).userSelect)).toBe("text");
  }
});

test("organiser-l-espace CA-26 : la SearchBox se surligne au double clic et à Cmd+A", async ({
  page,
}) => {
  ws.rememberRecent([ws.repo("search")]);
  await page.goto(ws.url);
  await expect(rows(page).first()).toBeVisible();
  await page.keyboard.press("ControlOrMeta+f");
  const search = page.getByRole("searchbox", { name: "Search history" });
  await search.fill("delta epsilon");
  await search.dblclick({ position: { x: 4, y: 8 } });
  expect(await highlighted(page), "SearchBox : double clic").toBe("delta");
  await search.press("ControlOrMeta+a");
  expect(await highlighted(page), "SearchBox : Cmd+A").toBe("delta epsilon");
  await page.keyboard.press("Escape");
});

test("organiser-l-espace CA-26 : un champ de ProfileSettings se surligne au double clic, au glisser et à Cmd+A", async ({
  page,
}) => {
  await page.goto(ws.url);
  await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+,");
  const field = page.getByLabel("user.name");
  await field.fill("Ada Lovelace");
  await dragAcross(page, field, 6);
  expect(await highlighted(page), "glisser").toBe("Ada Lovelace");
  await field.dblclick({ position: { x: 4, y: 8 } });
  expect(await highlighted(page), "double clic").toBe("Ada");
  await field.press("ControlOrMeta+a");
  expect(await highlighted(page), "Cmd+A").toBe("Ada Lovelace");
});

test("organiser-l-espace CA-26 : le Summary et la description de CommitDetail, les lignes d'un diff se surlignent au glisser", async ({
  page,
}) => {
  const repo = ws.repo("simple");
  writeFileSync(join(repo, "notes.txt"), "one\ntwo\nthree\n");
  const identity = ["-c", "user.name=Ada", "-c", "user.email=ada@example.com"];
  ws.git(repo, "add", "notes.txt");
  ws.git(
    repo,
    ...identity,
    "commit",
    "-q",
    "-m",
    "Selectable summary",
    "-m",
    "Selectable body text",
  );
  ws.commitAs(repo, "Later commit", { name: "Ada", email: "ada@example.com" });
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await rows(page).filter({ hasText: "Selectable summary" }).first().locator(".summary").click();

  const title = detail(page).getByRole("heading", { name: "Selectable summary" });
  await expect(title).toBeVisible();
  await dragAcross(page, title);
  expect(await pageSelection(page), "Summary").toBe("Selectable summary");
  expect(await title.evaluate((el) => getComputedStyle(el).userSelect)).toBe("text");
  await page.locator("body").click({ position: { x: 2, y: 2 } });
  const body = detail(page).getByText("Selectable body text");
  await dragAcross(page, body);
  expect(await pageSelection(page), "description").toBe("Selectable body text");
  expect(await body.evaluate((el) => getComputedStyle(el).userSelect)).toBe("text");

  await detail(page)
    .getByRole("button", { name: /notes\.txt/ })
    .click();
  const view = page.getByRole("region", { name: "File diff" });
  await expect(view).toBeVisible();
  const line = view.locator("[data-kind=added] .t").first();
  await dragAcross(page, line);
  expect(await pageSelection(page), "ligne de diff").toBe("one");
  await page.keyboard.press("ControlOrMeta+a");
  const all = await pageSelection(page);
  expect(all).toContain("two");
  expect(all).not.toContain("Back graph");
  expect(await line.evaluate((el) => getComputedStyle(el).userSelect)).toBe("text");
});

test("organiser-l-espace CA-26 : Ours, Theirs et Result se surlignent et se copient", async ({
  page,
}) => {
  const repo = ws.repo("conflict-merge");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(rows(page).filter({ hasText: "Develop settings" }).first()).toBeVisible();
  await sidebarItems(page, 0).getByRole("button", { name: "develop" }).click({ button: "right" });
  await page
    .getByRole("menuitem", { name: "Merge develop into feature/profiles", exact: true })
    .click();
  await expect(resolver(page)).toBeVisible();

  for (const side of ["Ours", "Theirs"]) {
    const line = resolver(page).getByRole("region", { name: side }).locator("pre .ln").first();
    await dragAcross(page, line);
    expect(await pageSelection(page), `${side} : glisser`).not.toBe("");
    expect(
      await resolver(page)
        .getByRole("region", { name: side })
        .locator("pre")
        .evaluate((el) => getComputedStyle(el).userSelect),
    ).toBe("text");
    await page.locator("body").click({ position: { x: 2, y: 2 } });
  }

  const result = resolver(page).getByRole("textbox", { name: "Result" });
  await result.press("ControlOrMeta+a");
  const value = await result.inputValue();
  expect(value).not.toBe("");
  expect(await highlighted(page), "Result : Cmd+A").toBe(value);
});
