import { expect, test } from "@playwright/test";
import { Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const sizes = [
  { width: 1500, height: 900 },
  { width: 1280, height: 720 },
];

for (const size of sizes) {
  test(`distribuer-et-mettre-a-jour CA-14 : About Octogit affiche la version installée 1.2.0 depuis History (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    ws.rememberLastRepository(ws.repo("simple"));
    await page.goto(ws.urlWith({ app_version: "1.2.0" }));
    await expect(page.getByRole("heading", { name: "my-repo" })).toBeVisible();

    await page.evaluate(() => window.__octogitOpenAbout?.());
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Octogit");
    await expect(dialog).toContainText("1.2.0");
    await expect(dialog.getByRole("img")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });
}

test("distribuer-et-mettre-a-jour CA-14 : depuis Welcome, un build local sans tag affiche 0.0.0 et Close ferme", async ({
  page,
}) => {
  await page.goto(ws.url);
  await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
  await page.evaluate(() => window.__octogitOpenAbout?.());
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("0.0.0");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
});
