import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { FIXTURE_IDENTITY, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const sidebar = (page: Page) => page.getByRole("navigation", { name: "Branches" });
const branch = (page: Page, name: string) => sidebar(page).locator(`[data-ref-name="${name}"]`);
const rows = (page: Page) => page.locator('[role="listitem"]:has([data-band])');
const row = (page: Page, summary: string) => rows(page).filter({ hasText: summary });
const label = (page: Page, summary: string, name: string) =>
  row(page, summary).locator("[data-ref]").filter({ hasText: name });

// Aucun événement `focus` : la fenêtre reste au premier plan, seul le cœur annonce le changement.
for (const open of ["my-repo", "slot-1"])
  test(`explorer-l-historique CA-93 : une branche, un tag ou une origin/… changés au terminal se voient sans geste (${open} ouvert)`, async ({
    page,
  }) => {
    const repo = ws.repo("worktrees");
    ws.attachWork(repo, FIXTURE_IDENTITY);
    ws.rememberRecent([repo]);
    await page.goto(ws.url);
    const worktree = sidebar(page).locator(`[data-worktree$="/${open}"]`);
    if (open !== "my-repo") await worktree.dblclick();
    await expect(worktree).toHaveAttribute("aria-current", "true");

    // La surveillance est active dès que l'arbre est lu : la ligne WIP le dit.
    writeFileSync(join(open === "my-repo" ? repo : join(`${repo}-slots`, open), "new.txt"), "x\n");
    await expect(page.getByRole("button", { name: /^WIP/ })).toBeVisible();

    // Le cas de l'issue : la branche d'un worktree retiré.
    await expect(branch(page, "chore/ten")).toBeVisible();
    ws.git(repo, "worktree", "remove", join(`${repo}-slots`, "slot-10"));
    await expect(sidebar(page).getByText("slot-10")).toHaveCount(0);
    ws.git(repo, "branch", "-D", "chore/ten");
    await expect(branch(page, "chore/ten")).toHaveCount(0, { timeout: 1000 });
    await expect(page.locator("[data-ref]").filter({ hasText: "chore/ten" })).toHaveCount(0);

    ws.git(repo, "branch", "topic", "main~1");
    await expect(branch(page, "topic")).toBeVisible();
    await expect(label(page, "Main work", "topic")).toBeVisible();
    ws.git(repo, "branch", "-f", "topic", "main~2");
    await expect(label(page, "Fix parser bug", "topic")).toBeVisible();
    await expect(label(page, "Main work", "topic")).toHaveCount(0);

    ws.git(repo, "tag", "v9", "main~1");
    await expect(label(page, "Main work", "v9")).toBeVisible();
    ws.git(repo, "tag", "-d", "v9");
    await expect(label(page, "Main work", "v9")).toHaveCount(0);

    ws.git(ws.originOf(repo), "branch", "elsewhere", "main~1");
    ws.git(repo, "fetch", "-q", "origin");
    await expect(branch(page, "origin/elsewhere")).toBeVisible();
  });
