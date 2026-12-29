import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

/** Adresses reçues par le faux ouvreur du pont (aucun navigateur ne s'ouvre, aucun appel à GitHub). */
function opened(): string[] {
  try {
    return readFileSync(join(ws.root, "opened-pages.log"), "utf8").split("\n").filter(Boolean);
  } catch {
    return [];
  }
}

function address(extra: Record<string, string> = {}): string {
  return ws.urlWith({
    app_version: "1.2.0",
    fake_open_log: join(ws.root, "opened-pages.log"),
    ...extra,
  });
}

const texts = {
  Title: "Graph is empty & #12 à 50%",
  "Steps to reproduce": "Étape 1 : ouvrir le dépôt\nÉtape 2 : regarder",
  "What happened": "Rien",
  "What was expected": "Les commits",
};

async function fill(page: Page) {
  const dialog = page.getByRole("dialog");
  for (const [label, value] of Object.entries(texts)) await dialog.getByLabel(label).fill(value);
}

test("signaler-un-bug CA-1 / CA-5 / CA-6 / CA-8 : depuis History, l'icône ouvre le dialogue et Continue on GitHub ouvre la page pré-remplie", async ({
  page,
}) => {
  ws.rememberLastRepository(ws.repo("simple"));
  await page.goto(address());
  await expect(page.getByRole("heading", { name: "my-repo" })).toBeVisible();

  await page.getByRole("button", { name: "Report a bug" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Title")).toBeFocused();
  await expect(dialog.getByLabel("Version")).toHaveValue("1.2.0");
  await expect(dialog.getByLabel("System")).not.toHaveValue("");
  const system = await dialog.getByLabel("System").inputValue();

  const submit = dialog.getByRole("button", { name: "Continue on GitHub" });
  await expect(submit).toHaveAttribute("aria-disabled", "true");
  await submit.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Enter a title.");

  await fill(page);
  await expect(submit).not.toHaveAttribute("aria-disabled");
  await submit.click();
  await expect(dialog).toHaveCount(0);

  await expect.poll(() => opened().length).toBe(1);
  const url = new URL(opened()[0]);
  expect(`${url.origin}${url.pathname}`).toBe(
    "https://github.com/jeanalexandre/octogit/issues/new",
  );
  expect(Object.fromEntries(url.searchParams)).toEqual({
    template: "signaler-un-bug.yml",
    title: texts.Title,
    steps: texts["Steps to reproduce"],
    actual: texts["What happened"],
    expected: texts["What was expected"],
    version: "1.2.0",
    system,
  });
  expect(opened()[0]).not.toContain(ws.repo("simple"));
  expect(opened()[0]).not.toContain("my-repo");

  // Page ouverte : les champs sont vidés.
  await page.getByRole("button", { name: "Report a bug" }).click();
  await expect(page.getByRole("dialog").getByLabel("Title")).toHaveValue("");
});

test("signaler-un-bug CA-1 / CA-9 : depuis Welcome, le menu ouvre le dialogue ; Échap ferme sans rien ouvrir et les textes reviennent", async ({
  page,
}) => {
  await page.goto(address());
  await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
  await page.evaluate(() => window.__octogitOpenReportBug?.());
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await fill(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  await page.evaluate(() => window.__octogitOpenReportBug?.());
  await expect(dialog.getByLabel("Title")).toHaveValue(texts.Title);
  await expect(dialog.getByLabel("Steps to reproduce")).toHaveValue(texts["Steps to reproduce"]);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  expect(opened()).toEqual([]);
});

test("signaler-un-bug CA-8 : échec de l'ouverture, le dialogue reste avec le message brut et Copy copie l'adresse", async ({
  page,
}) => {
  await page.goto(address({ fake_open_fail: "No default browser found" }));
  await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
  await page.evaluate(() => window.__octogitOpenReportBug?.());
  const dialog = page.getByRole("dialog");
  await fill(page);
  await dialog.getByRole("button", { name: "Continue on GitHub" }).click();
  await expect(dialog.getByRole("alert")).toContainText("No default browser found");
  await expect(dialog.getByLabel("Title")).toHaveValue(texts.Title);

  await dialog.getByRole("button", { name: "Copy" }).click();
  await expect
    .poll(() => page.evaluate(() => window.__octogitClipboard ?? ""))
    .toContain("https://github.com/jeanalexandre/octogit/issues/new?template=signaler-un-bug.yml");
  const copied = new URL(await page.evaluate(() => window.__octogitClipboard ?? ""));
  expect(copied.searchParams.get("title")).toBe(texts.Title);
});

test("signaler-un-bug CA-7 : au-delà de 8 000 caractères, Continue on GitHub est désactivé, rien n'est tronqué", async ({
  page,
}) => {
  await page.goto(address());
  await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
  await page.evaluate(() => window.__octogitOpenReportBug?.());
  const dialog = page.getByRole("dialog");
  await fill(page);
  const long = "é".repeat(1400);
  await dialog.getByLabel("What happened").fill(long);
  const submit = dialog.getByRole("button", { name: "Continue on GitHub" });
  await expect(submit).toHaveAttribute("aria-disabled", "true");
  await submit.hover();
  await expect(page.getByRole("tooltip")).toHaveText("The report is too long.");
  await submit.click({ force: true });
  await expect(dialog.getByLabel("What happened")).toHaveValue(long);
  expect(opened()).toEqual([]);
});
