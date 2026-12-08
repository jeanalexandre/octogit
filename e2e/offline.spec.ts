import { expect, test } from "@playwright/test";
import { Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

test.use({ timezoneId: "UTC" });

for (const size of [
  { width: 1500, height: 900 },
  { width: 1280, height: 720 },
]) {
  test(`explorer-l-historique CA-5 : réseau coupé, FetchStatus dit « offline », le graphe reste consultable et rien ne change, puis le réseau revient (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = ws.repo("refs");
    ws.rememberRecent([repo]);
    const bare = ws.originOf(repo);
    // `origin` en URL SSH : le faux `ssh` du pont répond « Could not resolve hostname » (code 255).
    ws.setOrigin(repo, "git@github.com:org/app.git");
    const heads = ws.localHeads(repo);
    const status = ws.git(repo, "status", "--porcelain=v2");
    const config = ws.gitConfigBytes(repo);

    await page.goto(ws.urlWith({ fake_ssh_mode: "offline", fetch_interval_ms: "1000" }));

    const indicator = page.locator(".fetch-status");
    await expect(indicator).toHaveText("offline");
    // Un seul Toast hors ligne d'une ligne (barre `warning`, icône de réseau coupé), avec « Details » (sortie brute).
    const toasts = page.getByRole("list", { name: "Notifications" }).getByRole("listitem");
    await expect(toasts).toHaveCount(1);
    await expect(toasts.first()).toHaveAttribute("data-type", "offline");
    await expect(toasts.first().locator(".icon svg")).toHaveClass(/lucide-wifi-off/);
    await expect(toasts.first()).toContainText("Fetch failed:");
    await toasts.first().getByRole("button", { name: "Details" }).click();
    await expect(toasts.first().locator("pre")).toContainText("Could not resolve hostname");
    // Le graphe reste consultable : les commits sont là et une ligne se sélectionne.
    const rows = page.locator('[role="listitem"]:has([data-band])');
    await expect(rows.first()).toBeVisible();
    await rows.first().click();
    await expect(indicator).toHaveText("offline");
    expect(ws.localHeads(repo)).toBe(heads);
    expect(ws.git(repo, "status", "--porcelain=v2")).toBe(status);
    expect(ws.gitConfigBytes(repo).equals(config)).toBe(true);
    // Plusieurs échecs plus tard, toujours un seul Toast.
    await expect.poll(() => ws.fakeSshLog().length, { timeout: 10_000 }).toBeGreaterThan(2);
    await expect(toasts).toHaveCount(1);

    // Le réseau revient (ici : `origin` redevient joignable) : au fetch suivant, « fetched n min ago ».
    ws.setOrigin(repo, bare);
    await expect(indicator).toHaveText(/^fetched /, { timeout: 10_000 });
    await expect(toasts).toHaveCount(1);
  });
}

test("explorer-l-historique CA-45, CA-47 : le Toast hors ligne est encore là 12 s après, ne part que par son bouton et aucun autre n'apparaît ensuite", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const repo = ws.repo("refs");
  ws.rememberRecent([repo]);
  ws.setOrigin(repo, "git@github.com:org/app.git");
  await page.goto(ws.urlWith({ fake_ssh_mode: "offline", fetch_interval_ms: "1000" }));
  const toasts = page.getByRole("list", { name: "Notifications" }).getByRole("listitem");
  await expect(toasts).toHaveCount(1);
  await expect(toasts.first()).toHaveAttribute("data-type", "offline");
  // Aucune ligne de message ailleurs que dans le Toast.
  await expect(page.getByRole("alert").filter({ hasNot: page.locator("button") })).toHaveCount(0);
  await page.waitForTimeout(12_000);
  await expect(toasts).toHaveCount(1);
  await toasts.first().getByRole("button", { name: "Close notification" }).click();
  await expect(toasts).toHaveCount(0);
  const seen = ws.fakeSshLog().length;
  await expect.poll(() => ws.fakeSshLog().length, { timeout: 10_000 }).toBeGreaterThan(seen + 2);
  await expect(toasts).toHaveCount(0);
  await expect(page.locator(".fetch-status")).toHaveText("offline");
});

test("explorer-l-historique CA-47, CA-45 : réseau coupé puis refus de clé, le Toast est remplacé par un Toast d'erreur du nouveau texte, un seul reste ; l'inverse aussi ; fermé, aucun autre", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const repo = ws.repo("refs");
  ws.rememberRecent([repo]);
  ws.setOrigin(repo, "git@github.com:org/app.git");
  await page.goto(ws.urlWith({ fake_ssh_mode: "offline", fetch_interval_ms: "500" }));
  const toasts = page.getByRole("list", { name: "Notifications" }).getByRole("listitem");
  await expect(toasts).toHaveCount(1);
  await expect(toasts.first()).toHaveAttribute("data-type", "offline");

  // Le faux `ssh` change de réponse : le mode se lit dans l'adresse à chaque appel du pont.
  const setMode = (mode: string) =>
    page.evaluate((m) => {
      const url = new URL(window.location.href);
      url.searchParams.set("fake_ssh_mode", m);
      window.history.replaceState(null, "", url);
    }, mode);
  await setMode("denied");
  await expect(toasts).toHaveCount(1);
  await expect(toasts.first()).toHaveAttribute("data-type", "error");
  await expect(toasts.first()).toContainText("Permission denied (publickey).");
  await expect(page.getByText("offline", { exact: true })).toHaveCount(0);

  await setMode("offline");
  await expect(toasts).toHaveCount(1);
  await expect(toasts.first()).toHaveAttribute("data-type", "offline");
  await expect(toasts.first()).toContainText("Could not resolve hostname");

  // Fermé : la prochaine cause ne rouvre rien.
  await toasts.first().getByRole("button", { name: "Close notification" }).click();
  await setMode("denied");
  const seen = ws.fakeSshLog().length;
  await expect.poll(() => ws.fakeSshLog().length, { timeout: 10_000 }).toBeGreaterThan(seen + 2);
  await expect(toasts).toHaveCount(0);
});

test("explorer-l-historique CA-46 : un Fetch manuel réussi avant la minute lève « offline » dès sa fin", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  ws.rememberRecent([repo]);
  const bare = ws.originOf(repo);
  ws.setOrigin(repo, "git@github.com:org/app.git");
  await page.goto(ws.urlWith({ fake_ssh_mode: "offline", fetch_interval_ms: "3600000" }));
  await expect(page.locator(".fetch-status")).toHaveText("offline");
  ws.setOrigin(repo, bare);
  await page.getByRole("button", { name: "Fetch" }).click();
  await expect(page.locator(".fetch-status")).toHaveText(/^fetched /);
});

test("explorer-l-historique CA-43 : un refus d'authentification n'est pas une coupure : pas d'« offline », un Toast « Fetch failed: … » avec Details, rien ne change", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  ws.rememberRecent([repo]);
  ws.setOrigin(repo, "git@github.com:org/app.git");
  const heads = ws.localHeads(repo);
  const status = ws.git(repo, "status", "--porcelain=v2");
  await page.goto(ws.urlWith({ fake_ssh_mode: "denied", fetch_interval_ms: "500" }));
  await expect(page.locator('[role="listitem"]:has([data-band])').first()).toBeVisible();
  const toasts = page.getByRole("list", { name: "Notifications" }).getByRole("listitem");
  await expect(toasts).toHaveCount(1);
  await expect(toasts.first()).toHaveAttribute("data-type", "error");
  await expect(toasts.first().locator(".icon svg")).toHaveClass(/lucide-circle-x/);
  await expect(toasts.first()).toContainText(
    "Fetch failed: git@github.com: Permission denied (publickey).",
  );
  await toasts.first().getByRole("button", { name: "Details" }).click();
  await expect(toasts.first().locator("pre")).toContainText(
    "fatal: Could not read from remote repository.",
  );
  // Plusieurs fetches ont eu le temps d'échouer : jamais « offline », toujours un seul Toast.
  await expect.poll(() => ws.fakeSshLog().length, { timeout: 10_000 }).toBeGreaterThan(2);
  await expect(page.getByText("offline", { exact: true })).toHaveCount(0);
  await expect(toasts).toHaveCount(1);
  expect(ws.localHeads(repo)).toBe(heads);
  expect(ws.git(repo, "status", "--porcelain=v2")).toBe(status);
});
