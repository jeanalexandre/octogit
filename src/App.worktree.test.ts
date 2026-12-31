import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

const ref = (name: string, kind: string, target: string, current = false) => ({
  name,
  kind,
  target: target.repeat(40),
  current,
  upstream: null,
  ahead: 0,
  behind: 0,
});

/** `my-repo` (main), `slot-1` (feature), `slot-2` (HEAD détachée) ; `open` : le worktree affiché. */
function view(open: string, missing: string[] = []) {
  const worktree = (name: string, branch: string | null, head: string) => ({
    name,
    path: `/work/${name}`,
    branch,
    head: head.repeat(40),
    main: name === "my-repo",
    current: name === open,
    missing: missing.includes(name),
    locked: false,
    operation: false,
  });
  return {
    name: open,
    path: `/work/${open}`,
    refs: [
      ref("main", "branch", "a", open === "my-repo"),
      ref("feature", "branch", "b", open === "slot-1"),
      ref("origin/feature", "remote", "c"),
    ],
    commits: [commit("a", "First"), commit("b", "Second"), commit("c", "Third")],
    worktrees: [
      worktree("my-repo", "main", "a"),
      worktree("slot-1", "feature", "b"),
      worktree("slot-2", null, "c"),
    ],
    profile: { id: "p1", name: "Work", color: 0, conform: true },
    mismatch: null,
  };
}

const bindings = vi.hoisted(() => {
  const fns: Record<string, ReturnType<typeof vi.fn>> = {};
  const defaults: Record<string, unknown> = {};
  const commands = new Proxy(fns, {
    get(target, name: string) {
      target[name] ??= vi.fn(async () => defaults[name] ?? null);
      return target[name];
    },
  });
  const listeners: Record<string, (event: { payload: unknown }) => void> = {};
  const events = new Proxy(
    {},
    {
      get: (_, name: string) => ({
        listen: async (callback: (event: { payload: unknown }) => void) => {
          listeners[name] = callback;
          return () => undefined;
        },
      }),
    },
  );
  return { fns, commands, defaults, events, listeners };
});

vi.mock("./lib/bindings", () => ({ commands: bindings.commands, events: bindings.events }));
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
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  for (const key of Object.keys(bindings.fns)) delete bindings.fns[key];
  for (const key of Object.keys(bindings.defaults)) delete bindings.defaults[key];
  bindings.fns.getCommitDetail = vi.fn(() => new Promise(() => undefined));
  bindings.fns.openWorktree = vi.fn(async (path: string) => ({
    status: "ok",
    data: view(path.split("/").at(-1)!),
  }));
  Object.assign(bindings.defaults, {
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
    getLaunchState: { screen: "history", repository: view("my-repo") },
    fetchRepository: { status: "ok", data: null },
    getWorkingTree: { status: "ok", data: { unstaged: [], staged: [] } },
    openRepository: { status: "ok", data: view("my-repo") },
    listPushRemotes: [],
  });
});

const sidebar = () => screen.getByRole("navigation", { name: "Branches" });
const section = (name: RegExp) => within(sidebar()).getByRole("button", { name });
/** Ligne d'une branche de `BranchSidebar`. */
const branchRow = (name: string) =>
  sidebar().querySelector<HTMLElement>(`[data-ref-name="${name}"]`)!;
const texts = () => toastState.items.map((t) => t.text);

async function start() {
  render(App);
  await screen.findByRole("navigation", { name: "Branches" });
}

/** Les réponses déjà rendues par les commandes sont toutes arrivées : un tour de la boucle d'événements, pas un délai. */
const delivered = () => new Promise((resolve) => setTimeout(resolve));

async function shows(name: string) {
  await waitFor(() => expect(section(new RegExp(`^${name}`))).toHaveAttribute("aria-current"));
}

describe("App, worktrees", () => {
  it("utiliser-les-worktrees CA-4 : un double-clic, puis le menu, ouvrent un worktree et ramènent au principal", async () => {
    await start();
    await fireEvent.dblClick(section(/^slot-1/));
    await shows("slot-1");
    expect(bindings.commands.openWorktree).toHaveBeenCalledWith("/work/slot-1");
    expect(bindings.commands.watchWorkingTree).toHaveBeenLastCalledWith("/work/slot-1");

    await fireEvent.contextMenu(section(/^my-repo/));
    await fireEvent.click(screen.getByRole("menuitem", { name: "Open worktree" }));
    await shows("my-repo");
    expect(bindings.commands.openWorktree).toHaveBeenLastCalledWith("/work/my-repo");
    // Aucune ouverture ne passe par la commande qui écrit Recent.
    expect(bindings.commands.openRepository).not.toHaveBeenCalled();
  });

  it("utiliser-les-worktrees CA-4 : un double-clic sur le worktree ouvert est sans effet", async () => {
    await start();
    await fireEvent.dblClick(section(/^my-repo/));
    expect(bindings.commands.openWorktree).not.toHaveBeenCalled();
    expect(texts()).toEqual([]);
  });

  it("utiliser-les-worktrees CA-5 : tous les checkouts d'une branche occupée, ou de son origin/…, ouvrent son worktree sans checkout", async () => {
    const gestures: (() => Promise<unknown>)[] = [
      () => fireEvent.dblClick(branchRow("feature")),
      () => fireEvent.dblClick(branchRow("origin/feature")),
      async () => {
        await fireEvent.contextMenu(branchRow("origin/feature"));
        await fireEvent.click(screen.getByRole("menuitem", { name: "Open worktree" }));
      },
      async () => {
        await fireEvent.click(screen.getByRole("button", { name: /^Switch branch/ }));
        await fireEvent.click(screen.getByRole("option", { name: "feature" }));
      },
    ];
    await start();
    for (const gesture of gestures) {
      await gesture();
      await shows("slot-1");
      await fireEvent.dblClick(section(/^my-repo/));
      await shows("my-repo");
    }
    const opened = vi.mocked(bindings.commands.openWorktree).mock.calls.map(([path]) => path);
    expect(opened.filter((path) => path === "/work/slot-1")).toHaveLength(gestures.length);
    expect(bindings.commands.checkoutRepository).not.toHaveBeenCalled();
  });

  it("utiliser-les-worktrees CA-6 : un merge ou un rebase qui devrait basculer sur une branche occupée est refusé par un Toast", async () => {
    await start();
    // `feature`, occupée par slot-1, est sélectionnée comme celle qui reçoit.
    await fireEvent.click(branchRow("feature"));
    for (const entry of ["Merge main into feature", "Rebase feature onto main"]) {
      resetToasts();
      await fireEvent.contextMenu(branchRow("main"));
      await fireEvent.click(screen.getByRole("menuitem", { name: entry }));
      await waitFor(() => expect(texts()).toEqual(["Checked out in worktree slot-1."]));
    }
    for (const command of ["checkoutRepository", "openWorktree", "mergeBranch", "rebaseBranch"])
      expect(bindings.commands[command]).not.toHaveBeenCalled();
  });

  it("utiliser-les-worktrees CA-8 : un retour dans la fenêtre sur un worktree le relit sans passer par Recent", async () => {
    bindings.defaults.getLaunchState = { screen: "history", repository: view("slot-1") };
    bindings.defaults.readRepository = { status: "ok", data: view("slot-1", ["slot-2"]) };
    await start();
    await fireEvent(window, new Event("focus"));
    await waitFor(() => expect(section(/^slot-2/)).toHaveAttribute("aria-disabled", "true"));
    expect(bindings.commands.readRepository).toHaveBeenCalledWith("/work/slot-1");
    expect(bindings.commands.openRepository).not.toHaveBeenCalled();
  });

  it("utiliser-les-worktrees CA-9 : un worktree disparu ne s'ouvre pas, un Toast le dit et le dépôt reste affiché", async () => {
    bindings.defaults.getLaunchState = {
      screen: "history",
      repository: view("my-repo", ["slot-1"]),
    };
    await start();
    await fireEvent.dblClick(branchRow("feature"));
    expect(texts()).toEqual(["Folder not found: /work/slot-1"]);
    expect(bindings.commands.openWorktree).not.toHaveBeenCalled();

    // Disparu depuis la dernière lecture : même refus, puis la section se relit.
    resetToasts();
    bindings.fns.openWorktree = vi.fn(async () => ({
      status: "error",
      error: { kind: "repositoryNotFound", path: "/work/slot-2" },
    }));
    bindings.defaults.openRepository = {
      status: "ok",
      data: view("my-repo", ["slot-1", "slot-2"]),
    };
    await fireEvent.dblClick(section(/^slot-2/));
    await waitFor(() => expect(texts()).toEqual(["Folder not found: /work/slot-2"]));
    await waitFor(() => expect(section(/^slot-2/)).toHaveAttribute("aria-disabled", "true"));
    await shows("my-repo");
  });

  it("utiliser-les-worktrees CA-10 : un worktree retiré au terminal disparaît sans rouvrir le dépôt", async () => {
    await start();
    await waitFor(() => expect(bindings.listeners.repositoryChanged).toBeDefined());
    const next = view("my-repo");
    bindings.defaults.openRepository = {
      status: "ok",
      data: { ...next, worktrees: next.worktrees.filter((w) => w.name !== "slot-2") },
    };
    bindings.listeners.repositoryChanged({ payload: { path: "/work/other" } });
    expect(bindings.commands.openRepository).not.toHaveBeenCalled();
    bindings.listeners.repositoryChanged({ payload: { path: "/work/my-repo" } });
    await waitFor(() =>
      expect(within(sidebar()).queryByRole("button", { name: /^slot-2/ })).toBeNull(),
    );
    expect(section(/^slot-1/)).toBeInTheDocument();
  });

  /** `slot-1` est affiché, puis son dossier disparaît ; `after` : le dépôt relu depuis le principal. */
  async function openThenLose(after: ReturnType<typeof view>, before = view("slot-1")) {
    bindings.defaults.getLaunchState = { screen: "history", repository: before };
    await start();
    await waitFor(() => expect(bindings.listeners.repositoryChanged).toBeDefined());
    bindings.defaults.readRepository = {
      status: "error",
      error: { kind: "repositoryNotFound", path: "/work/slot-1" },
    };
    bindings.fns.openWorktree = vi.fn(async () => ({ status: "ok", data: after }));
  }

  /** Le dépôt vu du principal, une fois `slot-1` retiré par Git. */
  function withoutSlot1() {
    const next = view("my-repo");
    return { ...next, worktrees: next.worktrees.filter((w) => w.name !== "slot-1") };
  }

  it("utiliser-les-worktrees CA-10 : le worktree affiché, retiré au terminal, laisse la place au principal", async () => {
    await openThenLose(withoutSlot1());
    bindings.listeners.repositoryChanged({ payload: { path: "/work/slot-1" } });
    await shows("my-repo");
    expect(bindings.commands.openWorktree).toHaveBeenCalledWith("/work/my-repo");
    expect(within(sidebar()).queryByRole("button", { name: /^slot-1/ })).toBeNull();
    expect(bindings.commands.watchWorkingTree).toHaveBeenLastCalledWith("/work/my-repo");
    expect(texts()).toEqual(["Folder not found: /work/slot-1"]);
  });

  it("utiliser-les-worktrees CA-9, CA-10 : son dossier supprimé à la main, il reste listé, atténué ; l'événement et le retour dans la fenêtre ne l'annoncent qu'une fois", async () => {
    await openThenLose(view("my-repo", ["slot-1"]));
    bindings.listeners.repositoryChanged({ payload: { path: "/work/slot-1" } });
    await fireEvent(window, new Event("focus"));
    await shows("my-repo");
    expect(section(/^slot-1/)).toHaveAttribute("aria-disabled", "true");
    expect(texts()).toEqual(["Folder not found: /work/slot-1"]);
  });

  it("utiliser-les-worktrees CA-10 : une opération en cours dans le worktree retiré ne retient pas dans son dossier", async () => {
    bindings.defaults.readOperation = {
      status: "ok",
      data: { kind: "merge", receiving: "feature", other: "main", step: null },
    };
    await openThenLose(withoutSlot1());
    await screen.findByRole("region", { name: "Operation in progress" });
    bindings.defaults.readOperation = { status: "ok", data: null };
    bindings.listeners.repositoryChanged({ payload: { path: "/work/slot-1" } });
    await shows("my-repo");
    expect(screen.queryByRole("region", { name: "Operation in progress" })).toBeNull();
  });

  it("utiliser-les-worktrees CA-10 : le retour au principal garde ProfileSettings ouvert", async () => {
    await openThenLose(withoutSlot1());
    await fireEvent.keyDown(window, { key: ",", metaKey: true });
    const settings = await screen.findByRole("heading", { name: "Settings / Profiles" });
    bindings.listeners.repositoryChanged({ payload: { path: "/work/slot-1" } });
    await waitFor(() => expect(texts()).toEqual(["Folder not found: /work/slot-1"]));
    expect(settings).toBeInTheDocument();
  });

  it("utiliser-les-worktrees CA-10 : dans un dépôt bare, sans principal, un autre worktree prend la place", async () => {
    const bare = (open: string, missing: string[] = []) => {
      const next = view(open, missing);
      return { ...next, worktrees: next.worktrees.filter((w) => !w.main) };
    };
    await openThenLose(bare("slot-2", ["slot-1"]), bare("slot-1"));
    bindings.listeners.repositoryChanged({ payload: { path: "/work/slot-1" } });
    await shows("slot-2");
    expect(bindings.commands.openWorktree).toHaveBeenCalledWith("/work/slot-2");
  });

  it("utiliser-les-worktrees CA-10 : une lecture en échec d'un worktree toujours là ne le quitte pas", async () => {
    await openThenLose(view("my-repo"));
    await fireEvent(window, new Event("focus"));
    await waitFor(() => expect(texts()).toEqual(["Repository not found: /work/slot-1"]));
    await shows("slot-1");
  });

  /** Confirmation de « Delete worktree » pour `slot-1`. */
  const plan = {
    name: "slot-1",
    path: "/work/slot-1",
    branch: "feature",
    unmerged: 2,
    uncommitted: 3,
    missing: false,
    deleteBranch: true,
  };

  async function askDelete() {
    bindings.defaults.planDeleteWorktree = { status: "ok", data: plan };
    await start();
    await fireEvent.contextMenu(section(/^slot-1/));
    await fireEvent.click(screen.getByRole("menuitem", { name: "Delete worktree" }));
    return screen.findByRole("dialog", { name: "Delete worktree slot-1?" });
  }
  const confirm = (dialog: HTMLElement) =>
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete worktree" }));
  const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  it("utiliser-les-worktrees CA-11, CA-12, CA-16 : « Delete worktree » lit puis confirme, Échap ne supprime rien", async () => {
    const dialog = await askDelete();
    expect(bindings.commands.planDeleteWorktree).toHaveBeenCalledWith(
      "/work/my-repo",
      "/work/slot-1",
    );
    expect(dialog).toHaveTextContent("3 uncommitted files will be lost.");
    expect(dialog).toHaveTextContent("feature has 2 commits not merged anywhere.");
    await fireEvent.keyDown(window, { key: "Escape" });
    await closed();
    expect(bindings.commands.deleteWorktree).not.toHaveBeenCalled();
    expect(section(/^slot-1/)).toBeInTheDocument();
  });

  it("utiliser-les-worktrees CA-13, CA-14 : confirmé, la ligne et la branche disparaissent, sans Toast", async () => {
    const dialog = await askDelete();
    const next = withoutSlot1();
    bindings.defaults.deleteWorktree = {
      status: "ok",
      data: {
        repository: { ...next, refs: next.refs.filter((r) => r.name !== "feature"), profile: null },
        branchError: null,
      },
    };
    await confirm(dialog);
    await closed();
    expect(bindings.commands.deleteWorktree).toHaveBeenCalledExactlyOnceWith(
      "/work/my-repo",
      "/work/slot-1",
      "feature",
      true,
    );
    expect(within(sidebar()).queryByRole("button", { name: /^slot-1/ })).toBeNull();
    expect(branchRow("feature")).toBeNull();
    // Le profil du dépôt affiché est gardé.
    expect(screen.getByRole("button", { name: "Work" })).toBeInTheDocument();
    expect(texts()).toEqual([]);
  });

  it("utiliser-les-worktrees CA-19 : un refus de Git est un Toast avec « Details », et le dépôt est relu", async () => {
    const dialog = await askDelete();
    bindings.defaults.deleteWorktree = {
      status: "error",
      error: "The worktree could not be deleted: fatal: no\nfatal: no\nraw",
    };
    await confirm(dialog);
    await closed();
    expect(toastState.items).toEqual([
      expect.objectContaining({
        variant: "error",
        text: "The worktree could not be deleted: fatal: no",
        details: "fatal: no\nraw",
      }),
    ]);
    expect(bindings.commands.openRepository).toHaveBeenCalledWith("/work/my-repo");
    expect(section(/^slot-1/)).toBeInTheDocument();
  });

  it("utiliser-les-worktrees CA-19 : le worktree supprimé sans sa branche, un Toast d'erreur le dit", async () => {
    const dialog = await askDelete();
    bindings.defaults.deleteWorktree = {
      status: "ok",
      data: { repository: withoutSlot1(), branchError: "The branch was kept: why\nraw" },
    };
    await confirm(dialog);
    await closed();
    expect(within(sidebar()).queryByRole("button", { name: /^slot-1/ })).toBeNull();
    expect(branchRow("feature")).toBeInTheDocument();
    expect(toastState.items).toEqual([
      expect.objectContaining({
        variant: "error",
        text: "The branch was kept: why",
        details: "raw",
      }),
    ]);
  });

  /** Le fetch automatique de `slot-1` reste en cours jusqu'à `fail(message)` ; celui des autres worktrees réussit. */
  function pendingFetch() {
    let settle: (result: unknown) => void = () => undefined;
    const pending = new Promise((resolve) => (settle = resolve));
    bindings.fns.fetchRepository = vi.fn((path: string) =>
      path === "/work/slot-1" ? pending : Promise.resolve({ status: "ok", data: null }),
    );
    return {
      fail: (message: string) => settle({ status: "error", error: { kind: "failed", message } }),
    };
  }

  it.each([
    ["retiré par Git", withoutSlot1, "Could not read the repository."],
    ["au dossier supprimé", () => view("my-repo", ["slot-1"]), "Could not read the repository."],
    ["disparu avant la fin de git", withoutSlot1, "Fetch failed: not a git repository"],
  ])(
    "utiliser-les-worktrees CA-10 : le worktree affiché, %s pendant un fetch automatique, n'annonce que sa disparition, une fois",
    async (_, after, message) => {
      const fetching = pendingFetch();
      await openThenLose(after());
      // L'échec du fetch arrive avant l'événement de la surveillance : c'est l'ordre qui donnait deux Toasts.
      fetching.fail(message);
      await waitFor(() => expect(texts()).not.toEqual([]));
      bindings.listeners.repositoryChanged({ payload: { path: "/work/slot-1" } });
      await shows("my-repo");
      expect(toastState.items.map((t) => [t.text, t.count])).toEqual([
        ["Folder not found: /work/slot-1", 1],
      ]);
    },
  );

  it("utiliser-les-worktrees CA-10 : le fetch automatique et la surveillance voient la disparition en même temps, elle n'est annoncée qu'une fois", async () => {
    const fetching = pendingFetch();
    await openThenLose(withoutSlot1());
    bindings.listeners.repositoryChanged({ payload: { path: "/work/slot-1" } });
    fetching.fail("Could not read the repository.");
    await shows("my-repo");
    // Le fetch d'ouverture du principal part une fois l'affichage remplacé : les deux retours sont alors finis.
    await waitFor(() =>
      expect(bindings.commands.fetchRepository).toHaveBeenCalledWith("/work/my-repo"),
    );
    expect(toastState.items.map((t) => [t.text, t.count])).toEqual([
      ["Folder not found: /work/slot-1", 1],
    ]);
  });

  it("utiliser-les-worktrees CA-10 : le worktree affiché, disparu pendant la lecture d'un commit, n'annonce que sa disparition", async () => {
    let settle: (result: unknown) => void = () => undefined;
    const pending = new Promise((resolve) => (settle = resolve));
    bindings.fns.getCommitDetail = vi.fn((path: string) =>
      path === "/work/slot-1" ? pending : new Promise(() => undefined),
    );
    // Le principal est sur le même commit : sa sélection initiale ne distingue pas les deux lectures.
    const after = withoutSlot1();
    after.refs[0].target = "b".repeat(40);
    await openThenLose(after);
    await waitFor(() =>
      expect(bindings.commands.getCommitDetail).toHaveBeenCalledWith(
        "/work/slot-1",
        "b".repeat(40),
      ),
    );
    // Retenir Recent retient la fin du retour au principal, donc l'échec : il arrive après la sélection du même commit.
    let release: (recent: unknown[]) => void = () => undefined;
    const recent = new Promise((resolve) => (release = resolve));
    bindings.fns.listRecentRepositories = vi.fn(() => recent);
    settle({ status: "error", error: "Not a Git repository." });
    await shows("my-repo");
    await waitFor(() =>
      expect(bindings.commands.getCommitDetail).toHaveBeenCalledWith(
        "/work/my-repo",
        "b".repeat(40),
      ),
    );
    release([]);
    await delivered();
    expect(texts()).toEqual(["Folder not found: /work/slot-1"]);
  });

  const menuEntry = async (target: HTMLElement, name: string) => {
    await fireEvent.contextMenu(target);
    await fireEvent.click(screen.getByRole("menuitem", { name }));
  };
  /** Lectures demandées par un geste : leur nom, la commande qui échoue, et le geste qui la lance sur `slot-1`. */
  const reads: [string, string, () => Promise<unknown>][] = [
    [
      "du diff d'un commit",
      "commitFileDiff",
      async () => fireEvent.click(await screen.findByRole("button", { name: /main\.txt/ })),
    ],
    [
      "avant « Delete worktree »",
      "planDeleteWorktree",
      () => menuEntry(section(/^slot-2/), "Delete worktree"),
    ],
    [
      "avant « Delete local »",
      "planDeleteBranch",
      () => menuEntry(branchRow("topic"), "Delete local"),
    ],
    [
      "avant « Delete from origin »",
      "planDeleteRemoteBranch",
      () => menuEntry(branchRow("origin/feature"), "Delete from origin"),
    ],
    [
      "avant « Reset › Hard »",
      "previewResetHard",
      async () => {
        await menuEntry(branchRow("topic"), "Reset feature to here ›");
        await fireEvent.click(screen.getByRole("menuitem", { name: /^Hard/ }));
      },
    ],
  ];

  /** `slot-1` affiché, avec une branche libre et un commit d'un fichier ; `command` échoue. */
  async function failingRead(command: string, after: ReturnType<typeof view>) {
    bindings.fns.getCommitDetail = vi.fn(async (_path: string, id: string) => ({
      status: "ok",
      data: {
        id,
        message: "Second",
        author: "Alice Martin",
        email: "alice@example.com",
        timestamp: 1705310400,
        signed: false,
        parents: [],
        files: [{ path: "main.txt", status: "modified" }],
      },
    }));
    bindings.defaults[command] = { status: "error", error: "The read failed." };
    const before = view("slot-1");
    before.refs.push(ref("topic", "branch", "a"));
    await openThenLose(after, before);
  }

  it.each(reads)(
    "utiliser-les-worktrees CA-10 : le worktree affiché, disparu pendant la lecture %s, n'annonce que sa disparition",
    async (_, command, gesture) => {
      await failingRead(command, withoutSlot1());
      await gesture();
      await waitFor(() => expect(texts()).not.toEqual([]));
      bindings.listeners.repositoryChanged({ payload: { path: "/work/slot-1" } });
      await shows("my-repo");
      await delivered();
      expect(bindings.commands[command]).toHaveBeenCalledOnce();
      expect(texts()).toEqual(["Folder not found: /work/slot-1"]);
      expect(screen.queryByRole("region", { name: "File diff" })).toBeNull();
    },
  );

  it.each(reads)(
    "utiliser-les-worktrees CA-10 : l'échec de la lecture %s est annoncé si le worktree est toujours là",
    async (_, command, gesture) => {
      await failingRead(command, view("my-repo"));
      await gesture();
      await waitFor(() => expect(texts()).toEqual(["The read failed."]));
      await shows("slot-1");
      await waitFor(() => expect(screen.queryByRole("region", { name: "File diff" })).toBeNull());
    },
  );

  it("utiliser-les-worktrees CA-10 : le worktree affiché, disparu pendant la confirmation de « Delete local », n'annonce que sa disparition", async () => {
    await failingRead("deleteBranchRepository", withoutSlot1());
    bindings.defaults.planDeleteBranch = {
      status: "ok",
      data: { kind: "confirm", branch: "topic", current: "feature", unmerged: 1, mergedInto: null },
    };
    await menuEntry(branchRow("topic"), "Delete local");
    const dialog = await screen.findByRole("dialog");
    await fireEvent.click(within(dialog).getByRole("button", { name: "Delete local" }));
    await shows("my-repo");
    await delivered();
    expect(texts()).toEqual(["Folder not found: /work/slot-1"]);
  });

  it("utiliser-les-worktrees CA-10 : l'échec du fetch automatique d'un worktree toujours là, lisible ou non, est annoncé", async () => {
    for (const readable of [true, false]) {
      resetToasts();
      const fetching = pendingFetch();
      await openThenLose(view("my-repo"));
      if (readable) bindings.defaults.readRepository = { status: "ok", data: view("slot-1") };
      fetching.fail("Could not read the repository.");
      await waitFor(() => expect(texts()).toEqual(["Could not read the repository."]));
      await shows("slot-1");
      cleanup();
    }
  });

  it("explorer-l-historique CA-93 : l'échec du fetch automatique d'un worktree montre aussi ce que sa relecture a vu changer", async () => {
    // Le cœur tient toute relecture pour montrée : jetée, le changement ne serait plus rapporté.
    const fetching = pendingFetch();
    await openThenLose(view("my-repo"));
    const read = view("slot-1");
    read.refs.push(ref("fresh", "branch", "a"));
    bindings.defaults.readRepository = { status: "ok", data: read };
    fetching.fail("Could not read the repository.");
    await waitFor(() => expect(texts()).toEqual(["Could not read the repository."]));
    await waitFor(() => expect(branchRow("fresh")).toBeInTheDocument());
    await shows("slot-1");
  });

  // En dernier : son merge ne finit jamais et garde `/work/my-repo` occupé pour les tests suivants.
  it("utiliser-les-worktrees CA-6 : la branche courante, aussi dans un second worktree, reçoit un merge sans refus", async () => {
    const doubled = view("my-repo");
    // `git worktree add -f` : slot-1 a la même branche courante que le principal.
    doubled.worktrees[1].branch = "main";
    bindings.defaults.getLaunchState = { screen: "history", repository: doubled };
    bindings.fns.mergeBranch = vi.fn(() => new Promise(() => undefined));
    await start();
    await fireEvent.contextMenu(branchRow("feature"));
    await fireEvent.click(screen.getByRole("menuitem", { name: "Merge feature into main" }));
    await waitFor(() =>
      expect(bindings.commands.mergeBranch).toHaveBeenCalledWith(
        "/work/my-repo",
        "feature",
        "main",
      ),
    );
    expect(texts()).toEqual([]);
  });
});
