import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";

type UpdateView = {
  version: string;
  url: string;
  releases: { version: string; url: string; notes: string }[];
};

const mock = vi.hoisted(() => {
  const defaults: Record<string, unknown> = {
    getTheme: "dark",
    getPalettes: { dark: "neon", light: "neon" },
    listCustomPalettes: [],
    getHalo: "off",
    listRecentRepositories: [],
    getHiddenColumns: [],
    getColumnWidths: [],
    getSectionLayout: {},
    getPanelCollapsed: false,
    getSyncAction: "fetch",
    listProfiles: [],
    getLaunchState: { screen: "welcome" },
    checkUpdate: { status: "ok", data: null },
    openReleasePage: { status: "ok", data: null },
  };
  const fns: Record<string, ReturnType<typeof vi.fn>> = {};
  const commands = new Proxy(fns, {
    get(target, name: string) {
      target[name] ??= vi.fn(async () => defaults[name] ?? null);
      return target[name];
    },
  });
  const handlers: Array<(event: { payload: UpdateView }) => void> = [];
  const aboutHandlers: Array<() => void> = [];
  return { fns, commands, defaults, handlers, aboutHandlers };
});

vi.mock("@tauri-apps/api/app", () => ({ getVersion: async () => "1.2.0" }));
vi.mock("./lib/bindings", () => ({
  commands: mock.commands,
  events: new Proxy(
    {},
    {
      get: (_target, name: string) => ({
        listen: async (handler: (event: { payload: UpdateView }) => void) => {
          if (name === "aboutRequested") mock.aboutHandlers.push(handler as () => void);
          if (name !== "updateAvailable") return () => undefined;
          mock.handlers.push(handler);
          return () => {
            mock.handlers.splice(mock.handlers.indexOf(handler), 1);
          };
        },
        emit: async () => undefined,
      }),
    },
  ),
}));
vi.mock("./lib/theme", () => ({
  applyWindowTheme: async () => undefined,
  effectiveTheme: () => "dark",
  systemIsDark: async () => true,
  watchSystem: async () => () => undefined,
}));

import App from "./App.svelte";

const page = (version: string) =>
  `https://github.com/jeanalexandre/octogit/releases/tag/v${version}`;
const notes = (version: string, text: string) => ({ version, url: page(version), notes: text });

const release: UpdateView = {
  version: "1.3.0",
  url: page("1.3.0"),
  releases: [notes("1.3.0", "Three notes.")],
};

/** Réponse de `check_update` : une release plus récente, ou `null` (à jour). */
const answer = (update: UpdateView | null) => ({ status: "ok", data: update });
/** Vérification en échec (hors ligne, GitHub injoignable, réponse illisible, délai). */
const failure = { status: "error", error: "error sending request" };

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  for (const fn of Object.values(mock.fns)) fn.mockClear();
  mock.defaults.checkUpdate = answer(null);
  mock.defaults.openReleasePage = { status: "ok", data: null };
  mock.handlers.length = 0;
  mock.aboutHandlers.length = 0;
});

/** La minuterie de Rust trouve une release : l'événement `update-available` arrive. */
async function timerFinds(update: UpdateView) {
  await waitFor(() => expect(mock.handlers.length).toBeGreaterThan(0));
  for (const handler of [...mock.handlers]) handler({ payload: update });
}

const banner = () => screen.queryByRole("region", { name: "Update available" });

describe("App, bandeau de mise à jour", () => {
  it("distribuer-et-mettre-a-jour CA-4 : a newer release found at launch shows the banner", async () => {
    mock.defaults.checkUpdate = answer(release);
    render(App);
    await screen.findByRole("heading", { name: "Welcome to Octogit" });
    expect(await screen.findByText("Octogit 1.3.0 is available.")).toBeInTheDocument();
    expect(mock.commands.openReleasePage).not.toHaveBeenCalled();
  });

  it("distribuer-et-mettre-a-jour CA-10 : no release at launch, then the timer finds one without a restart", async () => {
    render(App);
    await screen.findByRole("heading", { name: "Welcome to Octogit" });
    await waitFor(() => expect(mock.fns.checkUpdate).toHaveBeenCalledOnce());
    expect(banner()).toBeNull();
    await timerFinds(release);
    expect(await screen.findByText("Octogit 1.3.0 is available.")).toBeInTheDocument();
  });

  it("distribuer-et-mettre-a-jour CA-13 : a failed check at launch shows nothing, the next one shows the banner", async () => {
    mock.defaults.checkUpdate = failure;
    render(App);
    await screen.findByRole("heading", { name: "Welcome to Octogit" });
    await waitFor(() => expect(mock.fns.checkUpdate).toHaveBeenCalledOnce());
    expect(banner()).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    await timerFinds(release);
    expect(await screen.findByText("Octogit 1.3.0 is available.")).toBeInTheDocument();
  });

  it("distribuer-et-mettre-a-jour CA-13 : a command that fails is silent too", async () => {
    mock.fns.checkUpdate = vi.fn(async () => {
      throw new Error("offline");
    });
    render(App);
    await screen.findByRole("heading", { name: "Welcome to Octogit" });
    await waitFor(() => expect(mock.fns.checkUpdate).toHaveBeenCalledOnce());
    expect(banner()).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    delete mock.fns.checkUpdate;
  });

  it("distribuer-et-mettre-a-jour CA-11 : closed, the banner stays away after one or several checks, even for a newer version", async () => {
    mock.defaults.checkUpdate = answer(release);
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    expect(banner()).toBeNull();
    await timerFinds(release);
    await timerFinds(release);
    await timerFinds({ ...release, version: "1.4.0" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(banner()).toBeNull();
  });

  it("distribuer-et-mettre-a-jour CA-11 : Open release page opens the page of the release", async () => {
    mock.defaults.checkUpdate = answer(release);
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "Open release page" }));
    expect(mock.commands.openReleasePage).toHaveBeenCalledExactlyOnceWith(release.url);
    expect(banner()).not.toBeNull();
  });
});

const dialog = () => screen.queryByRole("dialog", { name: "What's new" });

describe("App, changelog de mise à jour", () => {
  const both: UpdateView = {
    version: "1.3.0",
    url: page("1.3.0"),
    releases: [notes("1.3.0", "Three notes."), notes("1.2.1", "Two one notes.")],
  };

  it("distribuer-et-mettre-a-jour CA-4, CA-12 : What's new opens the changelogs of the check, newest first, on top of the screen", async () => {
    mock.defaults.checkUpdate = answer(both);
    render(App);
    const heading = await screen.findByRole("heading", { name: "Welcome to Octogit" });
    await fireEvent.click(await screen.findByRole("button", { name: "What's new" }));
    const found = dialog();
    expect(found).not.toBeNull();
    expect(
      within(found as HTMLElement)
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(["1.3.0", "1.2.1"]);
    expect(found).toHaveTextContent("Three notes.");
    expect(heading).toBeInTheDocument();
    expect(banner()).not.toBeNull();
  });

  it("distribuer-et-mettre-a-jour CA-4 : Open release page of the dialog opens the page of the newest release", async () => {
    mock.defaults.checkUpdate = answer(both);
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "What's new" }));
    await fireEvent.click(
      within(dialog() as HTMLElement).getByRole("button", { name: "Open release page" }),
    );
    expect(mock.commands.openReleasePage).toHaveBeenCalledExactlyOnceWith(page("1.3.0"));
  });

  it("distribuer-et-mettre-a-jour CA-4 : Close closes the dialog and gives the focus back", async () => {
    mock.defaults.checkUpdate = answer(both);
    render(App);
    const trigger = await screen.findByRole("button", { name: "What's new" });
    trigger.focus();
    await fireEvent.click(trigger);
    await fireEvent.click(within(dialog() as HTMLElement).getByRole("button", { name: "Close" }));
    expect(dialog()).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("distribuer-et-mettre-a-jour CA-4 : Escape closes the dialog", async () => {
    mock.defaults.checkUpdate = answer(both);
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "What's new" }));
    await fireEvent.keyDown(document.body, { key: "Escape" });
    expect(dialog()).toBeNull();
  });

  it("distribuer-et-mettre-a-jour CA-15 : a release removed at the next check is gone from the open dialog", async () => {
    mock.defaults.checkUpdate = answer(both);
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "What's new" }));
    expect(dialog()).toHaveTextContent("Three notes.");
    await timerFinds({
      version: "1.2.1",
      url: page("1.2.1"),
      releases: [notes("1.2.1", "Two one notes.")],
    });
    await waitFor(() => expect(dialog()).not.toHaveTextContent("Three notes."));
    expect(dialog()).toHaveTextContent("Two one notes.");
    expect(within(dialog() as HTMLElement).queryByRole("heading", { name: "1.3.0" })).toBeNull();
  });

  it("distribuer-et-mettre-a-jour CA-4 : the dialog stays open when the banner is dismissed", async () => {
    mock.defaults.checkUpdate = answer(both);
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "What's new" }));
    await fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(banner()).toBeNull();
    expect(dialog()).toHaveTextContent("Three notes.");
  });
});

describe("App, vérification depuis About Octogit", () => {
  const both: UpdateView = {
    version: "1.3.0",
    url: page("1.3.0"),
    releases: [notes("1.3.0", "Three notes."), notes("1.2.1", "Two one notes.")],
  };
  const about = () => screen.queryByRole("dialog", { name: "Octogit" });
  const inAbout = () => within(about() as HTMLElement);

  async function openAbout() {
    await waitFor(() => expect(mock.aboutHandlers.length).toBeGreaterThan(0));
    for (const handler of mock.aboutHandlers) handler();
    await waitFor(() => expect(about()).not.toBeNull());
  }

  /** Application lancée, vérification du lancement passée, `AboutDialog` ouvert. */
  async function start() {
    render(App);
    await screen.findByRole("heading", { name: "Welcome to Octogit" });
    await waitFor(() => expect(mock.fns.checkUpdate).toHaveBeenCalledOnce());
    await openAbout();
  }

  const check = () => fireEvent.click(inAbout().getByRole("button", { name: "Check for updates" }));
  const result = (text: string) =>
    waitFor(() => expect(inAbout().getByRole("status")).toHaveTextContent(text));

  /** La prochaine vérification attend que le test réponde. */
  function holdNextCheck() {
    let respond: (value: unknown) => void = () => undefined;
    (mock.fns.checkUpdate as ReturnType<typeof vi.fn>).mockImplementationOnce(
      () => new Promise((resolve) => (respond = resolve)),
    );
    return (value: unknown) => respond(value);
  }

  it("distribuer-et-mettre-a-jour CA-23 : opening the dialog checks nothing and shows no result, even after a check", async () => {
    await start();
    await check();
    await result("Octogit is up to date.");
    await fireEvent.click(inAbout().getByRole("button", { name: "Close" }));
    expect(about()).toBeNull();
    await openAbout();
    expect(inAbout().getByRole("status")).toHaveTextContent(/^$/);
    expect(mock.fns.checkUpdate).toHaveBeenCalledTimes(2);
  });

  it("distribuer-et-mettre-a-jour CA-26, CA-29 : a version found shows the banner, and What's new opens over the dialog, which stays with its result", async () => {
    await start();
    expect(banner()).toBeNull();
    mock.defaults.checkUpdate = answer(both);
    await check();
    await result("Octogit 1.3.0 is available.");
    expect(banner()).toHaveTextContent("Octogit 1.3.0 is available.");

    await fireEvent.click(inAbout().getByRole("button", { name: "Open release page" }));
    expect(mock.commands.openReleasePage).toHaveBeenCalledExactlyOnceWith(page("1.3.0"));

    for (const close of [
      () => fireEvent.keyDown(document.body, { key: "Escape" }),
      () => fireEvent.click(within(dialog() as HTMLElement).getByRole("button", { name: "Close" })),
    ]) {
      await fireEvent.click(inAbout().getByRole("button", { name: "What's new" }));
      expect(
        within(dialog() as HTMLElement)
          .getAllByRole("heading", { level: 3 })
          .map((h) => h.textContent),
      ).toEqual(["1.3.0", "1.2.1"]);
      await close();
      expect(dialog()).toBeNull();
      await result("Octogit 1.3.0 is available.");
      await waitFor(() =>
        expect(inAbout().getByRole("button", { name: "What's new" })).toHaveFocus(),
      );
    }
  });

  it("distribuer-et-mettre-a-jour CA-29 : a banner already shown is updated", async () => {
    mock.defaults.checkUpdate = answer(release);
    await start();
    mock.defaults.checkUpdate = answer({ ...release, version: "1.4.0" });
    await check();
    await waitFor(() => expect(banner()).toHaveTextContent("Octogit 1.4.0 is available."));
  });

  it("distribuer-et-mettre-a-jour CA-29 : a dismissed banner stays away, the result is only in the dialog", async () => {
    mock.defaults.checkUpdate = answer(both);
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    await openAbout();
    await check();
    await result("Octogit 1.3.0 is available.");
    expect(banner()).toBeNull();
    await fireEvent.click(inAbout().getByRole("button", { name: "What's new" }));
    expect(dialog()).toHaveTextContent("Two one notes.");
  });

  it("distribuer-et-mettre-a-jour CA-28, CA-30 : a failure says so and keeps the banner, a withdrawn release removes it until a new one", async () => {
    mock.defaults.checkUpdate = answer(release);
    await start();
    await waitFor(() => expect(banner()).not.toBeNull());

    mock.defaults.checkUpdate = failure;
    await check();
    await result("Could not check for updates.");
    expect(banner()).toHaveTextContent("Octogit 1.3.0 is available.");

    mock.defaults.checkUpdate = answer(null);
    await check();
    await result("Octogit is up to date.");
    expect(banner()).toBeNull();

    // Le bandeau n'a pas été fermé par l'utilisateur : une release suivante le ramène.
    await timerFinds({ ...release, version: "1.4.0" });
    await waitFor(() => expect(banner()).toHaveTextContent("Octogit 1.4.0 is available."));
  });

  it("distribuer-et-mettre-a-jour CA-28 : a command that throws is a failure too", async () => {
    await start();
    mock.fns.checkUpdate.mockRejectedValueOnce(new Error("panic"));
    await check();
    await result("Could not check for updates.");
  });

  it("distribuer-et-mettre-a-jour CA-31 : closed during a check, nothing is shown after a failure, and a version found gives the banner", async () => {
    await start();
    for (const [value, shown] of [
      [failure, false],
      [answer(release), true],
    ] as const) {
      if (about() === null) await openAbout();
      const respond = holdNextCheck();
      await check();
      await fireEvent.keyDown(document.body, { key: "Escape" });
      expect(about()).toBeNull();
      respond(value);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(about()).toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByText(/Could not check|up to date/)).toBeNull();
      expect(banner() !== null).toBe(shown);
    }
  });

  it("distribuer-et-mettre-a-jour CA-24 : reopened during a check, the dialog starts no second request", async () => {
    await start();
    const respond = holdNextCheck();
    await check();
    await fireEvent.keyDown(document.body, { key: "Escape" });
    await openAbout();
    expect(inAbout().getByRole("status")).toHaveTextContent(/^$/);
    await check();
    expect(mock.fns.checkUpdate).toHaveBeenCalledTimes(2);
    respond(failure);
    await result("Could not check for updates.");
  });
});
