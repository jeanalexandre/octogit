import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { toasts, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const sidebar = (page: Page) => page.getByRole("navigation", { name: "Branches" });
/** Lignes de la section `index` du panneau (0 : Local, 1 : origin dans la fixture `refs`). */
const section = (page: Page, index: number) => sidebar(page).locator(".items").nth(index);
const dialog = (page: Page) => page.getByRole("dialog");
const ahead = (page: Page) => page.getByRole("group", { name: "Ahead and behind" });
/** Nom de la branche courante dans l'en-tête, suivie ou non. */
const headerBranch = (page: Page) => page.getByRole("button", { name: /^Switch branch: / });

async function open(page: Page, repo: string) {
  ws.rememberLastRepository(repo);
  await page.goto(ws.url);
  await expect(sidebar(page).locator("h2", { hasText: "Local" })).toBeVisible();
}

const current = (repo: string) => ws.git(repo, "branch", "--show-current");
const originRefs = (repo: string) => ws.git(`${repo}-origin.git`, "for-each-ref");
const commitCount = (repo: string) => ws.git(repo, "rev-list", "--all", "--count");

/** CA-23 : HEAD sur une branche, aucun commit créé, `origin` inchangé. */
function expectSafe(repo: string, before: { commits: string; origin: string }) {
  expect(() => ws.git(repo, "symbolic-ref", "-q", "HEAD")).not.toThrow();
  expect(commitCount(repo)).toBe(before.commits);
  expect(originRefs(repo)).toBe(before.origin);
}

const snapshot = (repo: string) => ({ commits: commitCount(repo), origin: originRefs(repo) });

/** `refs` avec `feature/graph` en local et sur `origin`, sur le même commit. */
function withFeatureGraph(repo: string) {
  ws.git(repo, "branch", "feature/graph", "main");
  ws.git(repo, "push", "-q", "origin", "feature/graph");
}

test("gerer-les-branches CA-1 : un double-clic sur une branche du panneau en fait la branche courante, sans changer d'écran", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  const before = snapshot(repo);
  await open(page, repo);
  expect(current(repo)).toBe("develop");

  await section(page, 0).getByRole("button", { name: "profiles" }).dblclick();

  await expect.poll(() => current(repo)).toBe("feature/profiles");
  expect(ws.git(repo, "status", "--porcelain")).toBe("");
  expect(ws.git(repo, "diff", "feature/profiles")).toBe("");
  await expect(sidebar(page).locator(".items [aria-current='true']").first()).toHaveText(
    /profiles/,
  );
  await expect(headerBranch(page)).toHaveText("feature/profiles");
  await expect(page.locator("main.history")).toBeVisible();
  expectSafe(repo, before);
});

test("gerer-les-branches CA-1 : un double-clic sur la RefLabel d'une branche du graphe la rend courante", async ({
  page,
}) => {
  // Fenêtre où les quatre colonnes gardent leurs largeurs par défaut : le nom de la ref n'est pas coupé, donc
  // aucune étiquette flottante ne passe par-dessus celle qu'on clique.
  await page.setViewportSize({ width: 1500, height: 900 });
  const repo = ws.repo("refs");
  const before = snapshot(repo);
  await open(page, repo);

  await page.locator("[data-ref][title='feature/profiles']").first().dblclick();

  await expect.poll(() => current(repo)).toBe("feature/profiles");
  await expect(headerBranch(page)).toHaveText("feature/profiles");
  expectSafe(repo, before);
});

test("gerer-les-branches CA-2 : le sélecteur filtré sur `graph` ne montre que feature/graph et origin/feature/graph, son choix fait le checkout", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  withFeatureGraph(repo);
  const before = snapshot(repo);
  await open(page, repo);

  await page.getByRole("button", { name: /Switch branch/ }).click();
  await page.getByRole("combobox", { name: "Filter branches" }).fill("graph");
  await expect(page.getByRole("option")).toHaveText(["feature/graph", "origin/feature/graph"]);

  await page.getByRole("option", { name: "origin/feature/graph" }).click();
  await expect.poll(() => current(repo)).toBe("feature/graph");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  expectSafe(repo, before);
});

test("gerer-les-branches CA-2 : le sélecteur se commande au clavier", async ({ page }) => {
  const repo = ws.repo("refs");
  withFeatureGraph(repo);
  await open(page, repo);

  await page.getByRole("button", { name: /Switch branch/ }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.type("graph");
  await page.keyboard.press("Enter");

  await expect.poll(() => current(repo)).toBe("feature/graph");
});

test("gerer-les-branches CA-3 : clic droit › Checkout sur une branche locale du panneau et sur l'étiquette d'une branche du graphe", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  const before = snapshot(repo);
  await open(page, repo);

  await section(page, 0).getByRole("button", { name: "profiles" }).click({ button: "right" });
  await expect(page.getByRole("menu")).toBeVisible();
  // Chaque entrée occupe toute la largeur du menu : fond de survol et zone cliquable pleine largeur.
  const menuBox = await page.getByRole("menu").boundingBox();
  const entryBoxes = await page
    .getByRole("menuitem")
    .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().width));
  expect(entryBoxes.length).toBeGreaterThan(0);
  for (const width of entryBoxes) {
    expect(width).toBeGreaterThan(menuBox!.width - 24);
  }
  // `develop` (courante) reçoit : la source `feature/profiles` propose Merge et Rebase (S-36).
  await expect(page.getByRole("menuitem")).toHaveText([
    "Checkout",
    // Dépôt sans profil (S-91) : merge et rebase restent actifs, sans raison ; le clic est refusé par un `Toast`.
    "Merge feature/profiles into develop",
    "Rebase develop onto feature/profiles",
    "Rename",
    "Delete local",
    "Reset develop to here ›",
  ]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  expect(current(repo)).toBe("develop");

  await section(page, 0).getByRole("button", { name: "profiles" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Checkout" }).click();
  await expect.poll(() => current(repo)).toBe("feature/profiles");

  await page.locator("[data-ref][title='develop']").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Checkout" }).click();
  await expect.poll(() => current(repo)).toBe("develop");
  expectSafe(repo, before);
});

test("gerer-les-branches CA-3 : la touche menu ou Maj+F10 ouvre le menu d'une branche du panneau", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  await open(page, repo);

  await section(page, 0).getByRole("button", { name: "profiles" }).focus();
  await page.keyboard.press("Shift+F10");
  await expect(page.getByRole("menuitem", { name: "Checkout" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect.poll(() => current(repo)).toBe("feature/profiles");
});

for (const gesture of ["double-clic", "sélecteur", "clic droit"] as const) {
  test(`gerer-les-branches CA-4 : le checkout d'origin/spike/gix par ${gesture} crée spike/gix qui la suit, courante, 0 / 0`, async ({
    page,
  }) => {
    const repo = ws.repo("refs");
    const before = snapshot(repo);
    await open(page, repo);
    expect(ws.git(repo, "branch", "--list", "spike/gix")).toBe("");
    const row = section(page, 1).getByRole("button", { name: "gix" });

    if (gesture === "double-clic") {
      await row.dblclick();
    } else if (gesture === "clic droit") {
      await row.click({ button: "right" });
      await page.getByRole("menuitem", { name: "Checkout" }).click();
    } else {
      await page.getByRole("button", { name: /Switch branch/ }).click();
      await page.getByRole("combobox", { name: "Filter branches" }).fill("gix");
      await page.getByRole("option", { name: "origin/spike/gix" }).click();
    }

    await expect.poll(() => current(repo)).toBe("spike/gix");
    expect(ws.git(repo, "rev-parse", "spike/gix")).toBe(
      ws.git(repo, "rev-parse", "origin/spike/gix"),
    );
    expect(ws.git(repo, "rev-parse", "--abbrev-ref", "spike/gix@{upstream}")).toBe(
      "origin/spike/gix",
    );
    await expect(headerBranch(page)).toHaveText("spike/gix");
    await expect(ahead(page).getByLabel("0 commits ahead")).toBeVisible();
    await expect(ahead(page).getByLabel("0 commits behind")).toBeVisible();
    expectSafe(repo, before);
  });
}

test("gerer-les-branches CA-4 : une locale sur le même commit que l'origin/… est checkoutée sans confirmation, rien n'est créé ni déplacé", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  withFeatureGraph(repo);
  const before = snapshot(repo);
  const heads = ws.git(repo, "for-each-ref", "refs/heads");
  await open(page, repo);

  await section(page, 1).getByRole("button", { name: "graph" }).dblclick();

  await expect.poll(() => current(repo)).toBe("feature/graph");
  await expect(dialog(page)).toHaveCount(0);
  expect(ws.git(repo, "for-each-ref", "refs/heads")).toBe(heads);
  expectSafe(repo, before);
});

/** Locale `<branch>` remise sur `origin/<branch>` : même commit, suivie, courante, 0 / 0, sans dialogue ni `Toast`. */
async function expectResynced(page: Page, repo: string, branch: string) {
  const remote = ws.git(repo, "rev-parse", `origin/${branch}`);
  // La branche peut être déjà courante : on attend qu'elle soit sur la distante.
  await expect.poll(() => ws.git(repo, "rev-parse", branch)).toBe(remote);
  expect(current(repo)).toBe(branch);
  expect(ws.git(repo, "rev-parse", "--abbrev-ref", `${branch}@{upstream}`)).toBe(
    `origin/${branch}`,
  );
  await expect(headerBranch(page)).toHaveText(branch);
  await expect(ahead(page).getByLabel("0 commits ahead")).toBeVisible();
  await expect(ahead(page).getByLabel("0 commits behind")).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  await expect(toasts(page)).toHaveCount(0);
}

test("gerer-les-branches CA-21 : un double-clic sur une origin/… dont la locale est en retard remet la locale dessus, suivie et courante, sans dialogue ni Toast", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  withFeatureGraph(repo);
  ws.git(repo, "branch", "-f", "feature/graph", "main~1");
  const before = snapshot(repo);
  await open(page, repo);

  await section(page, 1).getByRole("button", { name: "graph" }).dblclick();

  await expectResynced(page, repo, "feature/graph");
  expectSafe(repo, before);
});

/** Gestes de checkout d'`origin/develop`, dont le commit ne porte que cette branche. */
const originDevelopGestures: Record<string, (page: Page) => Promise<void>> = {
  "double-clic dans le panneau": async (page) => {
    await section(page, 1).getByRole("button", { name: "develop" }).dblclick();
  },
  "double-clic dans le graphe": async (page) => {
    await page.locator("[data-ref][title='origin/develop']").first().dblclick();
  },
  "sélecteur de branche": async (page) => {
    await page.getByRole("button", { name: /Switch branch/ }).click();
    await page.getByRole("combobox", { name: "Filter branches" }).fill("origin/develop");
    await page.getByRole("option", { name: "origin/develop" }).click();
  },
  "clic droit › Checkout": async (page) => {
    await section(page, 1).getByRole("button", { name: "develop" }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Checkout" }).click();
  },
  "Checkout de CommitDetail": async (page) => {
    await page
      .locator('[role="listitem"]:has([data-band])')
      .filter({ hasText: "Remote three" })
      .getByRole("button", { name: /Remote three/ })
      .click();
    await page
      .getByRole("region", { name: "Commit detail" })
      .getByRole("button", { name: "Checkout" })
      .click();
  },
};

for (const [gesture, run] of Object.entries(originDevelopGestures)) {
  for (const tracking of [true, false]) {
    test(`gerer-les-branches CA-21 : ${gesture}, develop divergente${tracking ? "" : " sans suivi"} est remise sur origin/develop, suivie et courante, sans dialogue ni Toast`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1500, height: 900 });
      const repo = ws.repo("refs");
      ws.git(repo, "switch", "-q", "main");
      if (!tracking) ws.git(repo, "branch", "--unset-upstream", "develop");
      const before = snapshot(repo);
      await open(page, repo);

      await run(page);

      await expectResynced(page, repo, "develop");
      expectSafe(repo, before);
    });
  }
}

test("gerer-les-branches CA-21 : develop courante reste courante et passe sur le commit d'origin/develop", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  const before = snapshot(repo);
  await open(page, repo);
  expect(current(repo)).toBe("develop");

  await section(page, 1).getByRole("button", { name: "develop" }).dblclick();

  await expectResynced(page, repo, "develop");
  expectSafe(repo, before);
});

test("gerer-les-branches CA-21 : des modifications qu'écraserait la remise de la branche courante refusent le checkout par le Toast, rien ne bouge", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  appendFileSync(join(repo, "file.txt"), "local edit\n");
  const state = () =>
    [ws.localHeads(repo), ws.git(repo, "status", "--porcelain=v2"), ws.git(repo, "diff")].join(
      "\n",
    );
  const frozen = state();
  const before = snapshot(repo);
  await open(page, repo);

  await section(page, 1).getByRole("button", { name: "develop" }).dblclick();

  await expect(toasts(page)).toHaveCount(1);
  await expect(toasts(page).first()).toContainText(
    "Commit or stash your changes before switching branches.",
  );
  await expect(dialog(page)).toHaveCount(0);
  expect(state()).toBe(frozen);
  expect(current(repo)).toBe("develop");
  expectSafe(repo, before);
});

test("gerer-les-branches CA-21 : le checkout de la locale develop ne la déplace pas, même si elle diffère d'origin/develop", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  ws.git(repo, "switch", "-q", "main");
  const tip = ws.git(repo, "rev-parse", "develop");
  const before = snapshot(repo);
  await open(page, repo);

  await section(page, 0).getByRole("button", { name: "develop" }).dblclick();

  await expect.poll(() => current(repo)).toBe("develop");
  expect(ws.git(repo, "rev-parse", "develop")).toBe(tip);
  await expect(dialog(page)).toHaveCount(0);
  await expect(toasts(page)).toHaveCount(0);
  expectSafe(repo, before);
});

const dirtyGestures: Record<string, (page: Page) => Promise<void>> = {
  "double-clic sur la branche du panneau": async (page) => {
    await section(page, 0).getByRole("button", { name: "profiles" }).dblclick();
  },
  "sélecteur de branche": async (page) => {
    await page.getByRole("button", { name: /Switch branch/ }).click();
    await page.getByRole("combobox", { name: "Filter branches" }).fill("profiles");
    await page.getByRole("option", { name: "feature/profiles", exact: true }).click();
  },
  "clic droit › Checkout": async (page) => {
    await section(page, 0).getByRole("button", { name: "profiles" }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Checkout" }).click();
  },
  "Create branch here": async (page) => {
    await page
      .locator('[role="listitem"]')
      .filter({ hasText: "Add profiles" })
      .first()
      .getByRole("button", { name: /Add profiles/ })
      .click({ button: "right" });
    await page.getByRole("menuitem", { name: "Create branch here" }).click();
    await page.getByRole("textbox", { name: "Branch name" }).fill("fix/dirty");
    await page.keyboard.press("Enter");
  },
};

for (const [gesture, run] of Object.entries(dirtyGestures)) {
  test(`gerer-les-branches CA-6, CA-23 : un checkout qui écraserait une modification, lancé par ${gesture}, est refusé en Toast sans Details, rien ne change`, async ({
    page,
  }) => {
    await page.clock.install();
    const repo = ws.repo("refs");
    await open(page, repo);
    // `file.txt` diffère entre develop et feature/profiles : modifié, Git refuse de l'écraser.
    appendFileSync(join(repo, "file.txt"), "dirty\n");
    const before = snapshot(repo);
    const status = ws.git(repo, "status", "--porcelain");
    const index = ws.git(repo, "diff", "--cached");
    const branches = ws.git(repo, "for-each-ref", "refs/heads");

    await run(page);

    const toast = toasts(page);
    await expect(toast).toHaveCount(1);
    await expect(toast).toContainText("Commit or stash your changes before switching branches.");
    await expect(toast.getByRole("button", { name: "Details" })).toHaveCount(0);
    await expect(toast.getByRole("button", { name: "Close notification" })).toBeVisible();
    await expect(page.locator("main.history p.error")).toHaveCount(0);
    await expect(page.getByRole("banner").locator("p.error, .notice")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Commit detail" }).locator(".error")).toHaveCount(
      0,
    );
    await page.clock.fastForward(12_000);
    await expect(toasts(page)).toHaveCount(1);
    expect(current(repo)).toBe("develop");
    expect(ws.git(repo, "status", "--porcelain")).toBe(status);
    expect(ws.git(repo, "diff", "--cached")).toBe(index);
    expect(ws.git(repo, "for-each-ref", "refs/heads")).toBe(branches);
    expectSafe(repo, before);
    await toast.getByRole("button", { name: "Close notification" }).click();
    await expect(toasts(page)).toHaveCount(0);
  });
}

test("gerer-les-branches CA-25 : un checkout réussi n'émet aucun Toast", async ({ page }) => {
  const repo = ws.repo("refs");
  await open(page, repo);

  await section(page, 0).getByRole("button", { name: "profiles" }).dblclick();
  await expect.poll(() => current(repo)).toBe("feature/profiles");
  await expect(headerBranch(page)).toHaveText("feature/profiles");
  await expect(toasts(page)).toHaveCount(0);
});
