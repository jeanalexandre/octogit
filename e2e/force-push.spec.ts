import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  armForcePush,
  FIXTURE_IDENTITY,
  forcePushWarning,
  isOnTop,
  toasts,
  Workspace,
} from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const sizes = [
  { width: 1500, height: 900 },
  { width: 1920, height: 1080 },
];

/** Dépôt de `force-push.sh` rattaché à Work : Push n'est pas bloqué par l'identité. */
const forceRepo = (scenario: Parameters<Workspace["forcePushRepo"]>[0]) => {
  const repo = ws.forcePushRepo(scenario);
  ws.attachWork(repo, FIXTURE_IDENTITY);
  return repo;
};
const tracking = (page: Page) => page.getByRole("group", { name: "Ahead and behind" });
/** Après une réécriture, le bouton garde son libellé « Push » (même couleur) : son clic l'arme. */
const forceButton = (page: Page) =>
  page.locator("[data-rewrite]").getByRole("button", { name: "Push", exact: true });
const armedButton = (page: Page) => page.getByRole("button", { name: "Force push", exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const box = async (target: Locator) => (await target.boundingBox())!;
/** Au-delà du délai qui sépare une confirmation d'un double-clic (500 ms). */
const pastDoubleClick = (page: Page) => page.waitForTimeout(600);
const originHead = (repo: string) =>
  ws.git(`${repo}-origin.git`, "rev-parse", "refs/heads/develop");

const minimum = { width: 1280, height: 720 };

for (const size of sizes) {
  test(`synchroniser CA-16, CA-17 : un premier clic arme le bouton et affiche la barre sans rien décaler, un second au même endroit pousse (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = forceRepo("squash");
    ws.rememberRecent([repo]);
    await page.goto(ws.urlWithFetchInterval(3_600_000));
    await expect(forceButton(page)).toBeVisible();
    await expect(forceButton(page)).toHaveText("Push");
    await expect(forceButton(page)).toHaveAttribute("aria-disabled", "false");
    await expect(page.getByText(/force push/i)).toHaveCount(0);
    const remote = originHead(repo);
    const local = ws.git(repo, "rev-parse", "HEAD");
    const heads = ws.localHeads(repo);
    const status = ws.git(repo, "status", "--porcelain=v2");
    const still = [
      page.locator("header").first(),
      page.getByRole("navigation", { name: "Branches" }),
      page.locator('[role="listitem"]').first(),
    ];
    const places = await Promise.all(still.map(box));

    // Bord gauche du bouton, là où un changement de largeur mal placé perdrait la souris.
    const rest = await box(forceButton(page));
    await page.mouse.move(rest.x + 2, rest.y + rest.height / 2);
    await page.mouse.down();
    await page.mouse.up();

    await expect(armedButton(page)).toBeVisible();
    await expect(forcePushWarning(page)).toHaveText(
      "2 commits on origin/develop will be overwritten.",
    );
    await expect(dialog(page)).toHaveCount(0);
    expect(originHead(repo)).toBe(remote);
    expect(await Promise.all(still.map(box))).toEqual(places);
    // Juste sous la `Toolbar`, au premier plan sur le graphe.
    const bar = await box(forcePushWarning(page));
    expect(bar.y).toBeCloseTo(places[0].y + places[0].height, 0);
    expect(await isOnTop(forcePushWarning(page))).toBe(true);

    await pastDoubleClick(page);
    await page.mouse.down();
    await page.mouse.up();

    await expect(toasts(page)).toHaveCount(1);
    await expect(toasts(page).first()).toContainText("Force pushed develop to origin.");
    await expect(tracking(page).getByLabel("0 commits ahead")).toBeVisible();
    await expect(tracking(page).getByLabel("0 commits behind")).toBeVisible();
    expect(originHead(repo)).toBe(local);
    expect(ws.localHeads(repo)).toBe(heads);
    expect(ws.git(repo, "status", "--porcelain=v2")).toBe(status);
    await expect(armedButton(page)).toHaveCount(0);
    await expect(forcePushWarning(page)).toHaveCount(0);
    const idle = page.getByRole("button", { name: "Push", exact: true });
    await expect(idle).toHaveAttribute("aria-disabled", "true");
  });
}

test("synchroniser CA-17 : dans la plus petite fenêtre, le bouton armé couvre encore toute sa place d'avant", async ({
  page,
}) => {
  // Taille minimale de `tauri.conf.json`.
  await page.setViewportSize(minimum);
  const repo = forceRepo("squash");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  const rest = await box(forceButton(page));
  await armForcePush(page);
  const armed = await box(armedButton(page));
  expect(armed.x).toBeLessThanOrEqual(rest.x);
  expect(armed.x + armed.width).toBeGreaterThanOrEqual(rest.x + rest.width);
  expect(armed.y).toBe(rest.y);
});

for (const scenario of ["amend", "rebase", "reset"] as const) {
  test(`synchroniser CA-16, integrer-une-branche CA-10, revenir-en-arriere CA-16, nettoyer-une-branche CA-15 : après ${scenario} de commits poussés, un clic sur Push demande la confirmation, rien n'est poussé`, async ({
    page,
  }) => {
    const repo = forceRepo(scenario);
    ws.rememberRecent([repo]);
    await page.goto(ws.urlWithFetchInterval(3_600_000));
    await expect(forceButton(page)).toHaveText("Push");
    const remote = originHead(repo);
    await armForcePush(page);
    await expect(forcePushWarning(page)).toContainText("on origin/develop will be overwritten.");
    expect(originHead(repo)).toBe(remote);
  });
}

test("synchroniser CA-15, CA-16 : un distant avancé par un autre clone, sans réécriture locale, ne propose jamais Force push", async ({
  page,
}) => {
  const repo = ws.pushRepo("diverged");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(tracking(page).getByLabel("3 commits behind")).toBeVisible();
  await expect(page.getByRole("button", { name: "Push", exact: true })).toBeVisible();
  await expect(page.getByText(/force push/i)).toHaveCount(0);
});

test("synchroniser CA-31 : un double-clic arme le bouton sans rien pousser", async ({ page }) => {
  const repo = forceRepo("squash");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  const remote = originHead(repo);
  await expect(forceButton(page)).toBeVisible();
  await forceButton(page).dblclick();
  await expect(armedButton(page)).toBeVisible();
  await pastDoubleClick(page);
  await expect(armedButton(page)).toHaveAttribute("aria-busy", "false");
  await expect(forcePushWarning(page)).toBeVisible();
  expect(originHead(repo)).toBe(remote);
  await expect(toasts(page)).toHaveCount(0);
});

test("synchroniser CA-30 : Échap, un clic ailleurs et le focus ailleurs annulent sans rien pousser", async ({
  page,
}) => {
  const repo = forceRepo("amend");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  const remote = originHead(repo);
  const expectRest = async () => {
    await expect(forceButton(page)).toBeVisible();
    await expect(forcePushWarning(page)).toHaveCount(0);
    expect(originHead(repo)).toBe(remote);
  };

  await armForcePush(page);
  await page.keyboard.press("Escape");
  await expectRest();

  await armForcePush(page);
  await page.keyboard.press("Tab");
  await expectRest();

  // Le voisin cliqué bouge quand le bouton rétrécit : son clic compte quand même, même à son bord.
  await armForcePush(page);
  const branch = await box(page.getByRole("button", { name: "Branch", exact: true }));
  await page.mouse.move(branch.x + branch.width - 2, branch.y + branch.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(100);
  await page.mouse.up();
  await expect(page.getByRole("textbox", { name: "Branch name" })).toBeVisible();
  await expectRest();
  await page.keyboard.press("Escape");

  await armForcePush(page);
  await page.locator('[role="listitem"]').last().click({ button: "right" });
  await expectRest();
  await expect(toasts(page)).toHaveCount(0);
});

test("synchroniser CA-16, CA-30 : la barre se pose aussi par-dessus un diff ouvert, qu'Échap ne ferme pas avant la confirmation", async ({
  page,
}) => {
  const repo = forceRepo("reset");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await page
    .getByRole("region", { name: "Commit detail" })
    .getByRole("button", { name: /replacement\.txt/ })
    .click();
  const diff = page.getByRole("region", { name: "File diff" });
  await expect(diff).toBeVisible();
  await armForcePush(page);
  expect(await isOnTop(forcePushWarning(page))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(forceButton(page)).toBeVisible();
  await expect(diff).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(diff).toHaveCount(0);
});

test("synchroniser CA-18 : le distant a reçu un commit depuis le dernier fetch, le force push est refusé en Toast et la branche distante garde ce commit", async ({
  page,
}) => {
  const repo = forceRepo("amend");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await armForcePush(page);
  await expect(forcePushWarning(page)).toHaveText(
    "1 commit on origin/develop will be overwritten.",
  );
  const theirs = ws.pushCommitOnDevelopFromOther(repo);
  const heads = ws.localHeads(repo);

  await pastDoubleClick(page);
  await armedButton(page).click();

  const toast = toasts(page).first();
  await expect(toast).toContainText(
    "Force push refused. origin/develop received a commit since the last fetch. Nothing was overwritten.",
  );
  await expect(toast).toHaveAttribute("data-type", "error");
  await toast.getByRole("button", { name: "Details" }).click();
  await expect(toast.locator("pre")).toContainText("stale info");
  await expect(dialog(page)).toHaveCount(0);
  await expect(forceButton(page)).toHaveAttribute("aria-disabled", "false");
  await expect(forcePushWarning(page)).toHaveCount(0);
  expect(originHead(repo)).toBe(theirs);
  expect(ws.localHeads(repo)).toBe(heads);
});

test("synchroniser CA-30 : un fetch entre les deux clics annule la confirmation, le bail n'est jamais élargi", async ({
  page,
}) => {
  const repo = forceRepo("amend");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await armForcePush(page);
  const theirs = ws.pushCommitOnDevelopFromOther(repo);
  ws.git(repo, "fetch", "-q", "origin");

  // Sans second clic : la branche distante a bougé, la surveillance l'annonce.
  await expect(armedButton(page)).toHaveCount(0);
  await expect(forcePushWarning(page)).toHaveCount(0);
  await expect(toasts(page)).toHaveCount(0);
  expect(originHead(repo)).toBe(theirs);
});

for (const theme of ["dark", "light"] as const) {
  for (const palette of ["neon", "kraken"] as const) {
    test(`synchroniser CA-16 : en ${theme} ${palette}, le bouton armé est en danger et on-label, même sous la souris`, async ({
      page,
    }) => {
      ws.rememberAppearance({ theme, palette, halo: false });
      const repo = forceRepo("squash");
      ws.rememberRecent([repo]);
      await page.goto(ws.urlWithFetchInterval(3_600_000));
      await expect(
        page.locator(`html[data-theme="${theme}"][data-palette="${palette}"]`),
      ).toHaveCount(1);
      await armForcePush(page);
      const colors = await armedButton(page).evaluate((el) => {
        const probe = document.body.appendChild(document.createElement("span"));
        probe.style.cssText = "background: var(--danger); color: var(--on-label)";
        const read = (node: Element) => {
          const { backgroundColor, color } = getComputedStyle(node);
          return { backgroundColor, color };
        };
        const colors = { button: read(el), tokens: read(probe) };
        probe.remove();
        return colors;
      });
      expect(colors.button).toEqual(colors.tokens);
    });
  }
}
