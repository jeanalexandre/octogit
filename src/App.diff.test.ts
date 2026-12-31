import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";

// `DiffView` à la place du graphe (issue #171) : ouverture, marque du fichier, règles de fermeture.

const A = "a".repeat(40);
const B = "b".repeat(40);
const C = "c".repeat(40);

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

const ref = (name: string, kind: string, target: string, current = false) => ({
  name,
  kind,
  target,
  current,
  upstream: null,
  ahead: 0,
  behind: 0,
});

const work = { id: "p1", name: "Work", color: 0, conform: true };

const view = (name: string, commits = [commit(A, "First change"), commit(B, "Second change")]) => ({
  name,
  path: `/work/${name}`,
  refs: [ref("main", "branch", commits[0].id, true), ref("develop", "branch", B)],
  commits,
  worktrees: [] as unknown[],
  profile: work,
  mismatch: null,
});

const files = [
  { path: "one.txt", status: "modified" },
  { path: "two.txt", status: "modified" },
  { path: "both.txt", status: "modified" },
];

const detail = (id: string, message: string) => ({
  id,
  message,
  author: "Alice Martin",
  email: "alice@example.com",
  timestamp: 1705310400,
  signed: false,
  parents: [],
  files,
});

const fileDiff = (path: string, text: string) => ({
  path,
  status: "modified",
  binary: false,
  oldSize: null,
  newSize: null,
  lines: [{ kind: "added", oldNumber: null, newNumber: 1, text }],
});

const tree = (unstaged: string[], staged: string[]) => ({
  unstaged: unstaged.map((path) => ({ path, status: "modified" })),
  staged: staged.map((path) => ({ path, status: "modified" })),
});

const mocks = vi.hoisted(() => {
  const fns: Record<string, ReturnType<typeof vi.fn>> = {};
  const defaults: Record<string, unknown> = {};
  const listeners: Record<string, (event: { payload: unknown }) => void> = {};
  const commands = new Proxy(fns, {
    get(target, name: string) {
      target[name] ??= vi.fn(async () => defaults[name] ?? null);
      return target[name];
    },
  });
  const events = new Proxy(
    {},
    {
      get: (_t, name: string) => ({
        listen: async (run: (event: { payload: unknown }) => void) => {
          listeners[name] = run;
          return () => undefined;
        },
        emit: async () => undefined,
      }),
    },
  );
  return { fns, commands, defaults, events, listeners };
});

vi.mock("./lib/bindings", () => ({ commands: mocks.commands, events: mocks.events }));
vi.mock("./lib/theme", () => ({
  applyWindowTheme: async () => undefined,
  effectiveTheme: () => "dark",
  systemIsDark: async () => true,
  watchSystem: async () => () => undefined,
}));

import App from "./App.svelte";

const ok = (data: unknown) => ({ status: "ok", data });

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  for (const key of Object.keys(mocks.fns)) delete mocks.fns[key];
  for (const key of Object.keys(mocks.defaults)) delete mocks.defaults[key];
  Object.assign(mocks.defaults, {
    getTheme: "dark",
    getPalettes: { dark: "neon", light: "neon" },
    listCustomPalettes: [],
    getHalo: "off",
    getDiffLayout: "unified",
    listRecentRepositories: [
      { name: "my-repo", path: "/work/my-repo", lastOpened: 200, profile: work },
      { name: "other", path: "/work/other", lastOpened: 100, profile: work },
    ],
    getHiddenColumns: [],
    getColumnWidths: [],
    getSectionLayout: { collapsed: [], heights: {} },
    getCollapsedFolders: [],
    getPanelCollapsed: false,
    getSyncAction: "fetchAll",
    listProfiles: [],
    getLaunchState: { screen: "history", repository: view("my-repo") },
    getWorkingTree: ok(tree(["one.txt", "two.txt", "both.txt"], ["both.txt", "staged.txt"])),
    listPushRemotes: [],
    getGraph: { status: "error", error: "none" },
    readOperation: ok(null),
    fetchRepository: ok(null),
  });
  mocks.fns.getCommitDetail = vi.fn(async (_path: string, id: string) =>
    ok(detail(id, `Message ${id[0]}`)),
  );
  mocks.fns.commitFileDiff = vi.fn(async (_path: string, id: string, file: string) =>
    ok(fileDiff(file, `commit ${id[0]} ${file}`)),
  );
  mocks.fns.workingFileDiff = vi.fn(async (_path: string, file: string, staged: boolean) =>
    ok(fileDiff(file, `${staged ? "staged" : "work"} ${file}`)),
  );
});

const diffView = () => screen.queryByRole("region", { name: "File diff" });
/** jsdom ne reflète pas `inert` en attribut : la propriété, sur l'élément ou un parent. */
const isInert = (element: Element | null): boolean =>
  element !== null && ((element as HTMLElement).inert || isInert(element.parentElement));
const graph = () => document.querySelector<HTMLElement>("[data-graph-slot]")!;
const working = () => screen.getByRole("region", { name: "Working changes" });
const commitPanel = () => screen.getByRole("region", { name: "Commit detail" });
const row = (group: "Unstaged" | "Staged", name: string) =>
  within(within(working()).getByRole("list", { name: group })).getByRole("button", {
    name: new RegExp(name.replace(".", "\\.")),
  });
const marked = () =>
  [...document.querySelectorAll<HTMLElement>("aside [data-file][aria-current=true]")].map((el) =>
    [el.dataset.group, el.dataset.file].filter(Boolean).join(":"),
  );
const graphRow = (summary: string) =>
  screen.getByText(summary, { selector: "[data-commit]", ignore: false });
const current = () =>
  document.querySelector<HTMLElement>(
    "[data-commit][aria-current=true], button[data-wip][aria-current]",
  );

async function openApp() {
  render(App);
  await screen.findByRole("region", { name: "Working changes" });
  await screen.findByRole("list", { name: "Unstaged" });
}

async function openWork(group: "Unstaged" | "Staged", name: string) {
  await fireEvent.click(row(group, name));
  await screen.findByText(`${group === "Staged" ? "staged" : "work"} ${name}`);
}

async function openCommit(summary: string, name: string) {
  await fireEvent.click(graphRow(summary));
  const panel = await screen.findByRole("region", { name: "Commit detail" });
  await fireEvent.click(within(panel).getByRole("button", { name: new RegExp(name) }));
  await waitFor(() => expect(diffView()).not.toBeNull());
}

const publish = (next: unknown) =>
  mocks.listeners.workingTreeChanged({ payload: { path: "/work/my-repo", tree: next } });

const escape = (target: Element | Window = window) => fireEvent.keyDown(target, { key: "Escape" });

describe("App, DiffView à la place du graphe", () => {
  it("explorer-l-historique CA-57: only the graph gives way, the toolbar and both panels are not inert", async () => {
    await openApp();
    await openWork("Unstaged", "one.txt");
    expect(isInert(graph())).toBe(true);
    expect(isInert(diffView())).toBe(false);
    for (const kept of [
      working(),
      screen.getByRole("navigation", { name: "Branches" }),
      screen.getByRole("radiogroup", { name: "Theme" }),
    ])
      expect(isInert(kept)).toBe(false);
    await escape();
    expect(diffView()).toBeNull();
    expect(isInert(graph())).toBe(false);
  });

  it("explorer-l-historique CA-58: the open file is marked, a click on another one and Next file move the mark", async () => {
    await openApp();
    expect(marked()).toEqual([]);
    await openWork("Unstaged", "one.txt");
    expect(marked()).toEqual(["unstaged:one.txt"]);
    await fireEvent.click(screen.getByRole("button", { name: "Next file" }));
    await screen.findByText("work two.txt");
    expect(marked()).toEqual(["unstaged:two.txt"]);
    // Même chemin dans les deux groupes : le diff et la marque changent de groupe.
    await openWork("Unstaged", "both.txt");
    await openWork("Staged", "both.txt");
    expect(marked()).toEqual(["staged:both.txt"]);
    expect(screen.queryByText("work both.txt")).toBeNull();
    expect(screen.getByText("File 1 / 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unstage file" })).toBeInTheDocument();
    await escape();
    expect(marked()).toEqual([]);
  });

  it("explorer-l-historique CA-58: in a commit too", async () => {
    await openApp();
    await openCommit("Second change", "one.txt");
    expect(marked()).toEqual(["one.txt"]);
    await fireEvent.click(within(commitPanel()).getByRole("button", { name: /both\.txt/ }));
    await screen.findByText("commit b both.txt");
    expect(marked()).toEqual(["both.txt"]);
    await fireEvent.click(screen.getByRole("button", { name: "Previous file" }));
    await screen.findByText("commit b two.txt");
    expect(marked()).toEqual(["two.txt"]);
  });

  it("explorer-l-historique CA-29: Escape closes a menu first, then leaves a field, then closes the diff on the same row", async () => {
    await openApp();
    await openCommit("Second change", "one.txt");
    await fireEvent.click(screen.getByRole("button", { name: "my-repo" }));
    expect(screen.getByRole("menu", { name: "Recent repositories" })).toBeInTheDocument();
    await escape();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(diffView()).not.toBeNull();

    const search = screen.getByRole("searchbox", { name: "Search history" });
    search.focus();
    await escape(search);
    expect(diffView()).not.toBeNull();
    expect(within(diffView()!).getByRole("group", { name: "Diff content" })).toHaveFocus();

    await escape();
    expect(diffView()).toBeNull();
    expect(current()).toHaveTextContent("Second change");
  });

  it("explorer-l-historique CA-37: the arrows do not move the selection of the graph while a diff is open", async () => {
    await openApp();
    await openWork("Unstaged", "one.txt");
    for (const key of ["ArrowDown", "ArrowUp"]) {
      await fireEvent.keyDown(row("Unstaged", "two.txt"), { key });
      await fireEvent.keyDown(document.body, { key });
    }
    expect(working()).toBeInTheDocument();
    expect(diffView()).not.toBeNull();
    await escape();
    await fireEvent.keyDown(document.body, { key: "ArrowDown" });
    expect(current()).toHaveTextContent("First change");
  });

  it("explorer-l-historique CA-59: a search result on another row closes the diff and shows that row", async () => {
    await openApp();
    mocks.defaults.searchCommitMessages = ok([]);
    await openCommit("Second change", "one.txt");
    await fireEvent.input(screen.getByRole("searchbox", { name: "Search history" }), {
      target: { value: "First" },
    });
    await waitFor(() => expect(diffView()).toBeNull());
    expect(current()).toHaveTextContent("First change");
  });

  it("explorer-l-historique CA-59: a click on a branch of BranchSidebar closes the diff and selects its row; without a diff it selects no row", async () => {
    await openApp();
    const develop = () =>
      within(screen.getByRole("navigation", { name: "Branches" })).getByRole("button", {
        name: /develop/,
      });
    await fireEvent.click(develop());
    expect(working()).toBeInTheDocument();
    await openWork("Unstaged", "one.txt");
    await fireEvent.click(develop());
    await waitFor(() => expect(diffView()).toBeNull());
    expect(current()).toHaveTextContent("Second change");
  });

  it("explorer-l-historique CA-59: opening another repository closes the diff", async () => {
    await openApp();
    await openWork("Unstaged", "one.txt");
    mocks.defaults.openRepository = ok(view("other"));
    await fireEvent.click(screen.getByRole("button", { name: "my-repo" }));
    await fireEvent.click(screen.getByRole("menuitem", { name: /other/ }));
    await waitFor(() => expect(diffView()).toBeNull());
    expect(screen.getByRole("button", { name: "other" })).toBeInTheDocument();
  });

  it("explorer-l-historique CA-59: opening another worktree closes the diff, even when the same file is modified there", async () => {
    const inWorktree = (open: string) => ({
      ...view(open),
      worktrees: ["my-repo", "slot-1"].map((name) => ({
        name,
        path: `/work/${name}`,
        branch: name === "my-repo" ? "main" : "develop",
        head: name === "my-repo" ? A : B,
        main: name === "my-repo",
        current: name === open,
        missing: false,
        locked: false,
        operation: false,
      })),
    });
    mocks.defaults.getLaunchState = { screen: "history", repository: inWorktree("my-repo") };
    mocks.defaults.openWorktree = ok(inWorktree("slot-1"));
    await openApp();
    await openWork("Unstaged", "one.txt");
    const slot = () =>
      within(screen.getByRole("navigation", { name: "Branches" })).getByRole("button", {
        name: /^slot-1/,
      });
    await fireEvent.dblClick(slot());
    await waitFor(() => expect(slot()).toHaveAttribute("aria-current"));
    await waitFor(() => expect(row("Unstaged", "one.txt")).toBeInTheDocument());
    expect(diffView()).toBeNull();
    expect(isInert(graph())).toBe(false);
  });

  it("explorer-l-historique CA-59: an automatic fetch that moves the graph keeps the diff, even when it drops the commit", async () => {
    let answer: (value: unknown) => void = () => undefined;
    mocks.fns.fetchRepository = vi.fn(() => new Promise((resolve) => (answer = resolve)));
    // `origin/develop` réécrite sur le serveur : son ancien commit sort du graphe, les branches locales ne bougent pas.
    const main = ref("main", "branch", A, true);
    mocks.defaults.getLaunchState = {
      screen: "history",
      repository: { ...view("my-repo"), refs: [main, ref("origin/develop", "remote", B)] },
    };
    await openApp();
    await openCommit("Second change", "one.txt");
    answer(
      ok({
        ...view("my-repo", [commit(C, "Fetched change"), commit(A, "First change")]),
        refs: [main, ref("origin/develop", "remote", C)],
      }),
    );
    await waitFor(() => expect(screen.queryByText("Fetched change")).not.toBeNull());
    expect(diffView()).not.toBeNull();
    expect(marked()).toEqual(["one.txt"]);
  });

  // Le graphe s'arrête à 10 000 commits : une branche locale plus ancienne reste dans `refs`, sans nœud. Son bout
  // absent n'est pas une réécriture, qu'il l'ait toujours été ou que le fetch vienne de le pousser hors de la limite.
  it.each([
    ["was already out of the graph", "f".repeat(40)],
    ["is pushed out of the graph by the fetched commits", B],
  ])(
    "explorer-l-historique CA-59: an automatic fetch keeps the diff when the tip of an old local branch %s",
    async (_case, oldTip) => {
      let answer: (value: unknown) => void = () => undefined;
      mocks.fns.fetchRepository = vi.fn(() => new Promise((resolve) => (answer = resolve)));
      const local = [ref("main", "branch", A, true), ref("old-work", "branch", oldTip)];
      mocks.defaults.getLaunchState = {
        screen: "history",
        repository: { ...view("my-repo"), refs: [...local, ref("origin/develop", "remote", B)] },
      };
      await openApp();
      await openCommit("Second change", "one.txt");
      answer(
        ok({
          ...view("my-repo", [commit(C, "Fetched change"), commit(A, "First change")]),
          refs: [...local, ref("origin/develop", "remote", C)],
        }),
      );
      await waitFor(() => expect(screen.queryByText("Fetched change")).not.toBeNull());
      expect(diffView()).not.toBeNull();
      expect(marked()).toEqual(["one.txt"]);
    },
  );
  it("explorer-l-historique CA-59: a displayed commit rewritten in a terminal closes the diff", async () => {
    await openApp();
    await openCommit("First change", "one.txt");
    mocks.defaults.openRepository = ok(
      view("my-repo", [commit(C, "Amended change"), commit(B, "Second change")]),
    );
    window.dispatchEvent(new Event("focus"));
    await waitFor(() => expect(diffView()).toBeNull());
  });

  it("explorer-l-historique CA-59: a commit amended in a terminal closes the diff even when an automatic fetch is the first to see it", async () => {
    let answer: (value: unknown) => void = () => undefined;
    mocks.fns.fetchRepository = vi.fn(() => new Promise((resolve) => (answer = resolve)));
    await openApp();
    await openCommit("First change", "one.txt");
    // `main` est passée de A à C au terminal ; le fetch relit le dépôt déjà amendé.
    answer(ok(view("my-repo", [commit(C, "Amended change"), commit(B, "Second change")])));
    await waitFor(() => expect(screen.queryByText("Amended change")).not.toBeNull());
    await waitFor(() => expect(diffView()).toBeNull());
  });

  it("explorer-l-historique CA-59: Branch closes the diff, its name is typed in the graph", async () => {
    await openApp();
    await openWork("Unstaged", "one.txt");
    await fireEvent.click(screen.getByRole("button", { name: "Branch" }));
    await waitFor(() => expect(diffView()).toBeNull());
    expect(isInert(graph())).toBe(false);
    expect(screen.getByRole("textbox", { name: "Branch name" })).toHaveFocus();
    // Ouvrir un fichier abandonne la saisie : le diff ne reste pas fermé par elle.
    await openWork("Unstaged", "two.txt");
    expect(screen.queryByRole("textbox", { name: "Branch name" })).toBeNull();
  });

  it("explorer-l-historique CA-60: the layout is unified first, a choice is written and reused, the working modes stay unified", async () => {
    await openApp();
    await openCommit("Second change", "one.txt");
    await screen.findByText("commit b one.txt");
    expect(screen.getByRole("radio", { name: "Unified" })).toBeChecked();
    await fireEvent.click(screen.getByRole("radio", { name: "Side by side" }));
    expect(mocks.fns.setDiffLayout).toHaveBeenCalledWith("split");
    await escape();
    await fireEvent.click(within(commitPanel()).getByRole("button", { name: /two\.txt/ }));
    await screen.findByText("commit b two.txt");
    expect(screen.getByRole("radio", { name: "Side by side" })).toBeChecked();
    await escape();
    await fireEvent.click(document.querySelector("button[data-wip]")!);
    await openWork("Unstaged", "one.txt");
    expect(document.querySelector("[data-layout=unified]")).not.toBeNull();
    expect(screen.queryByRole("radio", { name: "Unified" })).toBeNull();
  });

  it("preparer-un-commit CA-52: Stage all from the panel takes the open file out of its list and closes the diff", async () => {
    await openApp();
    await openWork("Unstaged", "one.txt");
    mocks.defaults.stageAll = ok(tree([], ["both.txt", "one.txt", "staged.txt", "two.txt"]));
    await fireEvent.click(screen.getByRole("button", { name: "Stage all" }));
    await waitFor(() => expect(diffView()).toBeNull());
    expect(document.querySelector("button[data-wip]")).toHaveAttribute("aria-current", "true");
  });

  it("preparer-un-commit CA-52: a change in a terminal closes it only when the open file leaves its list, and the pager follows the list", async () => {
    await openApp();
    await openWork("Unstaged", "two.txt");
    expect(screen.getByText("File 2 / 3")).toBeInTheDocument();
    publish(tree(["two.txt", "both.txt"], []));
    await screen.findByText("File 1 / 2");
    expect(marked()).toEqual(["unstaged:two.txt"]);
    publish(tree(["both.txt"], []));
    await waitFor(() => expect(diffView()).toBeNull());
  });

  it("preparer-un-commit CA-52: a file that stays in its list is read again when the tree changes", async () => {
    await openApp();
    await openWork("Staged", "both.txt");
    mocks.fns.workingFileDiff.mockImplementation(async (_p: string, file: string) =>
      ok(fileDiff(file, "staged again")),
    );
    mocks.defaults.stageAll = ok(tree([], ["both.txt", "one.txt", "staged.txt", "two.txt"]));
    await fireEvent.click(screen.getByRole("button", { name: "Stage all" }));
    await screen.findByText("staged again");
    expect(diffView()).not.toBeNull();
  });

  it("preparer-un-commit CA-52: the last block staged from DiffView keeps it open, also when the watcher repeats the tree", async () => {
    await openApp();
    await openWork("Unstaged", "one.txt");
    mocks.fns.workingFileDiff.mockImplementation(async (_p: string, file: string) =>
      ok(
        file === "one.txt" ? { ...fileDiff(file, ""), lines: [] } : fileDiff(file, `work ${file}`),
      ),
    );
    const after = tree(["two.txt", "both.txt"], ["both.txt", "one.txt", "staged.txt"]);
    mocks.defaults.moveFile = ok(after);
    await fireEvent.click(screen.getByRole("button", { name: "Stage file" }));
    await screen.findByText("No more changes in this file");
    publish(after);
    publish(tree(["two.txt", "both.txt"], []));
    await waitFor(() => expect(screen.queryByText("Staged · 0")).not.toBeNull());
    expect(screen.getByText("No more changes in this file")).toBeInTheDocument();
    expect(marked()).toEqual([]);
    await fireEvent.click(screen.getByRole("button", { name: "Next file" }));
    await screen.findByText("work two.txt");
    expect(marked()).toEqual(["unstaged:two.txt"]);
    expect(screen.getByText("File 1 / 2")).toBeInTheDocument();
  });

  it("preparer-un-commit CA-52: a commit closes the staged diff", async () => {
    await openApp();
    await openWork("Staged", "both.txt");
    mocks.defaults.commit = ok({
      repository: view("my-repo", [
        commit(C, "New change"),
        commit(A, "First change"),
        commit(B, "Second change"),
      ]),
      tree: tree(["one.txt"], []),
    });
    await fireEvent.input(screen.getByLabelText("Summary"), { target: { value: "New change" } });
    await fireEvent.click(screen.getByRole("button", { name: /^Commit to main/ }));
    await waitFor(() => expect(diffView()).toBeNull());
  });

  it("preparer-un-commit CA-52: Amend from CommitDetail replaces the displayed commit and closes the diff", async () => {
    mocks.defaults.getWorkingTree = ok(tree([], []));
    render(App);
    await screen.findByLabelText("Summary");
    await fireEvent.click(within(commitPanel()).getByRole("button", { name: /one\.txt/ }));
    await screen.findByText("commit a one.txt");
    mocks.defaults.amendMessage = ok({
      repository: view("my-repo", [commit(C, "Amended change"), commit(B, "Second change")]),
      tree: tree([], []),
    });
    await fireEvent.input(screen.getByLabelText("Summary"), { target: { value: "Amended" } });
    await fireEvent.click(screen.getByRole("button", { name: /^Amend/ }));
    await waitFor(() => expect(diffView()).toBeNull());
    await waitFor(() => expect(current()).toHaveTextContent("Amended change"));
  });
});
