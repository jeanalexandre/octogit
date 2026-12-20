import { expect, test, type Page } from "@playwright/test";
import { rmSync } from "node:fs";
import { Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const systems = [
  {
    os: "windows" as const,
    button: "Download Git for Windows",
    address: "https://git-scm.com/download/win",
    other: /Linux|Mac|Apple|Command Line Tools|xcode-select/i,
  },
  {
    os: "linux" as const,
    button: "Open Git for Linux instructions",
    address: "https://git-scm.com/download/linux",
    other: /Windows|Mac|Apple|Command Line Tools|xcode-select/i,
  },
];

async function expectGitNotFound(page: Page, button: string, other: RegExp) {
  await expect(page.getByRole("heading", { name: "Git not found" })).toBeVisible();
  await expect(
    page.getByText("Git is required. It is not installed on this system."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: button })).toBeVisible();
  await expect(page.getByRole("button")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Recent" })).toHaveCount(0);
  expect((await page.locator("body").innerText()).match(other)).toBeNull();
}

for (const { os, button, address, other } of systems) {
  test.describe(`${os} simulé`, () => {
    test(`CA-27 CA-28 : Git absent avec un dernier dépôt présent, l'état du système s'affiche, un clic ouvre la page, le second aussi, l'attente reste (${os})`, async ({
      page,
    }) => {
      ws.rememberLastRepository(ws.repo("simple"));
      await page.goto(ws.urlWithoutGitOn(os));
      await expectGitNotFound(page, button, other);
      await expect(page.getByText("Fix parser bug")).toHaveCount(0);
      await page.keyboard.press("Control+o");
      await page.keyboard.press("Control+Shift+c");
      await page.keyboard.press("Control+,");
      await expectGitNotFound(page, button, other);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(ws.openedPages()).toEqual([]);

      await page.getByRole("button", { name: button }).click();
      await expect(page.getByRole("status")).toHaveText("Waiting for the Git installation…");
      await expect(page.getByRole("button", { name: "Check again" })).toBeVisible();
      await expect(page.getByRole("button", { name: button })).toBeVisible();
      expect(ws.openedPages()).toEqual([address]);

      await page.getByRole("button", { name: button }).click();
      await expect.poll(() => ws.openedPages()).toEqual([address, address]);
      await expect(page.getByRole("status")).toBeVisible();
      expect((await page.locator("body").innerText()).match(other)).toBeNull();
    });

    test(`CA-29 : Git qui apparaît pendant l'attente, History s'ouvre seul en moins de 5 s (${os})`, async ({
      page,
    }) => {
      ws.rememberLastRepository(ws.repo("simple"));
      await page.goto(ws.urlWithoutGitOn(os));
      await page.getByRole("button", { name: button }).click();
      await expect(page.getByRole("status")).toBeVisible();

      ws.installFakeGit();
      await expect(page.getByRole("heading", { name: "my-repo" })).toBeVisible({ timeout: 5000 });
      await expect(page.getByText("Waiting for the Git installation…")).toHaveCount(0);
    });

    test(`CA-29 : Check again, Git absent laisse l'attente, Git présent reprend aussitôt, sans dépôt présent Welcome (${os})`, async ({
      page,
    }) => {
      const repo = ws.repo("simple");
      ws.rememberLastRepository(repo);
      rmSync(repo, { recursive: true });
      await page.goto(ws.urlWithoutGitOn(os));
      await page.getByRole("button", { name: button }).click();
      await page.getByRole("button", { name: "Check again" }).click();
      await expect(page.getByRole("status")).toBeVisible();

      ws.installFakeGit();
      await page.getByRole("button", { name: "Check again" }).click();
      await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible({
        timeout: 1500,
      });
      await expect(page.getByRole("heading", { name: "Git not found" })).toHaveCount(0);
    });

    test(`CA-30 : ouverture refusée, message brut, adresse et Copy ; la reprise continue (${os})`, async ({
      page,
    }) => {
      ws.rememberLastRepository(ws.repo("simple"));
      await page.goto(ws.urlWithoutGitOn(os, { openFails: "No default browser found" }));
      await page.getByRole("button", { name: button }).click();

      await expect(page.getByRole("alert")).toContainText("No default browser found");
      await expect(page.getByText(address, { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Check again" })).toBeVisible();
      expect(ws.openedPages()).toEqual([]);
      await page.getByRole("button", { name: "Copy" }).click();
      await expect.poll(() => page.evaluate(() => window.__octogitClipboard ?? null)).toBe(address);
      expect((await page.locator("body").innerText()).match(other)).toBeNull();

      ws.installFakeGit();
      await expect(page.getByRole("heading", { name: "my-repo" })).toBeVisible({ timeout: 5000 });
    });
  });
}
