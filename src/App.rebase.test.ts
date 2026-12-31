import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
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

const repository = {
  name: "my-repo",
  path: "/work/my-repo",
  refs: [
    {
      name: "develop",
      kind: "branch",
      target: "b".repeat(40),
      current: true,
      upstream: null,
      ahead: 0,
      behind: 0,
    },
  ],
  commits: [commit("b", "Second", true), commit("a", "First")],
  profile: { id: "p1", name: "Work", color: 0, conform: true },
  worktrees: [],
  mismatch: null,
};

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
    getLaunchState: { screen: "history", repository },
    fetchRepository: { status: "ok", data: null },
    getWorkingTree: { status: "ok", data: { unstaged: [], staged: [] } },
    fetchAllRepository: { status: "ok", data: null },
    listPushRemotes: [],
    readRebasePlan: { status: "ok", data: plan },
    readPushedRange: { status: "ok", data: null },
    startInteractiveRebase: {
      status: "ok",
      data: { repository, tree: { unstaged: [], staged: [] }, conflict: false },
    },
    getOperation: { status: "ok", data: null },
  });
});

async function openRebaseScreen() {
  render(App);
  const rows = await screen.findAllByRole("listitem");
  const row = rows.find((r) => r.textContent?.includes("Second"))!;
  await fireEvent.contextMenu(row);
  const item = await screen.findByRole("menuitem", { name: /Interactive rebase from here/ });
  await waitFor(() => expect(item.getAttribute("aria-disabled")).toBeNull());
  await fireEvent.click(item);
  await screen.findByRole("region", { name: "Interactive rebase" });
}

describe("App, Start rebase", () => {
  it("rebase-interactif-toast-raisons : une longueur illisible après un rebase réussi n'est pas un refus, l'écran passe à « terminé » sans Toast", async () => {
    commandMock.defaults.readRangeLength = { status: "error", error: "cannot read range" };
    await openRebaseScreen();

    await fireEvent.click(screen.getByRole("button", { name: /Start rebase/ }));

    await waitFor(() => expect(commandMock.fns.readRangeLength).toHaveBeenCalled());
    const region = screen.getByRole("region", { name: "Interactive rebase" });
    await waitFor(() => expect(within(region).getByText(/Rebase complete/)).toBeTruthy());
    expect(toastState.items).toHaveLength(0);
  });
});
