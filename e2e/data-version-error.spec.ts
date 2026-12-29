import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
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

const RELEASE_PAGE = "https://github.com/jeanalexandre/octogit/releases/latest";

/** Fichiers de données écrits « par une version plus récente » : `version` supérieur, champs inconnus. */
function writeNewerData(): void {
  writeFileSync(
    join(ws.dataDir, "repositories.json"),
    JSON.stringify({ version: 99, recent: [], future: { kept: true } }),
  );
  writeFileSync(
    join(ws.dataDir, "preferences.json"),
    JSON.stringify({ version: 99, hidden_columns: ["author"] }),
  );
  writeFileSync(join(ws.dataDir, "profiles.json"), JSON.stringify({ version: 99, profiles: [] }));
}

/** Commande du pont appelée comme le ferait l'interface (résultat brut). */
async function invoke<T>(page: Page, command: string, args: unknown = {}): Promise<T> {
  return page.evaluate(
    ([name, params]) =>
      (
        window as unknown as {
          __TAURI_INTERNALS__: { invoke: (c: string, a: unknown) => Promise<unknown> };
        }
      ).__TAURI_INTERNALS__.invoke(name as string, params),
    [command, args],
  ) as Promise<T>;
}

for (const size of sizes) {
  test(`distribuer-et-mettre-a-jour CA-16 : des données plus récentes affichent DataVersionError seul, sans rien écrire (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    writeNewerData();
    const before = ws.snapshot(ws.dataDir);
    await page.goto(
      ws.urlWith({ app_version: "1.3.0", fake_open_log: join(ws.root, "opened-pages.log") }),
    );

    await expect(page.getByText("Data written by a newer version.")).toBeVisible();
    await expect(page.getByText("1.3.0")).toBeVisible();
    await expect(page.getByRole("button", { name: "Open release page" })).toBeFocused();
    await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "my-repo" })).toHaveCount(0);
    await expect(page.getByRole("toolbar")).toHaveCount(0);
    await expect(page.getByRole("banner")).toHaveCount(0);

    // Un raccourci de l'application (réglages) reste sans effet.
    await page.keyboard.press("ControlOrMeta+,");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.getByRole("button", { name: "Open release page" }).click();
    await expect.poll(() => ws.openedPages()).toEqual([RELEASE_PAGE]);

    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Quit" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect.poll(() => page.evaluate(() => window.__octogitQuitCount)).toBe(1);

    // Octet pour octet : rien ajouté (ni `.bak`, ni temporaire), rien modifié.
    expect(ws.snapshot(ws.dataDir)).toEqual(before);
    expect(existsSync(`${ws.dataDir}.keychain-fake.json`)).toBe(false);
  });
}

test("distribuer-et-mettre-a-jour CA-16 : les mêmes données à la version courante s'ouvrent sur Welcome", async ({
  page,
}) => {
  ws.rememberProfiles(["Perso"]);
  await page.goto(ws.urlWith({ app_version: "1.3.0" }));
  await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
  await expect(page.getByText("Data written by a newer version.")).toHaveCount(0);
});

// Ce test vérifie la relecture à format égal par un second pont (même build, même dossier) :
// il ne prouve pas qu'une version plus ancienne relit ces données. Les tests Rust de
// `crates/store` et `crates/platform` (versions, nom du trousseau) portent la preuve de CA-9.
test("distribuer-et-mettre-a-jour CA-9 : un second pont relit sur le même dossier profils, règles, récents, préférences et passphrase", async ({
  page,
}) => {
  const repo = ws.repo("simple");
  await page.goto(ws.url);
  await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();

  // Première version : elle écrit les données par le pont.
  const key = await invoke<{ path: string }>(page, "generate_ssh_key", {
    name: "id_ed25519_work",
    passphrase: "correct horse",
  });
  await invoke(page, "save_profile", {
    profile: {
      id: "",
      name: "Work",
      color: 2,
      userName: "Alice Martin",
      userEmail: "alice@example.com",
      signCommits: false,
      sshKeyPath: key.path,
      rules: [{ kind: "path", pattern: "~/Dev/Work/**" }],
    },
  });
  await invoke(page, "open_repository", { path: repo });
  await invoke(page, "set_theme", { theme: "light" });
  await invoke(page, "set_hidden_columns", { columns: ["author"] });
  const saved = ws.snapshot(ws.dataDir);
  expect(ws.fakeKeychain()[key.path]).toBe("correct horse");

  // Version plus ancienne, même format : nouvelle page, nouveaux processus du pont, même dossier.
  rmSync(`${key.path}.pub`);
  await page.goto(ws.url);
  await expect(page.getByRole("heading", { name: "my-repo" })).toBeVisible();
  expect(await invoke(page, "check_data_version")).toBeNull();
  expect(await invoke(page, "get_theme")).toBe("light");
  expect(await invoke(page, "get_hidden_columns")).toEqual(["author"]);
  const profiles = await invoke<{ name: string; rules: { pattern: string }[] }[]>(
    page,
    "list_profiles",
  );
  expect(profiles.map((p) => [p.name, p.rules.map((r) => r.pattern)])).toEqual([
    ["Work", ["~/Dev/Work/**"]],
  ]);
  const recent = await invoke<{ path: string }[]>(page, "list_recent_repositories");
  expect(recent.map((r) => r.path)).toEqual([repo]);
  // La passphrase du trousseau est relue : la clé sans `.pub` se reconstruit sans nouvelle demande.
  const inspected = await invoke<{ needsPassphrase: boolean }>(page, "inspect_ssh_key", {
    path: key.path,
  });
  expect(inspected.needsPassphrase).toBe(false);
  expect(existsSync(`${key.path}.pub`)).toBe(true);
  expect(ws.fakeKeychain()[key.path]).toBe("correct horse");

  // Aucun changement de format : les fichiers n'ont ni copie `.bak` ni champ en plus.
  expect(ws.snapshot(ws.dataDir)).toEqual(saved);
  expect(JSON.parse(readFileSync(join(ws.dataDir, "profiles.json"), "utf8")).version).toBe(2);
});
