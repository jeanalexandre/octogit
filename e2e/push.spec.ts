import { expect, test, type Page } from "@playwright/test";
import { FIXTURE_IDENTITY, toasts, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const sizes = [
  { width: 1500, height: 900 },
  { width: 1920, height: 1080 },
];

/** Dépôt de `push.sh` rattaché à Work : Push n'est pas bloqué par l'identité (voir `identity-push.spec.ts`). */
const pushRepo = (scenario: Parameters<Workspace["pushRepo"]>[0]) => {
  const repo = ws.pushRepo(scenario);
  // Le profil porte l'identité des commits de la fixture : ses commits à pousser sont conformes (S-22).
  ws.attachWork(repo, FIXTURE_IDENTITY);
  return repo;
};
const tracking = (page: Page) => page.getByRole("group", { name: "Ahead and behind" });
/** `PushButton` : son nom accessible commence par « Push » (le menu de `SyncButton` n'en a pas). */
const pushButton = (page: Page) => page.getByRole("button", { name: /^(Push|Pushing)/ });
const branchLabel = (page: Page, name: string) =>
  page.locator("[data-ref]", { hasText: name }).first();
const originHead = (repo: string, branch: string) =>
  ws.git(`${repo}-origin.git`, "rev-parse", `refs/heads/${branch}`);

for (const size of sizes) {
  test(`synchroniser CA-11, CA-12 : Push 2 envoie les 2 commits, l'indicateur passe à 0 / 0 puis le bouton est désactivé (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = pushRepo("ahead");
    ws.rememberRecent([repo]);
    await page.goto(ws.urlWithFetchInterval(3_600_000));
    await expect(tracking(page).getByLabel("2 commits ahead")).toBeVisible();
    await expect(tracking(page).getByLabel("0 commits behind")).toBeVisible();
    const local = ws.git(repo, "rev-parse", "HEAD");
    expect(originHead(repo, "develop")).not.toBe(local);
    const heads = ws.localHeads(repo);
    const status = ws.git(repo, "status", "--porcelain=v2");

    // Sans compteur : l'avance est en ligne 1 (« ↑2 ↓0 »), le bouton dit seulement « Push ».
    await expect(tracking(page)).toHaveText(/↑2\s*↓0/);
    const button = page.getByRole("button", { name: "Push", exact: true });
    await expect(button).toHaveText("Push");
    await expect(button).toHaveAttribute("aria-disabled", "false");
    await button.click();

    await expect(tracking(page).getByLabel("0 commits ahead")).toBeVisible();
    await expect(tracking(page).getByLabel("0 commits behind")).toBeVisible();
    expect(originHead(repo, "develop")).toBe(local);
    expect(ws.localHeads(repo)).toBe(heads);
    expect(ws.git(repo, "status", "--porcelain=v2")).toBe(status);
    await expect(toasts(page)).toHaveCount(1);
    await expect(toasts(page).first()).toContainText("Pushed develop to origin.");
    await expect(page.getByRole("alert")).toHaveCount(0);

    // Rien en avance : désactivé, sans compteur, avec sa raison lisible.
    const idle = pushButton(page);
    await expect(idle).toHaveText("Push");
    await expect(idle).toHaveAttribute("aria-disabled", "true");
    // Aucune ligne de message : la raison est une infobulle, au survol et au focus clavier.
    await page.mouse.move(0, 0);
    await idle.blur();
    await expect(page.getByText("Nothing to push.")).toHaveCount(0);
    await idle.hover();
    await expect(page.getByRole("tooltip")).toHaveText("Nothing to push.");
    await page.mouse.move(0, 0);
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await idle.focus();
    await expect(page.getByRole("tooltip")).toHaveText("Nothing to push.");
    await expect(idle).toHaveAccessibleDescription("Nothing to push.");
  });
}

test("synchroniser CA-12 : une branche publiée sans commit en avance a un bouton désactivé avec sa raison", async ({
  page,
}) => {
  const repo = pushRepo("published");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(tracking(page).getByLabel("0 commits ahead")).toBeVisible();
  await expect(pushButton(page)).toHaveText("Push");
  await expect(pushButton(page)).toHaveAttribute("aria-disabled", "true");
  await pushButton(page).focus();
  await expect(page.getByRole("tooltip")).toHaveText("Nothing to push.");
});

for (const size of sizes) {
  test(`synchroniser CA-13, explorer-l-historique CA-11 : « Not published » puis un clic publie la branche sur origin et la fait suivre (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = pushRepo("unpublished");
    ws.rememberRecent([repo]);
    await page.goto(ws.urlWithFetchInterval(3_600_000));

    // À la place du compteur ; le bouton reste actif.
    await expect(page.locator("header .sync").getByText("Not published")).toBeVisible();
    await expect(tracking(page)).toHaveCount(0);
    await expect(page.getByText(/↑|↓/)).toHaveCount(0);
    await expect(pushButton(page)).toHaveText("Push");
    await expect(pushButton(page)).toHaveAttribute("aria-disabled", "false");
    await expect(branchLabel(page, "local-only")).toHaveAttribute("data-variant", "ahead");
    const head = ws.git(repo, "rev-parse", "HEAD");

    await pushButton(page).click();

    await expect(page.locator("header .sync").getByText("Not published")).toHaveCount(0);
    await expect(branchLabel(page, "local-only")).toHaveAttribute("data-variant", "synced");
    await expect(toasts(page)).toHaveCount(1);
    await expect(toasts(page).first()).toContainText("Pushed local-only to origin.");
    await expect(tracking(page).getByLabel("0 commits ahead")).toBeVisible();
    expect(originHead(repo, "local-only")).toBe(head);
    expect(ws.git(repo, "config", "branch.local-only.remote")).toBe("origin");
    expect(ws.git(repo, "config", "branch.local-only.merge")).toBe("refs/heads/local-only");
    await expect(pushButton(page)).toHaveAttribute("aria-disabled", "true");
  });
}

test("synchroniser CA-15 : la distante a reçu des commits d'un autre clone, le push est refusé, jamais de Force push", async ({
  page,
}) => {
  await page.clock.install();
  const repo = pushRepo("diverged");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(tracking(page).getByLabel("2 commits ahead")).toBeVisible();
  await expect(tracking(page).getByLabel("3 commits behind")).toBeVisible();
  await expect(page.getByText(/force push/i)).toHaveCount(0);
  const remote = originHead(repo, "develop");
  const heads = ws.localHeads(repo);
  const status = ws.git(repo, "status", "--porcelain=v2");

  await pushButton(page).click();

  await expect(toasts(page)).toHaveCount(1);
  await expect(toasts(page).first()).toContainText("origin has commits you do not have locally.");
  // La sortie brute de Git (`[rejected]`) est derrière « Details ».
  await toasts(page).first().getByRole("button", { name: "Details" }).click();
  await expect(toasts(page).first()).toContainText("[rejected]");
  // Le `Toast` de refus reste affiché 12 s après (CA-15, CA-29).
  await page.clock.fastForward(12_000);
  await expect(toasts(page)).toHaveCount(1);
  await expect(page.getByText(/force push/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /force/i })).toHaveCount(0);
  expect(originHead(repo, "develop")).toBe(remote);
  expect(ws.localHeads(repo)).toBe(heads);
  expect(ws.git(repo, "status", "--porcelain=v2")).toBe(status);
  await expect(tracking(page).getByLabel("2 commits ahead")).toBeVisible();
  await expect(tracking(page).getByLabel("3 commits behind")).toBeVisible();
  // Le bouton se relance de nouveau (le refus ne le bloque pas).
  await expect(pushButton(page)).toHaveAttribute("aria-disabled", "false");
});

test("synchroniser CA-14 (décision S-20) : sans remote origin, le push d'une branche « Not published » est refusé par « No origin remote. »", async ({
  page,
}) => {
  const repo = pushRepo("no-origin");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(page.locator("header .sync").getByText("Not published")).toBeVisible();
  await expect(pushButton(page)).toHaveAttribute("aria-disabled", "false");
  await pushButton(page).click();
  await expect(toasts(page).first()).toContainText("No origin remote.");
  await expect(page.locator("header .sync").getByText("Not published")).toBeVisible();
});

test("synchroniser CA-13 : origin existe sans aucune ref origin/…, le bouton est actif et le clic publie la branche", async ({
  page,
}) => {
  const repo = pushRepo("empty-origin");
  expect(ws.git(repo, "branch", "--remotes")).toBe("");
  // Sans branche distante, tout l'historique est à pousser : on le réduit à un commit de l'identité du profil
  // pour que le contrôle des commits à pousser (S-22) n'intervienne pas ici.
  ws.git(repo, "checkout", "-q", "--orphan", "fresh");
  ws.commitAs(repo, "Only commit", { name: "Alice Martin", email: "alice@example.com" });
  ws.git(repo, "branch", "-q", "-D", "local-only");
  ws.git(repo, "branch", "-q", "-m", "local-only");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(page.locator("header .sync").getByText("Not published")).toBeVisible();
  // Le classement des commits à pousser est lu : le bouton actif n'est pas celui d'avant sa lecture.
  await expect(page.locator("[data-push-checked]")).toHaveCount(1);
  await expect(pushButton(page)).toHaveAttribute("aria-disabled", "false");
  await expect(page.getByText("No origin remote.")).toHaveCount(0);
  const head = ws.git(repo, "rev-parse", "HEAD");

  await pushButton(page).click();

  await expect(page.locator("header .sync").getByText("Not published")).toHaveCount(0);
  await expect(toasts(page).first()).toContainText("Pushed local-only to origin.");
  expect(originHead(repo, "local-only")).toBe(head);
  expect(ws.git(repo, "config", "branch.local-only.remote")).toBe("origin");
});
