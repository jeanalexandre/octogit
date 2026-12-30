import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { FIXTURE_IDENTITY, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const row = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
/** Messages bruts des trois derniers commits, du plus récent au plus ancien. */
const messages = (repo: string) =>
  [0, 1, 2].map((n) => ws.git(repo, "log", "-1", "--format=%B", `HEAD~${n}`));

/** Dépôt conforme et propre dont les trois derniers commits portent un code gitmoji. */
async function open(page: Page) {
  const repo = ws.repo("simple");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  const author = { name: FIXTURE_IDENTITY.userName, email: FIXTURE_IDENTITY.userEmail };
  const commits = [
    ":bug: fix the token check\n\nSee :memo: too.",
    ":art: tidy",
    ":t-rex: keep the old API",
  ];
  for (const [i, message] of commits.entries()) {
    writeFileSync(join(repo, `${i}.txt`), message);
    ws.stage(repo, `${i}.txt`);
    ws.commitAs(repo, message, author);
  }
  ws.rememberLastRepository(repo);
  await page.goto(ws.url);
  await expect(row(page, "🦖 keep the old API")).toBeVisible();
  return repo;
}

test("explorer-l-historique CA-70, CA-72 : les codes se lisent en emoji dans le graphe et CommitDetail, la recherche lit le message brut", async ({
  page,
}) => {
  await open(page);
  await row(page, "🐛 fix the token check").click();
  const detail = page.getByRole("region", { name: "Commit detail" });
  await expect(detail.getByRole("heading", { name: "🐛 fix the token check" })).toBeVisible();
  await expect(detail.getByText("See 📝 too.")).toBeVisible();
  await page.getByRole("searchbox", { name: "Search history" }).fill(":bug:");
  await expect(page.locator("[data-search-count]")).toHaveText("1 / 1");
  await expect(page.locator("[data-match]")).toContainText("🐛 fix the token check");
});

test("preparer-un-commit CA-53 : un amend garde le code dans le message enregistré par Git", async ({
  page,
}) => {
  const repo = await open(page);
  const detail = page.getByRole("region", { name: "Commit detail" });
  await expect(detail.getByRole("textbox", { name: "Summary" })).toHaveValue(
    ":t-rex: keep the old API",
  );
  await detail.getByRole("textbox", { name: "Description" }).fill("For :bug: hunters.");
  await detail.getByRole("button", { name: /^Amend/ }).click();
  await expect.poll(() => messages(repo)[0]).toBe(":t-rex: keep the old API\n\nFor :bug: hunters.");
  await expect(row(page, "🦖 keep the old API")).toBeVisible();
});

test("nettoyer-une-branche CA-28 : un rebase interactif garde les codes des commits gardés, déplacés ou réécrits", async ({
  page,
}) => {
  const repo = await open(page);
  await row(page, "🐛 fix the token check").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Interactive rebase from here" }).click();
  await page.getByRole("combobox", { name: "Action for 🎨 tidy" }).selectOption("reword");
  const field = page.getByRole("textbox", { name: "New message" });
  await expect(field).toHaveValue(":art: tidy");
  await field.fill(":art: tidy up");
  await page.getByRole("button", { name: "Move 🦖 keep the old API up" }).click();
  await page.getByRole("button", { name: "Start rebase" }).click();
  await expect(page.getByText(/Rebase complete/)).toBeVisible();
  expect(messages(repo)).toEqual([
    ":art: tidy up",
    ":t-rex: keep the old API",
    ":bug: fix the token check\n\nSee :memo: too.",
  ]);
});
