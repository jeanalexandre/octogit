import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { FIXTURE_IDENTITY, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const resolver = (page: Page) => page.getByRole("region", { name: "Resolve conflicts" });
const zone = (page: Page, name: "Ours" | "Theirs") =>
  resolver(page).getByRole("region", { name, exact: true });
const resultBox = (page: Page) => resolver(page).getByRole("textbox", { name: "Result" });
const button = (page: Page, name: string) =>
  resolver(page).getByRole("button", { name, exact: true });
const colored = (page: Page) => resolver(page).locator("[data-syntax]");

/** Un merge arrêté sur un conflit : `base` commité, puis `ours` sur `main` et `theirs` sur `develop`. */
function conflict(files: Record<string, { base: string[]; ours: string[]; theirs: string[] }>) {
  const repo = ws.repo("simple");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  const identity = ["-c", "user.name=Alice Martin", "-c", "user.email=alice@example.com"];
  const commit = (version: "base" | "ours" | "theirs") => {
    for (const [name, content] of Object.entries(files))
      writeFileSync(join(repo, name), content[version].join("\n") + "\n");
    ws.git(repo, "add", "-A");
    ws.git(repo, ...identity, "commit", "-q", "-m", `Write ${version}`);
  };
  commit("base");
  ws.git(repo, "checkout", "-q", "-b", "develop");
  commit("theirs");
  ws.git(repo, "checkout", "-q", "main");
  commit("ours");
  ws.terminal(repo, "merge", "develop");
  ws.rememberRecent([repo]);
  return repo;
}

async function openConflicts(page: Page) {
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await page
    .getByRole("region", { name: "Operation in progress" })
    .getByRole("button", { name: "Resolve", exact: true })
    .click();
  await expect(resolver(page)).toBeVisible();
}

/** Le texte de chaque ligne d'un volet, puis ses parties colorées. */
const shown = (page: Page, name: "Ours" | "Theirs") =>
  zone(page, name)
    .locator(".ln")
    .evaluateAll((rows) =>
      rows.map((row) => [
        row.textContent,
        ...[...row.querySelectorAll<HTMLElement>("[data-syntax]")].map(
          (part) => `${part.dataset.syntax}:${part.textContent}`,
        ),
      ]),
    );

/**
 * Ours ouvre un commentaire que Theirs n'a pas : `let b;`, commune, se lit autrement de chaque côté. Git réunit deux
 * blocs séparés de trois lignes ou moins : il en faut quatre.
 */
const COMMON = Array<string>(4).fill("let b;");
const USER = {
  base: ["let a = 1;", "x", ...COMMON, "y"],
  ours: ["let a = 1;", "/* open", ...COMMON, "*/"],
  theirs: ["let a = 1;", "return;", ...COMMON, "let d;"],
};
const OURS = [
  ["let a = 1;", "keyword:let", "number:1"],
  ["/* open", "comment:/* open"],
  ...COMMON.map((line) => [line, "comment:let b;"]),
  ["*/", "comment:*/"],
];
const THEIRS = [
  ["let a = 1;", "keyword:let", "number:1"],
  ["return;", "keyword:return"],
  ...COMMON.map((line) => [line, "keyword:let"]),
  ["let d;", "keyword:let"],
];
const TAKEN = ["let a = 1;", "return;", ...COMMON, "*/", ""].join("\n");

test("resoudre-les-conflits CA-27, CA-28, CA-29, CA-31 : Ours et Theirs colorés d'après leur version, dans les couleurs du thème ; Take et Mark as resolved écrivent le même fichier", async ({
  page,
}) => {
  const repo = conflict({ "user.ts": USER });
  await openConflicts(page);
  await expect.poll(() => shown(page, "Ours")).toEqual(OURS);
  await expect.poll(() => shown(page, "Theirs")).toEqual(THEIRS);

  const keyword = zone(page, "Theirs").locator(".hl [data-syntax=keyword]").first();
  for (const [palette, theme, color] of [
    ["neon", "dark", "rgb(196, 165, 255)"],
    ["neon", "light", "rgb(109, 40, 217)"],
    ["kraken", "dark", "rgb(187, 166, 251)"],
  ]) {
    await page.locator("html").evaluate(
      (el, [p, t]) => {
        el.dataset.palette = p;
        el.dataset.theme = t;
      },
      [palette, theme],
    );
    await expect(keyword).toHaveCSS("color", color);
  }

  await expect(zone(page, "Ours").locator(".hl")).toHaveText(["/* open", "*/"]);
  await button(page, "Take theirs").click();
  await expect(zone(page, "Ours").locator(".hl")).toHaveText(["*/"]);
  await button(page, "Take all ours").click();
  await expect(zone(page, "Ours").locator(".hl")).toHaveCount(0);
  await expect(resultBox(page)).toHaveValue(TAKEN);
  expect(await shown(page, "Ours")).toEqual(OURS);
  expect(await shown(page, "Theirs")).toEqual(THEIRS);
  await button(page, "Mark as resolved").click();
  await expect(resolver(page).getByText("Resolved · 1")).toBeVisible();
  expect(readFileSync(join(repo, "user.ts"), "utf8")).toBe(TAKEN);
});

test("resoudre-les-conflits CA-27, CA-29 : défiler vers la fin d'une ligne longue garde les couleurs et le fond du bloc", async ({
  page,
}) => {
  // La première ligne de chaque bloc suivi par `nearRows` est courte : la longue est après elle.
  const long = `f(${Array.from({ length: 80 }, (_, i) => `"é${i}", ${i}`).join(", ")});`;
  const version = (line: string) => ["let a;", long, line];
  conflict({
    "user.ts": { base: version("x"), ours: version("let b;"), theirs: version("let c;") },
  });
  await openConflicts(page);
  for (const name of ["Ours", "Theirs"] as const) {
    const pre = zone(page, name).locator("pre");
    const parts = pre.locator("[data-syntax]");
    await expect(pre.locator(".ln").nth(2).locator("[data-syntax]")).toHaveText("let");
    const before = await parts.count();
    expect(before).toBeGreaterThan(160);
    for (const share of [0.25, 0.5, 1]) {
      const lit = await pre.evaluate(async (el, s) => {
        el.scrollLeft = (el.scrollWidth - el.clientWidth) * s;
        // Un observateur d'intersection répond après l'affichage qui suit le défilement.
        for (let i = 0; i < 3; i++) await new Promise((done) => requestAnimationFrame(done));
        const end =
          el.getBoundingClientRect().right - parseFloat(getComputedStyle(el).paddingRight);
        const line = el.querySelector(".ln.hl")!.getBoundingClientRect();
        return { scrolled: el.scrollLeft > el.clientWidth, reachesEnd: line.right >= end - 1 };
      }, share);
      expect(await parts.count()).toBe(before);
      expect(lit).toEqual({ scrolled: true, reachesEnd: true });
    }
  }
});

test("resoudre-les-conflits CA-30 : l'arrivée des couleurs ne change ni les lignes, ni l'alignement sur le bloc, ni le défilement lié, ni le texte sélectionné", async ({
  page,
}) => {
  const row = (name: string) => (i: number) => `const ${name}${i} = "é ${i}"; // c`;
  const base = Array.from({ length: 400 }, (_, i) => row("row")(i));
  const edited = (name: string) => base.map((line, i) => (i === 199 ? row(name)(i) : line));
  conflict({ "user.ts": { base, ours: edited("ours"), theirs: edited("theirs") } });
  // Le script du Worker n'arrive que lorsque le test le laisse passer.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/syntax\.worker/, async (route) => {
    await held;
    await route.continue();
  });
  await openConflicts(page);
  await expect(zone(page, "Ours")).toContainText("ours199");
  await zone(page, "Ours")
    .locator(".ln")
    .nth(199)
    .evaluate((line) => window.getSelection()!.selectAllChildren(line));

  const layout = () =>
    resolver(page).evaluate((root) => ({
      selected: window.getSelection()!.toString(),
      zones: [...root.querySelectorAll<HTMLElement>("pre, textarea")].map((el) => [
        el.scrollTop,
        el.scrollWidth,
        el.scrollHeight,
      ]),
      rows: [...root.querySelectorAll(".ln")].map((el) => {
        const box = el.getBoundingClientRect();
        return [box.top, box.height];
      }),
    }));
  const plain = await layout();
  expect(plain.selected).toBe(row("ours")(199));
  // Bloc à la ligne 200 : première ligne visible 197, dans les trois zones.
  expect(plain.zones.map(([top]) => top)).toEqual([196 * 18, 196 * 18, 196 * 18]);
  await expect(colored(page)).toHaveCount(0);

  release();
  for (const name of ["Ours", "Theirs"] as const)
    await expect(zone(page, name).locator(".ln").nth(199).locator("[data-syntax]")).toHaveCount(3);
  expect(await layout()).toEqual(plain);

  await zone(page, "Theirs").locator("pre").hover();
  await page.mouse.wheel(0, 900);
  await expect
    .poll(async () => (await layout()).zones.map(([top]) => top))
    .toEqual(Array(3).fill(196 * 18 + 900));
});

test("resoudre-les-conflits CA-32 : sans coloration possible, Ours et Theirs se lisent en texte uni, sans message d'erreur", async ({
  page,
}) => {
  conflict({ "user.ts": USER });
  const failed = page.waitForEvent("requestfailed", (r) => /syntax\.worker/.test(r.url()));
  await page.route(/syntax\.worker/, (route) => route.abort());
  await openConflicts(page);
  await failed;
  await expect(zone(page, "Ours").locator(".ln")).toHaveText(USER.ours);
  await expect(zone(page, "Theirs").locator(".ln")).toHaveText(USER.theirs);
  await expect(colored(page)).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("resoudre-les-conflits CA-32, CA-33 : passer vite d'un fichier à l'autre montre les couleurs du dernier seulement", async ({
  page,
}) => {
  const one = (ours: string, theirs: string) => ({ base: ["x"], ours: [ours], theirs: [theirs] });
  conflict({
    "a.ts": one("const a = 1;", "let a = 1;"),
    "b.sql": one("SELECT 1;", "SELECT 2;"),
    "c.txt": one("const a = 1;", "let a = 1;"),
  });
  await openConflicts(page);
  const choose = (name: string) =>
    resolver(page)
      .getByRole("button", { name: new RegExp(`${name}$`) })
      .click();
  for (const name of ["c.txt", "a.ts", "b.sql"]) await choose(name);
  await expect(zone(page, "Ours").locator("[data-syntax]")).toHaveText(["SELECT", "1"]);
  await expect(zone(page, "Theirs").locator("[data-syntax]")).toHaveText(["SELECT", "2"]);
  for (const name of ["a.ts", "c.txt"]) await choose(name);
  await expect(zone(page, "Ours").locator(".ln")).toHaveText("const a = 1;");
  await page.waitForTimeout(1000);
  await expect(colored(page)).toHaveCount(0);
});

test("resoudre-les-conflits CA-30, CA-32 : 5 000 lignes denses se colorent et défilent sans figer l'écran", async ({
  page,
}) => {
  const base = Array.from(
    { length: 5000 },
    (_, i) => `  if (a[${i}] === "x${i}") return go(${i}, new Map<string, number>()); // ${i}`,
  );
  const edited = (last: string) => [...base.slice(0, -1), last];
  conflict({ "big.ts": { base, ours: edited("let ours;"), theirs: edited("let theirs;") } });
  await openConflicts(page);
  await expect(zone(page, "Theirs").locator(".ln")).toHaveCount(5000);
  // Le texte est affiché : à partir d'ici, aucune tâche de la page ne la retient longtemps.
  await page.evaluate(() => {
    const longest = { ms: 0 };
    Object.assign(window, { longest });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) longest.ms = Math.max(longest.ms, entry.duration);
    }).observe({ type: "longtask" });
  });
  await expect(zone(page, "Theirs").locator(".ln").last().locator("[data-syntax]")).toHaveText(
    "let",
    { timeout: 20_000 },
  );
  const ours = zone(page, "Ours").locator("pre");
  for (const part of [0.5, 0.25, 0]) {
    await ours.evaluate((el, p) => (el.scrollTop = el.scrollHeight * p), part);
    for (const name of ["Ours", "Theirs"] as const)
      await expect
        .poll(() =>
          zone(page, name)
            .locator("pre")
            .evaluate((el) => {
              const box = el.getBoundingClientRect();
              const line = document
                .elementFromPoint(box.left + 40, box.top + box.height / 2)
                ?.closest(".ln");
              return line?.querySelectorAll("[data-syntax]").length ?? 0;
            }),
        )
        .toBeGreaterThan(5);
  }
  const longest = await page.evaluate(
    () => (window as unknown as { longest: { ms: number } }).longest.ms,
  );
  expect(longest).toBeLessThan(500);
});
