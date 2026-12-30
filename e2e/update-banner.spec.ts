import { readdirSync, readFileSync, statSync } from "node:fs";
import { execFile, spawn } from "node:child_process";
import { createServer, type Server } from "node:http";
import { createServer as createNetServer, type AddressInfo, type Socket } from "node:net";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { Workspace } from "./helpers";

type Release = { tag: string; draft?: boolean; prerelease?: boolean; body?: string };

/** Serveur d'exemple de l'API des releases (jamais GitHub) : une liste modifiable, les requêtes comptées. */
class Releases {
  requests: string[] = [];
  /** Statut des réponses (500 : GitHub en erreur). */
  status = 200;
  /** Réponses retenues tant que cette promesse n'est pas tenue (réseau lent). */
  gate: Promise<void> = Promise.resolve();
  private releases: Release[];
  private server: Server;
  private port = 0;

  constructor(releases: Release[]) {
    this.releases = releases;
    this.server = createServer(async (request, response) => {
      this.requests.push(`${request.method} ${request.url}`);
      await this.gate;
      response.statusCode = this.status;
      response.setHeader("content-type", "application/json");
      response.end(
        JSON.stringify(
          this.releases.map((release) => ({
            tag_name: release.tag,
            draft: release.draft ?? false,
            prerelease: release.prerelease ?? false,
            html_url: `https://github.com/jeanalexandre/octogit/releases/tag/${release.tag}`,
            body: release.body ?? null,
          })),
        ),
      );
    });
  }

  /** Écoute sur `port` (0 : un port libre). */
  async start(port = 0): Promise<this> {
    await new Promise<void>((resolve) => this.server.listen(port, "127.0.0.1", resolve));
    this.port = (this.server.address() as AddressInfo).port;
    return this;
  }

  get url(): string {
    return `http://127.0.0.1:${this.port}/repos/jeanalexandre/octogit/releases`;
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

/** Cadence des vérifications de ces tests (24 h en production). */
const INTERVAL_MS = 400;

function address(server: Releases, extra: Record<string, string> = {}): string {
  return ws.urlWith({
    app_version: "1.2.0",
    releases_url: server.url,
    update_interval_ms: String(INTERVAL_MS),
    fake_open_log: join(ws.root, "opened-pages.log"),
    ...extra,
  });
}

const banner = (page: Page) => page.getByRole("region", { name: "Update available" });
const operation = (page: Page) => page.getByRole("region", { name: "Operation in progress" });

/** Au moins `count` vérifications ont eu lieu (le lancement compte pour une). */
async function checked(server: Releases, count: number) {
  await expect
    .poll(() => server.requests.length, { timeout: 15_000 })
    .toBeGreaterThanOrEqual(count);
}

const sizes = [
  { width: 1500, height: 900 },
  { width: 1280, height: 720 },
];
const STABLE = [{ tag: "v1.2.0" }, { tag: "v1.3.0" }];

for (const size of sizes) {
  test(`distribuer-et-mettre-a-jour CA-4 CA-5 CA-7 : une release stable 1.3.0 donne le bandeau sur History, sans rien télécharger ni proposer d'installer (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const server = await serve(STABLE);
    ws.rememberLastRepository(ws.repo("simple"));
    await page.goto(address(server));
    await expect(page.getByRole("heading", { name: "my-repo" })).toBeVisible();

    await expect(banner(page)).toContainText("Octogit 1.3.0 is available.");
    await expect(banner(page).getByRole("button", { name: "Open release page" })).toBeVisible();
    await expect(banner(page).getByRole("button", { name: "Dismiss" })).toBeVisible();
    // Le bandeau est sous le haut de la fenêtre et ne déborde pas à droite.
    const box = await banner(page).boundingBox();
    expect(box?.x).toBe(0);
    expect(box?.width).toBe(size.width);

    // Aucun écran n'offre d'installer, de revenir en arrière, de régler la fréquence ni de désactiver.
    await checked(server, 2);
    await expect(
      page.getByRole("button", { name: /install|download|downgrade|previous version|restart/i }),
    ).toHaveCount(0);
    await expect(
      page.getByText(/frequency|never notify|don't notify|disable (update|notification)/i),
    ).toHaveCount(0);

    // CA-5 : seule la liste des releases est lue ; rien n'est écrit dans le dossier de données.
    expect(
      server.requests.every((line) => line.startsWith("GET /repos/jeanalexandre/octogit/releases")),
    ).toBe(true);
    const written = (directory: string): string[] =>
      readdirSync(directory).flatMap((name) => {
        const path = join(directory, name);
        return statSync(path).isDirectory() ? written(path) : [readFileSync(path, "utf8")];
      });
    expect(written(ws.dataDir).some((content) => content.includes("1.3.0"))).toBe(false);
  });
}

for (const size of sizes) {
  test(`distribuer-et-mettre-a-jour CA-4 : le bandeau s'affiche aussi sur Welcome, sans faire défiler la page (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const server = await serve(STABLE);
    await page.goto(address(server));
    await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
    await expect(banner(page)).toContainText("Octogit 1.3.0 is available.");
    const scroll = await page.evaluate(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }));
    expect(scroll.scrollHeight).toBe(scroll.innerHeight);
  });
}

/**
 * Témoin réseau : un proxy factice. Sans `OCTOGIT_RELEASES_URL`, le client de `octogit-update` viserait la vraie
 * API GitHub ; passant par `HTTPS_PROXY`/`HTTP_PROXY`, cette tentative arrive ici et est comptée.
 */
async function withProxyWitness<T>(run: (env: NodeJS.ProcessEnv) => Promise<T>) {
  const connections: string[] = [];
  const sockets = new Set<Socket>();
  const server = createNetServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    connections.push("connexion");
    socket.destroy();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const proxy = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HTTPS_PROXY: proxy,
    HTTP_PROXY: proxy,
    https_proxy: proxy,
    http_proxy: proxy,
    ALL_PROXY: proxy,
    all_proxy: proxy,
    OCTOGIT_APP_VERSION: "0.0.0",
    OCTOGIT_DATA_DIR: ws.dataDir,
    OCTOGIT_UPDATE_INTERVAL_MS: "100",
  };
  delete env.OCTOGIT_RELEASES_URL;
  delete env.NO_PROXY;
  delete env.no_proxy;
  try {
    const result = await run(env);
    return { result, connections };
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

const bridgeBinary = join(
  import.meta.dirname,
  "..",
  "target",
  "debug",
  "examples",
  "octogit-bridge",
);

test("distribuer-et-mettre-a-jour : sans OCTOGIT_RELEASES_URL, check_update du pont rend null sans aucune connexion", async () => {
  const { result, connections } = await withProxyWitness(
    (env) =>
      new Promise<string>((resolve, reject) => {
        const child = execFile(bridgeBinary, ["check_update"], { env }, (error, stdout) =>
          error ? reject(error) : resolve(stdout.trim()),
        );
        child.stdin?.end();
      }),
  );
  expect(result).toBe("null");
  expect(connections).toEqual([]);
});

test("distribuer-et-mettre-a-jour : sans OCTOGIT_RELEASES_URL, watch_updates du pont ne vérifie rien et n'émet que ready", async () => {
  const { result, connections } = await withProxyWitness(async (env) => {
    const child = spawn(bridgeBinary, ["watch_updates"], { env });
    let out = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    // Le lancement puis plusieurs tics de la minuterie (100 ms) ont le temps d'avoir lieu.
    await expect.poll(() => out, { timeout: 15_000 }).toContain('"ready":true');
    await new Promise((resolve) => setTimeout(resolve, 600));
    const closed = new Promise<void>((resolve) => child.on("close", () => resolve()));
    child.stdin.end();
    await closed;
    return out.trim();
  });
  expect(result).toBe('{"ready":true}');
  expect(connections).toEqual([]);
});

test("distribuer-et-mettre-a-jour CA-6 : version égale, pré-version seule ou brouillon seul : aucun bandeau", async ({
  page,
}) => {
  for (const releases of [
    [{ tag: "v1.2.0" }],
    [{ tag: "v1.2.0" }, { tag: "v1.3.0", prerelease: true }],
    [{ tag: "v1.2.0" }, { tag: "v1.3.0", draft: true }],
  ]) {
    const server = await serve(releases);
    await page.goto(address(server));
    await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
    // Le lancement puis deux vérifications de la minuterie ont eu lieu : rien ne s'affiche.
    await checked(server, 3);
    await expect(banner(page)).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
  }
});

test("distribuer-et-mettre-a-jour CA-10 : une release publiée pendant la session s'affiche à la vérification suivante, sans relancer", async ({
  page,
}) => {
  const server = await serve([{ tag: "v1.2.0" }]);
  await page.goto(address(server));
  await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
  await checked(server, 2);
  await expect(banner(page)).toHaveCount(0);

  server.set(STABLE);
  await expect(banner(page)).toContainText("Octogit 1.3.0 is available.");
});

test("distribuer-et-mettre-a-jour CA-13 : hors ligne rien ne s'affiche, la connexion revenue le bandeau s'affiche à la vérification suivante", async ({
  page,
}) => {
  // Un port libre, sans serveur dessus : GitHub injoignable.
  const probe = await new Releases(STABLE).start();
  const port = Number(new URL(probe.url).port);
  const url = probe.url;
  await probe.stop();

  await page.goto(
    ws.urlWith({
      app_version: "1.2.0",
      releases_url: url,
      update_interval_ms: String(INTERVAL_MS),
    }),
  );
  await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
  await page.waitForTimeout(3 * INTERVAL_MS);
  await expect(banner(page)).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveCount(0);

  const back = new Releases(STABLE);
  servers.push(back);
  await back.start(port);
  await expect(banner(page)).toContainText("Octogit 1.3.0 is available.");
});

test("distribuer-et-mettre-a-jour CA-11 : Open release page ouvre la page de la release ; fermé, le bandeau ne revient pas avant le lancement suivant", async ({
  page,
}) => {
  const server = await serve(STABLE);
  await page.goto(address(server));
  await expect(banner(page)).toContainText("Octogit 1.3.0 is available.");

  await banner(page).getByRole("button", { name: "Open release page" }).click();
  await expect
    .poll(() => ws.openedPages())
    .toEqual(["https://github.com/jeanalexandre/octogit/releases/tag/v1.3.0"]);
  await expect(banner(page)).toBeVisible();

  await banner(page).getByRole("button", { name: "Dismiss" }).click();
  await expect(banner(page)).toHaveCount(0);
  // Une ou plusieurs vérifications de la minuterie, Octogit resté ouvert : toujours fermé.
  const seen = server.requests.length;
  await checked(server, seen + 3);
  await expect(banner(page)).toHaveCount(0);

  // Au lancement suivant (la version installée reste 1.2.0), il revient.
  await page.reload();
  await expect(banner(page)).toContainText("Octogit 1.3.0 is available.");
});

test("distribuer-et-mettre-a-jour CA-15 : release retirée ou repassée en pré-version, ou 1.2.1 avec 1.3.0 installée : aucun bandeau", async ({
  page,
}) => {
  // 1.3.0 retirée de la liste : seule 1.2.0 reste.
  const removed = await serve([{ tag: "v1.2.0" }]);
  await page.goto(address(removed));
  await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
  await checked(removed, 2);
  await expect(banner(page)).toHaveCount(0);

  // 1.3.0 repassée en pré-version.
  const demoted = await serve([{ tag: "v1.2.0" }, { tag: "v1.3.0", prerelease: true }]);
  await page.goto(address(demoted));
  await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
  await checked(demoted, 2);
  await expect(banner(page)).toHaveCount(0);

  // 1.3.0 installée puis retirée, 1.2.1 stable publiée : aucune proposition de 1.2.1.
  const older = await serve([{ tag: "v1.2.0" }, { tag: "v1.2.1" }]);
  await page.goto(address(older, { app_version: "1.3.0" }));
  await expect(page.getByRole("heading", { name: "Welcome to Octogit" })).toBeVisible();
  await checked(older, 2);
  await expect(banner(page)).toHaveCount(0);
});

test("distribuer-et-mettre-a-jour CA-4 : avec une opération en cours, les deux bandeaux s'empilent, OperationBanner au-dessus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const server = await serve(STABLE);
  const repo = ws.repo("conflict-merge");
  ws.rememberLastRepository(repo);
  await page.goto(address(server));
  await expect(page.getByRole("heading", { name: "my-repo" })).toBeVisible();
  await expect(banner(page)).toContainText("Octogit 1.3.0 is available.");

  // Un merge en conflit lancé au terminal : `OperationBanner` apparaît.
  try {
    ws.git(repo, "merge", "develop");
  } catch {
    // Le conflit fait sortir `git merge` en erreur : c'est l'état voulu.
  }
  await expect(operation(page)).toBeVisible();
  await expect(banner(page)).toBeVisible();
  await expect
    .poll(async () => {
      const top = await operation(page).boundingBox();
      const below = await banner(page).boundingBox();
      return top && below ? Math.round(below.y - (top.y + top.height)) : null;
    })
    .toBe(0);
});

const about = (page: Page) => page.getByRole("dialog", { name: "Octogit" });
const changelog = (page: Page) => page.getByRole("dialog", { name: "What's new" });
const checkButton = (page: Page) => about(page).getByRole("button", { name: "Check for updates" });
/** La minuterie ne se déclenche pas : seules les vérifications du lancement et d'`AboutDialog` ont lieu. */
const MANUAL = { update_interval_ms: "86400000" };

async function openAbout(page: Page) {
  await page.evaluate(() => window.__octogitOpenAbout?.());
  await expect(about(page)).toBeVisible();
}

for (const size of sizes) {
  test(`distribuer-et-mettre-a-jour CA-23 CA-25 CA-26 CA-29 CA-32 : au clavier seul, Check for updates trouve 1.3.0, What's new s'ouvre par-dessus et Échap y revient (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const server = await serve([{ tag: "v1.2.0" }]);
    ws.rememberLastRepository(ws.repo("simple"));
    await page.goto(address(server, MANUAL));
    await expect(page.getByRole("heading", { name: "my-repo" })).toBeVisible();
    await checked(server, 1);

    await openAbout(page);
    const close = about(page).getByRole("button", { name: "Close" });
    await expect(close).toBeFocused();
    await expect(about(page).getByRole("status")).toHaveText("");
    // Le bouton est sous la version, à côté de Close.
    const version = await about(page).getByText("1.2.0").boundingBox();
    const left = await checkButton(page).boundingBox();
    const right = await close.boundingBox();
    expect(left?.y).toBeGreaterThan((version?.y ?? 0) + (version?.height ?? 0) - 1);
    expect(left?.y).toBe(right?.y);
    expect(server.requests).toHaveLength(1);

    server.set([
      { tag: "v1.2.0" },
      { tag: "v1.2.1", body: "Patch notes." },
      { tag: "v1.3.0", body: "Minor notes." },
    ]);
    await page.keyboard.press("Shift+Tab");
    await expect(checkButton(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(about(page).getByRole("status")).toHaveText("Octogit 1.3.0 is available.");
    await expect(checkButton(page)).toBeFocused();
    await expect(banner(page)).toContainText("Octogit 1.3.0 is available.");

    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");
    await expect
      .poll(() => ws.openedPages())
      .toEqual(["https://github.com/jeanalexandre/octogit/releases/tag/v1.3.0"]);

    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");
    await expect(changelog(page).getByRole("heading", { level: 3 })).toHaveText(["1.3.0", "1.2.1"]);
    await expect(changelog(page)).toContainText("Minor notes.");
    await page.keyboard.press("Escape");
    await expect(changelog(page)).toHaveCount(0);
    await expect(about(page).getByRole("status")).toHaveText("Octogit 1.3.0 is available.");
    await expect(about(page).getByRole("button", { name: "What's new" })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(about(page)).toHaveCount(0);
  });
}

test("distribuer-et-mettre-a-jour CA-24 CA-27 CA-28 CA-30 : Checking… sans seconde requête, échec sans toucher au bandeau, puis à jour et le bandeau de la release retirée disparaît", async ({
  page,
}) => {
  const server = await serve(STABLE);
  await page.goto(address(server, MANUAL));
  await expect(banner(page)).toBeVisible();
  await openAbout(page);
  const status = about(page).getByRole("status");

  let release = () => undefined as void;
  server.gate = new Promise<void>((resolve) => (release = resolve));
  server.status = 500;
  await checkButton(page).click();
  const checking = about(page).getByRole("button", { name: "Checking…" });
  await expect(checking).toBeVisible();
  await checked(server, 2);
  // `force` : Playwright attendrait sinon la fin de `aria-disabled`.
  await checking.click({ force: true });
  release();
  await expect(status).toHaveText("Could not check for updates.");
  expect(server.requests).toHaveLength(2);
  await expect(banner(page)).toBeVisible();

  server.status = 200;
  server.set([{ tag: "v1.2.0" }, { tag: "v1.3.0", prerelease: true }]);
  await checkButton(page).click();
  await expect(status).toHaveText("Octogit is up to date.");
  await expect(banner(page)).toHaveCount(0);

  await server.stop();
  await checkButton(page).click();
  await expect(status).toHaveText("Could not check for updates.");
});

test("distribuer-et-mettre-a-jour CA-29 CA-31 : fermé pendant la vérification, le dialogue ne dit rien ; un bandeau fermé ne revient pas", async ({
  page,
}) => {
  const server = await serve([{ tag: "v1.2.0" }]);
  await page.goto(address(server, MANUAL));
  await checked(server, 1);
  await openAbout(page);

  let release = () => undefined as void;
  server.gate = new Promise<void>((resolve) => (release = resolve));
  server.set(STABLE);
  await checkButton(page).click();
  await checked(server, 2);
  await page.keyboard.press("Escape");
  await expect(about(page)).toHaveCount(0);
  release();
  await expect(banner(page)).toContainText("Octogit 1.3.0 is available.");
  await expect(about(page)).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);

  await banner(page).getByRole("button", { name: "Dismiss" }).click();
  await openAbout(page);
  await expect(about(page).getByRole("status")).toHaveText("");
  await checkButton(page).click();
  await expect(about(page).getByRole("status")).toHaveText("Octogit 1.3.0 is available.");
  await expect(banner(page)).toHaveCount(0);
});
