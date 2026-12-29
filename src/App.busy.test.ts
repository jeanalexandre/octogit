import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = {
  name: "my-repo",
  path: "/work/my-repo",
  refs: [
    {
      name: "develop",
      kind: "branch",
      target: "a".repeat(40),
      current: true,
      upstream: "origin/develop",
      ahead: 2,
      behind: 0,
    },
    {
      name: "origin/develop",
      kind: "remote",
      target: "a".repeat(40),
      current: false,
      upstream: null,
      ahead: 0,
      behind: 0,
    },
  ],
  commits: [
    {
      id: "a".repeat(40),
      summary: "Work",
      author: "Alice Martin",
      authorEmail: "alice@example.com",
      merge: false,
      timestamp: 1705310400,
      lane: 0,
      color: 0,
      edges: [],
    },
  ],
  profile: { id: "p1", name: "Work", color: 0, conform: true },
  worktrees: [],
  mismatch: null,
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
import { dismissAll, emit, resetToasts, toastState } from "./lib/toasts.svelte";

/** Un appel resté en attente jusqu'à `release`. */
function pending(name: string) {
  let release: (value: unknown) => void = () => undefined;
  commandMock.fns[name] = vi.fn(() => new Promise((resolve) => (release = resolve)));
  return { release: (value: unknown) => release(value) };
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
  // La lecture du détail du commit sélectionné reste en attente : ces tests ne portent pas sur elle.
  commandMock.fns.getCommitDetail = vi.fn(() => new Promise(() => undefined));
  Object.assign(commandMock.defaults, {
    getTheme: "dark",
    getPalette: "neon",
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
    pushRepository: { status: "ok", data: repository },
    fetchAllRepository: { status: "ok", data: null },
    listPushRemotes: [],
  });
});

const fetchAll = () => screen.getByRole("button", { name: "Fetch" });
const push = () => screen.getByRole("button", { name: "Push" });
const spinner = (button: HTMLElement) => button.querySelector(".lucide-loader-circle");

describe("App, liste des remotes de PushButton", () => {
  const unpublished = {
    ...repository,
    refs: [{ ...repository.refs[0], upstream: null, ahead: 0 }],
  };

  it("synchroniser CA-14 : une branche « Not published » sans origin ouvre la liste, rien n'est poussé avant le choix, puis le remote choisi reçoit la branche", async () => {
    commandMock.defaults.getLaunchState = { screen: "history", repository: unpublished };
    commandMock.defaults.listPushRemotes = ["backup"];
    commandMock.defaults.pushRepositoryTo = { status: "ok", data: repository };
    render(App);
    await screen.findByRole("button", { name: "Push" });

    await fireEvent.click(screen.getByRole("button", { name: "Push" }));
    await screen.findByRole("menu", { name: "Publish to a remote" });
    expect(commandMock.fns.pushRepository).toBeUndefined();
    expect(commandMock.fns.pushRepositoryTo).toBeUndefined();

    await fireEvent.click(screen.getByRole("menuitem", { name: "backup" }));
    await waitFor(() =>
      expect(commandMock.fns.pushRepositoryTo).toHaveBeenCalledWith("/work/my-repo", "backup"),
    );
    expect(commandMock.fns.pushRepository).toBeUndefined();
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "Publish to a remote" })).toBeNull(),
    );
  });

  it("synchroniser CA-14 : Cancel ferme la liste sans rien pousser ; sans remote à choisir, le clic pousse comme avant", async () => {
    commandMock.defaults.getLaunchState = { screen: "history", repository: unpublished };
    commandMock.defaults.listPushRemotes = ["backup"];
    render(App);
    await screen.findByRole("button", { name: "Push" });
    await fireEvent.click(screen.getByRole("button", { name: "Push" }));
    await screen.findByRole("menu", { name: "Publish to a remote" });
    await fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(commandMock.fns.pushRepository).toBeUndefined();
    expect(commandMock.fns.pushRepositoryTo).toBeUndefined();

    commandMock.defaults.listPushRemotes = [];
    await fireEvent.click(screen.getByRole("button", { name: "Push" }));
    await waitFor(() => expect(commandMock.fns.pushRepository).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("App, état « offline » de FetchStatus", () => {
  it("explorer-l-historique CA-5 : un échec qui n'est pas une coupure (refus de clé) après un « offline » revient à l'affichage normal", async () => {
    commandMock.defaults.fetchAllRepository = {
      status: "error",
      error: { kind: "offline", message: "Could not resolve host." },
    };
    render(App);
    await screen.findByRole("button", { name: "Fetch" });
    await fireEvent.click(fetchAll());
    await waitFor(() => expect(screen.getByRole("status").textContent?.trim()).toBe("offline"));

    commandMock.defaults.fetchAllRepository = {
      status: "error",
      error: { kind: "failed", message: "Permission denied (publickey)." },
    };
    delete commandMock.fns.fetchAllRepository;
    await waitFor(() => expect(fetchAll()).toHaveAttribute("aria-busy", "false"));
    await fireEvent.click(fetchAll());
    await waitFor(() => expect(screen.queryByText("offline")).toBeNull());
  });
});

describe("App, fetch automatique en échec", () => {
  it("explorer-l-historique CA-5 : réseau coupé, « offline » seul et un Toast d'erreur avec « Details »", async () => {
    commandMock.defaults.fetchRepository = {
      status: "error",
      error: {
        kind: "offline",
        message:
          "Fetch failed: Could not resolve hostname.\nssh: Could not resolve hostname github.com",
      },
    };
    render(App);
    await waitFor(() => expect(screen.getByRole("status").textContent?.trim()).toBe("offline"));
    expect(toastState.items).toHaveLength(1);
    expect(toastState.items[0]).toMatchObject({
      variant: "offline",
      text: "Fetch failed: Could not resolve hostname.",
      details: "ssh: Could not resolve hostname github.com",
    });
  });

  it("explorer-l-historique CA-43 : un échec qui n'est pas le réseau garde FetchStatus et émet « Fetch failed: Permission denied (publickey). »", async () => {
    commandMock.defaults.fetchRepository = {
      status: "error",
      error: {
        kind: "failed",
        message:
          "Fetch failed: Permission denied (publickey).\nfatal: Could not read from remote repository.",
      },
    };
    render(App);
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expect(toastState.items[0].variant).toBe("error");
    expect(toastState.items[0].text).toBe("Fetch failed: Permission denied (publickey).");
    expect(toastState.items[0].details).toBe("fatal: Could not read from remote repository.");
    expect(screen.queryByText("offline")).toBeNull();
  });

  /** Les `Toast` d'erreur de fetch : type erreur ou hors ligne (le `Toast` hors ligne est un `Toast` d'erreur). */
  const errorToasts = () =>
    toastState.items.filter((t) => t.variant === "error" || t.variant === "offline");
  /** Fetch automatique à 20 ms ; `state` pilote la réponse de `fetchRepository` ; `afterMore` attend ses appels. */
  function autoFetch(initial: "fail" | "ok", kind: "failed" | "offline" = "failed") {
    const state = { mode: initial, kind, message: "Fetch failed: boom." };
    Object.assign(window, { __octogitFetchIntervalMs: 20 });
    commandMock.fns.fetchRepository = vi.fn(async () =>
      state.mode === "fail"
        ? { status: "error", error: { kind: state.kind, message: state.message } }
        : { status: "ok", data: null },
    );
    const calls = () => commandMock.fns.fetchRepository.mock.calls.length;
    /** Attend `count` appels de plus, donc au moins `count - 1` fetchs terminés. */
    const afterMore = async (count: number) => {
      const target = calls() + count;
      await waitFor(() => expect(calls()).toBeGreaterThanOrEqual(target));
    };
    return { state, afterMore };
  }

  it("explorer-l-historique CA-47 : deux échecs automatiques de suite donnent un seul Toast", async () => {
    const auto = autoFetch("fail");
    render(App);
    await waitFor(() => expect(errorToasts()).toHaveLength(1));
    await auto.afterMore(3);
    expect(errorToasts()).toHaveLength(1);
    // emit fusionne les Toasts identiques (count += 1) : seule la garde garde count à 1.
    expect(toastState.items[0].count).toBe(1);
  });

  it("explorer-l-historique CA-47 : fermé, aucun autre Toast tant qu'aucun fetch n'a réussi, « offline » reste ; après un fetch automatique réussi, l'échec suivant en émet un", async () => {
    const auto = autoFetch("fail", "offline");
    render(App);
    await waitFor(() => expect(errorToasts()).toHaveLength(1));
    await fireEvent.click(screen.getByRole("button", { name: "Close notification" }));
    await waitFor(() => expect(errorToasts()).toHaveLength(0));
    await auto.afterMore(3);
    expect(errorToasts()).toHaveLength(0);
    expect(screen.getByRole("status").textContent?.trim()).toBe("offline");

    auto.state.mode = "ok";
    await auto.afterMore(3);
    expect(toastState.items).toHaveLength(0);
    auto.state.mode = "fail";
    await waitFor(() => expect(errorToasts()).toHaveLength(1));
  });

  it("explorer-l-historique CA-47 : après un Fetch All réussi, l'échec automatique suivant émet de nouveau un Toast", async () => {
    autoFetch("fail");
    render(App);
    await waitFor(() => expect(errorToasts()).toHaveLength(1));
    await fireEvent.click(screen.getByRole("button", { name: "Close notification" }));
    await waitFor(() => expect(errorToasts()).toHaveLength(0));

    await fireEvent.click(fetchAll());
    await waitFor(() => expect(fetchAll()).toHaveAttribute("aria-busy", "false"));
    await waitFor(() => expect(errorToasts()).toHaveLength(1));
  });

  it("explorer-l-historique CA-47, CA-45 : réseau coupé puis refus de clé, le Toast est remplacé par celui du nouvel échec, un seul reste ; l'inverse aussi", async () => {
    const auto = autoFetch("fail", "offline");
    auto.state.message = "Fetch failed: Could not resolve hostname.";
    render(App);
    await waitFor(() => expect(toastState.items.map((t) => t.variant)).toEqual(["offline"]));

    auto.state.kind = "failed";
    auto.state.message = "Fetch failed: Permission denied (publickey).";
    await waitFor(() =>
      expect(toastState.items.map((t) => [t.variant, t.text])).toEqual([
        ["error", "Fetch failed: Permission denied (publickey)."],
      ]),
    );
    await auto.afterMore(3);
    expect(toastState.items).toHaveLength(1);

    auto.state.kind = "offline";
    auto.state.message = "Fetch failed: Could not resolve hostname.";
    await waitFor(() =>
      expect(toastState.items.map((t) => [t.variant, t.text])).toEqual([
        ["offline", "Fetch failed: Could not resolve hostname."],
      ]),
    );
  });

  it("explorer-l-historique CA-47 : un Toast fermé n'est pas remplacé quand la cause change", async () => {
    const auto = autoFetch("fail", "offline");
    render(App);
    await waitFor(() => expect(errorToasts()).toHaveLength(1));
    await fireEvent.click(screen.getByRole("button", { name: "Close notification" }));
    await waitFor(() => expect(errorToasts()).toHaveLength(0));

    auto.state.kind = "failed";
    auto.state.message = "Fetch failed: Permission denied (publickey).";
    await auto.afterMore(4);
    expect(toastState.items).toHaveLength(0);
  });

  it("explorer-l-historique CA-47 : le Toast d'un Fetch All manuel fusionné avec celui du fetch automatique n'est pas retiré quand la cause change", async () => {
    emit({ variant: "offline", text: "Fetch failed: boom." });
    const auto = autoFetch("fail", "offline");
    render(App);
    await waitFor(() => expect(toastState.items[0].count).toBe(2));

    auto.state.kind = "failed";
    auto.state.message = "Fetch failed: Permission denied (publickey).";
    await auto.afterMore(4);
    expect(toastState.items.map((t) => [t.variant, t.text])).toEqual([
      ["offline", "Fetch failed: boom."],
    ]);
  });

  it("explorer-l-historique CA-47 : un fetch automatique réussi n'émet aucun Toast", async () => {
    render(App);
    await screen.findByRole("button", { name: "Fetch" });
    await waitFor(() => expect(commandMock.fns.fetchRepository).toHaveBeenCalled());
    expect(toastState.items).toHaveLength(0);
  });
});

describe("App, lecture du dépôt en échec", () => {
  it("explorer-l-historique CA-44 : la relecture des refs en échec garde le graphe et émet un Toast d'erreur", async () => {
    commandMock.defaults.openRepository = {
      status: "error",
      error: { kind: "repositoryNotFound", path: "/work/my-repo" },
    };
    render(App);
    await screen.findByRole("button", { name: "Fetch" });
    window.dispatchEvent(new Event("focus"));
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expect(toastState.items[0]).toMatchObject({
      variant: "error",
      text: "Repository not found: /work/my-repo",
    });
    expect(screen.getByRole("button", { name: "Switch branch: develop" })).toBeInTheDocument();
  });
});

describe("App, diff d'un commit en échec", () => {
  it("explorer-l-historique CA-44, CA-45 : commitFileDiff en échec émet un Toast avec « Details », garde le graphe et n'affiche aucune ligne d'erreur", async () => {
    commandMock.fns.getCommitDetail = vi.fn(async () => ({
      status: "ok",
      data: {
        id: "a".repeat(40),
        message: "Work\n",
        author: "Alice Martin",
        email: "alice@example.com",
        timestamp: 1705310400,
        signed: false,
        parents: [],
        files: [{ path: "main.txt", status: "added" }],
      },
    }));
    commandMock.defaults.commitFileDiff = {
      status: "error",
      error: "Could not read this diff.\nfatal: bad object",
    };
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: /main\.txt/ }));
    await waitFor(() => expect(commandMock.fns.commitFileDiff).toHaveBeenCalled());
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expect(toastState.items[0]).toMatchObject({
      variant: "error",
      text: "Could not read this diff.",
      details: "fatal: bad object",
    });
    expect(screen.getByRole("button", { name: "Switch branch: develop" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("App, résultats de la synchronisation en Toast", () => {
  const behind = {
    ...repository,
    refs: [{ ...repository.refs[0], ahead: 0, behind: 3 }, repository.refs[1]],
  };
  const rewrite = {
    branch: "develop",
    upstream: "origin/develop",
    remote: "origin",
    expected: "b".repeat(40),
    commits: [],
  };

  async function runPull(): Promise<void> {
    commandMock.defaults.getSyncAction = "pullFfOnly";
    render(App);
    await screen.findByRole("button", { name: "Pull" });
    await fireEvent.click(screen.getByRole("button", { name: "Pull" }));
  }

  it("synchroniser CA-4 : un Pull en retard émet « Pulled develop from origin. », un seul Toast simple", async () => {
    commandMock.defaults.getLaunchState = { screen: "history", repository: behind };
    commandMock.defaults.pullRepository = {
      status: "ok",
      data: { repository, conflict: false },
    };
    await runPull();
    await screen.findAllByText("Pulled develop from origin.");
    expect(toastState.items).toHaveLength(1);
    expect(toastState.items[0].variant).toBe("success");
  });

  it("synchroniser CA-28 : un Pull sans retard émet « Already up to date. »", async () => {
    commandMock.defaults.pullRepository = {
      status: "ok",
      data: { repository, conflict: false },
    };
    await runPull();
    await screen.findAllByText("Already up to date.");
    expect(toastState.items).toHaveLength(1);
    expect(toastState.items[0].variant).toBe("neutral");
  });

  it("synchroniser CA-5, CA-9 : un refus de Pull est un Toast d'erreur sans « Details »", async () => {
    commandMock.defaults.pullRepository = {
      status: "error",
      error: { kind: "failed", message: "Branch has diverged: 2 local, 3 on origin." },
    };
    await runPull();
    await screen.findAllByText("Branch has diverged: 2 local, 3 on origin.");
    expect(toastState.items).toHaveLength(1);
    expect(toastState.items[0].variant).toBe("error");
    expect(toastState.items[0].details).toBeUndefined();
  });

  it("synchroniser CA-20 : un échec de Git au Pull a une ligne et « Details » avec la sortie brute", async () => {
    commandMock.defaults.pullRepository = {
      status: "error",
      error: {
        kind: "failed",
        message: "Permission denied (publickey).\nfatal: Could not read from remote repository.",
      },
    };
    await runPull();
    await screen.findAllByText("Permission denied (publickey).");
    expect(toastState.items[0].variant).toBe("error");
    expect(toastState.items[0].details).toBe("fatal: Could not read from remote repository.");
  });

  const raw = "ssh: Could not resolve hostname github.com";
  const offlineError = (gesture: string) => ({
    status: "error" as const,
    error: { kind: "offline" as const, message: `${gesture} failed: ${raw}\n${raw}` },
  });

  it("synchroniser CA-20 : un Pull faute de réseau est un Toast hors ligne avec « Details »", async () => {
    commandMock.defaults.pullRepository = offlineError("Pull");
    await runPull();
    await screen.findAllByText(`Pull failed: ${raw}`);
    expect(toastState.items).toHaveLength(1);
    expect(toastState.items[0]).toMatchObject({ variant: "offline", details: raw });
  });

  it("synchroniser CA-20 : un Push faute de réseau est un Toast hors ligne avec « Details »", async () => {
    commandMock.defaults.pushRepository = offlineError("Push");
    render(App);
    await screen.findByRole("button", { name: "Push" });
    await fireEvent.click(screen.getByRole("button", { name: "Push" }));
    await screen.findAllByText(`Push failed: ${raw}`);
    expect(toastState.items[0]).toMatchObject({ variant: "offline", details: raw });
  });

  it("synchroniser CA-20 : un Push refusé par la clé est un Toast d'erreur", async () => {
    commandMock.defaults.pushRepository = {
      status: "error",
      error: { kind: "failed", message: "Push failed: Permission denied (publickey)." },
    };
    render(App);
    await screen.findByRole("button", { name: "Push" });
    await fireEvent.click(screen.getByRole("button", { name: "Push" }));
    await screen.findAllByText("Push failed: Permission denied (publickey).");
    expect(toastState.items[0].variant).toBe("error");
  });

  it("synchroniser CA-20 : un Fetch All faute de réseau est un Toast hors ligne avec « Details », un autre échec un Toast d'erreur", async () => {
    commandMock.defaults.fetchAllRepository = offlineError("Fetch");
    render(App);
    await screen.findByRole("button", { name: "Fetch" });
    await fireEvent.click(fetchAll());
    await screen.findAllByText(`Fetch failed: ${raw}`);
    expect(toastState.items[0]).toMatchObject({ variant: "offline", details: raw });

    dismissAll();
    commandMock.defaults.fetchAllRepository = {
      status: "error",
      error: { kind: "failed", message: "Fetch failed: Permission denied (publickey)." },
    };
    delete commandMock.fns.fetchAllRepository;
    await waitFor(() => expect(fetchAll()).toHaveAttribute("aria-busy", "false"));
    await fireEvent.click(fetchAll());
    await screen.findAllByText("Fetch failed: Permission denied (publickey).");
    expect(toastState.items[0].variant).toBe("error");
  });

  it("synchroniser CA-13 : un Push réussi émet « Pushed develop to origin. »", async () => {
    render(App);
    await screen.findByRole("button", { name: "Push" });
    await fireEvent.click(screen.getByRole("button", { name: "Push" }));
    await screen.findAllByText("Pushed develop to origin.");
    expect(toastState.items[0].variant).toBe("success");
  });

  it("synchroniser CA-15 : un push refusé (distante en avance) est un Toast d'erreur avec « Details » (sortie brute)", async () => {
    const rejected = "! [rejected] develop -> develop (fetch first)";
    commandMock.defaults.pushRepository = {
      status: "error",
      error: {
        kind: "failed",
        message: `origin has commits you do not have locally.\n${rejected}`,
      },
    };
    render(App);
    await screen.findByRole("button", { name: "Push" });
    await fireEvent.click(screen.getByRole("button", { name: "Push" }));
    await screen.findAllByText("origin has commits you do not have locally.");
    expect(toastState.items[0].variant).toBe("error");
    expect(toastState.items[0].details).toBe(rejected);
  });

  it("synchroniser CA-14 : annuler la liste des remotes n'émet aucun Toast ; le remote choisi émet « Pushed … to backup. »", async () => {
    const unpublished = {
      ...repository,
      refs: [{ ...repository.refs[0], upstream: null, ahead: 0 }],
    };
    commandMock.defaults.getLaunchState = { screen: "history", repository: unpublished };
    commandMock.defaults.listPushRemotes = ["backup"];
    commandMock.defaults.pushRepositoryTo = { status: "ok", data: repository };
    render(App);
    await screen.findByRole("button", { name: "Push" });
    await fireEvent.click(screen.getByRole("button", { name: "Push" }));
    await fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(toastState.items).toHaveLength(0);
    await fireEvent.click(screen.getByRole("button", { name: "Push" }));
    await fireEvent.click(await screen.findByRole("menuitem", { name: "backup" }));
    await screen.findAllByText("Pushed develop to backup.");
  });

  it("synchroniser CA-16 : après une réécriture, Push garde son libellé et un clic ouvre ForcePushDialog sans rien pousser", async () => {
    commandMock.defaults.getForcePushCheck = rewrite;
    render(App);
    await screen.findByRole("button", { name: "Push" });
    await waitFor(() => expect(commandMock.fns.getForcePushCheck).toHaveBeenCalled());
    await fireEvent.click(screen.getByRole("button", { name: "Push" }));
    await screen.findByRole("heading", { name: "Force push develop to origin?" });
    expect(commandMock.fns.pushRepository).toBeUndefined();
    expect(toastState.items).toHaveLength(0);
  });

  it("synchroniser CA-17 : Force push réussi émet « Force pushed develop to origin. »", async () => {
    commandMock.defaults.getForcePushCheck = rewrite;
    commandMock.defaults.forcePushRepository = {
      status: "ok",
      data: { kind: "pushed", repository },
    };
    render(App);
    await screen.findByRole("button", { name: "Push" });
    await waitFor(() => expect(commandMock.fns.getForcePushCheck).toHaveBeenCalled());
    await fireEvent.click(screen.getByRole("button", { name: "Push" }));
    await screen.findByRole("heading", { name: "Force push develop to origin?" });
    await fireEvent.click(screen.getByRole("button", { name: "Force push" }));
    await screen.findAllByText("Force pushed develop to origin.");
    expect(toastState.items[0].variant).toBe("success");
  });
});

describe("App, SyncButton et PushButton occupés", () => {
  it("synchroniser CA-19 : pendant un Fetch All, un clic sur Push ne lance rien, et Push n'affiche pas l'état en cours", async () => {
    const slow = pending("fetchAllRepository");
    render(App);
    await screen.findByRole("button", { name: "Push" });

    await fireEvent.click(fetchAll());
    await waitFor(() => expect(spinner(fetchAll())).not.toBeNull());
    expect(fetchAll()).toHaveAttribute("aria-busy", "true");
    await fireEvent.click(push());

    expect(commandMock.fns.pushRepository).toBeUndefined();
    expect(commandMock.fns.listPushRemotes).toBeUndefined();
    expect(push()).toHaveTextContent(/^Push$/);
    expect(spinner(push())).toBeNull();

    slow.release({ status: "ok", data: null });
    await waitFor(() => expect(spinner(fetchAll())).toBeNull());
    await fireEvent.click(push());
    await waitFor(() => expect(commandMock.fns.pushRepository).toHaveBeenCalledTimes(1));
  });

  it("synchroniser CA-19 : pendant un Pull, un clic sur Push ne lance rien", async () => {
    commandMock.defaults.getSyncAction = "pullFfOnly";
    const slow = pending("pullRepository");
    render(App);
    await screen.findByRole("button", { name: "Push" });

    const pull = () => screen.getByRole("button", { name: "Pull" });
    await fireEvent.click(pull());
    await waitFor(() => expect(spinner(pull())).not.toBeNull());
    await fireEvent.click(push());

    expect(commandMock.fns.pushRepository).toBeUndefined();
    expect(spinner(push())).toBeNull();

    slow.release({ status: "ok", data: { repository, conflict: false } });
    await waitFor(() => expect(spinner(pull())).toBeNull());
  });

  it("synchroniser CA-19 : pendant un Push, un clic sur Fetch All ou sur le Pull ne lance rien, et SyncButton n'affiche pas l'état en cours", async () => {
    const slow = pending("pushRepository");
    render(App);
    await screen.findByRole("button", { name: "Push" });

    await fireEvent.click(push());
    await waitFor(() => expect(spinner(push())).not.toBeNull());
    expect(push()).toHaveAttribute("aria-disabled", "true");
    await fireEvent.click(fetchAll());

    expect(commandMock.fns.fetchAllRepository).toBeUndefined();
    expect(fetchAll()).toHaveTextContent(/^Fetch$/);
    expect(spinner(fetchAll())).toBeNull();

    slow.release({ status: "ok", data: repository });
    await waitFor(() => expect(spinner(push())).toBeNull());
    await fireEvent.click(fetchAll());
    await waitFor(() => expect(commandMock.fns.fetchAllRepository).toHaveBeenCalledTimes(1));
  });
});

describe("App, Abort et Done en échec : Toast d'erreur, bandeau gardé", () => {
  const side = { name: "x", sha: "abc1234", summary: "s" };
  const emptyList = { status: "ok", data: { files: [], ours: side, theirs: side } };
  const refused = { status: "error", error: "Git said no.\nhint: raw output of Git" };
  const stashed = {
    ...repository,
    refs: [
      ...repository.refs,
      {
        name: "stash@{0}",
        kind: "stash",
        target: "a".repeat(40),
        current: false,
        upstream: null,
        ahead: 0,
        behind: 0,
      },
    ],
  };

  function expectRawErrorToast() {
    expect(toastState.items).toHaveLength(1);
    expect(toastState.items[0]).toMatchObject({
      variant: "error",
      text: "Git said no.",
      details: "hint: raw output of Git",
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("region", { name: "Operation in progress" })).toBeInTheDocument();
  }

  it("resoudre-les-conflits CA-22 : Abort en échec émet un Toast d'erreur avec « Details », sans alerte, bandeau gardé", async () => {
    commandMock.defaults.readOperation = {
      status: "ok",
      data: { kind: "merge", receiving: "develop", other: "feature", step: null },
    };
    commandMock.defaults.listConflicts = emptyList;
    commandMock.defaults.abortOperation = refused;
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: /^Abort/ }));
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expectRawErrorToast();
  });

  it("resoudre-les-conflits CA-22 : Done en échec émet un Toast d'erreur avec « Details », sans alerte, bandeau gardé", async () => {
    commandMock.defaults.getLaunchState = { screen: "history", repository: stashed };
    commandMock.defaults.getWorkingTree = { status: "ok", data: { unstaged: [], staged: [] } };
    commandMock.defaults.popStash = {
      status: "ok",
      data: {
        tree: { unstaged: [{ path: "a.txt", status: "conflicted" }], staged: [] },
        repository: stashed,
      },
    };
    commandMock.defaults.listStashConflicts = emptyList;
    commandMock.defaults.finishStashConflict = refused;
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "Pop" }));
    const bar = await screen.findByRole("region", { name: "Operation in progress" });
    const done = within(bar).getByRole("button", { name: "Done" });
    await waitFor(() => expect(done).toHaveAttribute("aria-disabled", "false"));
    await fireEvent.click(done);
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expectRawErrorToast();
  });
});

describe("App, préparer un commit : refus et erreurs en Toast d'erreur", () => {
  const dirty = {
    unstaged: [{ path: "a.txt", status: "modified" }],
    staged: [{ path: "b.txt", status: "modified" }],
  };
  const stashed = {
    ...repository,
    refs: [
      ...repository.refs,
      {
        name: "stash@{0}",
        kind: "stash",
        target: "a".repeat(40),
        current: false,
        upstream: null,
        ahead: 0,
        behind: 0,
      },
    ],
  };
  const refused = { status: "error", error: "Git said no.\nhint: raw output of Git" };

  function expectErrorToast() {
    expect(toastState.items).toHaveLength(1);
    expect(toastState.items[0]).toMatchObject({
      variant: "error",
      text: "Git said no.",
      details: "hint: raw output of Git",
    });
    expect(screen.queryByRole("alert")).toBeNull();
  }

  async function typeSummary(text: string) {
    await fireEvent.input(await screen.findByRole("textbox", { name: "Summary" }), {
      target: { value: text },
    });
  }

  beforeEach(() => {
    commandMock.defaults.getWorkingTree = { status: "ok", data: dirty };
  });

  it("preparer-un-commit CA-33 : un commit refusé émet un Toast d'erreur avec « Details » et garde le message saisi ; un succès n'émet rien", async () => {
    commandMock.defaults.commit = refused;
    render(App);
    await typeSummary("feat: x");
    await fireEvent.click(screen.getByRole("button", { name: "Commit to develop" }));
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expectErrorToast();
    expect((screen.getByRole("textbox", { name: "Summary" }) as HTMLInputElement).value).toBe(
      "feat: x",
    );

    resetToasts();
    commandMock.defaults.commit = {
      status: "ok",
      data: { tree: { unstaged: [], staged: [] }, repository },
    };
    await fireEvent.click(screen.getByRole("button", { name: "Commit to develop" }));
    await waitFor(() => expect(commandMock.fns.commit).toHaveBeenCalledTimes(2));
    // L'arbre devenu propre, la sélection quitte la ligne WIP : le résultat se lit dans le graphe.
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Summary" })).toBeNull());
    expect(toastState.items).toHaveLength(0);
  });

  it("preparer-un-commit CA-33 : un Stash refusé émet un Toast d'erreur, le champ reste ouvert ; un Stash réussi n'émet rien", async () => {
    commandMock.defaults.stashChanges = refused;
    render(App);
    const stashButton = await screen.findByRole("button", { name: "Stash" });
    await waitFor(() => expect(stashButton).toHaveAttribute("aria-disabled", "false"));
    await fireEvent.click(stashButton);
    const field = await screen.findByRole("textbox", { name: "Stash message" });
    await fireEvent.keyDown(field, { key: "Enter" });
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expectErrorToast();
    expect(screen.getByRole("textbox", { name: "Stash message" })).toBeInTheDocument();

    // Le rejet a rendu la main au champ : Stash n'est plus occupé.
    await waitFor(() => expect(stashButton).toHaveAttribute("aria-disabled", "false"));
    resetToasts();
    commandMock.defaults.stashChanges = {
      status: "ok",
      data: { tree: { unstaged: [], staged: [] }, repository },
    };
    await fireEvent.keyDown(screen.getByRole("textbox", { name: "Stash message" }), {
      key: "Enter",
    });
    await waitFor(() => expect(commandMock.fns.stashChanges).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: "Stash message" })).toBeNull(),
    );
    expect(toastState.items).toHaveLength(0);
  });

  it("preparer-un-commit CA-33 : un Pop refusé émet un Toast d'erreur", async () => {
    commandMock.defaults.getLaunchState = { screen: "history", repository: stashed };
    commandMock.defaults.popStash = refused;
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "Pop" }));
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expectErrorToast();
  });

  it("preparer-un-commit CA-33 : un Apply et un Drop refusés émettent un Toast d'erreur, le dialogue du Drop se ferme", async () => {
    commandMock.defaults.getLaunchState = { screen: "history", repository: stashed };
    commandMock.defaults.applyStash = refused;
    commandMock.defaults.dropStash = refused;
    render(App);
    const item = await screen.findByText("stash@{0}");
    await fireEvent.contextMenu(item);
    await fireEvent.click(await screen.findByRole("menuitem", { name: "Apply" }));
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expectErrorToast();

    resetToasts();
    await fireEvent.contextMenu(screen.getByText("stash@{0}"));
    await fireEvent.click(await screen.findByRole("menuitem", { name: "Drop" }));
    await fireEvent.click(await screen.findByRole("button", { name: /^Drop/ }));
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expectErrorToast();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("preparer-un-commit CA-33 : un Discard this file refusé ferme le dialogue et émet un Toast d'erreur", async () => {
    commandMock.defaults.discardFile = refused;
    render(App);
    await fireEvent.contextMenu(await screen.findByRole("button", { name: /a\.txt/ }));
    await fireEvent.click(await screen.findByRole("menuitem", { name: "Discard this file" }));
    await fireEvent.click(await screen.findByRole("button", { name: "Discard" }));
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expectErrorToast();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("preparer-un-commit CA-33, CA-37 : un Discard all refusé ferme le dialogue et émet un Toast d'erreur", async () => {
    commandMock.defaults.discardAll = refused;
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "Discard all changes" }));
    expect(await screen.findByRole("dialog", { name: "Discard all changes?" })).toBeInTheDocument();
    await fireEvent.click(screen.getByRole("button", { name: "Discard all" }));
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expectErrorToast();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(commandMock.fns.discardAll).toHaveBeenCalledWith("/work/my-repo");
  });

  it("preparer-un-commit CA-33, CA-38 : un Discard all réussi ferme le dialogue sans Toast et rend l'arbre propre", async () => {
    commandMock.defaults.discardAll = { status: "ok", data: { unstaged: [], staged: [] } };
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "Discard all changes" }));
    await fireEvent.click(await screen.findByRole("button", { name: "Discard all" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(toastState.items).toHaveLength(0);
    // Arbre propre : la ligne WIP disparaît et son panneau avec elle (le dernier commit est sélectionné).
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Discard all changes" })).toBeNull(),
    );
    expect(commandMock.fns.discardAll).toHaveBeenCalledTimes(1);
  });
});
