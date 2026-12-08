import { existsSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { FIXTURE_IDENTITY, isOnTop, toasts, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const sizes = [
  { width: 1500, height: 900 },
  { width: 1920, height: 1080 },
];

const sidebar = (page: Page) => page.getByRole("navigation", { name: "Branches" });
const section = (page: Page, index: number) => sidebar(page).locator(".items").nth(index);
const graphRow = (page: Page, summary: string) =>
  page.locator('[role="listitem"]').filter({ hasText: summary }).first();
const menuItem = (page: Page, name: string) => page.getByRole("menuitem", { name, exact: true });
const details = (page: Page) => page.getByRole("button", { name: "Details", exact: true });
const banner = (page: Page) => page.getByRole("region", { name: "Operation in progress" });

/** Le fetch automatique d'ouverture échoue aussi avec un faux `ssh` qui refuse : son Toast (S-81) se ferme avant le geste testé. */
const closeAutoFetchToast = async (page: Page) => {
  const toast = toasts(page);
  await expect(toast).toHaveCount(1);
  await expect(toast).toContainText("Fetch failed:");
  await toast.getByRole("button", { name: "Close notification" }).click();
  await expect(toast).toHaveCount(0);
};

/** Branches, HEAD et arbre de travail : ce qu'un refus ne doit pas changer. */
const state = (repo: string) =>
  [
    ws.git(repo, "for-each-ref", "--format=%(refname) %(objectname)"),
    ws.git(repo, "rev-parse", "HEAD"),
    ws.git(repo, "status", "--porcelain"),
  ].join("\n");

const CAROL = ["-c", "user.name=Carol Dev", "-c", "user.email=carol@example.com"];

/** `develop` courante, contient `feature/profiles` ; avec `extra`, `feature/profiles` reçoit `extra1.txt` (poussé). */
async function openForcePush(page: Page, extra: boolean) {
  const repo = ws.forcePushRepo("pushed");
  if (extra) {
    ws.git(repo, "checkout", "-q", "feature/profiles");
    writeFileSync(join(repo, "extra1.txt"), "one\n");
    ws.git(repo, "add", "extra1.txt");
    ws.git(repo, ...CAROL, "commit", "-q", "-m", "Profiles extra one");
    ws.git(repo, "push", "-q", "-u", "origin", "feature/profiles");
    ws.git(repo, "checkout", "-q", "develop");
  }
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(graphRow(page, "Local two")).toBeVisible();
  return repo;
}

for (const size of sizes) {
  test(`gerer-les-branches CA-22 : un checkout refusé par Git affiche une ligne, Details montre la sortie brute, rien n'a changé (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.clock.install();
    await page.setViewportSize(size);
    const repo = ws.repo("refs");
    ws.rememberLastRepository(repo);
    await page.goto(ws.url);
    await expect(sidebar(page).locator("h2", { hasText: "Local" })).toBeVisible();
    const before = state(repo);
    const lock = join(repo, ".git", "index.lock");
    writeFileSync(lock, "");

    await section(page, 0).getByRole("button", { name: "profiles" }).dblclick();

    const alert = toasts(page);
    await expect(alert).toHaveCount(1);
    await expect(alert).toContainText("Checkout failed: fatal: Unable to create");
    await expect(alert.locator("pre")).toHaveCount(0);
    await expect(page.locator("main.history p.error")).toHaveCount(0);
    await details(page).click();
    await expect(alert.locator("pre")).toContainText("index.lock");
    await expect(details(page)).toHaveAttribute("aria-expanded", "true");
    await page.clock.fastForward(12_000);
    await expect(toasts(page)).toHaveCount(1);
    unlinkSync(lock);
    expect(state(repo)).toBe(before);
    expect(ws.git(repo, "branch", "--show-current")).toBe("develop");
  });
}

/** `branch-delete` ouvert, `develop` courante ; un fichier `.lock` sur une référence fait refuser l'écriture par Git. */
async function openBranchRepo(page: Page) {
  await page.clock.install();
  const repo = ws.repo("branch-delete");
  ws.rememberLastRepository(repo);
  await page.goto(ws.url);
  await expect(graphRow(page, "Signed work")).toBeVisible();
  return repo;
}

/** CA-22 : un `Toast` d'erreur d'une ligne, Details montre la sortie brute, encore là 12 s après, rien ailleurs. */
async function expectGitRefusal(page: Page, raw: string) {
  const alert = toasts(page);
  await expect(alert).toHaveCount(1);
  await expect(alert.locator("pre")).toHaveCount(0);
  await expect(alert.locator(".message")).toContainText("Branch operation failed:");
  await details(page).click();
  await expect(alert.locator("pre")).toContainText(raw);
  await page.clock.fastForward(12_000);
  await expect(toasts(page)).toHaveCount(1);
  await expect(page.locator("main.history p.error")).toHaveCount(0);
  await expect(sidebar(page).locator("p.error, [role='alert']")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Commit detail" }).locator(".error")).toHaveCount(
    0,
  );
}

test("gerer-les-branches CA-22 : une création refusée par Git est un Toast d'une ligne avec Details, rien n'a changé", async ({
  page,
}) => {
  const repo = await openBranchRepo(page);
  const before = state(repo);
  writeFileSync(join(repo, ".git", "refs", "heads", "fresh.lock"), "");

  await page.getByRole("button", { name: "Branch", exact: true }).click();
  await page.getByRole("textbox", { name: "Branch name" }).fill("fresh");
  await page.keyboard.press("Enter");

  await expectGitRefusal(page, "fresh.lock");
  unlinkSync(join(repo, ".git", "refs", "heads", "fresh.lock"));
  expect(state(repo)).toBe(before);
  expect(ws.git(repo, "branch", "--show-current")).toBe("develop");
});

test("gerer-les-branches CA-22 : un Rename refusé par Git est un Toast d'une ligne avec Details, rien n'a changé", async ({
  page,
}) => {
  const repo = await openBranchRepo(page);
  const before = state(repo);
  writeFileSync(join(repo, ".git", "refs", "heads", "lanes2.lock"), "");

  await section(page, 0)
    .getByRole("button", { name: /^profiles/ })
    .click({ button: "right" });
  await menuItem(page, "Rename").click();
  await page.getByRole("textbox", { name: "Branch name" }).fill("lanes2");
  await page.keyboard.press("Enter");

  await expectGitRefusal(page, "lanes2.lock");
  unlinkSync(join(repo, ".git", "refs", "heads", "lanes2.lock"));
  expect(state(repo)).toBe(before);
});

test("nettoyer-une-branche CA-17 : un rebase interactif refusé par Git avant sa première étape est un Toast d'une ligne avec Details, aucune ligne dans l'écran, rien n'a changé", async ({
  page,
}) => {
  await page.clock.install();
  const repo = ws.repo("rebase-interactive");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  // Un hook pre-rebase qui refuse : Git s'arrête avant la première étape (sa sortie brute porte deux lignes).
  writeFileSync(
    join(repo, ".git", "hooks", "pre-rebase"),
    "#!/bin/sh\necho 'pre-rebase: refused by the test hook' >&2\nexit 1\n",
    { mode: 0o755 },
  );
  ws.rememberLastRepository(repo);
  await page.goto(ws.url);
  await expect(graphRow(page, "Add profile list")).toBeVisible();
  const before = state(repo);
  const log = ws.git(repo, "log", "--all", "--format=%H %s");

  await graphRow(page, "Add profile model").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Interactive rebase from here" }).click();
  await page.getByRole("button", { name: "Start rebase" }).click();

  const alert = toasts(page);
  await expect(alert).toHaveCount(1);
  await expect(alert.locator(".message")).toContainText("pre-rebase: refused by the test hook");
  await expect(alert.locator(".message")).not.toContainText("The pre-rebase hook refused");
  await expect(alert.locator("pre")).toHaveCount(0);
  await details(page).click();
  await expect(alert.locator("pre")).toContainText("The pre-rebase hook refused to rebase.");
  await page.clock.fastForward(12_000);
  await expect(toasts(page)).toHaveCount(1);
  // Aucune ligne de message dans l'écran, qui reste ouvert, Start rebase utilisable.
  const rebase = page.getByRole("region", { name: "Interactive rebase" });
  await expect(rebase).toBeVisible();
  await expect(rebase.getByRole("alert")).toHaveCount(0);
  await expect(rebase.getByText("pre-rebase: refused by the test hook")).toHaveCount(0);
  await expect(rebase.getByText(/Rebase complete/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Start rebase" })).not.toHaveAttribute(
    "aria-disabled",
    "true",
  );
  expect(state(repo)).toBe(before);
  expect(ws.git(repo, "log", "--all", "--format=%H %s")).toBe(log);
  expect(existsSync(join(repo, ".git", "rebase-merge"))).toBe(false);
  expect(existsSync(join(repo, ".git", "rebase-apply"))).toBe(false);
});

test("gerer-les-branches CA-22 : un « Delete local » refusé par Git est un Toast d'une ligne avec Details, rien n'a changé", async ({
  page,
}) => {
  const repo = await openBranchRepo(page);
  const before = state(repo);
  const lock = join(repo, ".git", "refs", "heads", "feature", "profiles.lock");
  writeFileSync(lock, "");

  await section(page, 0)
    .getByRole("button", { name: /^profiles/ })
    .click({ button: "right" });
  await page.getByRole("menuitem", { name: /Delete local/ }).click();

  await expectGitRefusal(page, "profiles.lock");
  unlinkSync(lock);
  expect(state(repo)).toBe(before);
});

test("integrer-une-branche CA-15 : un merge refusé pour un fichier non suivi affiche une ligne et Details, aucune opération ne reste en cours", async ({
  page,
}) => {
  await page.clock.install();
  const repo = await openForcePush(page, true);
  writeFileSync(join(repo, "extra1.txt"), "mine\n");
  const before = state(repo);

  await section(page, 0).getByRole("button", { name: "profiles" }).click({ button: "right" });
  await menuItem(page, "Merge feature/profiles into develop").click();

  await expect(toasts(page)).toHaveCount(1);
  await expect(details(page)).toBeVisible();
  await expect(toasts(page).first().locator(".message")).toContainText("Merge failed: ");
  await expect(page.locator("main.history p.error")).toHaveCount(0);
  await details(page).click();
  await expect(page.locator("pre").filter({ hasText: "extra1.txt" })).toBeVisible();
  await page.clock.fastForward(12_000);
  await expect(toasts(page)).toHaveCount(1);
  await expect(banner(page)).toHaveCount(0);
  expect(existsSync(join(repo, ".git", "MERGE_HEAD"))).toBe(false);
  expect(state(repo)).toBe(before);
});

test("integrer-une-branche CA-15 : un rebase refusé pour un fichier non suivi affiche une ligne et Details, aucune opération ne reste en cours", async ({
  page,
}) => {
  await page.clock.install();
  const repo = await openForcePush(page, true);
  writeFileSync(join(repo, "extra1.txt"), "mine\n");
  const before = state(repo);

  await section(page, 0).getByRole("button", { name: "profiles" }).click({ button: "right" });
  await menuItem(page, "Rebase develop onto feature/profiles").click();

  await expect(toasts(page)).toHaveCount(1);
  await expect(details(page)).toBeVisible();
  await expect(toasts(page).first().locator(".message")).toContainText("Rebase failed: ");
  await expect(page.locator("main.history p.error")).toHaveCount(0);
  await details(page).click();
  await expect(page.locator("pre").filter({ hasText: "extra1.txt" })).toBeVisible();
  await page.clock.fastForward(12_000);
  await expect(toasts(page)).toHaveCount(1);
  await expect(banner(page)).toHaveCount(0);
  expect(existsSync(join(repo, ".git", "rebase-merge"))).toBe(false);
  expect(existsSync(join(repo, ".git", "rebase-apply"))).toBe(false);
  expect(state(repo)).toBe(before);
});

/** Dépôt `pull behind` rattaché à Work : `develop` courante ; `setup` ajoute ses commits avant l'ouverture. */
async function openPick(page: Page, setup: (repo: string) => void) {
  const repo = ws.pullRepo("behind");
  ws.attachWork(repo, { userName: "Jag Work", userEmail: "jag@work.fr" });
  setup(repo);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(graphRow(page, "Remote one")).toBeVisible();
  return repo;
}

function commitFile(repo: string, file: string, message: string, remove = false) {
  if (remove) ws.git(repo, "rm", "-q", file);
  else {
    writeFileSync(join(repo, file), `${message}\n`);
    ws.git(repo, "add", file);
  }
  ws.git(repo, ...CAROL, "commit", "-q", "-m", message);
}

test("revenir-en-arriere CA-8 : un cherry-pick refusé pour un fichier non suivi affiche Cherry-pick failed: une ligne et Details, aucune opération ne reste en cours", async ({
  page,
}) => {
  await page.clock.install();
  const repo = await openPick(page, (r) => {
    ws.git(r, "checkout", "-q", "-b", "pick-src");
    commitFile(r, "picked.txt", "Add picked");
    ws.git(r, "checkout", "-q", "develop");
    writeFileSync(join(r, "picked.txt"), "mine\n");
  });
  await expect(graphRow(page, "Add picked")).toBeVisible();
  const before = state(repo);

  await graphRow(page, "Add picked").click({ button: "right" });
  await menuItem(page, "Cherry-pick").click();

  const alert = toasts(page);
  await expect(alert).toHaveCount(1);
  await expect(alert.locator(".message")).toContainText("Cherry-pick failed: ");
  await expect(alert.locator("pre")).toHaveCount(0);
  await expect(page.locator("main.history p.error")).toHaveCount(0);
  await details(page).click();
  await expect(alert.locator("pre")).toContainText("picked.txt");
  await page.clock.fastForward(12_000);
  await expect(toasts(page)).toHaveCount(1);
  await expect(banner(page)).toHaveCount(0);
  expect(existsSync(join(repo, ".git", "CHERRY_PICK_HEAD"))).toBe(false);
  expect(state(repo)).toBe(before);
});

test("revenir-en-arriere CA-8 : un revert refusé pour un fichier non suivi affiche Revert failed: une ligne et Details, aucune opération ne reste en cours", async ({
  page,
}) => {
  await page.clock.install();
  const repo = await openPick(page, (r) => {
    commitFile(r, "gone.txt", "Add gone");
    commitFile(r, "gone.txt", "Remove gone", true);
    writeFileSync(join(r, "gone.txt"), "mine\n");
  });
  await expect(graphRow(page, "Remove gone")).toBeVisible();
  const before = state(repo);

  await graphRow(page, "Remove gone").click({ button: "right" });
  await menuItem(page, "Revert").click();

  const alert = toasts(page);
  await expect(alert).toHaveCount(1);
  await expect(alert.locator(".message")).toContainText("Revert failed: ");
  await expect(alert.locator("pre")).toHaveCount(0);
  await expect(page.locator("main.history p.error")).toHaveCount(0);
  await details(page).click();
  await expect(alert.locator("pre")).toContainText("gone.txt");
  await page.clock.fastForward(12_000);
  await expect(toasts(page)).toHaveCount(1);
  await expect(banner(page)).toHaveCount(0);
  expect(existsSync(join(repo, ".git", "REVERT_HEAD"))).toBe(false);
  expect(state(repo)).toBe(before);
});

test("synchroniser CA-20 : un Fetch All refusé (clé refusée) affiche la raison d'une ligne, Details montre la sortie brute de Git", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  ws.setOrigin(repo, "git@github.com:org/app.git");
  ws.rememberLastRepository(repo);
  await page.goto(ws.urlWith({ fake_ssh_mode: "denied", fetch_interval_ms: "3600000" }));
  await expect(sidebar(page).locator("h2", { hasText: "Local" })).toBeVisible();
  await closeAutoFetchToast(page);
  const before = state(repo);

  await page
    .getByRole("group", { name: "Synchronize" })
    .getByRole("button", { name: "Fetch", exact: true })
    .click();

  // Le résultat de Fetch All est un `Toast` (S-77), plus un message près du bouton.
  const alert = page.getByRole("list", { name: "Notifications" }).getByRole("listitem");
  await expect(alert).toContainText("Fetch failed: git@github.com: Permission denied (publickey).");
  await expect(alert).not.toContainText("Could not read from remote repository");
  await expect(alert).toHaveAttribute("data-type", "error");
  await details(page).click();
  await expect(alert.locator("pre")).toContainText("fatal: Could not read from remote repository.");
  expect(state(repo)).toBe(before);
});

test("synchroniser CA-20, CA-29 : un Pull refusé (clé refusée) est un Toast d'erreur d'une ligne avec Details, encore là 12 s après, rien n'a changé", async ({
  page,
}) => {
  await page.clock.install();
  const repo = ws.pullRepo("behind");
  ws.setOrigin(repo, "git@github.com:org/app.git");
  ws.rememberSyncAction("pull_ff_only");
  ws.rememberLastRepository(repo);
  await page.goto(ws.urlWith({ fake_ssh_mode: "denied", fetch_interval_ms: "3600000" }));
  await expect(sidebar(page).locator("h2", { hasText: "Local" })).toBeVisible();
  await closeAutoFetchToast(page);
  const before = state(repo);

  await page
    .getByRole("group", { name: "Synchronize" })
    .getByRole("button", { name: "Pull", exact: true })
    .click();

  const toast = toasts(page);
  await expect(toast).toHaveCount(1);
  await expect(toast).toContainText("Permission denied (publickey).");
  await expect(toast).not.toContainText("Could not read from remote repository");
  // Un refus de clé n'est pas une coupure : `Toast` d'erreur (croix dans un cercle), pas hors ligne.
  await expect(toast).toHaveAttribute("data-type", "error");
  await toast.getByRole("button", { name: "Details" }).click();
  await expect(toast.locator("pre")).toContainText("fatal: Could not read from remote repository.");
  await page.clock.fastForward(12_000);
  await expect(toasts(page)).toHaveCount(1);
  expect(state(repo)).toBe(before);
});

test("synchroniser CA-20 : un Push refusé (clé refusée) est un Toast d'erreur d'une ligne avec Details, rien n'a changé", async ({
  page,
}) => {
  const repo = ws.pushRepo("ahead");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.setOrigin(repo, "git@github.com:org/app.git");
  ws.rememberLastRepository(repo);
  await page.goto(ws.urlWith({ fake_ssh_mode: "denied", fetch_interval_ms: "3600000" }));
  await expect(sidebar(page).locator("h2", { hasText: "Local" })).toBeVisible();
  await closeAutoFetchToast(page);
  const before = state(repo);

  await page.getByRole("button", { name: "Push", exact: true }).click();

  const toast = toasts(page);
  await expect(toast).toHaveCount(1);
  await expect(toast).toContainText("Permission denied (publickey).");
  await expect(toast).not.toContainText("Could not read from remote repository");
  // Un refus de clé n'est pas une coupure : `Toast` d'erreur (croix dans un cercle), pas hors ligne.
  await expect(toast).toHaveAttribute("data-type", "error");
  await toast.getByRole("button", { name: "Details" }).click();
  await expect(toast.locator("pre")).toContainText("fatal: Could not read from remote repository.");
  expect(state(repo)).toBe(before);
});

/** `Toast` hors ligne : barre `warning`, icône de réseau coupé, sortie brute derrière « Details ». */
const expectOfflineToast = async (page: Page, gesture: string) => {
  const toast = toasts(page);
  await expect(toast).toHaveCount(1);
  await expect(toast).toHaveAttribute("data-type", "offline");
  await expect(toast.locator(".icon svg")).toHaveClass(/lucide-wifi-off/);
  await expect(toast.locator(".message")).toContainText(`${gesture} failed: `);
  await toast.getByRole("button", { name: "Details" }).click();
  await expect(toast.locator("pre")).toContainText("Could not resolve hostname");
};

test("synchroniser CA-20 : un Fetch All faute de réseau est un Toast hors ligne avec Details, rien n'a changé", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  ws.setOrigin(repo, "git@github.com:org/app.git");
  ws.rememberLastRepository(repo);
  await page.goto(ws.urlWith({ fake_ssh_mode: "offline", fetch_interval_ms: "3600000" }));
  await expect(sidebar(page).locator("h2", { hasText: "Local" })).toBeVisible();
  await closeAutoFetchToast(page);
  const before = state(repo);

  await page
    .getByRole("group", { name: "Synchronize" })
    .getByRole("button", { name: "Fetch", exact: true })
    .click();

  await expectOfflineToast(page, "Fetch");
  expect(state(repo)).toBe(before);
});

test("synchroniser CA-20 : un Pull faute de réseau est un Toast hors ligne avec Details, encore là 12 s après, rien n'a changé", async ({
  page,
}) => {
  await page.clock.install();
  const repo = ws.pullRepo("behind");
  ws.setOrigin(repo, "git@github.com:org/app.git");
  ws.rememberSyncAction("pull_ff_only");
  ws.rememberLastRepository(repo);
  await page.goto(ws.urlWith({ fake_ssh_mode: "offline", fetch_interval_ms: "3600000" }));
  await expect(sidebar(page).locator("h2", { hasText: "Local" })).toBeVisible();
  await closeAutoFetchToast(page);
  const before = state(repo);

  await page
    .getByRole("group", { name: "Synchronize" })
    .getByRole("button", { name: "Pull", exact: true })
    .click();

  await expectOfflineToast(page, "Pull");
  await page.clock.fastForward(12_000);
  await expect(toasts(page)).toHaveCount(1);
  expect(state(repo)).toBe(before);
});

test("synchroniser CA-20 : un Push faute de réseau est un Toast hors ligne avec Details, rien n'a changé", async ({
  page,
}) => {
  const repo = ws.pushRepo("ahead");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberRecent([repo]);
  ws.setOrigin(repo, "git@github.com:org/app.git");
  ws.rememberLastRepository(repo);
  await page.goto(ws.urlWith({ fake_ssh_mode: "offline", fetch_interval_ms: "3600000" }));
  await expect(sidebar(page).locator("h2", { hasText: "Local" })).toBeVisible();
  await closeAutoFetchToast(page);
  const before = state(repo);

  await page.getByRole("button", { name: "Push", exact: true }).click();

  await expectOfflineToast(page, "Push");
  expect(state(repo)).toBe(before);
});

test("resoudre-les-conflits CA-22 : un Mark as resolved refusé par Git est un Toast d'erreur, encore là 12 s après, fermé par son bouton ; le fichier reste dans Conflicted, sans alerte", async ({
  page,
}) => {
  await page.clock.install();
  const repo = ws.repo("conflict-merge");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(graphRow(page, "Develop settings")).toBeVisible();
  await section(page, 0).getByRole("button", { name: "develop" }).click({ button: "right" });
  await menuItem(page, "Merge develop into feature/profiles").click();
  const resolver = page.getByRole("region", { name: "Resolve conflicts" });
  await expect(resolver).toBeVisible();
  await resolver.getByRole("button", { name: "Take all theirs", exact: true }).click();
  const lock = join(repo, ".git", "index.lock");
  writeFileSync(lock, "");

  await resolver.getByRole("button", { name: "Mark as resolved", exact: true }).click();

  const failure = toasts(page);
  await expect(failure).toHaveCount(1);
  await expect(failure).toContainText("cannot stage notes.txt");
  await expect(resolver.getByRole("alert")).toHaveCount(0);
  await expect(banner(page).getByRole("alert")).toHaveCount(0);
  await expect(resolver.getByText("Conflicted · 2")).toBeVisible();
  await page.clock.fastForward(12_000);
  await expect(failure).toHaveCount(1);
  unlinkSync(lock);
  await failure.getByRole("button", { name: "Close notification" }).click();
  await expect(failure).toHaveCount(0);
});

test("resoudre-les-conflits CA-12, CA-23 : un Continue refusé par Git est un Toast d'erreur avec Details, encore là 12 s après, fermé par son bouton ; le bandeau reste, sans ligne ni autre Toast", async ({
  page,
}) => {
  await page.clock.install();
  const repo = ws.repo("conflict-merge");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(graphRow(page, "Develop settings")).toBeVisible();
  await section(page, 0).getByRole("button", { name: "develop" }).click({ button: "right" });
  await menuItem(page, "Merge develop into feature/profiles").click();
  const resolver = page.getByRole("region", { name: "Resolve conflicts" });
  await expect(resolver).toBeVisible();
  for (const count of [1, 2]) {
    await resolver.getByRole("button", { name: "Take all theirs", exact: true }).click();
    await resolver.getByRole("button", { name: "Mark as resolved", exact: true }).click();
    await expect(resolver.getByText(`Resolved · ${count}`)).toBeVisible();
  }
  // Aucun Toast tant que Git n'a rien refusé : les gestes réussis et l'arrêt sur conflit n'en émettent pas.
  await expect(toasts(page)).toHaveCount(0);
  const lock = join(repo, ".git", "index.lock");
  writeFileSync(lock, "");
  const mergeHead = ws.git(repo, "rev-parse", "MERGE_HEAD");

  await banner(page).getByRole("button", { name: "Continue merge", exact: true }).click();

  const failure = toasts(page);
  await expect(failure).toHaveCount(1);
  await expect(failure).toContainText("Continue failed.");
  await expect(failure).toContainText("Repository left as is. Resolve, then Continue again.");
  await failure.getByRole("button", { name: "Details" }).click();
  await expect(failure.locator("pre")).toContainText("index.lock");
  await expect(banner(page)).toBeVisible();
  await expect(banner(page).getByRole("alert")).toHaveCount(0);
  await expect(resolver.getByRole("alert")).toHaveCount(0);
  await page.clock.fastForward(12_000);
  await expect(failure).toHaveCount(1);
  expect(await isOnTop(resolver.getByText("Resolved · 2"))).toBe(true);
  await banner(page).getByRole("button", { name: "Back to graph" }).click();
  const fetchAll = page
    .getByRole("group", { name: "Synchronize" })
    .getByRole("button", { name: "Fetch", exact: true });
  await expect(fetchAll).toBeVisible();
  expect(await isOnTop(fetchAll)).toBe(true);
  expect(await isOnTop(page.getByRole("button", { name: /^Switch branch/ }))).toBe(true);
  unlinkSync(lock);
  expect(ws.git(repo, "rev-parse", "MERGE_HEAD")).toBe(mergeHead);
  expect(existsSync(join(repo, ".git", "MERGE_HEAD"))).toBe(true);
  expect(ws.git(repo, "rev-list", "--merges", "--count", "HEAD")).toBe("0");
  await failure.getByRole("button", { name: "Close notification" }).click();
  await expect(failure).toHaveCount(0);
});
