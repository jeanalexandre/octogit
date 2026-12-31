import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { Workspace, focusRingProblem } from "./helpers";

// Se repérer dans un diff, mesuré dans un vrai navigateur : ligne en haut de la zone, en-tête, bande d'aperçu, fluidité.

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

test.use({
  viewport: { width: 1280, height: 720 },
  timezoneId: "UTC",
  // Playwright cache toutes les barres de défilement : sans elles, rien ne prouverait que la bande remplace la verticale (CA-88).
  launchOptions: [
    async ({ launchOptions }, use) => {
      await use({ ...launchOptions, ignoreDefaultArgs: ["--hide-scrollbars"] });
    },
    { scope: "worker" },
  ],
});

const diffView = (page: Page) => page.getByRole("region", { name: "File diff" });
const scroller = (page: Page) => diffView(page).locator(".scroller");
const band = (page: Page) => diffView(page).locator(".overview");
const button = (page: Page, name: string) =>
  diffView(page).getByRole("button", { name, exact: true });
const counter = (page: Page) => diffView(page).locator("header .position").nth(1);
const file = (page: Page, group: "Unstaged" | "Staged", name: string) =>
  page
    .getByRole("region", { name: "Working changes" })
    .getByRole("list", { name: group, exact: true })
    .getByRole("button", { name });

/** `count` lignes « row n » ; celles de `changed` (numéros) sont réécrites. */
const text = (count: number, changed: number[] = []) => {
  const set = new Set(changed);
  return Array.from(
    { length: count },
    (_, i) => `row ${i + 1}${set.has(i + 1) ? " edited" : ""}\n`,
  ).join("");
};

function commit(repo: string, message: string) {
  const alice = ["-c", "user.name=Alice Martin", "-c", "user.email=alice@example.com"];
  ws.git(repo, "add", "-A");
  ws.git(repo, ...alice, "commit", "-q", "-m", message);
}

/** `long.txt` de `count` lignes commité, puis réécrit. */
function repoWith(count: number, changed: number[], name = "long.txt") {
  const repo = ws.repo("simple");
  writeFileSync(join(repo, name), text(count));
  commit(repo, "Add long file");
  writeFileSync(join(repo, name), text(count, changed));
  ws.rememberRecent([repo]);
  return repo;
}

/** Le texte de la première ligne visible du diff. */
const firstLine = (page: Page) =>
  scroller(page).evaluate((el) => {
    const top = el.getBoundingClientRect().top;
    const row = [...el.querySelectorAll(".ln:not(.filler)")].find(
      (ln) => ln.getBoundingClientRect().bottom > top + 0.5,
    );
    return row?.querySelector(".t")?.textContent;
  });

/** Previous hunk et Next hunk sont juste sous Previous file et Next file. */
async function expectChevronsAligned(page: Page) {
  for (const [above, below] of [
    ["Previous file", "Previous hunk"],
    ["Next file", "Next hunk"],
  ]) {
    const [a, b] = [
      (await button(page, above).boundingBox())!,
      (await button(page, below).boundingBox())!,
    ];
    expect(b.x).toBeCloseTo(a.x, 0);
    expect(b.width).toBeCloseTo(a.width, 0);
    expect(b.y).toBeGreaterThan(a.y + a.height);
  }
}

const scrollTop = (page: Page) => scroller(page).evaluate((el) => el.scrollTop);

/** Note le défilement du diff à chaque image peinte, pour chaque zone qui apparaît. */
const recordFrames = (page: Page) =>
  page.evaluate(() => {
    const frames: { zone: Element; top: number }[] = [];
    Object.assign(window, { frames });
    const look = () => {
      const zone = document.querySelector(".diff .scroller");
      if (zone) frames.push({ zone, top: zone.scrollTop });
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
/** Les défilements différents qui ont été peints depuis `recordFrames`. */
const paintedTops = (page: Page) =>
  page.evaluate(() => {
    const { frames } = window as unknown as { frames: { top: number }[] };
    return [...new Set(frames.map((f) => f.top))];
  });

test("explorer-l-historique CA-84 : un fichier de l'arbre de travail ou indexé s'ouvre sur son premier bloc, sans passer par le haut", async ({
  page,
}) => {
  const repo = repoWith(400, [200, 201, 300]);
  ws.stage(repo, "long.txt");
  writeFileSync(join(repo, "long.txt"), text(400, [120, 200, 201, 300]));
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(file(page, "Unstaged", "long.txt")).toBeVisible();
  await recordFrames(page);
  await file(page, "Unstaged", "long.txt").click();
  await expect(counter(page)).toHaveText("Hunk 1 / 1");
  expect(await firstLine(page)).toBe("row 117");
  await page.waitForTimeout(300);
  expect(await paintedTops(page)).toEqual([await scrollTop(page)]);

  await file(page, "Staged", "long.txt").click();
  await expect(counter(page)).toHaveText("Hunk 1 / 2");
  expect(await firstLine(page)).toBe("row 197");
});

test("explorer-l-historique CA-84, CA-86, CA-89 : un fichier d'un commit s'ouvre sur son premier bloc en unifié et côte à côte, et basculer garde la ligne du haut", async ({
  page,
}) => {
  const repo = repoWith(400, [120, 121, 200, 398]);
  commit(repo, "Edit long file");
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await page.getByRole("button", { name: "Edit long file" }).click();
  const long = page
    .getByRole("region", { name: "Commit detail" })
    .getByRole("button", { name: /long\.txt/ });
  await long.click();
  await expect(counter(page)).toHaveText("Hunk 1 / 3");
  expect(await firstLine(page)).toBe("row 117");

  await button(page, "Next hunk").click();
  expect(await firstLine(page)).toBe("row 197");
  await page.getByRole("radio", { name: "Side by side" }).click();
  expect(await firstLine(page)).toBe("row 197");
  await expect(counter(page)).toHaveText("Hunk 2 / 3");
  // Le dernier bloc est trop près de la fin pour être aligné : visible, et compté.
  await button(page, "Next hunk").click();
  await page.waitForTimeout(100);
  await expect(counter(page)).toHaveText("Hunk 3 / 3");
  await expect(button(page, "Next hunk")).toBeDisabled();
  await expect(diffView(page).getByText("row 398 edited")).toBeInViewport();

  await page.keyboard.press("Escape");
  await long.click();
  await expect(page.getByRole("radio", { name: "Side by side" })).toBeChecked();
  await expect(counter(page)).toHaveText("Hunk 1 / 3");
  expect(await firstLine(page)).toBe("row 117");
});

test("explorer-l-historique CA-85, CA-86 : les boutons de bloc sont sous ceux de fichier, tiennent dans l'en-tête et marchent au clavier ; la molette rend la main à la zone affichée", async ({
  page,
}) => {
  const repo = repoWith(400, [120, 200, 300], "a-rather-long-name-for-a-text-file-to-cut.txt");
  ws.stage(repo, "a-rather-long-name-for-a-text-file-to-cut.txt");
  commit(repo, "Edit long file");
  writeFileSync(join(repo, "a-rather-long-name-for-a-text-file-to-cut.txt"), text(400, [120, 200]));
  await page.goto(ws.urlWithFetchInterval(3_600_000));

  const expectAligned = async () => {
    await expectChevronsAligned(page);
    const items = await diffView(page)
      .locator("header .line")
      .nth(1)
      .evaluate((line) =>
        [...line.children].map((el) => {
          const { left, right } = el.getBoundingClientRect();
          return { left, right };
        }),
      );
    items.slice(1).forEach((item, i) => {
      expect(item.left).toBeGreaterThanOrEqual(items[i].right - 0.5);
    });
    const zone = (await diffView(page).boundingBox())!;
    expect(items[items.length - 1].right).toBeLessThanOrEqual(zone.x + zone.width);
  };

  await file(page, "Unstaged", "a-rather-long").click();
  await expect(counter(page)).toHaveText("Hunk 1 / 1");
  await expectAligned();
  const stage = (await button(page, "Stage file").boundingBox())!;
  expect(stage.x + stage.width).toBeLessThan(
    (await button(page, "Previous hunk").boundingBox())!.x,
  );

  await diffView(page)
    .getByRole("button", { name: /^Back to graph/ })
    .click();
  await page.getByRole("button", { name: "Edit long file" }).click();
  await page
    .getByRole("region", { name: "Commit detail" })
    .getByRole("button", { name: /a-rather-long/ })
    .click();
  await expect(counter(page)).toHaveText("Hunk 1 / 3");
  await expectAligned();
  await expect(button(page, "Previous hunk")).toBeDisabled();

  await page.getByRole("radio", { name: "Unified" }).focus();
  await page.keyboard.press("Tab");
  // Previous hunk est désactivé : le focus passe au chemin s'il est coupé, puis à Next hunk.
  if (!(await button(page, "Next hunk").evaluate((el) => el === document.activeElement)))
    await page.keyboard.press("Tab");
  await expect(button(page, "Next hunk")).toBeFocused();
  expect(await focusRingProblem(page)).toBeNull();
  await page.keyboard.press("Enter");
  await expect(counter(page)).toHaveText("Hunk 2 / 3");
  expect(await firstLine(page)).toBe("row 197");

  // À la molette, entre le 2e bloc et le 3e : aucun bloc visible.
  await scroller(page).hover();
  await page.mouse.wheel(0, 30 * 18);
  await expect.poll(() => firstLine(page)).not.toBe("row 197");
  await expect(counter(page)).toHaveText("Hunk 2 / 3");
  await button(page, "Previous hunk").click();
  expect(await firstLine(page)).toBe("row 197");
  await scroller(page).hover();
  await page.mouse.wheel(0, -500 * 18);
  await expect(counter(page)).toHaveText("Hunk 1 / 3");
  await expect(button(page, "Previous hunk")).toBeDisabled();
});

test("explorer-l-historique CA-87, CA-88 : la bande marque une ligne parmi 5 000, un clic y mène, un glissé fait défiler, la molette aussi, sans barre verticale", async ({
  page,
}) => {
  const repo = repoWith(4990, [2500]);
  // Une ligne qui déborde : la barre horizontale, elle, reste.
  writeFileSync(
    join(repo, "long.txt"),
    text(4990).replace("row 2500\n", `row 2500 ${"x".repeat(400)}\n`),
  );
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await file(page, "Unstaged", "long.txt").click();
  await expect(counter(page)).toHaveText("Hunk 1 / 1");
  await expect(band(page)).toHaveCount(1);
  await expect(band(page)).toHaveAttribute("aria-hidden", "true");

  const area = (await band(page).boundingBox())!;
  const zone = (await scroller(page).boundingBox())!;
  expect(area.x).toBeCloseTo(zone.x + zone.width, 0);
  expect(
    await scroller(page).evaluate((el) => ({
      vertical: (el as HTMLElement).offsetWidth - el.clientWidth,
      horizontal: (el as HTMLElement).offsetHeight - el.clientHeight,
    })),
  ).toEqual({ vertical: 0, horizontal: 12 });
  for (const [kind, x] of [
    ["removed", area.x],
    ["added", area.x + area.width / 2],
  ] as const) {
    const mark = (await band(page).locator(`[data-mark=${kind}]`).boundingBox())!;
    expect(mark.x).toBeCloseTo(x, 0);
    expect(mark.height).toBeGreaterThanOrEqual(2);
    expect(mark.y - area.y).toBeGreaterThan(area.height / 2 - 4);
    expect(mark.y - area.y).toBeLessThan(area.height / 2 + 4);
  }

  // Clic au quart de la bande : ce quart du fichier est à l'écran.
  await page.mouse.click(area.x + 8, area.y + area.height / 4);
  await expect(diffView(page).getByText("row 1248", { exact: true })).toBeInViewport();
  // Le cadre suit, et reste sous la souris qui le glisse, même sortie de la bande.
  await page.mouse.move(area.x + 8, area.y + area.height / 4);
  await page.mouse.down();
  const seen: number[] = [];
  for (let step = 1; step <= 5; step++) {
    await page.mouse.move(area.x - 100, area.y + area.height * (0.25 + step * 0.1));
    seen.push(await scrollTop(page));
  }
  await page.mouse.up();
  expect(seen).toEqual([...new Set(seen)].sort((a, b) => a - b));
  const frame = (await band(page).locator(".frame").boundingBox())!;
  expect(frame.y + frame.height / 2).toBeCloseTo(area.y + area.height * 0.75, -1);
  await expect(diffView(page).getByText("row 3742", { exact: true })).toBeInViewport();

  const before = await scrollTop(page);
  await page.mouse.move(area.x + 8, area.y + 20);
  await page.mouse.wheel(0, 180);
  await expect.poll(() => scrollTop(page)).toBe(before + 180);
});

test("preparer-un-commit CA-54, explorer-l-historique CA-89 : Stage hunk s'aligne sur le bloc suivant ; une ligne indexée ou un changement au terminal ne font pas bouger le diff", async ({
  page,
}) => {
  const repo = repoWith(400, [100, 200, 300, 320]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await file(page, "Unstaged", "long.txt").click();
  await expect(counter(page)).toHaveText("Hunk 1 / 4");
  await button(page, "Next hunk").click();
  await button(page, "Stage hunk").nth(1).click();
  await expect(counter(page)).toHaveText("Hunk 2 / 3");
  expect(await firstLine(page)).toBe("row 297");
  await button(page, "Stage hunk").nth(2).click();
  await expect(counter(page)).toHaveText("Hunk 1 / 2");
  expect(await firstLine(page)).toBe("row 97");

  await scroller(page).evaluate((el) => (el.scrollTop = 98 * 18 + 5));
  const at = await scrollTop(page);
  await diffView(page).getByRole("button", { name: "Select removed line 100" }).click();
  await button(page, "Stage selected lines").click();
  await expect(diffView(page).locator("[data-kind=removed]")).toHaveCount(1);
  expect(await scrollTop(page)).toBe(at);

  ws.stage(repo, "long.txt");
  await expect(diffView(page)).toHaveCount(0);
  await file(page, "Staged", "long.txt").click();
  await expect(counter(page)).toHaveText("Hunk 1 / 4");
  await button(page, "Unstage hunk").first().click();
  await expect(counter(page)).toHaveText("Hunk 1 / 3");
  expect(await firstLine(page)).toBe("row 197");
});

test("explorer-l-historique CA-91 : un diff de plus de 5 000 lignes aux nombreux blocs s'aligne, défile et se parcourt par la bande sans figer l'écran", async ({
  page,
}) => {
  // 12 000 lignes, un bloc toutes les 4 lignes à partir de la 6 001e : 13 500 lignes de diff, 1 500 blocs.
  repoWith(
    12_000,
    Array.from({ length: 1500 }, (_, i) => 6001 + 4 * i),
  );
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await file(page, "Unstaged", "long.txt").click();
  await button(page, "Show diff").click();
  await expect(counter(page)).toHaveText("Hunk 1 / 1500");
  expect(await firstLine(page)).toBe("row 5998");

  await page.evaluate(() => {
    const longest = { ms: 0 };
    Object.assign(window, { longest });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) longest.ms = Math.max(longest.ms, entry.duration);
    }).observe({ type: "longtask" });
  });
  await button(page, "Next hunk").click();
  await expect(counter(page)).toHaveText("Hunk 2 / 1500");
  await scroller(page).hover();
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, 2000);
  const area = (await band(page).boundingBox())!;
  await page.mouse.move(area.x + 8, area.y + 5);
  await page.mouse.down();
  await page.mouse.move(area.x + 8, area.y + area.height + 10, { steps: 30 });
  await page.mouse.up();
  await expect(diffView(page).getByText("row 11997 edited")).toBeInViewport();
  // Un rang à 4 chiffres tient dans la largeur réservée (CA-85).
  await expect(counter(page)).toHaveText(/^Hunk 1\d{3} \/ 1500$/);
  await expectChevronsAligned(page);
  const longest = await page.evaluate(
    () => (window as unknown as { longest: { ms: number } }).longest.ms,
  );
  expect(longest).toBeLessThan(500);
});
