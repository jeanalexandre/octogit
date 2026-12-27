import { expect, test, type Page } from "@playwright/test";
import { appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { toasts, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const sizes = [
  { width: 1500, height: 900 },
  { width: 1280, height: 720 },
];

const WORK = { userName: "Jag Work", userEmail: "jag@work.fr" };
const section = (page: Page, index: number) =>
  page.getByRole("navigation", { name: "Branches" }).locator(".items").nth(index);
const graphRow = (page: Page, summary: string) =>
  page.locator('[role="listitem"]').filter({ hasText: summary }).first();
const graphRows = (page: Page, summary: string) =>
  page.locator('[role="listitem"]').filter({ hasText: summary });
const detail = (page: Page) => page.getByRole("region", { name: "Commit detail" });
const menuItem = (page: Page, name: string | RegExp) =>
  page.getByRole("menuitem", { name, exact: typeof name === "string" });

/**
 * Dépôt `pull` « behind » : `develop` (courante) est au parent de « Remote one » ; `origin/develop` a 3 commits
 * de plus (Remote one, two, three). Rattaché à Work : Commit et geste de commit ne sont pas bloqués.
 */
async function openBehind(page: Page) {
  const repo = ws.pullRepo("behind");
  ws.attachWork(repo, WORK);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(graphRow(page, "Remote one")).toBeVisible();
  return repo;
}

const log = (repo: string, ref: string, format: string) =>
  ws.git(repo, "log", "-1", `--format=${format}`, ref);

for (const size of sizes) {
  test(`revenir-en-arriere CA-1 : le clic droit d'un commit et d'une origin/… propose Cherry-pick, Revert et Reset, CommitDetail les deux boutons (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openBehind(page);

    await graphRow(page, "Remote one").click({ button: "right" });
    await expect(menuItem(page, "Cherry-pick")).toBeVisible();
    await expect(menuItem(page, "Revert")).toBeVisible();
    await expect(menuItem(page, /^Reset develop to here/)).toBeVisible();
    await page.keyboard.press("Escape");

    await section(page, 1).getByRole("button", { name: "develop" }).click({ button: "right" });
    await expect(menuItem(page, "Checkout")).toBeVisible();
    await expect(menuItem(page, "Cherry-pick")).toBeVisible();
    await expect(menuItem(page, "Revert")).toBeVisible();
    await expect(menuItem(page, /^Reset develop to here/)).toBeVisible();
    const box = await menuItem(page, "Revert").boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(size.width);
    expect(box!.y + box!.height).toBeLessThanOrEqual(size.height);
    await page.keyboard.press("Escape");

    await graphRow(page, "Remote one").click();
    await expect(detail(page).getByRole("button", { name: "Cherry-pick" })).toBeVisible();
    await expect(detail(page).getByRole("button", { name: "Revert" })).toBeVisible();
  });

  test(`revenir-en-arriere CA-2, CA-4, CA-17 : Cherry-pick d'un commit absent de la courante, sans dialogue, auteur d'origine gardé, rien d'autre ne bouge (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = await openBehind(page);
    const tip = ws.git(repo, "rev-parse", "HEAD");
    const others = ws.git(repo, "for-each-ref", "refs/remotes", "refs/tags");
    const heads = ws.git(repo, "for-each-ref", "--format=%(refname) %(objectname)", "refs/heads");
    const origin = ws.git(`${repo}-origin.git`, "for-each-ref");
    const picked = ws.git(repo, "rev-parse", "origin/develop~2");

    await graphRow(page, "Remote one").click({ button: "right" });
    await menuItem(page, "Cherry-pick").click();

    await expect(graphRows(page, "Remote one")).toHaveCount(2);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(toasts(page)).toHaveCount(0);
    expect(ws.git(repo, "rev-parse", "HEAD~1")).toBe(tip);
    expect(ws.git(repo, "branch", "--show-current")).toBe("develop");
    expect(log(repo, "HEAD", "%s")).toBe("Remote one");
    expect(ws.git(repo, "diff", "--name-status", "HEAD~1", "HEAD")).toBe(
      ws.git(repo, "diff", "--name-status", `${picked}~1`, picked),
    );
    // CA-4 : auteur d'origine (nom, adresse, date), committer = profil.
    expect(log(repo, "HEAD", "%an <%ae> %aI")).toBe(log(repo, picked, "%an <%ae> %aI"));
    expect(log(repo, "HEAD", "%cn <%ce>")).toBe("Jag Work <jag@work.fr>");
    // CA-17 : aucune autre ref, aucune distante, rien poussé.
    expect(ws.git(repo, "for-each-ref", "refs/remotes", "refs/tags")).toBe(others);
    expect(
      ws
        .git(repo, "for-each-ref", "--format=%(refname) %(objectname)", "refs/heads")
        .split("\n")
        .filter((l) => !l.startsWith("refs/heads/develop ")),
    ).toEqual(heads.split("\n").filter((l) => !l.startsWith("refs/heads/develop ")));
    expect(ws.git(`${repo}-origin.git`, "for-each-ref")).toBe(origin);
  });

  test(`revenir-en-arriere CA-2 : Cherry-pick d'une origin/… depuis son menu et depuis CommitDetail (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = await openBehind(page);
    const tip = ws.git(repo, "rev-parse", "HEAD");

    // Menu de la section Origin : la cible est `origin/develop` (« Remote three », en conflit avec la courante).
    // Le bandeau de l'opération en cours nomme son SHA court : il prouve que le menu a résolu la bonne ref.
    await section(page, 1).getByRole("button", { name: "develop" }).click({ button: "right" });
    await menuItem(page, "Cherry-pick").click();
    const banner = page.getByRole("region", { name: "Operation in progress" });
    await expect(banner).toContainText(
      `Cherry-pick in progress · ${ws.git(repo, "rev-parse", "--short=7", "origin/develop")} onto develop`,
    );
    expect(ws.git(repo, "rev-parse", "HEAD")).toBe(tip);
    await banner.getByRole("button", { name: "Abort cherry-pick", exact: true }).click();
    await expect(banner).toHaveCount(0);
    expect(ws.git(repo, "status", "--porcelain")).toBe("");

    // « Remote one » seul se reprend sans conflit : le bouton de CommitDetail agit sur le commit sélectionné.
    await graphRow(page, "Remote one").click();
    await detail(page).getByRole("button", { name: "Cherry-pick" }).click();

    await expect(graphRows(page, "Remote one")).toHaveCount(2);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(ws.git(repo, "rev-parse", "HEAD~1")).toBe(tip);
    expect(log(repo, "HEAD", "%an")).toBe("Bob Durand");
    expect(ws.git(repo, "branch", "--show-current")).toBe("develop");
  });

  test(`revenir-en-arriere CA-3, CA-4 : Revert depuis CommitDetail, message par défaut de Git, auteur et committer du profil (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = await openBehind(page);
    // « Main work » ajoute main.txt, le merge qui le suit n'y touche pas : le revert est sans conflit.
    const reverted = ws.git(repo, "rev-parse", "HEAD^1");
    const before = ws.git(repo, "rev-parse", "HEAD");

    await graphRow(page, "Main work").click();
    await detail(page).getByRole("button", { name: "Revert" }).click();

    await expect(graphRow(page, 'Revert "Main work"')).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(toasts(page)).toHaveCount(0);
    expect(ws.git(repo, "rev-parse", "HEAD~1")).toBe(before);
    expect(ws.git(repo, "log", "-1", "--format=%B")).toBe(
      `Revert "Main work"\n\nThis reverts commit ${reverted}.`,
    );
    expect(existsSync(join(repo, "main.txt"))).toBe(false);
    expect(ws.git(repo, "diff", "--name-status", "HEAD~1", "HEAD")).toBe("D\tmain.txt");
    expect(log(repo, "HEAD", "%an <%ae>|%cn <%ce>")).toBe(
      "Jag Work <jag@work.fr>|Jag Work <jag@work.fr>",
    );
  });

  test(`revenir-en-arriere CA-5 : un conflit laisse le cherry-pick en cours, aucun commit, ConflictResolver s'ouvre, git status l'indique (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = await openBehind(page);
    const tip = ws.git(repo, "rev-parse", "HEAD");

    // « Remote two » ajoute sa ligne après celle de « Remote one », absente de la courante : conflit.
    await graphRow(page, "Remote two").click({ button: "right" });
    await menuItem(page, "Cherry-pick").click();

    const resolver = page.getByRole("region", { name: "Resolve conflicts" });
    await expect(resolver).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    const banner = page.getByRole("region", { name: "Operation in progress" });
    await expect(banner).toContainText(
      `Cherry-pick in progress · ${ws.git(repo, "rev-parse", "--short=7", "origin/develop~1")} onto develop`,
    );
    expect(ws.git(repo, "rev-parse", "HEAD")).toBe(tip);
    expect(existsSync(join(repo, ".git", "CHERRY_PICK_HEAD"))).toBe(true);
    expect(ws.git(repo, "status", "--porcelain")).toContain("UU ");
    // `git status` du terminal indique la même opération (Git écrit dans la langue du poste).
    expect(ws.git(repo, "status")).toMatch(/cherry/i);

    // Tout résoudre à la main, Continue crée le commit au message de Git.
    const files = ws.git(repo, "diff", "--name-only", "--diff-filter=U").trim().split("\n");
    for (const file of files) {
      await resolver.getByRole("button", { name: new RegExp(`${file}$`) }).click();
      await resolver.getByRole("button", { name: "Take all theirs", exact: true }).click();
      await resolver.getByRole("button", { name: "Mark as resolved", exact: true }).click();
    }
    await expect(banner.getByRole("button", { name: "Continue cherry-pick" })).toBeEnabled();
    await banner.getByRole("button", { name: "Continue cherry-pick" }).click();

    await expect(banner).toHaveCount(0);
    await expect(resolver).toHaveCount(0);
    expect(existsSync(join(repo, ".git", "CHERRY_PICK_HEAD"))).toBe(false);
    expect(ws.git(repo, "rev-parse", "HEAD~1")).toBe(tip);
    expect(ws.git(repo, "log", "-1", "--format=%s")).toBe("Remote two");
    expect(ws.git(repo, "status", "--porcelain")).toBe("");
  });
}

test("revenir-en-arriere CA-18, proteger-l-identite CA-16 : identité non conforme, Cherry-pick et Revert restent actifs et sont refusés par un seul Toast d'identité, rien n'est créé ; corrigée, les refus ordinaires reviennent", async ({
  page,
}) => {
  const repo = await openBehind(page);
  ws.setLocalConfig(repo, "user.email", "perso@example.org");
  // Des modifications non commitées : le refus d'identité passe avant « Commit or stash your changes… ».
  // Écrites avant l'ouverture : la ligne WIP est alors sélectionnée d'emblée et son panneau affiché.
  appendFileSync(join(repo, ws.git(repo, "ls-files").split("\n")[0]), "dirty\n");
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  const tip = ws.git(repo, "rev-parse", "HEAD");
  const status = ws.git(repo, "status", "--porcelain");

  for (const name of ["Cherry-pick", "Revert"]) {
    await graphRow(page, "Remote one").click({ button: "right" });
    await expect(menuItem(page, name)).not.toHaveAttribute("aria-disabled", "true");
    await expect(menuItem(page, name)).toHaveText(name);
    await menuItem(page, name).click();
    await expect(toasts(page)).toHaveCount(1);
    await expect(toasts(page)).toContainText("Identity does not match profile Work.");
    await expect(toasts(page).getByRole("button", { name: "Details" })).toHaveCount(0);
    await toasts(page).getByRole("button", { name: "Close notification" }).click();
    await expect(toasts(page)).toHaveCount(0);
  }

  // Au clavier : Entrée sur l'entrée focalisée.
  await graphRow(page, "Remote one").click({ button: "right" });
  await menuItem(page, "Cherry-pick").focus();
  await page.keyboard.press("Enter");
  await expect(toasts(page)).toHaveCount(1);
  await expect(toasts(page)).toContainText("Identity does not match profile Work.");

  expect(ws.git(repo, "rev-parse", "HEAD")).toBe(tip);
  expect(ws.git(repo, "status", "--porcelain")).toBe(status);
  expect(existsSync(join(repo, ".git", "CHERRY_PICK_HEAD"))).toBe(false);
  expect(existsSync(join(repo, ".git", "REVERT_HEAD"))).toBe(false);

  // Identité corrigée : le refus ordinaire revient.
  await toasts(page).getByRole("button", { name: "Close notification" }).click();
  await expect(toasts(page)).toHaveCount(0);
  await expect(page.getByRole("menu")).toHaveCount(0);
  const fix = page
    .getByRole("region", { name: "Working changes" })
    .getByRole("button", { name: "Fix repository identity" });
  await expect(fix).toBeVisible();
  await expect(fix).toBeEnabled();
  await fix.click();
  await expect(fix).toHaveCount(0);
  await expect(toasts(page)).toHaveCount(0);
  await graphRow(page, "Remote one").click({ button: "right" });
  await menuItem(page, "Cherry-pick").click();
  await expect(toasts(page)).toHaveCount(1);
  await expect(toasts(page)).toContainText("Commit or stash your changes before cherry-picking.");
});
