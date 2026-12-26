import { expect, test, type Page } from "@playwright/test";
import { FIXTURE_IDENTITY, isOnTop, Workspace } from "./helpers";

let ws: Workspace;
test.beforeEach(() => {
  ws = new Workspace();
});
test.afterEach(() => ws.dispose());

const sizes = [
  { width: 1500, height: 900 },
  { width: 1280, height: 720 },
];

const fetchAll = (page: Page) =>
  page
    .getByRole("group", { name: "Synchronize" })
    .getByRole("button", { name: "Fetch", exact: true });
const toasts = (page: Page) =>
  page.getByRole("list", { name: "Notifications" }).getByRole("listitem");
const closeButton = (page: Page) => page.getByRole("button", { name: "Close notification" });

for (const size of sizes) {
  test(`suivre-les-resultats CA-1, CA-2, CA-10 : Fetch All réussi affiche un Toast en bas à gauche, 360 px, sans rien déplacer, une seule fois, ×2 à la répétition (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const repo = ws.repo("refs");
    ws.rememberRecent([repo]);
    await page.goto(ws.urlWithFetchInterval(3_600_000));
    await expect(page.getByRole("status")).toHaveText(/^fetched just now$/);
    const graph = page.locator('[role="listitem"]:has([data-band])').first();
    const before = await graph.boundingBox();

    await fetchAll(page).click();

    await expect(toasts(page)).toHaveCount(1);
    await expect(toasts(page).first()).toContainText("Fetched all remotes.");
    // synchroniser CA-29 : succès, coche et barre de 4 px de la même couleur que l'icône.
    await expect(toasts(page).first()).toHaveAttribute("data-type", "success");
    await expect(toasts(page).first().locator(".icon svg")).toHaveClass(/lucide-circle-check/);
    const colors = await toasts(page)
      .first()
      .evaluate((el) => ({
        bar: getComputedStyle(el.querySelector(".bar")!).backgroundColor,
        barWidth: getComputedStyle(el.querySelector(".bar")!).width,
        icon: getComputedStyle(el.querySelector(".icon")!).color,
      }));
    expect(colors.barWidth).toBe("4px");
    expect(colors.bar).toBe(colors.icon);
    const box = await toasts(page).first().boundingBox();
    expect(box).not.toBeNull();
    expect(Math.round(box!.width)).toBe(360);
    expect(Math.round(box!.x)).toBe(12);
    expect(Math.round(box!.y + box!.height)).toBe(size.height - 12);
    expect(await graph.boundingBox()).toEqual(before);
    // Un seul Toast pour ce résultat : le message n'est pas aussi près du bouton.
    await expect(page.getByText("Fetched all remotes.")).toHaveCount(2); // Toast + zone aria-live
    await expect(page.getByRole("group", { name: "Synchronize" })).not.toContainText("Fetched");
    // La couche n'intercepte que ses Toast : seule leur surface reçoit les clics.
    const events = await page.evaluate(() => {
      const layer = document.querySelector<HTMLElement>('ul[aria-label="Notifications"]')!;
      const toast = layer.querySelector<HTMLElement>("[data-toast-id]")!;
      return [getComputedStyle(layer).pointerEvents, getComputedStyle(toast).pointerEvents];
    });
    expect(events).toEqual(["none", "auto"]);

    await fetchAll(page).click();
    await expect(toasts(page)).toHaveCount(1);
    await expect(toasts(page).first()).toContainText("×2");
  });
}

test("suivre-les-resultats CA-1 : un message long sans espace passe à la ligne, en entier, sur 360 px, sans débordement", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  const longPath = `/${"a".repeat(150)}/${"b".repeat(150)}`;
  ws.setOrigin(repo, longPath);
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(fetchAll(page)).toBeVisible();

  await fetchAll(page).click();

  const toast = toasts(page).first();
  await expect(toast).toContainText(longPath);
  const size = await toast.evaluate((el) => {
    const message = el.querySelector<HTMLElement>(".message")!;
    return {
      width: el.getBoundingClientRect().width,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      messageScrollWidth: message.scrollWidth,
      messageClientWidth: message.clientWidth,
      messageHeight: message.getBoundingClientRect().height,
      lineHeight: parseFloat(getComputedStyle(message).lineHeight),
      overflow: getComputedStyle(message).textOverflow,
    };
  });
  expect(Math.round(size.width)).toBe(360);
  expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth);
  expect(size.messageScrollWidth).toBeLessThanOrEqual(size.messageClientWidth);
  expect(size.messageHeight).toBeGreaterThan(size.lineHeight * 2);
  expect(size.overflow).toBe("clip");
});

test("suivre-les-resultats CA-2 : un clic entre deux Toast atteint le contenu dessous, pas la couche", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  ws.setOrigin(repo, "git@github.com:org/app.git");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWith({ fake_ssh_mode: "denied", fetch_interval_ms: "3600000" }));
  await fetchAll(page).click();
  await expect(toasts(page)).toHaveCount(1);
  ws.setOrigin(repo, "/nonexistent/origin");
  await fetchAll(page).click();
  await expect(toasts(page)).toHaveCount(2);

  const gap = await page.evaluate(() => {
    const [upper, lower] = [...document.querySelectorAll("[data-toast-id]")].map((el) =>
      el.getBoundingClientRect(),
    );
    return { x: upper.x + upper.width / 2, y: (upper.bottom + lower.top) / 2 };
  });
  await page.evaluate(() => {
    document.addEventListener(
      "click",
      (event) => {
        const target = event.target as Element;
        document.documentElement.dataset.clickInLayer = String(
          target.closest('ul[aria-label="Notifications"]') !== null,
        );
        document.documentElement.dataset.clickTarget = target.tagName;
      },
      { capture: true },
    );
  }, null);
  await page.mouse.click(gap.x, gap.y);

  expect(
    await page.evaluate(() => [
      document.documentElement.dataset.clickInLayer,
      document.documentElement.dataset.clickTarget,
    ]),
  ).toEqual(["false", expect.not.stringMatching(/^UL$/)]);
  await expect(toasts(page)).toHaveCount(2);
});

test("suivre-les-resultats CA-11 : un Toast reste après un changement d'écran (DiffView), à la même place", async ({
  page,
}) => {
  ws.rememberRecent([ws.repo("diff")]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(page.getByRole("button", { name: "Filler 60" })).toBeVisible();
  await fetchAll(page).click();
  await expect(toasts(page)).toHaveCount(1);
  const box = await toasts(page).first().boundingBox();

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

  await expect(toasts(page)).toHaveCount(1);
  expect(await toasts(page).first().boundingBox()).toEqual(box);
});

test("choisir-l-apparence CA-22 : un Toast change de couleur calculée au changement de thème, sans rechargement", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  ws.rememberRecent([ws.repo("simple")]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await fetchAll(page).click();
  await expect(toasts(page)).toHaveCount(1);
  const colors = () =>
    toasts(page)
      .first()
      .evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color]);
  const dark = await colors();

  await page
    .getByRole("radiogroup", { name: "Theme" })
    .getByRole("radio", { name: "Light" })
    .click();

  await expect.poll(colors).not.toEqual(dark);
  await expect(toasts(page)).toHaveCount(1);
});

test("suivre-les-resultats CA-11 : un Toast reste après un changement de dépôt, à la même place", async ({
  page,
}) => {
  const first = ws.repo("refs", "my-repo");
  const second = ws.repo("simple", "second-repo");
  ws.rememberRecent([first, second]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await expect(page.getByRole("status")).toHaveText(/^fetched just now$/);
  await fetchAll(page).click();
  await expect(toasts(page)).toHaveCount(1);
  const box = await toasts(page).first().boundingBox();

  await page.getByRole("button", { name: /my-repo/ }).click();
  await page.getByRole("menuitem", { name: /second-repo/ }).click();
  await expect(page.getByRole("heading", { name: "second-repo", includeHidden: true })).toHaveCount(
    1,
  );

  await expect(toasts(page)).toHaveCount(1);
  expect(await toasts(page).first().boundingBox()).toEqual(box);
});

test("synchroniser CA-20, suivre-les-resultats CA-4, CA-6, CA-13, CA-14 : un Fetch All refusé donne un Toast d'erreur qui reste, Details montre la sortie brute, Tab l'atteint après l'écran, Échap le ferme et rend le focus", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  ws.setOrigin(repo, "git@github.com:org/app.git");
  ws.rememberLastRepository(repo);
  await page.goto(ws.urlWith({ fake_ssh_mode: "denied", fetch_interval_ms: "3600000" }));
  await expect(fetchAll(page)).toBeVisible();

  await fetchAll(page).click();

  const toast = toasts(page).first();
  await expect(toast).toContainText("Fetch failed: git@github.com: Permission denied (publickey).");
  await expect(toast).not.toContainText("Could not read from remote repository");
  // Le focus n'a pas bougé à l'apparition.
  expect(
    await page.evaluate(
      () =>
        document.activeElement?.closest('ul[aria-label="Notifications"]') !== null &&
        document.activeElement !== null,
    ),
  ).toBe(false);
  const details = toast.getByRole("button", { name: "Details" });
  await details.click();
  await expect(details).toHaveAttribute("aria-expanded", "true");
  await expect(toast.locator("pre")).toContainText("fatal: Could not read from remote repository.");
  expect(
    await toast.locator("pre").evaluate((el) => parseFloat(getComputedStyle(el).maxHeight)),
  ).toBe(240);
  // La barre de bord gauche marque l'erreur.
  await expect(toast).toHaveAttribute("data-type", "error");
  await expect(toast.locator(".icon svg")).toHaveClass(/lucide-circle-x/);
  expect(await toast.locator(".bar").evaluate((el) => getComputedStyle(el).width)).toBe("4px");

  // Tab pressé pour de bon : les contrôles de l'écran d'abord, puis les boutons du Toast, dans cet ordre.
  const inLayer = () =>
    page.evaluate(() => document.activeElement?.closest('ul[aria-label="Notifications"]') !== null);
  await fetchAll(page).focus();
  let entered = false;
  let previous = await page.evaluateHandle(() => document.activeElement);
  for (let i = 0; i < 300 && !entered; i++) {
    await page.keyboard.press("Tab");
    entered = await inLayer();
    if (!entered) previous = await page.evaluateHandle(() => document.activeElement);
  }
  expect(entered).toBe(true);
  // Premier arrêt dans le Toast : Details, puis la fermeture.
  await expect(details).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(closeButton(page)).toBeFocused();

  // Échap ferme ce Toast seul et rend le focus à l'élément d'avant les Toast.
  await page.keyboard.press("Escape");
  await expect(toasts(page)).toHaveCount(0);
  expect(await previous.evaluate((el) => el === document.activeElement)).toBe(true);
});

test("suivre-les-resultats CA-15 : un Toast s'affiche par-dessus un dialogue ouvert, qui garde le focus", async ({
  page,
}) => {
  const repo = ws.forcePushRepo("squash");
  ws.attachWork(repo, FIXTURE_IDENTITY);
  ws.setOrigin(repo, "git@github.com:org/app.git");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWith({ fake_ssh_mode: "denied", fetch_interval_ms: "3600000" }));
  await fetchAll(page).click();
  await expect(toasts(page)).toHaveCount(1);
  // Le Toast peut venir du fetch automatique : Push ignore le clic tant que Fetch All n'est pas fini.
  await expect(fetchAll(page)).toHaveAttribute("aria-busy", "false");

  await page.locator("[data-rewrite]").getByRole("button", { name: "Push", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  expect(await isOnTop(closeButton(page))).toBe(true);
  const focused = await page.evaluate(
    () => document.activeElement?.closest('[role="dialog"]') !== null,
  );
  expect(focused).toBe(true);
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null),
    ).toBe(true);
  }
});

test("suivre-les-resultats CA-16 : un message de saisie invalide reste sous son champ, sans Toast", async ({
  page,
}) => {
  const repo = ws.repo("refs");
  ws.rememberRecent([repo]);
  await page.goto(ws.urlWithFetchInterval(3_600_000));
  await page.getByRole("button", { name: "Branch", exact: true }).click();
  await page.keyboard.type("feature..x");

  await expect(page.getByRole("alert")).toHaveText("Invalid branch name.");
  await expect(toasts(page)).toHaveCount(0);
});
