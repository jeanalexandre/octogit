import { expect, test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

test.use({ timezoneId: "UTC" });

const sizes = [
  { width: 1500, height: 900 },
  { width: 1920, height: 1080 },
];

/** Valeurs Neon de `--surface` (`docs/ux/tokens.md`) : sombre, clair. */
const SURFACE = { dark: "#141518", light: "#ffffff" };

const themeSwitch = (page: Page) => page.getByRole("radiogroup", { name: "Theme" });
const choice = (page: Page, name: "Dark" | "Light" | "System") =>
  themeSwitch(page).getByRole("radio", { name });
const dataTheme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);
const surface = (page: Page) =>
  page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--surface").trim(),
  );
const nativeScheme = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);

/** Un pointeur posé sur `window` : s'il disparaît, la page a été rechargée. */
const markPage = (page: Page) =>
  page.evaluate(() => {
    document.documentElement.dataset.mark = "kept";
  });
const pageKept = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset.mark === "kept");

function countBridge(page: Page, command: string): () => number {
  let count = 0;
  page.on("request", (request) => {
    if (request.url().includes(`/__bridge/${command}`)) count++;
  });
  return () => count;
}

for (const size of sizes) {
  test(`choisir-l-apparence CA-1, CA-2, CA-5 : ThemeSwitch indique System au premier lancement, un clic sur Dark, Light puis System change toute l'interface sans recharger le dépôt (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ colorScheme: "dark" });
    ws.rememberRecent([ws.repo("simple")]);
    const opens = countBridge(page, "open_repository");
    await page.goto(ws.url);
    await expect(page.getByRole("heading", { name: "my-repo" })).toBeVisible();

    // CA-5 : rien d'enregistré, System est actif et la palette Neon s'applique (macOS en sombre).
    await expect(themeSwitch(page)).toBeVisible();
    await expect(choice(page, "System")).toHaveAttribute("aria-checked", "true");
    await expect(choice(page, "Dark")).toHaveAttribute("aria-checked", "false");
    await expect.poll(() => surface(page)).toBe(SURFACE.dark);

    await markPage(page);
    const loaded = opens();

    await choice(page, "Light").click();
    await expect(choice(page, "Light")).toHaveAttribute("aria-checked", "true");
    await expect(choice(page, "System")).toHaveAttribute("aria-checked", "false");
    await expect.poll(() => dataTheme(page)).toBe("light");
    await expect.poll(() => surface(page)).toBe(SURFACE.light);
    await expect.poll(() => nativeScheme(page)).toBe("light");

    await choice(page, "Dark").click();
    await expect(choice(page, "Dark")).toHaveAttribute("aria-checked", "true");
    await expect.poll(() => dataTheme(page)).toBe("dark");
    await expect.poll(() => surface(page)).toBe(SURFACE.dark);

    // System avec macOS en sombre : sombre.
    await choice(page, "Light").click();
    await expect.poll(() => surface(page)).toBe(SURFACE.light);
    await choice(page, "System").click();
    await expect(choice(page, "System")).toHaveAttribute("aria-checked", "true");
    await expect.poll(() => surface(page)).toBe(SURFACE.dark);

    expect(await pageKept(page)).toBe(true);
    expect(opens()).toBe(loaded);
  });
}

test("choisir-l-apparence CA-1, CA-19 : ThemeSwitch affiche trois icônes sans libellé (Light, Dark, System), le nom en infobulle au survol et au focus clavier", async ({
  page,
}) => {
  ws.rememberRecent([ws.repo("simple")]);
  await page.goto(ws.url);
  await expect(page.getByRole("heading", { name: "my-repo" })).toBeVisible();
  const radios = themeSwitch(page).getByRole("radio");
  await expect(radios).toHaveCount(3);
  await expect(radios).toHaveText(["", "", ""]);
  const names = ["Light", "Dark", "System"] as const;
  for (const [i, label] of names.entries()) {
    const radio = radios.nth(i);
    await expect(radio).toHaveAccessibleName(label);
    await radio.hover();
    await expect(page.getByRole("tooltip")).toHaveText(label);
    await page.mouse.move(0, 0);
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await radio.focus();
    await expect(page.getByRole("tooltip")).toHaveText(label);
    await radio.blur();
    await expect(page.getByRole("tooltip")).toHaveCount(0);
  }
});

test("choisir-l-apparence CA-3 : avec System, l'interface suit l'apparence de macOS sans geste", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  ws.rememberRecent([ws.repo("simple")]);
  await page.goto(ws.url);
  await expect(page.getByRole("heading", { name: "my-repo" })).toBeVisible();
  await expect(choice(page, "System")).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => surface(page)).toBe(SURFACE.light);

  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => surface(page)).toBe(SURFACE.dark);
  await expect.poll(() => dataTheme(page)).toBe("dark");

  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => surface(page)).toBe(SURFACE.light);

  // Un thème choisi ne suit plus macOS.
  await choice(page, "Dark").click();
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => surface(page)).toBe(SURFACE.dark);
});

test("choisir-l-apparence CA-10 : le thème choisi est écrit dans preferences.json et restauré à la relance", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  ws.rememberRecent([ws.repo("simple")]);
  await page.goto(ws.url);
  await expect(choice(page, "System")).toHaveAttribute("aria-checked", "true");

  await choice(page, "Light").click();
  await expect.poll(() => ws.storedPreferences().theme).toBe("light");
  expect(ws.storedPreferences().version).toBe(9);

  await page.goto(ws.url);
  await expect(choice(page, "Light")).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => surface(page)).toBe(SURFACE.light);
});

test("choisir-l-apparence CA-1, CA-11 : Welcome, ProfileSettings, DiffView et un dialogue prennent le thème choisi dans History ; ThemeSwitch reste utilisable avec un diff ouvert, absent des autres", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  ws.rememberProfiles(["Work"]);
  ws.rememberRecent([ws.repo("diff")]);
  await page.goto(ws.url);
  await expect(page.getByRole("button", { name: "Filler 60" })).toBeVisible();
  await choice(page, "Light").click();
  await expect.poll(() => surface(page)).toBe(SURFACE.light);
  await expect.poll(() => ws.storedPreferences().theme).toBe("light");

  // Dialogue : Clone… du RepoPicker.
  await page
    .getByRole("button", { name: /my-repo/ })
    .first()
    .click();
  await page.getByRole("menuitem", { name: /Clone…/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("radiogroup", { name: "Theme" })).toHaveCount(0);
  expect(await surface(page)).toBe(SURFACE.light);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  // DiffView.
  await page.evaluate(() => {
    const scroller = (document.querySelector("[role=list]") as HTMLElement).parentElement!;
    scroller.scrollTop = scroller.scrollHeight;
  });
  await page.getByRole("button", { name: "Rework notes and logo" }).click();
  const detail = page.getByRole("region", { name: "Commit detail" });
  await detail.getByRole("button", { name: /notes\.txt/ }).click();
  const diff = page.getByRole("region", { name: "File diff" });
  await expect(diff).toBeVisible();
  // Il n'est pas dans DiffView : celui de la Toolbar, au-dessus, reste visible et utilisable.
  await expect(diff.getByRole("radiogroup", { name: "Theme" })).toHaveCount(0);
  await expect(themeSwitch(page)).toBeVisible();
  await themeSwitch(page).getByRole("radio", { name: /Dark/ }).click();
  await expect.poll(() => surface(page)).not.toBe(SURFACE.light);
  await themeSwitch(page).getByRole("radio", { name: /Light/ }).click();
  await expect.poll(() => surface(page)).toBe(SURFACE.light);
  await expect(diff).toBeVisible();
  expect(await surface(page)).toBe(SURFACE.light);
  await page.keyboard.press("Escape");
  await expect(diff).toHaveCount(0);

  // ProfileSettings.
  await page.keyboard.press("ControlOrMeta+,");
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Work");
  await expect(themeSwitch(page)).toHaveCount(0);
  expect(await surface(page)).toBe(SURFACE.light);
  await page.keyboard.press("Escape");
  await expect(themeSwitch(page)).toBeVisible();

  // Welcome, à la relance sans dépôt mémorisé : le thème est relu.
  ws.rememberRecent([]);
  await page.goto(ws.url);
  await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
  await expect(themeSwitch(page)).toHaveCount(0);
  await expect.poll(() => surface(page)).toBe(SURFACE.light);
});

test("choisir-l-apparence CA-12 : changer de dépôt par RepoPicker ou ouvrir un dépôt d'un autre profil ne change pas l'apparence", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  const first = ws.repo("branches", "Dev/work/app");
  const second = ws.repo("simple", "second-repo");
  // Sans identité locale, Octogit écrit celle du profil rattaché à l'ouverture : aucun écart, aucun dialogue.
  ws.clearLocalIdentity(first);
  ws.clearLocalIdentity(second);
  ws.rememberProfiles([
    { name: "Work", rules: [{ kind: "path", pattern: `${ws.root}/second-repo` }] },
    { name: "Perso", rules: [{ kind: "path", pattern: `${ws.root}/Dev/**` }] },
  ]);
  ws.rememberRecent([first, second]);
  await page.goto(ws.url);
  await expect(page.getByRole("heading", { name: "app" })).toBeVisible();
  await choice(page, "Dark").click();
  await expect.poll(() => surface(page)).toBe(SURFACE.dark);

  await page.getByRole("button", { name: /app/ }).first().click();
  // Le sélecteur s'ouvre sur le profil du dépôt (Perso) : « All profiles » montre aussi second-repo (Work).
  await page.getByRole("option", { name: "All profiles", exact: true }).click();
  await page.getByRole("menuitem", { name: /second-repo/ }).click();
  await expect(page.getByRole("heading", { name: "second-repo", includeHidden: true })).toHaveCount(
    1,
  );
  await expect(choice(page, "Dark")).toHaveAttribute("aria-checked", "true");
  expect(await surface(page)).toBe(SURFACE.dark);
  expect(await dataTheme(page)).toBe("dark");

  await page
    .getByRole("button", { name: /second-repo/ })
    .first()
    .click();
  await page.getByRole("option", { name: "All profiles", exact: true }).click();
  await page.getByRole("menuitem", { name: /app/ }).click();
  await expect(page.getByRole("heading", { name: "app", includeHidden: true })).toHaveCount(1);
  await expect(choice(page, "Dark")).toHaveAttribute("aria-checked", "true");
  expect(await surface(page)).toBe(SURFACE.dark);
});

// ---------------------------------------------------------------------------------------------
// S-48 : palettes Neon / Kraken, Halo.
// ---------------------------------------------------------------------------------------------

/** Valeurs de `docs/ux/tokens.md` : `--surface`, `--brand`, `--lane-1` par palette et thème. */
const PALETTES = {
  neon: {
    dark: { surface: "#141518", brand: "#2563eb", lane1: "#6b9cff" },
    light: { surface: "#ffffff", brand: "#2563eb", lane1: "#1d4ed8" },
  },
  kraken: {
    dark: { surface: "#12151c", brand: "#2dd4bf", lane1: "#22d3ee" },
    light: { surface: "#fbfcfe", brand: "#0f766e", lane1: "#0e7490" },
  },
};

const arrow = (page: Page) => page.getByRole("button", { name: "Appearance" });
const menu = (page: Page) => page.getByRole("menu", { name: "Appearance" });
const entry = (page: Page, group: "Theme" | "Dark palette" | "Light palette", name: string) =>
  menu(page)
    .getByRole("group", { name: group, exact: true })
    .getByRole("menuitemradio", { name, exact: true });
const haloBox = (page: Page) =>
  menu(page).getByRole("menuitemcheckbox", { name: "Halo (dark theme only)" });

async function openMenu(page: Page) {
  if ((await arrow(page).getAttribute("aria-expanded")) !== "true") await arrow(page).click();
  await expect(menu(page)).toBeVisible();
}

const dataset = (page: Page, key: "palette" | "halo" | "theme") =>
  page.evaluate((k) => document.documentElement.dataset[k], key);

const token = (page: Page, name: string) =>
  page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

/** Les trois jetons de `docs/ux/tokens.md` suivis par les tests. */
const colors = async (page: Page) => ({
  surface: await token(page, "--surface"),
  brand: await token(page, "--brand"),
  lane1: await token(page, "--lane-1"),
});

/** Lueurs calculées : une lane, une étiquette pleine, le segment actif de ThemeSwitch. */
async function glows(page: Page) {
  return page.evaluate(() => {
    const lane = document.querySelector('[role=list] svg > path[style*="--lane"]') as SVGElement;
    const label = document.querySelector('[data-ref][data-variant="synced"]') as HTMLElement;
    const segment = document.querySelector(
      '[role=radiogroup][aria-label="Theme"] [aria-checked="true"]',
    ) as HTMLElement;
    return {
      lane: getComputedStyle(lane).filter,
      label: getComputedStyle(label).boxShadow,
      brand: getComputedStyle(segment).boxShadow,
    };
  });
}

async function openRefs(page: Page, colorScheme: "dark" | "light" = "dark") {
  await page.emulateMedia({ colorScheme });
  ws.rememberRecent([ws.repo("refs")]);
  await page.goto(ws.url);
  await expect(page.locator('[role="listitem"]:has([data-band])')).toHaveCount(13);
}

for (const size of sizes) {
  test(`choisir-l-apparence CA-4, CA-5 : la flèche ouvre le menu Theme, Dark palette, Light palette, Halo ; au premier lancement System, Neon et Halo sont cochés ; Échap et un clic dehors le ferment sans rien changer (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openRefs(page);
    await expect(menu(page)).toHaveCount(0);

    await arrow(page).click();
    await expect(menu(page)).toBeVisible();
    await expect(menu(page).getByRole("menuitemradio")).toHaveText([
      /Dark/,
      /Light/,
      /System/,
      /Neon/,
      /Kraken/,
      /Neon/,
      /Kraken/,
    ]);
    await expect(entry(page, "Theme", "System")).toHaveAttribute("aria-checked", "true");
    await expect(entry(page, "Theme", "Dark")).toHaveAttribute("aria-checked", "false");
    for (const group of ["Dark palette", "Light palette"] as const) {
      await expect(entry(page, group, "Neon")).toHaveAttribute("aria-checked", "true");
      await expect(entry(page, group, "Kraken")).toHaveAttribute("aria-checked", "false");
    }
    await expect(haloBox(page)).toHaveAttribute("aria-checked", "true");

    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
    await arrow(page).click();
    await expect(menu(page)).toBeVisible();
    await page.mouse.click(5, size.height - 5);
    await expect(menu(page)).toHaveCount(0);

    // Rien n'a changé : ni attribut, ni fichier.
    expect(await dataset(page, "palette")).toBe("neon");
    expect(await dataset(page, "halo")).toBe("on");
    expect(await dataset(page, "theme")).toBe("dark");
    expect(ws.storedPreferences().dark_palette).toBeUndefined();
    expect(ws.storedPreferences().light_palette).toBeUndefined();
    expect(ws.storedPreferences().halo).toBeUndefined();
  });
}

test("choisir-l-apparence CA-6, CA-16 : Neon puis Kraken, en sombre et en clair, appliquent les valeurs de docs/ux/tokens.md à chaud", async ({
  page,
}) => {
  await openRefs(page);
  await markPage(page);
  for (const theme of ["Dark", "Light"] as const) {
    const mode = theme === "Dark" ? "dark" : "light";
    const group = theme === "Dark" ? "Dark palette" : "Light palette";
    await choice(page, theme).click();
    for (const palette of ["kraken", "neon", "kraken"] as const) {
      await openMenu(page);
      await entry(page, group, palette === "neon" ? "Neon" : "Kraken").click();
      await expect.poll(() => dataset(page, "palette")).toBe(palette);
      await expect.poll(() => colors(page)).toEqual(PALETTES[palette][mode]);
      await expect(entry(page, group, palette === "neon" ? "Neon" : "Kraken")).toHaveAttribute(
        "aria-checked",
        "true",
      );
    }
  }
  expect(await pageKept(page)).toBe(true);
});

test("choisir-l-apparence CA-6 : choisir la palette de l'autre thème ne change rien à l'écran et se mémorise ; l'interface la prend au changement de thème ou d'apparence du système", async ({
  page,
}) => {
  await openRefs(page);
  await markPage(page);
  await openMenu(page);

  // En sombre, « Light palette » : mémorisé, rien ne change.
  await entry(page, "Light palette", "Kraken").click();
  await expect(entry(page, "Light palette", "Kraken")).toHaveAttribute("aria-checked", "true");
  await expect(entry(page, "Dark palette", "Neon")).toHaveAttribute("aria-checked", "true");
  await expect
    .poll(() => ws.storedPreferences())
    .toMatchObject({ dark_palette: "neon", light_palette: "kraken" });
  expect(await colors(page)).toEqual(PALETTES.neon.dark);

  // System : le système passe en clair puis revient en sombre.
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => colors(page)).toEqual(PALETTES.kraken.light);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => colors(page)).toEqual(PALETTES.neon.dark);

  // Dark puis Light par les icônes.
  await choice(page, "Dark").click();
  await expect.poll(() => colors(page)).toEqual(PALETTES.neon.dark);
  await choice(page, "Light").click();
  await expect.poll(() => colors(page)).toEqual(PALETTES.kraken.light);

  // En clair, « Dark palette » : symétrique. La palette choisie diffère de celle affichée, sinon rien ne pourrait
  // changer à l'écran et le test ne prouverait rien.
  await openMenu(page);
  await entry(page, "Light palette", "Neon").click();
  await expect.poll(() => colors(page)).toEqual(PALETTES.neon.light);
  await entry(page, "Dark palette", "Kraken").click();
  await expect(entry(page, "Dark palette", "Kraken")).toHaveAttribute("aria-checked", "true");
  await expect(entry(page, "Light palette", "Neon")).toHaveAttribute("aria-checked", "true");
  await expect
    .poll(() => ws.storedPreferences())
    .toMatchObject({ dark_palette: "kraken", light_palette: "neon" });
  expect(await colors(page)).toEqual(PALETTES.neon.light);
  await choice(page, "Dark").click();
  await expect.poll(() => colors(page)).toEqual(PALETTES.kraken.dark);
  expect(await pageKept(page)).toBe(true);
});

test("choisir-l-apparence CA-27 : la palette unique d'une version précédente vaut pour les deux thèmes", async ({
  page,
}) => {
  ws.rememberAppearance({ theme: "dark", palette: "kraken", halo: true });
  await openRefs(page);
  await expect.poll(() => colors(page)).toEqual(PALETTES.kraken.dark);
  await openMenu(page);
  for (const group of ["Dark palette", "Light palette"] as const) {
    await expect(entry(page, group, "Kraken")).toHaveAttribute("aria-checked", "true");
  }
  await choice(page, "Light").click();
  await expect.poll(() => colors(page)).toEqual(PALETTES.kraken.light);
});

test("choisir-l-apparence CA-7 : thème, palette et halo changent sans bouger la sélection ni le défilement du graphe, sans relire le dépôt", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  await page.emulateMedia({ colorScheme: "dark" });
  ws.rememberRecent([ws.repo("diff")]);
  const opens = countBridge(page, "open_repository");
  await page.goto(ws.url);
  await expect(page.getByRole("button", { name: "Filler 60" })).toBeVisible();

  await page.evaluate(() => {
    const scroller = (document.querySelector("[role=list]") as HTMLElement).parentElement!;
    scroller.scrollTop = scroller.scrollHeight;
  });
  await page.getByRole("button", { name: "Rework notes and logo" }).click();
  const selected = page.locator('button[aria-current="true"]');
  await expect(selected).toHaveText(/Rework notes and logo/);
  const top = () =>
    page.evaluate(
      () => (document.querySelector("[role=list]") as HTMLElement).parentElement!.scrollTop,
    );
  const before = await top();
  expect(before).toBeGreaterThan(500);
  const loaded = opens();

  const steps: [string, () => Promise<void>][] = [
    ["theme", () => choice(page, "Light").click()],
    ["theme", () => choice(page, "Dark").click()],
    [
      "palette",
      async () => {
        await openMenu(page);
        await entry(page, "Dark palette", "Kraken").click();
      },
    ],
    [
      "palette",
      async () => {
        await openMenu(page);
        await entry(page, "Light palette", "Kraken").click();
      },
    ],
    [
      "halo",
      async () => {
        await openMenu(page);
        await haloBox(page).click();
      },
    ],
  ];
  for (const [what, act] of steps) {
    await act();
    await expect
      .poll(() => (what === "palette" ? dataset(page, "palette") : dataset(page, "halo")))
      .toBeTruthy();
    await expect(selected).toHaveCount(1);
    await expect(selected).toHaveText(/Rework notes and logo/);
    expect(await top(), what).toBe(before);
  }
  expect(await dataset(page, "palette")).toBe("kraken");
  expect(await dataset(page, "halo")).toBe("off");

  // Un diff ouvert le reste, quelle que soit la palette changée.
  await page.keyboard.press("Escape");
  await page
    .getByRole("region", { name: "Commit detail" })
    .getByRole("button", { name: /notes\.txt/ })
    .click();
  const diff = page.getByRole("region", { name: "File diff" });
  await expect(diff).toContainText("notes.txt");
  await openMenu(page);
  for (const group of ["Dark palette", "Light palette"] as const) {
    await entry(page, group, "Neon").click();
    await expect(entry(page, group, "Neon")).toHaveAttribute("aria-checked", "true");
    await expect(diff).toContainText("notes.txt");
  }
  expect(opens()).toBe(loaded);
});

test("choisir-l-apparence CA-8 : en sombre Halo coché, une étiquette pleine, le segment brand et le focus portent une lueur, une lane jamais ; Halo décoché, aucune", async ({
  page,
}) => {
  await openRefs(page);
  await choice(page, "Dark").click();
  await expect.poll(() => dataset(page, "halo")).toBe("on");
  const on = await glows(page);
  expect(on.lane).toBe("none");
  expect(on.label).not.toBe("none");
  expect(on.brand).not.toBe("none");

  // Focus : un segment non actif atteint au clavier.
  await arrow(page).focus();
  await page.keyboard.press("Shift+Tab");
  const focus = () =>
    page.evaluate(() => ({
      visible: document.activeElement?.matches(":focus-visible"),
      shadow: getComputedStyle(document.activeElement!).boxShadow,
    }));
  expect(await focus()).toMatchObject({ visible: true });
  expect((await focus()).shadow).not.toBe("none");

  await openMenu(page);
  await haloBox(page).click();
  await expect(haloBox(page)).toHaveAttribute("aria-checked", "false");
  await expect.poll(() => dataset(page, "halo")).toBe("off");
  expect(await glows(page)).toEqual({ lane: "none", label: "none", brand: "none" });
  await arrow(page).focus();
  await page.keyboard.press("Shift+Tab");
  expect((await focus()).shadow).toBe("none");
});

test("choisir-l-apparence CA-9 : en thème effectif clair la case Halo reste modifiable et aucune lueur ne s'affiche ; au retour en sombre la lueur suit la case sans autre geste", async ({
  page,
}) => {
  await openRefs(page, "light");
  // System avec macOS en clair.
  await expect.poll(() => dataset(page, "theme")).toBe("light");
  await openMenu(page);
  await expect(haloBox(page)).toBeEnabled();
  await expect(haloBox(page)).toHaveAttribute("aria-checked", "true");
  const none = { lane: "none", label: "none", brand: "none" };
  expect(await glows(page)).toEqual(none);

  // Décocher puis recocher en clair : la case est modifiable, toujours aucune lueur.
  await haloBox(page).click();
  await expect(haloBox(page)).toHaveAttribute("aria-checked", "false");
  expect(await glows(page)).toEqual(none);
  await haloBox(page).click();
  await expect(haloBox(page)).toHaveAttribute("aria-checked", "true");
  expect(await glows(page)).toEqual(none);

  // Retour en sombre, case cochée : la lueur apparaît (Dark, puis System avec macOS en sombre) ; jamais sur une lane.
  await choice(page, "Dark").click();
  await expect.poll(async () => (await glows(page)).label).not.toBe("none");
  expect((await glows(page)).lane).toBe("none");
  await choice(page, "Light").click();
  await expect.poll(async () => (await glows(page)).label).toBe("none");
  await choice(page, "System").click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(async () => (await glows(page)).label).not.toBe("none");
  expect((await glows(page)).lane).toBe("none");

  // Case décochée : clair puis retour en sombre, toujours aucune lueur.
  await haloBox(page).click();
  await expect(haloBox(page)).toHaveAttribute("aria-checked", "false");
  expect(await glows(page)).toEqual(none);
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => dataset(page, "theme")).toBe("light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => dataset(page, "theme")).toBe("dark");
  expect(await glows(page)).toEqual(none);
});

test("choisir-l-apparence CA-10 : thème, palettes et halo choisis sont écrits dans preferences.json et restaurés à la relance", async ({
  page,
}) => {
  await openRefs(page);
  await openMenu(page);
  await entry(page, "Light palette", "Kraken").click();
  await haloBox(page).click();
  await entry(page, "Theme", "Light").click();
  await expect
    .poll(() => ws.storedPreferences())
    .toMatchObject({
      version: 9,
      dark_palette: "neon",
      light_palette: "kraken",
      halo: false,
      theme: "light",
    });

  await page.goto(ws.url);
  await expect(page.getByRole("heading", { name: "my-repo" })).toBeVisible();
  await expect.poll(() => dataset(page, "palette")).toBe("kraken");
  await expect.poll(() => dataset(page, "halo")).toBe("off");
  await expect.poll(() => colors(page)).toEqual(PALETTES.kraken.light);
  await openMenu(page);
  await expect(entry(page, "Theme", "Light")).toHaveAttribute("aria-checked", "true");
  await expect(entry(page, "Dark palette", "Neon")).toHaveAttribute("aria-checked", "true");
  await expect(entry(page, "Light palette", "Kraken")).toHaveAttribute("aria-checked", "true");
  await expect(haloBox(page)).toHaveAttribute("aria-checked", "false");
});

test("choisir-l-apparence CA-11 : Kraken et Halo décoché choisis dans History s'appliquent à Welcome, ProfileSettings, DiffView et à un dialogue", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  ws.rememberProfiles(["Work"]);
  ws.rememberRecent([ws.repo("diff")]);
  await page.goto(ws.url);
  await expect(page.getByRole("button", { name: "Filler 60" })).toBeVisible();
  await choice(page, "Dark").click();
  await openMenu(page);
  await entry(page, "Dark palette", "Kraken").click();
  await haloBox(page).click();
  await expect
    .poll(() => ws.storedPreferences())
    .toMatchObject({ dark_palette: "kraken", halo: false });
  const kraken = async () => {
    expect(await dataset(page, "palette")).toBe("kraken");
    expect(await dataset(page, "halo")).toBe("off");
    expect(await colors(page)).toEqual(PALETTES.kraken.dark);
  };
  await kraken();
  await page.keyboard.press("Escape");

  // Dialogue : Clone… du RepoPicker.
  await page
    .getByRole("button", { name: /my-repo/ })
    .first()
    .click();
  await page.getByRole("menuitem", { name: /Clone…/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await kraken();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // DiffView.
  await page.evaluate(() => {
    const scroller = (document.querySelector("[role=list]") as HTMLElement).parentElement!;
    scroller.scrollTop = scroller.scrollHeight;
  });
  await page.getByRole("button", { name: "Rework notes and logo" }).click();
  await page
    .getByRole("region", { name: "Commit detail" })
    .getByRole("button", { name: /notes\.txt/ })
    .click();
  await expect(page.getByRole("region", { name: "File diff" })).toBeVisible();
  await kraken();
  await page.keyboard.press("Escape");

  // ProfileSettings.
  await page.keyboard.press("ControlOrMeta+,");
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Work");
  await kraken();
  await page.keyboard.press("Escape");

  // Welcome, à la relance sans dépôt mémorisé.
  ws.rememberRecent([]);
  await page.goto(ws.url);
  await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
  await expect.poll(() => dataset(page, "palette")).toBe("kraken");
  await kraken();
});

test("explorer-l-historique CA-41 / CA-50 / choisir-l-apparence CA-8 : nœuds (commit, WIP, stash), fil de la colonne des refs et cadre ont une lueur en sombre avec Halo, aucune Halo décoché ni en clair ; les lanes, le trait du WIP, la bande et la ligne survolée n'en ont jamais", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  writeFileSync(join(repo, "wip-note.txt"), "work in progress\n");
  ws.rememberLastRepository(repo);

  const glows = () =>
    page.evaluate(() => {
      const one = (selector: string, pseudo?: string) => {
        const el = document.querySelector(selector);
        if (!el) return `missing ${selector}`;
        return getComputedStyle(el, pseudo).boxShadow;
      };
      // Toutes les arêtes des lignes (droites, arrondies, obliques), puis le trait du WIP sur sa ligne et dans la liste.
      const strokes = [
        ...document.querySelectorAll("[role=list] [data-lanes] > svg > path"),
        ...document.querySelectorAll(".link, .wip-link-line"),
      ].map((el) => ({
        d: el.getAttribute("d") ?? "",
        cls: ["link", "wip-link-line"].find((c) => el.classList.contains(c)) ?? "",
        filter: getComputedStyle(el).filter,
        stroke: getComputedStyle(el).stroke,
        width: getComputedStyle(el).strokeWidth,
        dashes: getComputedStyle(el).strokeDasharray,
      }));
      const bandShadows = [
        ...document.querySelectorAll("[data-band], [data-band-graph]"),
        ...document.querySelectorAll(".row"),
      ].map((el) => getComputedStyle(el).boxShadow);
      // La lueur d'un nœud déborde de la ligne : la colonne du graphe ne la coupe qu'au-delà de 8 px.
      const lanes = document.querySelector("[role=list] [data-lanes]");
      const clip = lanes
        ? {
            overflow: getComputedStyle(lanes).overflowY,
            margin: getComputedStyle(lanes).overflowClipMargin,
          }
        : null;
      return {
        bandShadows,
        strokes,
        clip,
        commitNode: one('[data-node]:not([data-wip]):not([data-shape="square"])', "::after"),
        wipNode: one("[data-node][data-wip]", "::after"),
        stashNode: one('[data-node][data-shape="square"]', "::after"),
        refsColumn: one("[data-wire]"),
        frame: one("[data-frame]"),
      };
    });

  /** Tracé, couleur, épaisseur et pointillés des traits, sans la lueur. */
  const drawn = async () =>
    JSON.stringify(
      (await glows()).strokes.map(({ d, cls, stroke, width, dashes }) => ({
        d,
        cls,
        stroke,
        width,
        dashes,
      })),
    );
  /** Les traits une fois la mise en page du WIP posée : deux lectures de suite identiques. */
  async function settledDrawn() {
    let previous = "";
    await expect
      .poll(async () => {
        const current = await drawn();
        const same = current === previous;
        previous = current;
        return same;
      })
      .toBe(true);
    return previous;
  }

  for (const [theme, palette, halo, glowing] of [
    ["dark", "neon", true, true],
    ["dark", "neon", false, false],
    ["dark", "kraken", true, true],
    ["dark", "kraken", false, false],
    ["light", "neon", true, false],
  ] as const) {
    ws.rememberAppearance({ theme, palette, halo });
    await page.goto(ws.url);
    await expect.poll(() => dataset(page, "theme")).toBe(theme);
    await expect.poll(() => dataset(page, "halo")).toBe(halo ? "on" : "off");
    await expect(page.locator("[data-node][data-wip]")).toBeVisible();
    await expect(page.locator("[data-frame]")).toHaveCount(1);
    await expect(page.locator(".wip-link-line")).toHaveCount(1);
    const { bandShadows, strokes, clip, ...seen } = await glows();
    expect(clip?.overflow).toBe("clip");
    expect(clip?.margin).toMatch(/(^|\s)8px$/);
    // Lanes et trait du WIP : jamais de lueur, et le même trait Halo coché ou décoché.
    const label = `(${theme} ${palette}, Halo ${halo})`;
    expect(
      strokes.some((s) => s.cls === "link"),
      `trait WIP sur sa ligne ${label}`,
    ).toBe(true);
    expect(
      strokes.some((s) => s.cls === "wip-link-line"),
      `trait WIP dans la liste ${label}`,
    ).toBe(true);
    expect(
      strokes.some((s) => /^M[\d.]+ 0V34$/.test(s.d)),
      `arête droite ${label}`,
    ).toBe(true);
    expect(
      strokes.some((s) => s.d.includes("Q")),
      `arête arrondie ou oblique ${label}`,
    ).toBe(true);
    for (const s of strokes) expect(s.filter, `${s.cls || s.d} ${label}`).toBe("none");

    // La bande et les lignes (survolées ou non) ne portent jamais de lueur, Halo coché compris.
    expect(bandShadows.length).toBeGreaterThan(0);
    for (const shadow of bandShadows) expect(shadow, `bande (${theme}, Halo ${halo})`).toBe("none");
    for (const [name, value] of Object.entries(seen)) {
      expect(value, `${name} ${label}`).not.toMatch(/^missing/);
      if (glowing) expect(value, `${name} ${label}`).not.toBe("none");
      else expect(value, `${name} ${label}`).toBe("none");
    }

    // Même page, Halo décoché : couleur, épaisseur, tracé et pointillés des traits inchangés.
    if (theme === "dark" && halo) {
      const withHalo = await settledDrawn();
      await openMenu(page);
      await haloBox(page).click();
      await expect.poll(() => dataset(page, "halo")).toBe("off");
      await page.keyboard.press("Escape");
      expect(await drawn(), `traits ${label} puis Halo décoché`).toBe(withHalo);
    }
  }
});

test("explorer-l-historique CA-12, CA-30 : le nœud d'un commit et d'un stash est rempli de la couleur de sa lane, initiales en gras et icône en on-label, dans les quatre combinaisons, à chaud ; le nœud WIP garde le fond surface", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  writeFileSync(join(repo, "wip-note.txt"), "work in progress\n");
  ws.rememberLastRepository(repo);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(ws.url);
  await expect(page.locator("[data-node][data-wip]")).toBeVisible();
  await expect(page.locator('[data-node][data-shape="square"]')).toHaveCount(1);
  await markPage(page);

  /** Style calculé de chaque nœud, avec les tokens résolus sur le nœud lui-même. */
  const nodes = () =>
    page.locator("[data-node]").evaluateAll((els) =>
      els.map((el) => {
        const resolved = (value: string) => {
          const probe = document.createElement("span");
          probe.style.color = value;
          el.append(probe);
          const color = getComputedStyle(probe).color;
          probe.remove();
          return color;
        };
        const style = getComputedStyle(el);
        const icon = el.querySelector("[data-icon=stash] svg");
        return {
          kind: el.hasAttribute("data-wip") ? "wip" : el.getAttribute("data-shape")!,
          background: style.backgroundColor,
          border: style.borderTopColor,
          color: style.color,
          weight: style.fontWeight,
          size: parseFloat(style.fontSize),
          icon: icon && getComputedStyle(icon).stroke,
          lane: resolved("var(--lane)"),
          onLabel: resolved("var(--on-label)"),
          surface: resolved("var(--surface)"),
        };
      }),
    );

  const onLabels: string[] = [];
  for (const theme of ["Dark", "Light"] as const) {
    await choice(page, theme).click();
    for (const palette of ["Neon", "Kraken"] as const) {
      await openMenu(page);
      await entry(page, `${theme} palette`, palette).click();
      await page.keyboard.press("Escape");
      await expect.poll(() => dataset(page, "theme")).toBe(theme.toLowerCase());
      await expect.poll(() => dataset(page, "palette")).toBe(palette.toLowerCase());

      const seen = await nodes();
      const label = `${palette} ${theme}`;
      const kinds = seen.map((n) => n.kind);
      for (const kind of ["wip", "circle", "square"]) expect(kinds, label).toContain(kind);
      for (const n of seen.filter((n) => n.kind === "circle" || n.kind === "square")) {
        expect(n.background, `fond ${n.kind} ${label}`).toBe(n.lane);
        expect(n.border, `contour ${n.kind} ${label}`).toBe(n.lane);
        expect(n.color, `texte ${n.kind} ${label}`).toBe(n.onLabel);
        expect(n.weight, `graisse ${label}`).toBe("700");
        expect(n.size, `taille ${label}`).toBeGreaterThanOrEqual(12);
        if (n.kind === "square") expect(n.icon, `icône ${label}`).toBe(n.onLabel);
      }
      const wip = seen.find((n) => n.kind === "wip")!;
      expect(wip.background, `fond WIP ${label}`).toBe(wip.surface);
      onLabels.push(seen[0].onLabel);
    }
  }
  // Foncé en sombre (Neon, Kraken), blanc en clair.
  expect(onLabels).toEqual([
    "rgb(17, 19, 22)",
    "rgb(11, 14, 20)",
    "rgb(255, 255, 255)",
    "rgb(255, 255, 255)",
  ]);
  expect(await pageKept(page)).toBe(true);
});
