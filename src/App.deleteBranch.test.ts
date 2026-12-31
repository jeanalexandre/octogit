import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ref = (name: string, target: string, current = false) => ({
  name,
  kind: "branch",
  target: target.repeat(40),
  current,
  upstream: null,
  ahead: 0,
  behind: 0,
});

const commit = (letter: string, summary: string) => ({
  id: letter.repeat(40),
  summary,
  author: "Alice Martin",
  authorEmail: "alice@example.com",
  merge: false,
  timestamp: 1705310400,
  lane: 0,
  color: 0,
  edges: [],
});

/** Dépôt dont `main` est la courante, avec `other`, et `topic` si `withTopic`, chacune sur son commit. */
const view = (withTopic: boolean) => ({
  name: "my-repo",
  path: "/work/my-repo",
  refs: [ref("main", "a", true), ref("other", "c"), ...(withTopic ? [ref("topic", "b")] : [])],
  commits: [commit("a", "First change"), commit("b", "Second change"), commit("c", "Third change")],
  profile: { id: "p1", name: "Work", color: 0, conform: true },
  worktrees: [],
  mismatch: null,
});

const mock = vi.hoisted(() => {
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
  commands: mock.commands,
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

/** Réponse du cœur quand la branche n'existe plus. */
const GONE = { status: "error", error: "topic is not a local branch." };
const CONFIRM = {
  status: "ok",
  data: { kind: "confirm", branch: "topic", current: "main", unmerged: 2, mergedInto: null },
};

beforeEach(() => {
  resetToasts();
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  for (const key of Object.keys(mock.fns)) delete mock.fns[key];
  for (const key of Object.keys(mock.defaults)) delete mock.defaults[key];
  mock.fns.getCommitDetail = vi.fn(() => new Promise(() => undefined));
  Object.assign(mock.defaults, {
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
    getLaunchState: { screen: "history", repository: view(true) },
    fetchRepository: { status: "ok", data: null },
    getWorkingTree: { status: "ok", data: { unstaged: [], staged: [] } },
    listPushRemotes: [],
  });
});

const sidebarRow = (name: string) =>
  screen
    .getByRole("navigation", { name: "Branches" })
    .querySelector<HTMLElement>(`[data-ref-name="${name}"]`);
const graphLabel = (name: string) =>
  document.querySelector<HTMLElement>(`[role="listitem"] [data-ref][title="${name}"]`);
const texts = () => toastState.items.map((t) => t.text);
/** Les réponses déjà rendues par les commandes sont toutes arrivées : un tour de la boucle d'événements, pas un délai. */
const delivered = () => new Promise((resolve) => setTimeout(resolve));

/** « Delete local » du menu de `topic`, affichée dans le graphe et `BranchSidebar`. */
async function deleteTopic() {
  render(App);
  await waitFor(() => expect(graphLabel("topic")).not.toBeNull());
  await fireEvent.contextMenu(sidebarRow("topic")!);
  await fireEvent.click(screen.getByRole("menuitem", { name: "Delete local" }));
}

async function confirmDelete() {
  const dialog = await screen.findByRole("dialog");
  await fireEvent.click(within(dialog).getByRole("button", { name: "Delete local" }));
}

async function topicDisappears() {
  await waitFor(() => expect(sidebarRow("topic")).toBeNull());
  await waitFor(() => expect(graphLabel("topic")).toBeNull());
  await delivered();
  // Une réponse arrivée après la disparition ne doit pas ramener l'étiquette.
  expect(sidebarRow("topic")).toBeNull();
  expect(graphLabel("topic")).toBeNull();
  expect(sidebarRow("other")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(texts()).toEqual([]);
}

describe("App, « Delete local » d'une branche déjà disparue", () => {
  it("gerer-les-branches CA-27 : la branche supprimée hors d'Octogit disparaît du graphe et de BranchSidebar, sans Toast", async () => {
    mock.defaults.planDeleteBranch = GONE;
    mock.defaults.readRepository = { status: "ok", data: view(false) };
    await deleteTopic();
    await topicDisappears();
    expect(mock.commands.readRepository).toHaveBeenCalledWith("/work/my-repo");
    expect(mock.commands.deleteBranchRepository).not.toHaveBeenCalled();
  });

  it("gerer-les-branches CA-27 : même résultat quand elle disparaît pendant que la confirmation est ouverte", async () => {
    mock.defaults.planDeleteBranch = CONFIRM;
    mock.defaults.deleteBranchRepository = GONE;
    mock.defaults.readRepository = { status: "ok", data: view(false) };
    await deleteTopic();
    await confirmDelete();
    await topicDisappears();
    expect(mock.commands.deleteBranchRepository).toHaveBeenCalledWith("/work/my-repo", "topic");
  });

  it("gerer-les-branches CA-27 : une relecture partie avant et arrivée après ne ramène pas l'étiquette", async () => {
    let answer: (result: unknown) => void = () => undefined;
    mock.fns.openRepository = vi.fn(() => new Promise((resolve) => (answer = resolve)));
    mock.defaults.planDeleteBranch = GONE;
    mock.defaults.readRepository = { status: "ok", data: view(false) };
    render(App);
    await waitFor(() => expect(graphLabel("topic")).not.toBeNull());
    window.dispatchEvent(new Event("focus"));
    await waitFor(() => expect(mock.commands.openRepository).toHaveBeenCalled());
    await fireEvent.contextMenu(sidebarRow("topic")!);
    await fireEvent.click(screen.getByRole("menuitem", { name: "Delete local" }));
    await waitFor(() => expect(sidebarRow("topic")).toBeNull());
    answer({ status: "ok", data: view(true) });
    await topicDisappears();
  });

  it.each([
    ["toujours là", { status: "ok", data: view(true) }],
    [
      "dans un dépôt illisible",
      { status: "error", error: { kind: "repositoryNotFound", path: "/work/my-repo" } },
    ],
  ])(
    "gerer-les-branches CA-22 : le refus pour une branche %s garde son Toast, avant et après la confirmation",
    async (_, read) => {
      const refused = { status: "error", error: "git switch failed: fatal: no\nfatal: no\nraw" };
      const toast = expect.objectContaining({
        variant: "error",
        text: "git switch failed: fatal: no",
        details: "fatal: no\nraw",
      });
      mock.defaults.readRepository = read;
      mock.defaults.planDeleteBranch = refused;
      await deleteTopic();
      await waitFor(() => expect(toastState.items).toEqual([toast]));

      resetToasts();
      mock.defaults.planDeleteBranch = CONFIRM;
      mock.defaults.deleteBranchRepository = refused;
      await fireEvent.contextMenu(sidebarRow("topic")!);
      await fireEvent.click(screen.getByRole("menuitem", { name: "Delete local" }));
      await confirmDelete();
      await waitFor(() => expect(toastState.items).toEqual([toast]));
      expect(graphLabel("topic")).not.toBeNull();
    },
  );

  it("explorer-l-historique CA-93 : un refus montre aussi ce que sa relecture a vu changer au terminal", async () => {
    // Le cœur tient toute relecture pour montrée : jetée, le changement ne serait plus rapporté.
    const read = view(true);
    read.refs.push(ref("fresh", "c"));
    mock.defaults.readRepository = { status: "ok", data: { ...read, profile: null } };
    mock.defaults.planDeleteBranch = { status: "error", error: "The read failed." };
    await deleteTopic();
    await waitFor(() => expect(texts()).toEqual(["The read failed."]));
    await waitFor(() => expect(sidebarRow("fresh")).toBeInTheDocument());
    expect(graphLabel("topic")).not.toBeNull();
    expect(screen.queryByText("No profile")).toBeNull();
  });
});
