import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

test.use({ timezoneId: "UTC" });

const diffView = (page: Page) => page.getByRole("region", { name: "File diff" });
const file = (page: Page, group: "Unstaged" | "Staged", name: string) =>
  page
    .getByRole("region", { name: "Working changes" })
    .getByRole("list", { name: group, exact: true })
    .getByRole("button", { name });
const colored = (page: Page) => diffView(page).locator("[data-syntax]");

const BEFORE = ["let a = 1;", "return getUser(id);", "let c;", "let d;"];
const AFTER = ["let a = 1;", "return getUsers(id);", "/* open", "let c;", "*/", "let d;"];

/** Les fichiers de `before` commités, puis réécrits avec `after` dans l'arbre de travail. */
function repoWith(before: Record<string, string[]>, after: Record<string, string[]>): string {
  const repo = ws.repo("simple");
  for (const [name, lines] of Object.entries(before)) {
    writeFileSync(join(repo, name), lines.join("\n") + "\n");
    ws.git(repo, "add", name);
  }
  commit(repo, "Add files");
  for (const [name, lines] of Object.entries(after))
    writeFileSync(join(repo, name), lines.join("\n") + "\n");
  return repo;
}

function commit(repo: string, message: string) {
  const identity = ["-c", "user.name=Alice Martin", "-c", "user.email=alice@example.com"];
  ws.git(repo, ...identity, "commit", "-q", "-m", message);
}

/** Le texte de chaque ligne et ses parties colorées, dans l'ordre d'affichage. */
const shown = (page: Page, root = "[data-layout=unified]") =>
  page
    .locator(`${root} [data-kind]`)
    .evaluateAll((rows) =>
      rows.map((row) => [
        row.querySelector(".t")!.textContent,
        ...[...row.querySelectorAll<HTMLElement>("[data-syntax]")].map(
          (part) => `${part.dataset.syntax}:${part.textContent}`,
        ),
      ]),
    );

const UNIFIED = [
  ["let a = 1;", "keyword:let", "number:1"],
  ["return getUser(id);", "keyword:return"],
  ["return getUsers(id);", "keyword:return"],
  ["/* open", "comment:/* open"],
  ["let c;", "comment:let c;"],
  ["*/", "comment:*/"],
  ["let d;", "keyword:let"],
];

test("explorer-l-historique CA-73, CA-75, CA-76, CA-80, CA-82 : mêmes couleurs en modes travail, indexé et commit, sans rien demander au réseau ; l'indexation ne change pas", async ({
  page,
}) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    if (!["localhost", "127.0.0.1"].includes(new URL(request.url()).hostname))
      outside.push(request.url());
  });
  const repo = repoWith({ "user.ts": BEFORE }, { "user.ts": AFTER });
  ws.rememberRecent([repo]);
  await page.goto(ws.url);

  await file(page, "Unstaged", "user.ts").click();
  await expect.poll(() => shown(page)).toEqual(UNIFIED);
  // Un mot modifié s'écrit en `ink`, la couleur du reste du code.
  const ink = await diffView(page).evaluate((el) => getComputedStyle(el).color);
  await expect(diffView(page).locator(".word").first()).toHaveCSS("color", ink);
  // Une seule ligne choisie : l'index reçoit elle seule.
  await diffView(page).getByRole("button", { name: "Select added line 3" }).click();
  await diffView(page).getByRole("button", { name: "Stage selected lines" }).click();
  await expect
    .poll(() => ws.git(repo, "show", ":user.ts"))
    .toBe([BEFORE[0], BEFORE[1], AFTER[2], BEFORE[2], BEFORE[3]].join("\n"));
  await diffView(page).getByRole("button", { name: "Stage file" }).click();
  await expect(diffView(page)).toContainText("No more changes in this file");
  await page.keyboard.press("Escape");

  await file(page, "Staged", "user.ts").click();
  await expect.poll(() => shown(page)).toEqual(UNIFIED);
  await page.keyboard.press("Escape");

  commit(repo, "Rename getUser");
  await page.goto(ws.url);
  await page.getByRole("button", { name: "Rename getUser" }).click();
  await page
    .getByRole("region", { name: "Commit detail" })
    .getByRole("button", { name: /user\.ts/ })
    .click();
  await expect.poll(() => shown(page)).toEqual(UNIFIED);
  // Côte à côte : chaque côté d'après sa version du fichier.
  await diffView(page).getByRole("radio", { name: "Side by side" }).click();
  await expect
    .poll(() => shown(page, "[data-side=before]"))
    .toEqual([UNIFIED[0], UNIFIED[1], ["let c;", "keyword:let"], UNIFIED[6]]);
  await expect
    .poll(() => shown(page, "[data-side=after]"))
    .toEqual([UNIFIED[0], ...UNIFIED.slice(2)]);
  expect(outside).toEqual([]);
});

test("explorer-l-historique CA-77 : changer de thème ou de palette avec un diff ouvert change ses couleurs aussitôt", async ({
  page,
}) => {
  ws.rememberRecent([repoWith({ "user.ts": BEFORE }, { "user.ts": AFTER })]);
  await page.goto(ws.url);
  await file(page, "Unstaged", "user.ts").click();
  const keyword = diffView(page).locator("[data-syntax=keyword]").first();
  const root = page.locator("html");
  for (const [palette, theme, color] of [
    ["neon", "dark", "rgb(196, 165, 255)"],
    ["neon", "light", "rgb(109, 40, 217)"],
    ["kraken", "dark", "rgb(187, 166, 251)"],
  ]) {
    await root.evaluate(
      (el, [p, t]) => {
        el.dataset.palette = p;
        el.dataset.theme = t;
      },
      [palette, theme],
    );
    await expect(keyword).toHaveCSS("color", color);
  }
});

test("explorer-l-historique CA-78 : l'arrivée des couleurs ne déplace aucune ligne, ne touche ni au défilement ni aux lignes choisies", async ({
  page,
}) => {
  const before = Array.from({ length: 400 }, (_, i) => `const row${i} = "é ${i}"; // c`);
  const after = before.map((line, i) => (i % 7 === 0 ? `${line} new` : line));
  ws.rememberRecent([repoWith({ "user.ts": before }, { "user.ts": after })]);
  // Le script du Worker n'arrive que lorsque le test le laisse passer.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/syntax\.worker/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(ws.url);
  await file(page, "Unstaged", "user.ts").click();
  await expect(diffView(page)).toContainText("row399");
  await diffView(page).getByRole("button", { name: "Select added line 8", exact: true }).click();
  const scroller = diffView(page).locator(".scroller");
  await scroller.evaluate((el) => (el.scrollTop = 2000));
  const layout = () =>
    scroller.evaluate((el) => ({
      top: el.scrollTop,
      width: el.scrollWidth,
      rows: [...el.querySelectorAll("[data-kind]")].map((row) => {
        const box = row.getBoundingClientRect();
        return [box.top, box.height, row.getAttribute("data-selected")];
      }),
    }));
  const plain = await layout();
  await expect(colored(page)).toHaveCount(0);
  release();
  await expect(colored(page).first()).toBeAttached();
  await expect(diffView(page).locator('[data-kind]:has-text("row100 ") [data-syntax]')).toHaveCount(
    3,
  );
  expect(await layout()).toEqual(plain);
});

test("explorer-l-historique CA-78 : sans coloration possible, le diff se lit en texte uni, sans message d'erreur", async ({
  page,
}) => {
  ws.rememberRecent([repoWith({ "user.ts": BEFORE }, { "user.ts": AFTER })]);
  const failed = page.waitForEvent("requestfailed", (r) => /syntax\.worker/.test(r.url()));
  await page.route(/syntax\.worker/, (route) => route.abort());
  await page.goto(ws.url);
  await file(page, "Unstaged", "user.ts").click();
  await failed;
  await expect(diffView(page).locator("[data-kind]")).toHaveCount(7);
  await expect(diffView(page)).toContainText("return getUsers(id);");
  await expect(colored(page)).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("explorer-l-historique CA-79 : passer vite d'un fichier à l'autre montre les couleurs du dernier seulement", async ({
  page,
}) => {
  const names = ["a.ts", "b.py", "c.rs", "d.txt", "e.sql"];
  const content = [
    ["const a = 1;"],
    ["def go(): pass"],
    ["fn go() {}"],
    ["const a = 1;"],
    ["SELECT 1;"],
  ];
  const all = Object.fromEntries(names.map((name, i) => [name, content[i]]));
  ws.rememberRecent([repoWith(Object.fromEntries(names.map((n) => [n, ["x"]])), all)]);
  await page.goto(ws.url);
  await file(page, "Unstaged", "a.ts").click();
  for (let i = 1; i < names.length; i++)
    await diffView(page).getByRole("button", { name: "Next file" }).click();
  await expect(diffView(page).locator("[data-kind=added] [data-syntax]")).toHaveText([
    "SELECT",
    "1",
  ]);
  // Un fichier d'un autre type, atteint pendant que d'autres se colorent, reste en texte uni.
  for (const name of ["c.rs", "a.ts", "d.txt"]) await file(page, "Unstaged", name).click();
  await expect(diffView(page).locator("[data-kind=added] .t")).toHaveText("const a = 1;");
  await page.waitForTimeout(1000);
  await expect(colored(page)).toHaveCount(0);
});

test("explorer-l-historique CA-81 : 5 000 lignes denses se colorent, défilent et se choisissent sans figer l'écran ; au-delà, texte uni", async ({
  page,
}) => {
  const lines = (count: number, name: string) =>
    Array.from(
      { length: count },
      (_, i) =>
        `  if (${name}[${i}] === "x${i}") return go(${i}, new Map<string, number>()); // ${i}`,
    );
  ws.rememberRecent([
    repoWith(
      { "big.ts": lines(2500, "a"), "huge.ts": lines(2501, "a") },
      { "big.ts": lines(2500, "b"), "huge.ts": lines(2501, "b") },
    ),
  ]);
  await page.goto(ws.url);
  await file(page, "Unstaged", "big.ts").click();
  await expect(diffView(page).locator("[data-kind]")).toHaveCount(5000);
  // Le diff est affiché : à partir d'ici, aucune tâche de la page ne la retient longtemps.
  await page.evaluate(() => {
    const longest = { ms: 0 };
    Object.assign(window, { longest });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) longest.ms = Math.max(longest.ms, entry.duration);
    }).observe({ type: "longtask" });
  });
  await expect(colored(page).first()).toBeAttached();
  const scroller = diffView(page).locator(".scroller");
  for (const part of [0.25, 0.5, 1]) {
    await scroller.evaluate((el, p) => (el.scrollTop = el.scrollHeight * p), part);
    await expect
      .poll(() =>
        scroller.evaluate((el) => {
          const box = el.getBoundingClientRect();
          const row = document
            .elementFromPoint(box.left + 200, box.top + box.height / 2)
            ?.closest("[data-kind]");
          return row?.querySelectorAll("[data-syntax]").length ?? 0;
        }),
      )
      .toBeGreaterThan(5);
  }
  await diffView(page).getByRole("button", { name: "Select added line 2500", exact: true }).click();
  await expect(diffView(page).locator("[data-selected=true]")).toHaveCount(1);
  const longest = await page.evaluate(
    () => (window as unknown as { longest: { ms: number } }).longest.ms,
  );
  expect(longest).toBeLessThan(500);

  await file(page, "Unstaged", "huge.ts").click();
  await diffView(page).getByRole("button", { name: "Show diff" }).click();
  await expect(diffView(page).locator("[data-kind]")).toHaveCount(5002);
  await page.waitForTimeout(1000);
  await expect(colored(page)).toHaveCount(0);
});

test("explorer-l-historique CA-80 : le texte copié d'un diff coloré est exactement celui des lignes", async ({
  page,
}) => {
  const lines = Array.from({ length: 300 }, (_, i) => `\tconst a${i} = "x"; // ${i}`);
  ws.rememberRecent([repoWith({ "user.ts": ["x"] }, { "user.ts": lines })]);
  await page.goto(ws.url);
  await file(page, "Unstaged", "user.ts").click();
  await expect(colored(page).first()).toBeAttached();
  // De la première à la dernière ligne ajoutée, puis jusqu'en bas : les couleurs qui arrivent ne changent rien.
  await diffView(page).evaluate((view) => {
    const texts = view.querySelectorAll("[data-kind=added] .t");
    const range = document.createRange();
    range.setStart(texts[0], 0);
    range.setEnd(texts[texts.length - 1], texts[texts.length - 1].childNodes.length);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  });
  const copied = () => page.evaluate(() => window.getSelection()!.toString());
  expect(await copied()).toBe(lines.join("\n"));
  await diffView(page)
    .locator(".scroller")
    .evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(
    diffView(page).locator("[data-kind=added]").last().locator("[data-syntax]"),
  ).toHaveCount(3);
  expect(await copied()).toBe(lines.join("\n"));
});
