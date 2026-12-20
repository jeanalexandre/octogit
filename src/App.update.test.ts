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
    getPalette: "neon",
    getHalo: "off",
    listRecentRepositories: [],
    getHiddenColumns: [],
    getColumnWidths: [],
    getSectionLayout: {},
    getPanelCollapsed: false,
    getSyncAction: "fetch",
    listProfiles: [],
    getLaunchState: { screen: "welcome" },
    checkUpdate: null,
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
  return { fns, commands, defaults, handlers };
});

vi.mock("./lib/bindings", () => ({
  commands: mock.commands,
  events: new Proxy(
    {},
    {
      get: (_target, name: string) => ({
        listen: async (handler: (event: { payload: UpdateView }) => void) => {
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

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  for (const fn of Object.values(mock.fns)) fn.mockClear();
  mock.defaults.checkUpdate = null;
  mock.defaults.openReleasePage = { status: "ok", data: null };
  mock.handlers.length = 0;
});

/** La minuterie de Rust trouve une release : l'événement `update-available` arrive. */
async function timerFinds(update: UpdateView) {
  await waitFor(() => expect(mock.handlers.length).toBeGreaterThan(0));
  for (const handler of [...mock.handlers]) handler({ payload: update });
}

const banner = () => screen.queryByRole("region", { name: "Update available" });

describe("App, bandeau de mise à jour", () => {
  it("distribuer-et-mettre-a-jour CA-4 : a newer release found at launch shows the banner", async () => {
    mock.defaults.checkUpdate = release;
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
    // Hors ligne : la commande rend « aucune mise à jour » (jamais une erreur).
    mock.defaults.checkUpdate = null;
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
    mock.defaults.checkUpdate = release;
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
    mock.defaults.checkUpdate = release;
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
    mock.defaults.checkUpdate = both;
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
    mock.defaults.checkUpdate = both;
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "What's new" }));
    await fireEvent.click(
      within(dialog() as HTMLElement).getByRole("button", { name: "Open release page" }),
    );
    expect(mock.commands.openReleasePage).toHaveBeenCalledExactlyOnceWith(page("1.3.0"));
  });

  it("distribuer-et-mettre-a-jour CA-4 : Close closes the dialog and gives the focus back", async () => {
    mock.defaults.checkUpdate = both;
    render(App);
    const trigger = await screen.findByRole("button", { name: "What's new" });
    trigger.focus();
    await fireEvent.click(trigger);
    await fireEvent.click(within(dialog() as HTMLElement).getByRole("button", { name: "Close" }));
    expect(dialog()).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("distribuer-et-mettre-a-jour CA-4 : Escape closes the dialog", async () => {
    mock.defaults.checkUpdate = both;
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "What's new" }));
    await fireEvent.keyDown(document.body, { key: "Escape" });
    expect(dialog()).toBeNull();
  });

  it("distribuer-et-mettre-a-jour CA-15 : a release removed at the next check is gone from the open dialog", async () => {
    mock.defaults.checkUpdate = both;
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
    mock.defaults.checkUpdate = both;
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "What's new" }));
    await fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(banner()).toBeNull();
    expect(dialog()).toHaveTextContent("Three notes.");
  });
});
