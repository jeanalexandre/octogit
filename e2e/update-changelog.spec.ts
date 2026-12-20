import { createServer, type Server } from "node:http";
import { type AddressInfo } from "node:net";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { Workspace } from "./helpers";

type Release = { tag: string; body?: string | null };

/** Serveur d'exemple de l'API des releases (jamais GitHub), avec le corps de chaque release. */
class Releases {
  private server: Server;
  private releases: Release[];

  constructor(releases: Release[]) {
    this.releases = releases;
    this.server = createServer((_request, response) => {
      response.setHeader("content-type", "application/json");
      response.end(
        JSON.stringify(
          this.releases.map((release) => ({
            tag_name: release.tag,
            draft: false,
            prerelease: false,
            html_url: `https://github.com/jeanalexandre/octogit/releases/tag/${release.tag}`,
            body: release.body ?? null,
          })),
        ),
      );
    });
  }

  async start(): Promise<this> {
    await new Promise<void>((resolve) => this.server.listen(0, "127.0.0.1", resolve));
    return this;
  }

  get url(): string {
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}/repos/jeanalexandre/octogit/releases`;
  }

  set(releases: Release[]): void {
    this.releases = releases;
  }

  async stop(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }
}

let ws: Workspace;
let servers: Releases[] = [];
test.beforeEach(() => {
  ws = new Workspace();
  servers = [];
});
test.afterEach(async () => {
  for (const server of servers) await server.stop().catch(() => undefined);
  ws.dispose();
});

async function serve(releases: Release[]): Promise<Releases> {
  const server = await new Releases(releases).start();
  servers.push(server);
  return server;
}

function address(server: Releases): string {
  return ws.urlWith({
    app_version: "1.2.0",
    releases_url: server.url,
    update_interval_ms: "400",
    fake_open_log: join(ws.root, "opened-pages.log"),
  });
}

const banner = (page: Page) => page.getByRole("region", { name: "Update available" });
const dialog = (page: Page) => page.getByRole("dialog", { name: "What's new" });
const content = (page: Page) => dialog(page).getByRole("region", { name: "Changelog" });

async function openChangelog(page: Page) {
  await banner(page).getByRole("button", { name: "What's new" }).click();
  await expect(dialog(page)).toBeVisible();
}

const sizes = [
  { width: 1500, height: 900 },
  { width: 1280, height: 720 },
];

const NOTES_1_3_0 = [
  "## Added",
  "",
  "- **Faster** commit graph",
  "- See the [docs](https://example.com/docs?a=1)",
  "",
  'Raw <script>window.__pwned = 1</script> and <img src=x onerror="window.__pwned = 2"> stay text.',
].join("\n");

test("distribuer-et-mettre-a-jour CA-4 : 1.3.0 seule, le dialogue montre son texte rendu en Markdown, le HTML brut en texte", async ({
  page,
}) => {
  const server = await serve([{ tag: "v1.2.0" }, { tag: "v1.3.0", body: NOTES_1_3_0 }]);
  await page.goto(address(server));
  await expect(banner(page)).toContainText("Octogit 1.3.0 is available.");
  await openChangelog(page);

  await expect(dialog(page).getByRole("heading", { name: "1.3.0" })).toBeVisible();
  await expect(content(page).getByRole("heading", { name: "Added" })).toBeVisible();
  await expect(content(page).getByRole("listitem")).toHaveCount(2);
  await expect(content(page).locator("strong")).toHaveText("Faster");
  await expect(content(page).getByRole("link", { name: "docs" })).toHaveAttribute(
    "href",
    "https://example.com/docs?a=1",
  );
  await expect(content(page)).toContainText("<script>window.__pwned = 1</script>");
  await expect(content(page)).toContainText('<img src=x onerror="window.__pwned = 2">');
  await expect(content(page).locator("script, img")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBe(
    undefined,
  );
});

test("distribuer-et-mettre-a-jour CA-4 : un clic sur un lien du changelog l'écrit dans le journal du faux ouvreur, la page ne change pas d'adresse", async ({
  page,
}) => {
  const server = await serve([{ tag: "v1.2.0" }, { tag: "v1.3.0", body: NOTES_1_3_0 }]);
  await page.goto(address(server));
  await openChangelog(page);
  const before = page.url();

  await content(page).getByRole("link", { name: "docs" }).click();
  await expect.poll(() => ws.openedPages()).toEqual(["https://example.com/docs?a=1"]);
  expect(page.url()).toBe(before);
  await expect(dialog(page)).toBeVisible();
});

test("distribuer-et-mettre-a-jour CA-12 : 1.2.1 puis 1.3.0 donnent 1.3.0 puis 1.2.1, sans 1.2.0", async ({
  page,
}) => {
  const server = await serve([
    { tag: "v1.2.0", body: "Installed notes." },
    { tag: "v1.2.1", body: "Patch notes." },
    { tag: "v1.3.0", body: "Minor notes." },
  ]);
  await page.goto(address(server));
  await openChangelog(page);

  await expect(dialog(page).getByRole("heading", { level: 3 })).toHaveText(["1.3.0", "1.2.1"]);
  const text = (await content(page).textContent()) ?? "";
  expect(text.indexOf("Minor notes.")).toBeLessThan(text.indexOf("Patch notes."));
  await expect(dialog(page)).not.toContainText("Installed notes.");
  await expect(dialog(page)).not.toContainText("1.2.0");
});

for (const size of sizes) {
  test(`distribuer-et-mettre-a-jour CA-12 : un long texte tient dans 240 px au plus et défile (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const long = Array.from({ length: 60 }, (_, index) => `- line ${index + 1}`).join("\n");
    const server = await serve([{ tag: "v1.2.0" }, { tag: "v1.3.0", body: long }]);
    await page.goto(address(server));
    await openChangelog(page);

    const metrics = await content(page).evaluate((element) => ({
      client: element.clientHeight,
      scroll: element.scrollHeight,
      height: element.getBoundingClientRect().height,
      overflow: getComputedStyle(element).overflowY,
    }));
    expect(metrics.height).toBeLessThanOrEqual(240);
    expect(metrics.scroll).toBeGreaterThan(metrics.client);
    expect(metrics.overflow).toBe("auto");

    // Au clavier : la zone prend le focus et défile.
    await content(page).focus();
    await page.keyboard.press("PageDown");
    await expect
      .poll(() => content(page).evaluate((element) => element.scrollTop))
      .toBeGreaterThan(0);
    await expect(dialog(page).getByRole("button", { name: "Close" })).toBeVisible();
  });
}

test("distribuer-et-mettre-a-jour CA-4 : Open release page écrit l'adresse de la release la plus récente, Close et Échap ferment", async ({
  page,
}) => {
  const server = await serve([
    { tag: "v1.2.0" },
    { tag: "v1.2.1", body: "Patch." },
    { tag: "v1.3.0", body: "Minor." },
  ]);
  await page.goto(address(server));
  await openChangelog(page);

  await dialog(page).getByRole("button", { name: "Open release page" }).click();
  await expect
    .poll(() => ws.openedPages())
    .toEqual(["https://github.com/jeanalexandre/octogit/releases/tag/v1.3.0"]);

  await dialog(page).getByRole("button", { name: "Close" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(banner(page).getByRole("button", { name: "What's new" })).toBeFocused();

  await openChangelog(page);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
});

async function boxes(page: Page, ...locators: Locator[]) {
  const result = [];
  for (const locator of locators) result.push(await locator.boundingBox());
  return result;
}

for (const size of sizes) {
  test(`distribuer-et-mettre-a-jour CA-4 : bandeau, Toolbar et écran ne bougent pas dialogue ouvert ni fermé, sur History (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const server = await serve([{ tag: "v1.2.0" }, { tag: "v1.3.0", body: "Minor." }]);

    // History.
    ws.rememberLastRepository(ws.repo("simple"));
    await page.goto(address(server));
    await expect(page.getByRole("heading", { name: "my-repo" })).toBeVisible();
    await expect(banner(page)).toBeVisible();
    const toolbar = page.getByRole("group", { name: "Actions" });
    const heading = page.getByRole("heading", { name: "my-repo" });
    const closed = await boxes(page, banner(page), toolbar, heading);
    await openChangelog(page);
    expect(await boxes(page, banner(page), toolbar, heading)).toEqual(closed);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    expect(await boxes(page, banner(page), toolbar, heading)).toEqual(closed);
  });

  test(`distribuer-et-mettre-a-jour CA-4 : le bandeau et Welcome ne bougent pas dialogue ouvert (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const server = await serve([{ tag: "v1.2.0" }, { tag: "v1.3.0", body: "Minor." }]);
    await page.goto(address(server));
    const welcome = page.getByRole("heading", { name: "Welcome to Octogit" });
    await expect(welcome).toBeVisible();
    await expect(banner(page)).toBeVisible();
    const closed = await boxes(page, banner(page), welcome);
    await openChangelog(page);
    expect(await boxes(page, banner(page), welcome)).toEqual(closed);
  });
}

test("distribuer-et-mettre-a-jour CA-15 : une release retirée n'est plus dans le changelog à la vérification suivante", async ({
  page,
}) => {
  const server = await serve([
    { tag: "v1.2.0" },
    { tag: "v1.2.1", body: "Patch notes." },
    { tag: "v1.3.0", body: "Minor notes." },
  ]);
  await page.goto(address(server));
  await openChangelog(page);
  await expect(dialog(page)).toContainText("Minor notes.");

  server.set([{ tag: "v1.2.0" }, { tag: "v1.2.1", body: "Patch notes." }]);
  await expect(dialog(page)).not.toContainText("Minor notes.");
  await expect(dialog(page)).toContainText("Patch notes.");
});
