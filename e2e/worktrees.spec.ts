import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { FIXTURE_IDENTITY, focusRingProblem, toasts, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const sidebar = (page: Page) => page.getByRole("navigation", { name: "Branches" });
const heading = (page: Page) => sidebar(page).getByRole("heading", { name: /^Worktrees/ });
/** Lignes de la section Worktrees. */
const rows = (page: Page) => sidebar(page).locator("[data-worktree]");
const worktree = (page: Page, name: string) =>
  rows(page).filter({ has: page.getByText(name, { exact: true }) });
/** Étiquette du graphe au nom `name`. */
const label = (page: Page, name: string) =>
  page.locator("[data-ref]").filter({ has: page.getByText(name, { exact: true }) });
const branch = (page: Page, name: string) => sidebar(page).locator(`[data-ref-name="${name}"]`);
const entry = (page: Page, name: string) => page.getByRole("menuitem", { name, exact: true });
const detail = (page: Page) => page.getByRole("region", { name: "Commit detail" });
const changes = (page: Page) => page.getByRole("region", { name: "Working changes" });

const slot = (repo: string, name: string) => join(`${repo}-slots`, name);

/** Dépôt de `fixtures/worktrees.sh`, rattaché à un profil dont l'identité est celle de ses commits. */
async function open(page: Page): Promise<string> {
  const repo = ws.repo("worktrees");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await expect(heading(page)).toHaveText("Worktrees · 4");
  return repo;
}

/** Le worktree affiché : marqué dans la section, nommé par le sélecteur de dépôt. */
async function shows(page: Page, name: string) {
  await expect(worktree(page, name)).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
}

test("utiliser-les-worktrees CA-1, CA-2, CA-3 : la section suit Local, le graphe marque les branches occupées et les HEAD détachées", async ({
  page,
}) => {
  const repo = await open(page);
  await expect(sidebar(page).getByRole("heading", { level: 2 })).toHaveText([
    "Local · 3",
    "Worktrees · 4",
    "origin · 2",
    "Tags · 0",
    "Stashes · 0",
  ]);
  const detached = ws.git(slot(repo, "slot-2"), "rev-parse", "HEAD").slice(0, 7);
  await expect(rows(page)).toHaveText([
    /my-repo\s*main/,
    /slot-1\s*feature\/profiles/,
    new RegExp(`slot-2\\s*${detached}`),
    /slot-10\s*chore\/ten/,
  ]);
  await shows(page, "my-repo");
  await expect(worktree(page, "slot-1")).toHaveAttribute("title", /my-repo-slots\/slot-1$/);

  const icon = (name: string) => label(page, name).first().locator("[data-icon]").first();
  await expect(icon("feature/profiles")).toHaveAttribute("data-icon", "worktree");
  await expect(label(page, "feature/profiles").first()).toHaveAttribute(
    "title",
    "Checked out in worktree slot-1",
  );
  await expect(icon("main")).toHaveAttribute("data-icon", "current");
  await expect(icon("slot-2")).toHaveAttribute("data-icon", "worktree");
  await label(page, "slot-2").click({ button: "right" });
  await expect(page.getByRole("menuitem")).toHaveText(["Open worktree"]);
});

test("utiliser-les-worktrees CA-4, CA-8 : ouvrir un worktree montre sa branche et ses modifications, on revient au principal, qui se rouvre au relancement", async ({
  page,
}) => {
  const repo = await open(page);
  writeFileSync(join(slot(repo, "slot-1"), "slot-only.txt"), "x\n");
  await worktree(page, "slot-1").dblclick();
  await shows(page, "slot-1");
  await expect(page.getByRole("button", { name: "Switch branch: feature/profiles" })).toBeVisible();
  await page.getByRole("button", { name: /^WIP/ }).click();
  await expect(changes(page)).toContainText("slot-only.txt");

  // L'étiquette d'une HEAD détachée : son commit est sélectionné, son arbre est propre.
  await label(page, "slot-2").dblclick();
  await shows(page, "slot-2");
  await expect(page.getByRole("button", { name: "Switch branch: no branch" })).toBeVisible();
  await expect(detail(page)).toContainText("Detached work");
  await expect(page.getByRole("button", { name: /^WIP/ })).toHaveCount(0);

  await page.reload();
  await shows(page, "my-repo");
  expect(ws.readRepositoriesFile().recent?.map((r) => r.path)).toEqual([repo]);

  await worktree(page, "slot-10").click({ button: "right" });
  await entry(page, "Open worktree").click();
  await shows(page, "slot-10");
  await worktree(page, "my-repo").click({ button: "right" });
  await entry(page, "Open worktree").click();
  await shows(page, "my-repo");
});

test("utiliser-les-worktrees CA-4 : Commit, Stash, Fetch et Push dans un worktree lié", async ({
  page,
}) => {
  const repo = await open(page);
  const path = slot(repo, "slot-1");
  await worktree(page, "slot-1").dblclick();
  await shows(page, "slot-1");

  // Indexé au terminal : l'index d'un worktree lié est hors de son dossier, il est surveillé quand même.
  writeFileSync(join(path, "new.txt"), "new\n");
  await expect(page.getByRole("button", { name: /^WIP/ })).toBeVisible();
  await page.getByRole("button", { name: /^WIP/ }).click();
  ws.stage(path, "new.txt");
  await expect(changes(page)).toContainText("Staged · 1");
  await changes(page).getByLabel("Summary").fill("From the slot");
  await changes(page)
    .getByRole("button", { name: /^Commit/ })
    .click();
  await expect.poll(() => ws.git(path, "log", "-1", "--format=%s")).toBe("From the slot");
  await expect(page.getByLabel("Ahead and behind")).toContainText("↑2");

  writeFileSync(join(path, "new.txt"), "changed\n");
  await expect(page.getByRole("button", { name: /^WIP/ })).toBeVisible();
  await page.getByRole("button", { name: "Stash", exact: true }).click();
  await page.keyboard.press("Enter");
  await expect.poll(() => ws.git(path, "stash", "list")).not.toBe("");

  await page.getByRole("button", { name: "Fetch", exact: true }).click();
  await expect(toasts(page)).toContainText(["Fetched all remotes."]);
  await page.getByRole("button", { name: "Push", exact: true }).click();
  await expect(
    toasts(page).filter({ hasText: "Pushed feature/profiles to origin." }),
  ).toBeVisible();
  expect(ws.git(ws.originOf(repo), "log", "-1", "--format=%s", "feature/profiles")).toBe(
    "From the slot",
  );
  // Le worktree principal n'a pas bougé.
  expect(ws.git(repo, "status", "--porcelain")).toBe("");
});

test("utiliser-les-worktrees CA-5, CA-6 : les gestes de checkout d'une branche occupée ouvrent son worktree, rien ne la déplace ni ne la supprime", async ({
  page,
}) => {
  const repo = await open(page);
  const refs = () => ws.git(repo, "for-each-ref");
  const before = refs();
  const back = async () => {
    await shows(page, "slot-1");
    await worktree(page, "my-repo").dblclick();
    await shows(page, "my-repo");
  };
  await branch(page, "feature/profiles").dblclick();
  await back();
  await branch(page, "origin/feature/profiles").dblclick();
  await back();
  await label(page, "feature/profiles").first().dblclick();
  await back();
  await page.getByRole("button", { name: "Switch branch: main" }).click();
  await page.getByRole("option", { name: "feature/profiles", exact: true }).click();
  await back();
  await page.getByRole("button", { name: "Slot work" }).click();
  await detail(page).getByRole("button", { name: "Checkout" }).click();
  await back();

  await branch(page, "feature/profiles").click({ button: "right" });
  await expect(entry(page, "Checkout")).toHaveCount(0);
  await entry(page, "Delete local").hover();
  await expect(page.getByRole("tooltip")).toHaveText("Checked out in worktree slot-1.");
  await page.keyboard.press("Escape");

  await branch(page, "feature/profiles").click();
  await branch(page, "main").click({ button: "right" });
  await entry(page, "Merge main into feature/profiles").click();
  await expect(toasts(page)).toHaveText([/Checked out in worktree slot-1\./]);
  expect(refs()).toBe(before);
  expect(ws.git(repo, "branch", "--show-current")).toBe("main");
});

test("utiliser-les-worktrees CA-7 : un worktree garde le profil du dépôt principal, même ouvert par « Open folder… »", async ({
  page,
}) => {
  const repo = ws.repo("worktrees");
  ws.clearLocalIdentity(repo);
  ws.rememberProfiles([
    { name: "Main", rules: [{ kind: "path", pattern: repo }] },
    { name: "Slots", rules: [{ kind: "path", pattern: `${repo}-slots/**` }] },
  ]);
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await expect(page.getByRole("button", { name: "Main", exact: true })).toBeVisible();
  const config = ws.gitConfigBytes(repo);
  await worktree(page, "slot-1").dblclick();
  await shows(page, "slot-1");
  await expect(page.getByRole("button", { name: "Main", exact: true })).toBeVisible();

  await page.evaluate((path) => (window.__octogitChosenFolder = path), slot(repo, "slot-10"));
  await page.keyboard.press("ControlOrMeta+o");
  await shows(page, "slot-10");
  await expect(page.getByRole("button", { name: "Main", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(ws.gitConfigBytes(repo).equals(config)).toBe(true);
});

test("utiliser-les-worktrees CA-9, CA-10 : un worktree ajouté, retiré ou disparu se voit sans rouvrir le dépôt", async ({
  page,
}) => {
  const repo = await open(page);
  // La surveillance est active dès que l'arbre est lu : la ligne WIP le dit.
  writeFileSync(join(repo, "new.txt"), "x\n");
  await expect(page.getByRole("button", { name: /^WIP/ })).toBeVisible();
  ws.git(repo, "worktree", "add", "-q", "--detach", slot(repo, "added"), "main~2");
  await expect(worktree(page, "added")).toBeVisible();
  await expect(label(page, "added")).toHaveCount(1);
  ws.git(repo, "worktree", "remove", slot(repo, "added"));
  await expect(worktree(page, "added")).toHaveCount(0);

  // Le chemin affiché est celui que Git a écrit : sous macOS, le chemin réel du dossier temporaire.
  const gone = slot(repo, "slot-1");
  rmSync(gone, { recursive: true });
  expect(existsSync(gone)).toBe(false);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(worktree(page, "slot-1")).toHaveAttribute(
    "title",
    /^Folder not found: .*\/my-repo-slots\/slot-1$/,
  );
  // `force` : la ligne est `aria-disabled`, Playwright attendrait qu'elle ne le soit plus.
  await worktree(page, "slot-1").dblclick({ force: true });
  await expect(toasts(page)).toHaveText([/Folder not found: /]);
  await shows(page, "my-repo");
});

test("utiliser-les-worktrees CA-9, CA-10 : le worktree affiché, retiré ou supprimé au terminal, laisse la place au principal, sans écart d'identité", async ({
  page,
}) => {
  const repo = await open(page);
  const badge = page.getByRole("button", { name: "Work", exact: true });
  /** Ouvre `name` et attend que sa surveillance soit active : la ligne WIP le dit. */
  const openWatched = async (name: string) => {
    await worktree(page, name).dblclick();
    await shows(page, name);
    writeFileSync(join(slot(repo, name), "new.txt"), "x\n");
    await expect(page.getByRole("button", { name: /^WIP/ })).toBeVisible();
  };
  const backToMain = async (name: string) => {
    await shows(page, "my-repo");
    await expect(toasts(page)).toHaveText([new RegExp(`Folder not found: .*/${name}`)]);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(badge).toBeVisible();
    await expect(page.getByText(/identity mismatch|Fix repository identity/)).toHaveCount(0);
    await expect(toasts(page)).toHaveCount(1);
  };

  await openWatched("slot-10");
  ws.git(repo, "worktree", "remove", "--force", slot(repo, "slot-10"));
  await backToMain("slot-10");
  await expect(worktree(page, "slot-10")).toHaveCount(0);
  await toasts(page).getByRole("button", { name: "Close notification" }).click();
  await expect(toasts(page)).toHaveCount(0);

  await openWatched("slot-1");
  rmSync(slot(repo, "slot-1"), { recursive: true });
  await backToMain("slot-1");
  await expect(worktree(page, "slot-1")).toHaveAttribute("aria-disabled", "true");
});

test("utiliser-les-worktrees CA-10 : la section, l'étiquette et le menu s'utilisent au clavier", async ({
  page,
}) => {
  await open(page);
  await worktree(page, "my-repo").focus();
  await page.keyboard.press("Tab");
  await expect(worktree(page, "slot-1")).toBeFocused();
  expect(await focusRingProblem(page)).toBeNull();
  await page.keyboard.press("Enter");
  await shows(page, "slot-1");
  await worktree(page, "my-repo").focus();
  await page.keyboard.press("Shift+F10");
  await expect(entry(page, "Open worktree")).toBeFocused();
  await page.keyboard.press("Enter");
  await shows(page, "my-repo");

  const group = page.getByRole("group", { name: "Refs: slot-2 (detached worktree)" });
  await group.focus();
  await page.keyboard.press("Enter");
  await shows(page, "slot-2");
});

test("utiliser-les-worktrees CA-10 : sur une ligne à plusieurs étiquettes, Tab mène à celle du worktree", async ({
  page,
}) => {
  const repo = ws.repo("worktrees");
  ws.git(repo, "worktree", "add", "-q", "--detach", slot(repo, "beside"), "main");
  ws.rememberRecent([repo]);
  await page.goto(ws.url);
  await page.getByRole("group", { name: /^Refs: main/ }).focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "beside" }).and(page.locator("[data-ref]")),
  ).toBeFocused();
  expect(await focusRingProblem(page)).toBeNull();
  await page.keyboard.press("Enter");
  await shows(page, "beside");
});
