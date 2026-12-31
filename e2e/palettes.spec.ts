import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { focusRingProblem, toasts, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

test.use({ timezoneId: "UTC", viewport: { width: 1280, height: 720 }, colorScheme: "dark" });

const root = (page: Page, token: string) =>
  page.evaluate(
    (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim(),
    token,
  );
const nativeScheme = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const palettes = (page: Page) => page.getByRole("list", { name: "Palettes" });
const save = (page: Page) => page.getByRole("button", { name: "Save", exact: true });
const preview = (page: Page) => page.getByRole("group", { name: "Preview" });
const shadow = (page: Page, selector: string, pseudo?: string) =>
  preview(page)
    .locator(selector)
    .first()
    .evaluate((el, p) => getComputedStyle(el, p).boxShadow, pseudo);
const stored = () => JSON.parse(readFileSync(join(ws.dataDir, "palettes.json"), "utf8"));

async function openHistory(page: Page) {
  ws.rememberRecent([ws.repo("refs")]);
  await page.goto(ws.url);
  await expect(page.locator('[role="listitem"]:has([data-band])')).toHaveCount(13);
}

async function openEditor(page: Page) {
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("menuitem", { name: "Edit palettes…" }).click();
  await expect(palettes(page)).toBeVisible();
}

async function startFrom(page: Page, from: string) {
  await page.getByRole("button", { name: "New palette" }).click();
  await page.getByRole("menuitem", { name: from, exact: true }).click();
}

async function choose(page: Page, group: "Dark palette" | "Light palette", name: string) {
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("group", { name: group }).getByRole("menuitemradio", { name }).click();
  await page.keyboard.press("Escape");
}

/** Tab jusqu'à l'élément `name`, l'anneau de focus vérifié à chaque arrêt. */
async function tabTo(page: Page, name: string) {
  for (let i = 0; i < 90; i++) {
    await page.keyboard.press("Tab");
    expect(await focusRingProblem(page)).toBeNull();
    const at = await page.evaluate(() => {
      const el = document.activeElement as HTMLInputElement;
      return (
        el.getAttribute("aria-label") ??
        el.labels?.[0]?.textContent ??
        el.textContent
      )?.trim();
    });
    if (at === name) return;
  }
  throw new Error(`« ${name} » jamais atteint au clavier`);
}

test("personnaliser-les-palettes CA-1, CA-2, CA-3, CA-6, CA-10, CA-11 : une palette se crée, se choisit et se retrouve à la relance, au clavier seul", async ({
  page,
}) => {
  await openHistory(page);
  const row = page.locator("[data-commit]").nth(8);
  await row.click();
  await expect(row).toHaveAttribute("aria-current", "true");
  const place = () => row.evaluate((el) => el.getBoundingClientRect().top);
  const before = await place();

  const arrow = page.getByRole("button", { name: "Appearance" });
  await arrow.focus();
  await page.keyboard.press("Enter");
  // La première flèche vers le haut depuis Theme mène à la fin du menu.
  await page.getByRole("menuitemradio", { name: "Dark", exact: true }).focus();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("menuitem", { name: "Edit palettes…" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(palettes(page).getByRole("button", { name: "Neon dark" })).toBeFocused();

  await tabTo(page, "New palette");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Neon dark" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Kraken dark" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(field(page, "Name")).toBeFocused();
  await page.keyboard.type("Ocean");
  await tabTo(page, "Copy from…");
  await tabTo(page, "ink");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("#fafafa");
  // Tous les autres arrêts de l'écran, jusqu'à la dernière couleur.
  await tabTo(page, "syntax-comment");
  await page.keyboard.press("Enter");
  await expect(palettes(page).getByRole("button", { name: "Ocean" })).toHaveAttribute(
    "aria-current",
    "true",
  );
  expect(stored()).toMatchObject({ version: 1, palettes: [{ name: "Ocean" }] });
  expect(stored().palettes[0].colors).toMatchObject({ ink: "#fafafa", surface: "#12151c" });

  await page.keyboard.press("Escape");
  await expect(palettes(page)).toHaveCount(0);
  await expect(arrow).toBeFocused();
  await expect(row).toHaveAttribute("aria-current", "true");
  expect(await place()).toBe(before);

  await choose(page, "Dark palette", "Ocean");
  await expect.poll(() => root(page, "--ink")).toBe("#fafafa");
  await expect.poll(() => ws.storedPreferences().dark_palette).toBe(stored().palettes[0].id);

  await page.reload();
  await expect.poll(() => root(page, "--ink")).toBe("#fafafa");
  expect(await root(page, "--surface")).toBe("#12151c");
});

test("personnaliser-les-palettes CA-4, CA-5, CA-11 : l'aperçu et les contrastes suivent chaque couleur, l'écran garde les siennes et reste lisible", async ({
  page,
}) => {
  await openHistory(page);
  await openEditor(page);
  await startFrom(page, "Neon dark");
  await field(page, "Name").fill("Fog");
  await expect(save(page)).toHaveAttribute("aria-disabled", "false");

  await field(page, "muted").fill("#83868f");
  const contrasts = page.getByRole("region", { name: "Contrasts" });
  await expect(contrasts.getByRole("listitem").first()).toBeVisible();
  await expect(contrasts).toContainText("muted on selection: 3.8:1, 4.5:1 required");
  await expect(preview(page).locator(".muted").first()).toHaveCSS("color", "rgb(131, 134, 143)");

  // Tout le brouillon d'une seule couleur : l'aperçu est illisible, pas l'éditeur.
  for (const token of ["ink", "surface", "surface-raised", "border-strong", "focus"])
    await field(page, token).fill("#141518");
  await expect(preview(page)).toHaveCSS("color", "rgb(20, 21, 24)");
  expect(await root(page, "--ink")).toBe("#e8e9ec");
  await expect(field(page, "ink")).toHaveCSS("color", "rgb(232, 233, 236)");
  await save(page).hover();
  await expect(page.getByRole("tooltip")).toHaveText(/^\d+ contrasts are too low\.$/);
  // `force` : Playwright attend sinon que le bouton quitte `aria-disabled`.
  await save(page).click({ force: true });
  await expect(palettes(page).getByRole("listitem")).toHaveCount(4);
});

test("personnaliser-les-palettes CA-7, CA-8 : une palette sombre a la lueur de Neon dans ses couleurs, une claire aucune ; Save change l'interface et ramène le thème à Neon", async ({
  page,
}) => {
  await openHistory(page);
  await openEditor(page);
  await startFrom(page, "Neon dark");
  await field(page, "Name").fill("Night");
  await save(page).click();
  await expect(palettes(page).getByRole("listitem")).toHaveCount(5);
  await page.keyboard.press("Escape");

  // Mêmes lueurs que Neon, à la couleur près : `brand` seul change.
  const active = page.locator(".switch .on");
  const neonGlow = await active.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(neonGlow).toContain("rgb(37, 99, 235)");
  const ownGlow = neonGlow
    .replaceAll("37, 99, 235", "29, 100, 242")
    .replaceAll("0.145098 0.388235 0.921569", "0.113725 0.392157 0.94902");
  await choose(page, "Dark palette", "Night");
  await openEditor(page);
  await expect(field(page, "Name")).toHaveValue("Night");
  await field(page, "brand").fill("#1d64f2");
  await expect.poll(() => shadow(page, ".button.primary")).toBe(ownGlow);
  expect(await active.evaluate((el) => getComputedStyle(el).boxShadow)).toBe(neonGlow);
  await save(page).click();
  await expect.poll(() => root(page, "--brand")).toBe("#1d64f2");
  await expect.poll(() => active.evaluate((el) => getComputedStyle(el).boxShadow)).toBe(ownGlow);

  // Aperçu : nœud, fil, cadre, focus et étiquette ont leur lueur en sombre.
  const glowing: [string, string?][] = [
    ["[data-node]", "::after"],
    [".wire"],
    [".selected", "::before"],
    [".focused"],
    [".button.danger"],
    ["[data-variant=synced]"],
  ];
  for (const [selector, pseudo] of glowing)
    expect(await shadow(page, selector, pseudo), selector).toMatch(/ 8px /);

  for (const part of ["Interface", "Syntax"]) {
    await page
      .getByRole("group", { name: part })
      .getByRole("button", { name: "Copy from…" })
      .click();
    await page.getByRole("menuitem", { name: "Neon light" }).click();
  }
  for (const [selector, pseudo] of glowing)
    expect(await shadow(page, selector, pseudo), selector).not.toMatch(/ 8px /);
  await expect(page.getByRole("status").filter({ hasText: "Light palette" })).toContainText(
    "After Save, this palette moves to “Light palette” and the dark theme goes back to Neon.",
  );
  expect(await nativeScheme(page)).toBe("dark");
  await save(page).click();
  await expect.poll(() => root(page, "--brand")).toBe("#2563eb");
  await expect.poll(() => ws.storedPreferences().dark_palette).toBe("neon");
  await page.keyboard.press("Escape");

  // Passée dans « Light palette », elle sert au thème clair, contrôles natifs compris, sans lueur.
  await choose(page, "Light palette", "Night");
  await page.getByRole("radio", { name: "Light", exact: true }).click();
  await expect.poll(() => nativeScheme(page)).toBe("light");
  expect(await root(page, "--surface")).toBe("#ffffff");
  expect(await active.evaluate((el) => getComputedStyle(el).boxShadow)).toBe("none");
});

test("personnaliser-les-palettes CA-9 : Delete palette nomme la palette, et son thème revient à Neon", async ({
  page,
}) => {
  await openHistory(page);
  await openEditor(page);
  await startFrom(page, "Kraken dark");
  await field(page, "Name").fill("Ocean");
  await page.keyboard.press("Escape");
  const dialog = page.getByRole("dialog", { name: "Discard changes to the new palette?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  expect(await focusRingProblem(page)).toBeNull();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(palettes(page)).toHaveCount(0);

  await choose(page, "Dark palette", "Ocean");
  await expect.poll(() => root(page, "--brand")).toBe("#2dd4bf");
  await openEditor(page);
  await page.getByRole("button", { name: "Delete palette" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete palette Ocean?" });
  await expect(confirm).toContainText("The dark theme goes back to Neon.");
  await confirm.getByRole("button", { name: "Delete palette" }).click();
  await expect(palettes(page).getByRole("listitem")).toHaveCount(4);
  await expect.poll(() => root(page, "--brand")).toBe("#2563eb");
  expect(stored().palettes).toEqual([]);
  await expect.poll(() => ws.storedPreferences().dark_palette).toBe("neon");
});

test("personnaliser-les-palettes CA-10 : un échec d'écriture garde le brouillon et s'affiche dans un Toast ; une palette absente ou illisible donne Neon", async ({
  page,
}) => {
  mkdirSync(join(ws.dataDir, "palettes.json"), { recursive: true });
  writeFileSync(
    join(ws.dataDir, "preferences.json"),
    JSON.stringify({ version: 9, theme: "dark", dark_palette: "custom-1", halo: true }),
  );
  await openHistory(page);
  expect(await root(page, "--surface")).toBe("#141518");
  await openEditor(page);
  await startFrom(page, "Kraken dark");
  await field(page, "Name").fill("Ocean");
  await field(page, "ink").fill("#ffffff");
  await save(page).click();
  await expect(toasts(page)).toContainText("Palettes could not be saved:");
  await expect(field(page, "Name")).toHaveValue("Ocean");
  await expect(field(page, "ink")).toHaveValue("#ffffff");
});

/** Réponse des sélecteurs de fichier du système, qui n'existent pas dans le navigateur ; `null` : annulé. */
const chooseFile = (page: Page, path: string | null) =>
  page.evaluate((p) => {
    window.__octogitChosenFile = p;
  }, path);
const importFile = async (page: Page, path: string) => {
  await chooseFile(page, path);
  await page.getByRole("button", { name: "Import…" }).click();
};

test("personnaliser-les-palettes CA-12, CA-13, CA-14, CA-16 : une palette exportée se réimporte, numérotée, sans changer les palettes utilisées", async ({
  page,
}) => {
  await openHistory(page);
  await openEditor(page);
  const exporting = page.getByRole("button", { name: "Export…" });
  await exporting.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Built-in palettes cannot be exported.");
  await startFrom(page, "Neon light");
  await field(page, "Name").fill("Sand: day");
  await exporting.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Save changes first.");
  await field(page, "ink").fill("#101010");
  await save(page).click();
  await expect(exporting).toHaveAttribute("aria-disabled", "false");

  const path = join(ws.root, "shared.json");
  await chooseFile(page, null);
  await exporting.click();
  await expect(exporting).toBeFocused();
  expect(await page.evaluate(() => window.__octogitProposedName)).toBe("Sand day.json");
  expect(existsSync(path)).toBe(false);
  await chooseFile(page, path);
  await exporting.click();
  await expect.poll(() => existsSync(path)).toBe(true);
  await expect(exporting).toBeFocused();
  expect(JSON.parse(readFileSync(path, "utf8"))).toMatchObject({
    format: "octogit-palette",
    version: 1,
    name: "Sand: day",
    interface: { ink: "#101010" },
  });

  await importFile(page, path);
  await expect(palettes(page).getByRole("button", { name: "Sand: day 2" })).toHaveAttribute(
    "aria-current",
    "true",
  );
  const [first, second] = stored().palettes;
  expect(second.name).toBe("Sand: day 2");
  expect(second.colors).toEqual(first.colors);
  expect(await root(page, "--surface")).toBe("#141518");
  await expect(page.getByRole("button", { name: "Import…" })).toBeFocused();
  await page.keyboard.press("Escape");
  await choose(page, "Light palette", "Sand: day 2");

  await openEditor(page);
  await palettes(page).getByRole("button", { name: "Sand: day", exact: true }).click();
  await chooseFile(page, join(ws.root, "missing", "sand.json"));
  await exporting.click();
  await expect(toasts(page)).toContainText("The palette could not be exported:");
});

test("personnaliser-les-palettes CA-15, CA-17, CA-18 : un contraste insuffisant s'importe en brouillon, un fichier refusé dit pourquoi", async ({
  page,
}) => {
  await openHistory(page);
  await openEditor(page);
  await startFrom(page, "Neon dark");
  await field(page, "Name").fill("Ocean");
  await save(page).click();
  const path = join(ws.root, "ocean.json");
  await chooseFile(page, path);
  await page.getByRole("button", { name: "Export…" }).click();
  await expect.poll(() => existsSync(path)).toBe(true);
  const ocean = JSON.parse(readFileSync(path, "utf8"));

  const { muted, ...others } = ocean.interface;
  writeFileSync(path, JSON.stringify({ ...ocean, interface: others }));
  await importFile(page, path);
  await expect(toasts(page)).toContainText("Missing color: interface.muted.");
  writeFileSync(path, "a".repeat(1_000_001));
  await importFile(page, path);
  await expect(toasts(page).last()).toContainText("This file is larger than 1 MB.");
  await expect(palettes(page).getByRole("listitem")).toHaveCount(5);

  writeFileSync(
    path,
    JSON.stringify({ ...ocean, name: "Fog", interface: { ...others, muted: "#83868f" } }),
  );
  expect(muted).not.toBe("#83868f");
  await importFile(page, path);
  await expect(field(page, "Name")).toHaveValue("Fog");
  await expect(page.getByRole("region", { name: "Contrasts" })).toContainText(
    "muted on selection: 3.8:1, 4.5:1 required",
  );
  await expect(save(page)).toHaveAttribute("aria-disabled", "true");
  await page.getByRole("button", { name: "Import…" }).click();
  const dialog = page.getByRole("dialog", { name: "Discard changes to the new palette?" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(field(page, "Name")).toHaveValue("Fog");
  expect(stored().palettes).toHaveLength(1);
});
