import { createEvent, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";

const LOCAL = "a".repeat(40);
const REMOTE = "b".repeat(40);

const ref = (overrides: Record<string, unknown>) => ({
  name: "feature/profiles",
  kind: "branch",
  target: LOCAL,
  current: false,
  upstream: null,
  ahead: 0,
  behind: 0,
  ...overrides,
});
const commit = (id: string, summary: string) => ({
  id,
  summary,
  author: "Alice Martin",
  authorEmail: "alice@example.com",
  merge: false,
  timestamp: 1705310400,
  lane: 0,
  color: 0,
  edges: [],
});
const UPSTREAM = "origin/feature/profiles";
const branch = ref({ current: true, upstream: UPSTREAM, ahead: 1, behind: 2 });
const tracking = ref({ name: UPSTREAM, kind: "remote", target: REMOTE });
const repository = {
  name: "my-repo",
  path: "/work/my-repo",
  refs: [branch, tracking],
  commits: [commit(LOCAL, "Work")],
  profile: { id: "p1", name: "Work", color: 0, conform: true },
  mismatch: null,
  worktrees: [],
};
const pushed = {
  ...repository,
  refs: [
    { ...branch, ahead: 0, behind: 0 },
    { ...tracking, target: LOCAL },
  ],
};
const rewrite = {
  branch: "feature/profiles",
  upstream: UPSTREAM,
  remote: "origin",
  expected: REMOTE,
  head: LOCAL,
  count: 2,
};

const commandMock = vi.hoisted(() => {
  const fns: Record<string, ReturnType<typeof vi.fn>> = {};
  const defaults: Record<string, unknown> = {};
  const listeners: Record<string, (event: { payload: unknown }) => void> = {};
  const commands = new Proxy(fns, {
    get(target, name: string) {
      target[name] ??= vi.fn(async () => defaults[name] ?? null);
      return target[name];
    },
  });
  return { fns, commands, defaults, listeners };
});

vi.mock("./lib/bindings", () => ({
  commands: commandMock.commands,
  events: new Proxy(
    {},
    {
      get: (_, name: string) => ({
        listen: async (run: (event: { payload: unknown }) => void) => {
          commandMock.listeners[name] = run;
          return () => undefined;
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
import { resetToasts, toastState } from "./lib/toasts.svelte";

const WARNING = "2 commits on origin/feature/profiles will be overwritten.";

beforeEach(() => {
  resetToasts();
  Object.assign(window, { __octogitFetchIntervalMs: 3_600_000 });
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  for (const key of Object.keys(commandMock.fns)) delete commandMock.fns[key];
  for (const key of Object.keys(commandMock.defaults)) delete commandMock.defaults[key];
  commandMock.fns.getCommitDetail = vi.fn(() => new Promise(() => undefined));
  Object.assign(commandMock.defaults, {
    getTheme: "dark",
    getPalettes: { dark: "neon", light: "neon" },
    listCustomPalettes: [],
    getHalo: "off",
    listRecentRepositories: [],
    getHiddenColumns: [],
    getColumnWidths: [],
    getSectionLayout: { collapsed: [], heights: {} },
    getCollapsedFolders: [],
    getPanelCollapsed: false,
    getSyncAction: "fetchAll",
    getDiffLayout: "unified",
    listProfiles: [],
    getLaunchState: { screen: "history", repository },
    openRepository: { status: "ok", data: repository },
    fetchRepository: { status: "ok", data: null },
    getWorkingTree: { status: "ok", data: { unstaged: [], staged: [] } },
    fetchAllRepository: { status: "ok", data: null },
    listPushRemotes: [],
    getForcePushCheck: rewrite,
    forcePushRepository: { status: "ok", data: { kind: "pushed", repository: pushed } },
  });
});

/** Clic daté : la confirmation exige 500 ms entre les deux activations. */
async function clickAt(button: HTMLElement, timeStamp: number) {
  const event = createEvent.click(button);
  Object.defineProperty(event, "timeStamp", { value: timeStamp });
  await fireEvent(button, event);
}
const push = () => screen.getByRole("button", { name: "Push" });
const force = () => screen.getByRole("button", { name: "Force push" });

/** Dépôt ouvert, réécriture lue : `PushButton` attend le premier clic. */
async function ready() {
  render(App);
  await screen.findByRole("button", { name: "Push" });
  await waitFor(() => expect(document.querySelector("[data-rewrite]")).not.toBeNull());
}
async function arm() {
  await ready();
  await clickAt(push(), 1000);
  await screen.findByRole("button", { name: "Force push" });
}
/** L'envoi est fini : le bouton redit « Push ». */
const rested = () => screen.findByRole("button", { name: "Push" });
const confirm = () => clickAt(force(), 2000);

/** Bouton au repos, barre retirée, rien de poussé, aucun `Toast`. */
async function expectCancelled() {
  await waitFor(() => expect(screen.queryByText(WARNING)).toBeNull());
  expect(screen.queryByRole("button", { name: "Force push" })).toBeNull();
  expect(commandMock.fns.forcePushRepository).toBeUndefined();
  expect(commandMock.fns.pushRepository).toBeUndefined();
  expect(toastState.items).toHaveLength(0);
}

describe("App, force push en deux clics", () => {
  it("synchroniser CA-16 : le premier clic ne pousse rien, n'ouvre aucun dialogue, arme le bouton et affiche la barre, annoncée", async () => {
    await ready();
    expect(screen.queryByText(/force push/i)).toBeNull();
    // La zone annoncée existe avant son message, sinon il n'est pas lu.
    const live = document.querySelector("[data-force-push-live]");
    expect(live).toHaveAttribute("aria-live", "assertive");
    expect(live).toBeEmptyDOMElement();
    await clickAt(push(), 1000);
    expect(await screen.findByText(WARNING)).toBeInTheDocument();
    expect(live).toHaveTextContent(WARNING);
    expect(force()).toHaveClass("armed");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(commandMock.fns.pushRepository).toBeUndefined();
    expect(commandMock.fns.forcePushRepository).toBeUndefined();
    expect(toastState.items).toHaveLength(0);
  });

  it("synchroniser CA-16 : un seul commit écrasé s'écrit au singulier", async () => {
    commandMock.defaults.getForcePushCheck = { ...rewrite, count: 1 };
    await arm();
    expect(
      screen.getByText("1 commit on origin/feature/profiles will be overwritten."),
    ).toBeInTheDocument();
  });

  it("synchroniser CA-17, CA-19 : le second clic pousse avec le bail lu au premier ; la barre disparaît pendant l'envoi, puis Toast et « Push » désactivé", async () => {
    let release: (value: unknown) => void = () => undefined;
    await arm();
    commandMock.fns.forcePushRepository = vi.fn(() => new Promise((r) => (release = r)));
    await confirm();
    await waitFor(() =>
      expect(commandMock.fns.forcePushRepository).toHaveBeenCalledWith("/work/my-repo", REMOTE),
    );
    expect(screen.queryByText(WARNING)).toBeNull();
    expect(force()).toHaveAttribute("aria-busy", "true");
    await clickAt(force(), 3000);
    // L'envoi n'est ni relançable ni annulable, et SyncButton ne lance rien.
    await fireEvent.keyDown(document.body, { key: "Escape" });
    await fireEvent.click(screen.getByRole("button", { name: "Fetch" }));
    expect(force()).toHaveAttribute("aria-busy", "true");
    expect(commandMock.fns.fetchAllRepository).toBeUndefined();
    expect(commandMock.fns.forcePushRepository).toHaveBeenCalledTimes(1);

    commandMock.defaults.getForcePushCheck = null;
    delete commandMock.fns.getForcePushCheck;
    release({ status: "ok", data: { kind: "pushed", repository: pushed } });
    await screen.findAllByText("Force pushed feature/profiles to origin.");
    expect(toastState.items).toHaveLength(1);
    expect(toastState.items[0].variant).toBe("success");
    expect(await rested()).toHaveAttribute("aria-disabled", "true");
    expect(commandMock.fns.pushRepository).toBeUndefined();
  });

  it("synchroniser CA-18 : le refus du bail est un Toast d'erreur avec « Details », le bouton revient au repos", async () => {
    const output = "! [rejected] feature/profiles -> feature/profiles (stale info)";
    commandMock.defaults.forcePushRepository = { status: "ok", data: { kind: "refused", output } };
    await arm();
    await confirm();
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expect(toastState.items[0]).toMatchObject({
      variant: "error",
      text: "Force push refused. origin/feature/profiles received a commit since the last fetch. Nothing was overwritten.",
      details: output,
    });
    expect(await rested()).toHaveAttribute("aria-disabled", "false");
    expect(screen.queryByText(WARNING)).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("synchroniser CA-20 : un échec est un Toast avec « Details », hors ligne sans réseau, erreur sinon ; le bouton revient au repos", async () => {
    for (const [kind, variant] of [
      ["offline", "offline"],
      ["failed", "error"],
    ]) {
      commandMock.defaults.forcePushRepository = {
        status: "error",
        error: { kind, message: "Force push failed: no.\nraw output" },
      };
      delete commandMock.fns.forcePushRepository;
      if (kind === "offline") await arm();
      else {
        await clickAt(push(), 11_000);
        await screen.findByRole("button", { name: "Force push" });
      }
      await clickAt(force(), 20_000);
      await waitFor(() => expect(toastState.items).toHaveLength(1));
      expect(toastState.items[0]).toMatchObject({
        variant,
        text: "Force push failed: no.",
        details: "raw output",
      });
      expect(await rested()).toHaveAttribute("aria-disabled", "false");
      resetToasts();
    }
  });

  it("synchroniser CA-20 : un échec inattendu de la commande est un Toast d'erreur, le bouton revient au repos", async () => {
    await arm();
    commandMock.fns.forcePushRepository = vi.fn(async () => {
      throw new Error("boom");
    });
    await confirm();
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expect(toastState.items[0]).toMatchObject({
      variant: "error",
      text: "Force push failed.",
      details: "boom",
    });
    expect(await rested()).toHaveAttribute("aria-disabled", "false");
  });

  it("synchroniser CA-31 : un double-clic ne pousse rien et la confirmation reste en attente", async () => {
    await ready();
    await clickAt(push(), 1000);
    await clickAt(await screen.findByRole("button", { name: "Force push" }), 1200);
    expect(screen.getByText(WARNING)).toBeInTheDocument();
    expect(commandMock.fns.forcePushRepository).toBeUndefined();
  });

  it("synchroniser CA-30 : Échap, un clic ailleurs et le focus ailleurs annulent", async () => {
    await arm();
    await fireEvent.keyDown(document.body, { key: "Escape" });
    await expectCancelled();

    await clickAt(push(), 10_000);
    await screen.findByText(WARNING);
    await fireEvent.click(screen.getByText(WARNING));
    await expectCancelled();

    await clickAt(push(), 20_000);
    await screen.findByText(WARNING);
    screen.getByRole("button", { name: "Fetch" }).focus();
    await expectCancelled();
  });

  it("synchroniser CA-16, CA-30 : avec un diff ouvert à la place du graphe, la confirmation s'ouvre, et Échap l'annule avant de fermer le diff", async () => {
    commandMock.fns.getCommitDetail = vi.fn(async () => ({
      status: "ok",
      data: {
        id: LOCAL,
        message: "Work\n",
        author: "Alice Martin",
        email: "alice@example.com",
        timestamp: 1705310400,
        signed: false,
        parents: [],
        files: [{ path: "main.txt", status: "added" }],
      },
    }));
    commandMock.fns.commitFileDiff = vi.fn(() => new Promise(() => undefined));
    await ready();
    await fireEvent.click(await screen.findByRole("button", { name: /main\.txt/ }));
    const diff = () => screen.queryByRole("region", { name: "File diff" });
    await waitFor(() => expect(diff()).not.toBeNull());

    await clickAt(push(), 1000);
    await screen.findByText(WARNING);
    await fireEvent.keyDown(document.body, { key: "Escape" });
    await expectCancelled();
    expect(diff()).not.toBeNull();
    await fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => expect(diff()).toBeNull());
  });

  it("synchroniser CA-30 : Échap pendant la lecture du premier clic : la confirmation ne s'ouvre pas", async () => {
    await ready();
    let release: (value: unknown) => void = () => undefined;
    commandMock.fns.getForcePushCheck = vi.fn(() => new Promise((r) => (release = r)));
    await clickAt(push(), 1000);
    await fireEvent.keyDown(document.body, { key: "Escape" });
    release(rewrite);
    await new Promise((r) => setTimeout(r, 10));
    await expectCancelled();
  });

  it("synchroniser CA-30 : ouvrir les réglages (⌘, ou Ctrl+,) annule, même au retour", async () => {
    await arm();
    await fireEvent.keyDown(document.body, { key: ",", metaKey: true });
    await expectCancelled();
    expect(push).toThrow();
    await fireEvent.keyDown(window, { key: "Escape" });
    await rested();
    expect(screen.queryByText(WARNING)).toBeNull();
  });

  for (const [what, next, view] of [
    ["le sommet local", { refs: [{ ...branch, target: "c".repeat(40) }, tracking] }, rewrite],
    ["la branche distante", { refs: [branch, { ...tracking, target: "d".repeat(40) }] }, rewrite],
    [
      "la branche courante",
      { refs: [{ ...branch, current: false }, ref({ name: "main", current: true }), tracking] },
      rewrite,
    ],
    ["la réécriture seule", {}, { ...rewrite, expected: "e".repeat(40) }],
  ] as const) {
    it(`synchroniser CA-30 : au retour dans la fenêtre, ${what} a changé : la confirmation est annulée`, async () => {
      await arm();
      commandMock.defaults.openRepository = { status: "ok", data: { ...repository, ...next } };
      commandMock.defaults.getForcePushCheck = view;
      window.dispatchEvent(new Event("focus"));
      await expectCancelled();
    });
  }

  it("synchroniser CA-30 : la branche change au terminal, fenêtre au premier plan : la confirmation est annulée", async () => {
    await arm();
    const refs = [{ ...branch, target: "c".repeat(40) }, tracking];
    commandMock.defaults.openRepository = { status: "ok", data: { ...repository, refs } };
    commandMock.listeners.repositoryChanged({ payload: { path: repository.path } });
    await expectCancelled();
  });

  it("synchroniser CA-30 : un autre dépôt s'affiche sans clic (worktree ouvert retiré au terminal) : la confirmation est annulée", async () => {
    const worktree = { branch: "feature/profiles", head: LOCAL, missing: false };
    const main = { ...worktree, name: "my-repo", path: repository.path, main: true };
    const slot = { ...worktree, name: "slot-1", path: "/work/slot-1", main: false };
    const linked = {
      ...repository,
      name: slot.name,
      path: slot.path,
      worktrees: [
        { ...main, current: false },
        { ...slot, current: true },
      ],
    };
    commandMock.defaults.getLaunchState = { screen: "history", repository: linked };
    commandMock.defaults.readRepository = { status: "ok", data: linked };
    await arm();
    commandMock.defaults.readRepository = {
      status: "error",
      error: { kind: "notFound", path: slot.path },
    };
    commandMock.defaults.openWorktree = {
      status: "ok",
      data: { ...repository, worktrees: [{ ...main, current: true }] },
    };
    window.dispatchEvent(new Event("focus"));
    await waitFor(() => expect(screen.queryByText(WARNING)).toBeNull());
    await screen.findByRole("heading", { name: "my-repo" });
    expect(screen.queryByRole("button", { name: "Force push" })).toBeNull();
    expect(commandMock.fns.forcePushRepository).toBeUndefined();
    // Seul `Toast` : celui du worktree disparu.
    expect(toastState.items.map((t) => t.text)).toEqual(["Folder not found: /work/slot-1"]);
  });

  it("synchroniser CA-30 : au retour dans la fenêtre sans changement, la confirmation reste en attente", async () => {
    await arm();
    const reads = commandMock.fns.getForcePushCheck.mock.calls.length;
    window.dispatchEvent(new Event("focus"));
    await waitFor(() =>
      expect(commandMock.fns.getForcePushCheck.mock.calls.length).toBeGreaterThan(reads),
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText(WARNING)).toBeInTheDocument();
  });

  it("synchroniser CA-30 : la branche a changé sans que l'affichage le sache : le second clic relit, ne pousse rien et revient au repos", async () => {
    for (const changed of [
      { ...rewrite, head: "c".repeat(40) },
      { ...rewrite, expected: "d".repeat(40) },
      null,
    ]) {
      commandMock.defaults.getForcePushCheck = rewrite;
      const { unmount } = render(App);
      await screen.findByRole("button", { name: "Push" });
      await waitFor(() => expect(document.querySelector("[data-rewrite]")).not.toBeNull());
      await clickAt(push(), 1000);
      await screen.findByRole("button", { name: "Force push" });
      commandMock.defaults.getForcePushCheck = changed;
      await confirm();
      await rested();
      await expectCancelled();
      unmount();
    }
  });

  it("synchroniser CA-30 : une relecture partie avant le premier clic et arrivée après n'annule rien", async () => {
    await ready();
    let late: (value: unknown) => void = () => undefined;
    commandMock.fns.getForcePushCheck = vi.fn(() => new Promise((r) => (late = r)));
    window.dispatchEvent(new Event("focus"));
    await waitFor(() => expect(commandMock.fns.getForcePushCheck).toHaveBeenCalled());
    delete commandMock.fns.getForcePushCheck;
    await clickAt(push(), 1000);
    await screen.findByText(WARNING);
    late(null);
    await new Promise((r) => setTimeout(r, 10));
    expect(screen.getByText(WARNING)).toBeInTheDocument();
  });

  it("synchroniser CA-32 : un écart d'identité, un commit fautif ou une opération détectés pendant l'attente annulent", async () => {
    for (const change of [
      { getIdentityMismatch: { profileName: "Work", rows: [] } },
      { getPushCheck: { reason: "1 of 1 commits authored as x.", commits: [] } },
      {
        readOperation: {
          status: "ok",
          data: { kind: "merge", receiving: "feature/profiles", other: "main", step: null },
        },
      },
    ]) {
      const { unmount } = render(App);
      await screen.findByRole("button", { name: "Push" });
      await waitFor(() => expect(document.querySelector("[data-rewrite]")).not.toBeNull());
      await clickAt(push(), 1000);
      await screen.findByText(WARNING);
      Object.assign(commandMock.defaults, change);
      window.dispatchEvent(new Event("focus"));
      await expectCancelled();
      expect(await rested()).toHaveAttribute("aria-disabled", "true");
      unmount();
      for (const key of Object.keys(change)) delete commandMock.defaults[key];
    }
  });

  it("synchroniser CA-15 : sans réécriture locale, un clic pousse normalement, jamais de force push", async () => {
    commandMock.defaults.getForcePushCheck = null;
    commandMock.defaults.pushRepository = {
      status: "error",
      error: { kind: "failed", message: "origin has commits you do not have locally." },
    };
    render(App);
    await screen.findByRole("button", { name: "Push" });
    await clickAt(push(), 1000);
    await screen.findAllByText("origin has commits you do not have locally.");
    expect(commandMock.fns.forcePushRepository).toBeUndefined();
    expect(screen.queryByText(/will be overwritten/)).toBeNull();
  });
});
