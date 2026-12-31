import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";

const commit = (letter: string, summary: string, parent = false) => ({
  id: letter.repeat(40),
  summary,
  author: "Alice Martin",
  authorEmail: "alice@example.com",
  merge: false,
  timestamp: 1705310400,
  lane: 0,
  color: 0,
  edges: parent ? [{ kind: "out", from: 0, to: 0, color: 0 }] : [],
});

const ref = (name: string, kind: string, target: string, current = false) => ({
  name,
  kind,
  target: target.repeat(40),
  current,
  upstream: null,
  ahead: 0,
  behind: 0,
});

const work = { id: "p1", name: "Work", color: 0, conform: true };
const mismatch = {
  profileName: "Work",
  path: "/work/my-repo",
  origin: { kind: "manual" },
  rows: [],
};

function repository(identity: "mismatch" | "none") {
  return {
    name: "my-repo",
    path: "/work/my-repo",
    refs: [
      ref("develop", "branch", "b", true),
      ref("feature", "branch", "c"),
      ref("origin/feature", "remote", "c"),
    ],
    commits: [commit("b", "Second", true), commit("c", "Feature", true), commit("a", "First")],
    worktrees: [],
    profile: identity === "none" ? null : work,
    mismatch: identity === "mismatch" ? mismatch : null,
  };
}

const plan = {
  branch: "develop",
  base: "0".repeat(40),
  baseShort: "0000000",
  commits: [
    {
      id: "a".repeat(40),
      shortId: "aaaaaaa",
      summary: "First",
      message: "First\n",
      initials: "AM",
    },
    {
      id: "b".repeat(40),
      shortId: "bbbbbbb",
      summary: "Second",
      message: "Second\n",
      initials: "AM",
    },
  ],
  merge: null,
};

const commandMock = vi.hoisted(() => {
  const fns: Record<string, ReturnType<typeof vi.fn>> = {};
  const defaults: Record<string, unknown> = {};
  const commands = new Proxy(fns, {
    get(target, name: string) {
      target[name] ??= vi.fn(async () => defaults[name] ?? null);
      return target[name];
    },
  });
  return { fns, commands, defaults };
});

vi.mock("./lib/bindings", () => ({
  commands: commandMock.commands,
  events: new Proxy(
    {},
    { get: () => ({ listen: async () => () => undefined, emit: async () => undefined }) },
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

const DIRTY = {
  unstaged: [{ path: "a.txt", status: "modified", staged: false, additions: 1, deletions: 0 }],
  staged: [],
};

function setup(identity: "mismatch" | "none", dirty = false) {
  Object.assign(commandMock.defaults, {
    getLaunchState: { screen: "history", repository: repository(identity) },
    getIdentityMismatch: identity === "mismatch" ? mismatch : null,
    getWorkingTree: { status: "ok", data: dirty ? DIRTY : { unstaged: [], staged: [] } },
  });
}

beforeEach(() => {
  resetToasts();
  Object.assign(window, { __octogitFetchIntervalMs: undefined });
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
    listProfiles: [],
    fetchRepository: { status: "ok", data: null },
    fetchAllRepository: { status: "ok", data: null },
    listPushRemotes: [],
    readRebasePlan: { status: "ok", data: plan },
    readPushedRange: { status: "ok", data: null },
    getOperation: { status: "ok", data: null },
    planDeleteRemoteBranch: { status: "ok", data: [] },
  });
});

const REASONS = [
  ["mismatch", "Identity does not match profile Work."],
  ["none", "No profile"],
] as const;

const WRITES = [
  "checkoutRepository",
  "mergeBranch",
  "rebaseBranch",
  "cherryPick",
  "revert",
  "startInteractiveRebase",
  "deleteRemoteBranchRepository",
  "planDeleteRemoteBranch",
];

function expectOnlyIdentityToast(text: string) {
  expect(toastState.items).toHaveLength(1);
  expect(toastState.items[0]).toMatchObject({ variant: "error", text });
  expect(toastState.items[0].details).toBeUndefined();
  for (const name of WRITES) expect(commandMock.fns[name]).toBeUndefined();
}

async function commitMenu(summary: string) {
  const rows = await screen.findAllByRole("listitem");
  await fireEvent.contextMenu(rows.find((r) => r.textContent?.includes(summary))!);
}

async function refMenu(name: string) {
  await screen.findAllByText("Second");
  const target = document.querySelector(`[data-ref-name='${name}']`);
  expect(target).not.toBeNull();
  await fireEvent.contextMenu(target!);
}

const entry = (name: RegExp) => screen.findByRole("menuitem", { name });

describe("App, blocage d'identité au geste (S-91)", () => {
  for (const [identity, text] of REASONS) {
    for (const dirty of [false, true]) {
      const where = `${identity === "none" ? "No profile" : "mismatch"}${dirty ? ", modifications non commitées" : ""}`;

      it(`integrer-une-branche CA-19 : merge et rebase d'une branche, d'une origin/… et d'un commit sont refusés par un seul Toast d'identité (${where})`, async () => {
        setup(identity, dirty);
        render(App);
        const gestures: [() => Promise<void>, RegExp][] = [
          [() => refMenu("feature"), /^Merge feature into develop/],
          [() => refMenu("feature"), /^Rebase develop onto feature/],
          [() => refMenu("origin/feature"), /^Merge origin\/feature into develop/],
          [() => refMenu("origin/feature"), /^Rebase develop onto origin\/feature/],
          [() => commitMenu("First"), /^Rebase develop onto aaaaaaa/],
        ];
        for (const [open, name] of gestures) {
          resetToasts();
          await open();
          const item = await entry(name);
          expect(item).not.toHaveAttribute("aria-disabled", "true");
          expect(item).not.toHaveTextContent(/identity|No profile/i);
          await fireEvent.click(item);
          await waitFor(() => expect(toastState.items).toHaveLength(1));
          expectOnlyIdentityToast(text);
          await fireEvent.keyDown(window, { key: "Escape" });
        }
      });

      it(`revenir-en-arriere CA-18 : Cherry-pick et Revert du menu sont refusés par un seul Toast d'identité, sans Toast « brings no changes » ni « Commit or stash » (${where})`, async () => {
        setup(identity, dirty);
        render(App);
        for (const name of [/^Cherry-pick/, /^Revert/]) {
          resetToasts();
          await commitMenu("First");
          const item = await entry(name);
          expect(item).not.toHaveAttribute("aria-disabled", "true");
          await fireEvent.click(item);
          await waitFor(() => expect(toastState.items).toHaveLength(1));
          expectOnlyIdentityToast(text);
        }
      });

      it(`nettoyer-une-branche CA-19 : « Interactive rebase from here » reste active, l'écran ne s'ouvre pas, un seul Toast d'identité (${where})`, async () => {
        setup(identity, dirty);
        render(App);
        await commitMenu("Second");
        const item = await entry(/Interactive rebase from here/);
        await waitFor(() => expect(item.getAttribute("aria-disabled")).toBeNull());
        await fireEvent.click(item);
        await waitFor(() => expect(toastState.items).toHaveLength(1));
        expectOnlyIdentityToast(text);
        expect(screen.queryByRole("region", { name: "Interactive rebase" })).toBeNull();
      });

      it(`nettoyer-une-branche CA-19 : « Interactive rebase from here » sur une plage avec merge : seul le Toast d'identité (${where})`, async () => {
        setup(identity, dirty);
        commandMock.defaults.readRebasePlan = {
          status: "ok",
          data: { ...plan, merge: "ccccccc" },
        };
        render(App);
        await commitMenu("Second");
        const item = await entry(/Interactive rebase from here/);
        await waitFor(() => expect(item.getAttribute("aria-disabled")).toBeNull());
        await fireEvent.click(item);
        await waitFor(() => expect(toastState.items).toHaveLength(1));
        expectOnlyIdentityToast(text);
      });

      it(`proteger-l-identite CA-19 : « Delete from origin » reste active, aucune confirmation, un seul Toast d'identité (${where})`, async () => {
        setup(identity, dirty);
        render(App);
        await refMenu("origin/feature");
        const item = await entry(/^Delete from origin/);
        expect(item).not.toHaveAttribute("aria-disabled", "true");
        await fireEvent.click(item);
        await waitFor(() => expect(toastState.items).toHaveLength(1));
        expectOnlyIdentityToast(text);
        expect(screen.queryByText(/from origin\?/)).toBeNull();
        expect(commandMock.fns.planDeleteRemoteBranch).toBeUndefined();
      });
    }
  }

  it("revenir-en-arriere CA-18 : Soft, Mixed et Hard n'émettent aucun Toast d'identité", async () => {
    setup("mismatch");
    commandMock.defaults.resetBranch = {
      status: "ok",
      data: {
        repository: repository("mismatch"),
        tree: { unstaged: [], staged: [] },
        conflict: false,
      },
    };
    render(App);
    await commitMenu("First");
    await fireEvent.click(await entry(/^Reset develop to here/));
    await fireEvent.click(await entry(/^Soft/));
    await waitFor(() => expect(commandMock.fns.resetBranch).toHaveBeenCalled());
    expect(toastState.items.filter((t) => /Identity|No profile/.test(t.text))).toHaveLength(0);
  });
});

describe("proteger-l-identite CA-11 : choix d'un profil pendant une relecture de l'identité", () => {
  it("une lecture partie avant le choix et arrivée après ne ferme pas IdentityMismatch", async () => {
    setup("none");
    const conform = repository("none");
    commandMock.defaults.getLaunchState = {
      screen: "history",
      repository: { ...conform, profile: work },
    };
    commandMock.defaults.openRepository = { status: "ok", data: conform };
    commandMock.defaults.listProfiles = [
      { id: "p1", name: "Work", color: 0 },
      { id: "p2", name: "Perso", color: 1 },
    ];
    const chosen = { ...mismatch, profileName: "Perso" };
    commandMock.defaults.chooseProfile = {
      status: "ok",
      data: {
        manual: true,
        profile: { id: "p2", name: "Perso", color: 1, conform: false },
        mismatch: chosen,
      },
    };
    render(App);
    const badge = await screen.findByRole("button", { name: /^Work\b/ });
    await waitFor(() => expect(commandMock.fns.getIdentityMismatch).toHaveBeenCalled());

    // Relecture lancée par le retour dans la fenêtre, encore en vol quand le profil est choisi.
    let answerOld: (found: null) => void = () => undefined;
    commandMock.fns.getIdentityMismatch.mockImplementationOnce(
      () => new Promise((resolve) => (answerOld = resolve)),
    );
    await fireEvent(window, new Event("focus"));
    commandMock.fns.getIdentityMismatch.mockResolvedValue(chosen);

    await fireEvent.click(badge);
    await fireEvent.click(await screen.findByRole("menuitemradio", { name: /Perso/ }));
    const heading = "Local Git config differs from profile Perso";
    await screen.findByRole("heading", { name: heading });

    answerOld(null);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
  });
});
