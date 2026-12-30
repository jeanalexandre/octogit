import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import History from "./History.svelte";
import { setOsForTests } from "../modifier";
import { resetToasts, toastState } from "../toasts.svelte";
import type {
  CommitDetailView,
  RecentView,
  RefView,
  RepositoryView,
  WorkingTreeView,
} from "../bindings";

/** Graphe du dépôt `branches` : un merge, puis deux branches voisines (lanes 0 et 1). */
const ref = (overrides: Partial<RefView>): RefView => ({
  name: "main",
  kind: "branch",
  target: "a".repeat(40),
  current: false,
  upstream: null,
  ahead: 0,
  behind: 0,
  ...overrides,
});

const refs: RefView[] = [
  ref({ name: "develop", current: true, upstream: "origin/develop", ahead: 2, behind: 3 }),
  ref({ name: "feature/profiles", target: "c".repeat(40), upstream: "origin/feature/profiles" }),
  ref({ name: "origin/develop", kind: "remote", target: "b".repeat(40) }),
  ref({ name: "origin/spike/gix", kind: "remote", target: "c".repeat(40) }),
  ref({ name: "v1.1.0", kind: "tag", target: "a".repeat(40) }),
  ref({ name: "stash@{0}", kind: "stash", target: "b".repeat(40) }),
];

const repository: RepositoryView = {
  name: "my-repo",
  path: "/work/my-repo",
  refs,
  worktrees: [],
  profile: null,
  mismatch: null,
  commits: [
    {
      id: "a".repeat(40),
      summary: "Merge feature/profiles",
      author: "Alice Martin",
      authorEmail: "alice@example.com",
      merge: false,
      timestamp: 1705310400,
      lane: 0,
      color: 0,
      edges: [
        { kind: "out", from: 0, to: 0, color: 0 },
        { kind: "out", from: 0, to: 1, color: 1 },
      ],
    },
    {
      id: "b".repeat(40),
      summary: "Main work",
      author: "Bob Durand",
      authorEmail: "bob@example.com",
      merge: false,
      timestamp: 1705222800,
      lane: 0,
      color: 0,
      edges: [
        { kind: "through", from: 1, to: 1, color: 1 },
        { kind: "in", from: 0, to: 0, color: 0 },
        { kind: "out", from: 0, to: 0, color: 0 },
      ],
    },
    {
      id: "c".repeat(40),
      summary: "Add profiles",
      author: "Jean-Alexandre Gautreau",
      authorEmail: "jag@example.com",
      merge: false,
      timestamp: 1705136400,
      lane: 1,
      color: 1,
      edges: [
        { kind: "through", from: 0, to: 0, color: 0 },
        { kind: "in", from: 1, to: 1, color: 1 },
        { kind: "out", from: 1, to: 0, color: 1 },
      ],
    },
  ],
};

const detail = (overrides: Partial<CommitDetailView> = {}): CommitDetailView => ({
  id: "b".repeat(40),
  message: "Main work\n",
  author: "Bob Durand",
  email: "bob@example.com",
  timestamp: 1705222800,
  signed: true,
  parents: ["c".repeat(40)],
  files: [{ path: "main.txt", status: "added" }],
  ...overrides,
});

const recent: RecentView[] = [
  { name: "my-repo", path: "/work/my-repo", lastOpened: 1_700_000_000 },
  { name: "other", path: "/work/other", lastOpened: 1_690_000_000 },
];

const workingTree: WorkingTreeView = {
  unstaged: [
    { path: "profile/inject.rs", status: "modified" },
    { path: "lib/ProfileBadge.svelte", status: "added" },
  ],
  staged: [{ path: "git/command.rs", status: "modified" }],
};
const extra = { path: "extra.txt", status: "added" as const };
const clean: WorkingTreeView = { unstaged: [], staged: [] };

/** Ligne WIP, en tête du graphe. */
const wipRow = () => screen.getByRole("button", { name: /WIP/ });
const wipRow_ = () => screen.queryByRole("button", { name: /WIP/ });

/** Profil rattaché et conforme : Push et Commit ne sont pas bloqués par l'identité. */
const attached = { id: "p1", name: "Work", color: 0, conform: true };

function props(overrides = {}) {
  return {
    repository,
    recent,
    error: null,
    hiddenColumns: [],
    onopen: vi.fn(),
    onchoose: vi.fn(),
    onhidecolumns: vi.fn(),
    loadDetail: vi.fn(async () => detail()),
    searchMessages: vi.fn(async (): Promise<string[]> => []),
    ...overrides,
  };
}

describe("History pendant une opération", () => {
  it("resoudre-les-conflits CA-16: the header gestures are disabled and a double-click on a ref checks nothing out", async () => {
    const onrefdblclick = vi.fn();
    const oncheckout = vi.fn();
    render(History, props({ onrefdblclick, oncheckout, operationBlocked: true }));
    expect(screen.getByRole("button", { name: /Switch branch/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByRole("button", { name: "Branch" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Stash" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Pop" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Fetch" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: /^Push/ })).toHaveAttribute("aria-disabled", "true");
    const row = screen.getAllByRole("listitem")[0];
    await fireEvent.mouseEnter(row.querySelector("[data-labels]") as HTMLElement);
    const tag = within(row.querySelector("[data-floating]") as HTMLElement).getByText("v1.1.0");
    await fireEvent.dblClick(tag);
    expect(onrefdblclick).not.toHaveBeenCalled();
    expect(oncheckout).not.toHaveBeenCalled();
  });

  it("gerer-les-branches CA-20: an open Branch field closes when the operation is detected and creates nothing", async () => {
    const oncreatebranch = vi.fn();
    const { rerender } = render(History, props({ oncreatebranch }));
    await fireEvent.click(screen.getByRole("button", { name: "Branch" }));
    const field = screen.getByRole("textbox", { name: "Branch name" });
    await fireEvent.input(field, { target: { value: "wip" } });
    await rerender({ operationBlocked: true });
    expect(screen.queryByRole("textbox", { name: "Branch name" })).toBeNull();
    expect(oncreatebranch).not.toHaveBeenCalled();
  });

  it("resoudre-les-conflits CA-16: without an operation the header gestures are enabled", () => {
    render(History, props());
    expect(screen.getByRole("button", { name: /Switch branch/ })).not.toHaveAttribute(
      "aria-disabled",
    );
    expect(screen.getByRole("button", { name: "Branch" })).toHaveAttribute(
      "aria-disabled",
      "false",
    );
  });
});

describe("History", () => {
  it("shows the repository header and the given commits in order", () => {
    render(History, props());
    expect(screen.getByRole("heading", { name: "my-repo" })).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Merge feature/profiles");
    expect(items[0]).toHaveTextContent("Alice Martin");
    expect(items[1]).toHaveTextContent("Main work");
    expect(items[1]).toHaveTextContent("Bob Durand");
  });

  it("proteger-l-identite CA-14 : the header badge shows the profile, the mismatch sign, or No profile", () => {
    const withProfile = (profile: RepositoryView["profile"]) =>
      props({ repository: { ...repository, profile } });
    const shown = () => screen.getByRole("group", { name: "Profile" }).textContent?.trim();

    const conform = render(
      History,
      withProfile({ id: "p1", name: "Work", color: 0, conform: true }),
    );
    expect(shown()).toBe("Work");
    conform.unmount();

    const mismatch = render(
      History,
      withProfile({ id: "p1", name: "Work", color: 0, conform: false }),
    );
    expect(shown()).toBe("⚠ Work · identity mismatch");
    mismatch.unmount();

    render(History, withProfile(null));
    expect(shown()).toBe("No profile");
  });

  it("preparer-un-commit CA-11: a repository without commit shows only the WIP row, not No commits yet.", () => {
    render(
      History,
      props({ repository: { ...repository, commits: [], refs: [] }, workingTree: clean }),
    );
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.queryByText("No commits yet.")).toBeNull();
    expect(wipRow()).toBeInTheDocument();
    expect(wipRow()).toHaveAttribute("aria-current", "true");
    expect(screen.getByText("Working tree clean.")).toBeInTheDocument();
  });

  it("preparer-un-commit CA-1: the WIP row opens the graph, selected, with its counters by status, and WorkingChanges is on the right", () => {
    render(History, props({ workingTree }));
    const wip = wipRow();
    expect(wip).toHaveAttribute("aria-current", "true");
    expect(wip).toHaveAccessibleName("WIP, 2 modified, 1 added");
    expect(wip).not.toHaveTextContent("changed file");
    const first = screen.getAllByRole("listitem")[0];
    expect(wip.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const panel = screen.getByRole("region", { name: "Working changes" });
    expect(panel).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Commit detail" })).toBeNull();
    expect(screen.getByRole("button", { name: /Main work/ })).not.toHaveAttribute("aria-current");
  });

  it("preparer-un-commit CA-43, CA-46: an untracked file counts in +, and a file on both sides counts once with its Staged status", () => {
    const untracked = { unstaged: [{ path: "a.txt", status: "untracked" as const }], staged: [] };
    const { unmount } = render(History, props({ workingTree: untracked }));
    expect(wipRow()).toHaveAccessibleName("WIP, 1 added");
    unmount();
    const both = {
      unstaged: [{ path: "a.txt", status: "modified" as const }],
      staged: [{ path: "a.txt", status: "added" as const }],
    };
    render(History, props({ workingTree: both }));
    expect(wipRow()).toHaveAccessibleName("WIP, 1 added");
  });

  it("preparer-un-commit CA-1: the count follows the working tree it is given, without any gesture", async () => {
    const view = render(History, props({ workingTree }));
    expect(wipRow()).toHaveAccessibleName("WIP, 2 modified, 1 added");
    await view.rerender({
      workingTree: { ...workingTree, unstaged: [...workingTree.unstaged, extra] },
    });
    expect(wipRow()).toHaveAccessibleName("WIP, 2 modified, 2 added");
    expect(screen.getByText("Unstaged · 3")).toBeInTheDocument();
  });

  it("preparer-un-commit CA-11: a clean tree disables Stash in the header, and WorkingChanges only says clean without any commit", () => {
    const { unmount } = render(History, props({ workingTree: clean }));
    expect(screen.queryByText("Working tree clean.")).toBeNull();
    expect(
      within(screen.getByRole("banner")).getByRole("button", { name: "Stash" }),
    ).toHaveAttribute("aria-disabled", "true");
    unmount();
    render(
      History,
      props({ repository: { ...repository, commits: [], refs: [] }, workingTree: clean }),
    );
    expect(screen.getByText("Working tree clean.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Commit/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("preparer-un-commit CA-17: Stash is enabled with changes and asks for the stash with the typed message", async () => {
    const onstash = vi.fn(async () => {});
    render(History, props({ workingTree, onstash }));
    const header = within(screen.getByRole("banner"));
    expect(header.getByRole("button", { name: "Stash" })).toHaveAttribute("aria-disabled", "false");
    await fireEvent.click(header.getByRole("button", { name: "Stash" }));
    await fireEvent.input(header.getByRole("textbox", { name: "Stash message" }), {
      target: { value: "park it" },
    });
    await fireEvent.keyDown(header.getByRole("textbox", { name: "Stash message" }), {
      key: "Enter",
    });
    expect(onstash).toHaveBeenCalledWith("park it");
  });

  it("preparer-un-commit CA-18: Pop takes the stash whose line is selected in the graph, else the last one", async () => {
    const onpopstash = vi.fn(async () => {});
    render(History, props({ workingTree, onpopstash }));
    const pop = () => within(screen.getByRole("banner")).getByRole("button", { name: "Pop" });
    await fireEvent.click(pop());
    expect(onpopstash).toHaveBeenLastCalledWith(null);
    // « Main work » est le commit que désigne stash@{0} dans ce dépôt.
    await fireEvent.click(screen.getByRole("button", { name: /Main work/ }));
    await fireEvent.click(pop());
    expect(onpopstash).toHaveBeenLastCalledWith("stash@{0}");
    await fireEvent.click(screen.getByRole("button", { name: /Add profiles/ }));
    await fireEvent.click(pop());
    expect(onpopstash).toHaveBeenLastCalledWith(null);
  });

  it("preparer-un-commit CA-18: Pop is disabled when the repository has no stash", () => {
    const noStash = { ...repository, refs: refs.filter((r) => r.kind !== "stash") };
    render(History, props({ repository: noStash, workingTree }));
    expect(within(screen.getByRole("banner")).getByRole("button", { name: "Pop" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("preparer-un-commit CA-21: files in conflict after a Pop bring WorkingChanges back, even from another commit", async () => {
    const view = render(History, props({ workingTree }));
    await fireEvent.click(screen.getByRole("button", { name: /Main work/ }));
    await screen.findByRole("region", { name: "Commit detail" });
    await view.rerender({
      workingTree: { unstaged: [{ path: "file.txt", status: "conflicted" }], staged: [] },
    });
    const panel = await screen.findByRole("region", { name: "Working changes" });
    expect(within(panel).getByText("Conflict")).toBeInTheDocument();
  });

  it("preparer-un-commit CA-2: clicking the WIP row replaces CommitDetail by WorkingChanges, and the reverse", async () => {
    render(History, props({ workingTree }));
    await fireEvent.click(screen.getByRole("button", { name: /Main work/ }));
    await screen.findByRole("region", { name: "Commit detail" });
    expect(screen.queryByRole("region", { name: "Working changes" })).toBeNull();
    expect(wipRow()).not.toHaveAttribute("aria-current");

    await fireEvent.click(wipRow());
    expect(screen.getByRole("region", { name: "Working changes" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Commit detail" })).toBeNull();
    expect(wipRow()).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: /Main work/ })).not.toHaveAttribute("aria-current");

    await fireEvent.click(screen.getByRole("button", { name: /Main work/ }));
    expect(await screen.findByRole("region", { name: "Commit detail" })).toBeInTheDocument();
  });

  it("preparer-un-commit CA-2: a detail that arrives after the click on WIP does not take the panel back", async () => {
    let resolve: (d: CommitDetailView) => void = () => {};
    const loadDetail = vi.fn(() => new Promise<CommitDetailView>((r) => (resolve = r)));
    render(History, props({ workingTree, loadDetail }));
    await fireEvent.click(screen.getByRole("button", { name: /Main work/ }));
    await fireEvent.click(wipRow());
    resolve(detail());
    await Promise.resolve();
    expect(screen.queryByRole("region", { name: "Commit detail" })).toBeNull();
    expect(screen.getByRole("region", { name: "Working changes" })).toBeInTheDocument();
  });

  it("preparer-un-commit CA-1: opening another repository selects the WIP row again", async () => {
    const view = render(History, props({ workingTree, openId: 1 }));
    await fireEvent.click(screen.getByRole("button", { name: /Main work/ }));
    expect(wipRow()).not.toHaveAttribute("aria-current");
    await view.rerender({ openId: 2 });
    expect(wipRow()).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("region", { name: "Working changes" })).toBeInTheDocument();
  });

  it("preparer-un-commit CA-5: Stage all and Unstage all of WorkingChanges reach the screen's callbacks", async () => {
    const onstageall = vi.fn();
    const onunstageall = vi.fn();
    render(History, props({ workingTree, onstageall, onunstageall }));
    await fireEvent.click(screen.getByRole("button", { name: "Stage all" }));
    await fireEvent.click(screen.getByRole("button", { name: "Unstage all" }));
    expect(onstageall).toHaveBeenCalledTimes(1);
    expect(onunstageall).toHaveBeenCalledTimes(1);
  });

  it("without a working tree yet, there is no WIP row and no panel, and nothing is selected", () => {
    render(History, props());
    expect(wipRow_()).toBeNull();
    expect(screen.queryByText("Working tree clean.")).toBeNull();
    expect(screen.queryByRole("region", { name: "Working changes" })).toBeNull();
  });

  it("explorer-l-historique CA-31: a clean tree has no WIP row and selects the last commit of the current branch with its CommitDetail", async () => {
    const loadDetail = vi.fn(async () => detail({ id: "a".repeat(40) }));
    render(History, props({ workingTree: clean, loadDetail }));
    expect(wipRow_()).toBeNull();
    expect(screen.queryByText("No changes")).toBeNull();
    expect(screen.getByRole("button", { name: /Merge feature\/profiles/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(loadDetail).toHaveBeenCalledWith("a".repeat(40));
    expect(await screen.findByRole("region", { name: "Commit detail" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Working changes" })).toBeNull();
  });

  it("explorer-l-historique CA-44: a failing commit read keeps the previous selection and detail, emits an error Toast with Details and shows no line in the panel", async () => {
    resetToasts();
    const loadDetail = vi.fn(async (id: string) => {
      if (id === "a".repeat(40)) return detail({ id });
      throw "Could not read this commit.\nfatal: bad object";
    });
    render(History, props({ workingTree: clean, loadDetail }));
    await screen.findByRole("region", { name: "Commit detail" });
    await fireEvent.click(screen.getByRole("button", { name: /Main work/ }));
    await vi.waitFor(() => expect(toastState.items).toHaveLength(1));
    expect(toastState.items[0]).toMatchObject({
      variant: "error",
      text: "Could not read this commit.",
      details: "fatal: bad object",
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: /Merge feature\/profiles/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("region", { name: "Commit detail" })).toBeInTheDocument();
    resetToasts();
  });

  it("utiliser-les-worktrees CA-4: a detached worktree on a clean tree selects the commit of its HEAD", async () => {
    const loadDetail = vi.fn(async () => detail());
    const head = "c".repeat(40);
    const detached = {
      ...repository,
      refs: refs.map((r) => ({ ...r, current: false })),
      worktrees: [
        {
          name: "slot-2",
          path: "/work/slot-2",
          branch: null,
          head,
          main: false,
          current: true,
          missing: false,
          locked: false,
          operation: false,
        },
      ],
    };
    render(
      History,
      props({ repository: detached, loadDetail, workingTree: { unstaged: [], staged: [] } }),
    );
    await vi.waitFor(() => expect(loadDetail).toHaveBeenCalledWith(head));
    expect(document.querySelector(`[data-commit="${head}"]`)).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("explorer-l-historique CA-31: a commit chosen before the tree is read stays selected when the clean tree arrives", async () => {
    const view = render(History, props());
    await fireEvent.click(screen.getByRole("button", { name: /Main work/ }));
    await view.rerender({ workingTree: clean });
    expect(screen.getByRole("button", { name: /Main work/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("explorer-l-historique CA-32: a change appearing keeps the selection and the panel, and clicking WIP shows WorkingChanges", async () => {
    const view = render(History, props({ workingTree: clean }));
    await screen.findByRole("region", { name: "Commit detail" });
    await view.rerender({ workingTree: { unstaged: [extra], staged: [] } });
    expect(wipRow()).toHaveAccessibleName("WIP, 1 added");
    expect(wipRow()).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("button", { name: /Merge feature\/profiles/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("region", { name: "Commit detail" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Working changes" })).toBeNull();
    await fireEvent.click(wipRow());
    expect(screen.getByRole("region", { name: "Working changes" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Commit detail" })).toBeNull();
  });

  it("explorer-l-historique CA-33: Escape keeps the WIP row selected and WorkingChanges shown; a click on a commit shows its CommitDetail", async () => {
    render(History, props({ workingTree }));
    await fireEvent.keyDown(wipRow(), { key: "Escape" });
    await fireEvent.keyDown(document.body, { key: "Escape" });
    expect(wipRow()).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("region", { name: "Working changes" })).toBeInTheDocument();
    await fireEvent.click(screen.getByRole("button", { name: /Main work/ }));
    expect(await screen.findByRole("region", { name: "Commit detail" })).toBeInTheDocument();
  });

  it("explorer-l-historique CA-34: a repository without commit has only the WIP row in its graph", () => {
    render(
      History,
      props({ repository: { ...repository, commits: [], refs: [] }, workingTree: clean }),
    );
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(wipRow()).toHaveAttribute("aria-current", "true");
    expect(wipRow()).not.toHaveTextContent("No changes");
  });

  it("explorer-l-historique CA-35: when the tree becomes clean with WIP selected, the WIP row goes and the last commit is selected", async () => {
    const view = render(History, props({ workingTree }));
    expect(wipRow()).toHaveAttribute("aria-current", "true");
    await view.rerender({ workingTree: clean });
    expect(wipRow_()).toBeNull();
    expect(screen.getByRole("button", { name: /Merge feature\/profiles/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(await screen.findByRole("region", { name: "Commit detail" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Working changes" })).toBeNull();
  });

  it("explorer-l-historique CA-35: after a Commit, the commit just created is the one selected", async () => {
    const view = render(History, props({ workingTree }));
    const created = {
      ...repository.commits[0],
      id: "d".repeat(40),
      summary: "New commit",
    };
    await view.rerender({
      repository: {
        ...repository,
        commits: [created, ...repository.commits],
        refs: refs.map((r) => (r.current ? { ...r, target: created.id } : r)),
      },
      workingTree: clean,
    });
    expect(wipRow_()).toBeNull();
    expect(screen.getByRole("button", { name: /New commit/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  // La branche courante pointe « Main work », pas le commit le plus récent du graphe (commits[0], sur une autre ref).
  const currentOnB = {
    ...repository,
    refs: refs.map((r) =>
      r.current
        ? { ...r, target: "b".repeat(40) }
        : r.name === "feature/profiles"
          ? { ...r, target: "a".repeat(40) }
          : r,
    ),
  };

  it("explorer-l-historique CA-31: the selected commit is the one the current branch points to, not the first of the graph", async () => {
    const loadDetail = vi.fn(async () => detail({ id: "b".repeat(40) }));
    render(History, props({ repository: currentOnB, workingTree: clean, loadDetail }));
    expect(screen.getByRole("button", { name: /Main work/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("button", { name: /Merge feature\/profiles/ })).not.toHaveAttribute(
      "aria-current",
    );
    expect(loadDetail).toHaveBeenCalledWith("b".repeat(40));
  });

  it("explorer-l-historique CA-35: when the tree becomes clean, the commit of the current branch is selected, not the first of the graph", async () => {
    const view = render(History, props({ repository: currentOnB, workingTree }));
    await view.rerender({ workingTree: clean });
    expect(wipRow_()).toBeNull();
    expect(screen.getByRole("button", { name: /Main work/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("button", { name: /Merge feature\/profiles/ })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("switches repository through the RepoPicker", async () => {
    const p = props();
    render(History, p);
    await fireEvent.click(screen.getByRole("button", { name: /my-repo/ }));
    await fireEvent.click(screen.getByRole("menuitem", { name: /other/ }));
    expect(p.onopen).toHaveBeenCalledWith("/work/other");
  });

  it("shows the error message that names the folder, keeping the commits", () => {
    render(History, props({ error: "notes is not a Git repository." }));
    expect(screen.getByRole("alert")).toHaveTextContent("notes is not a Git repository.");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("explorer-l-historique CA-9: each row has a band in its lane colour, from its node, and no leading trait", () => {
    render(History, props());
    const rows = screen.getAllByRole("listitem");
    const lane = (row: HTMLElement) => row.style.getPropertyValue("--lane");
    expect(rows.map(lane)).toEqual(["var(--lane-1)", "var(--lane-1)", "var(--lane-2)"]);
    for (const row of rows) {
      expect(row.querySelector("[data-band]")).not.toBeNull();
      expect(row.querySelector("[data-band-graph]")).not.toBeNull();
      expect(row.querySelector("[data-trait]")).toBeNull();
    }
    // Deux branches voisines (« Main work » lane 0, « Add profiles » lane 1) : deux couleurs.
    expect(lane(rows[1])).not.toBe(lane(rows[2]));
    // Le tronçon de lane de chaque trait du graphe prend la couleur de sa lane.
    const strokes = [...rows[1].querySelectorAll("svg path")].map((p) =>
      (p as SVGElement).style.getPropertyValue("--lane"),
    );
    expect(strokes).toContain("var(--lane-1)");
    expect(strokes).toContain("var(--lane-2)");
  });

  it("explorer-l-historique CA-12: the node shows circled initials and no avatar image", () => {
    const { container } = render(History, props());
    const row = screen.getAllByRole("listitem")[2];
    const node = row.querySelector("[data-node]") as HTMLElement;
    expect(node).toHaveTextContent("JG");
    expect(node.style.getPropertyValue("--lane")).toBe("var(--lane-2)");
    expect(container.querySelectorAll("img")).toHaveLength(0);
    expect(screen.getAllByRole("listitem")[0].querySelector("[data-node]")).toHaveTextContent("AM");
  });

  it("explorer-l-historique CA-13: author, date and SHA columns are shown, each can be hidden", () => {
    const { unmount } = render(History, props());
    for (const name of ["Author", "Date", "SHA"])
      expect(screen.getByText(name)).toBeInTheDocument();
    const row = screen.getAllByRole("listitem")[0];
    expect(row).toHaveTextContent("aaaaaaa");
    expect(row).not.toHaveTextContent("aaaaaaaa");
    unmount();
    render(History, props({ hiddenColumns: ["date"] }));
    expect(screen.queryByText("Date")).toBeNull();
    expect(screen.getByText("Author")).toBeInTheDocument();
    expect(screen.getByText("SHA")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")[0].querySelector("time")).toBeNull();
  });

  it("explorer-l-historique CA-13: the column headers are a named group, not an empty toolbar", () => {
    render(History, props());
    expect(screen.queryByRole("toolbar")).toBeNull();
    expect(screen.getByRole("group", { name: "Column headers" })).toBeInTheDocument();
  });

  it("explorer-l-historique CA-13: the columns menu lists a disabled checked Commit message and a note", async () => {
    const p = props();
    render(History, p);
    await fireEvent.contextMenu(screen.getByRole("group", { name: "Column headers" }));
    const menu = screen.getByRole("menu");
    const message = within(menu).getByRole("menuitemcheckbox", { name: "Commit message" });
    expect(message).toHaveAttribute("aria-checked", "true");
    expect(message).toHaveAttribute("aria-disabled", "true");
    await fireEvent.click(message);
    expect(p.onhidecolumns).not.toHaveBeenCalled();
    expect(within(menu).getByText("Graph is always shown.")).toBeInTheDocument();
    await fireEvent.click(within(menu).getByRole("menuitemcheckbox", { name: "Date" }));
    expect(p.onhidecolumns).toHaveBeenCalledWith(["date"]);
  });

  it("explorer-l-historique CA-15: dates are relative, the absolute date shows on hover", async () => {
    render(History, props());
    const time = screen.getAllByRole("listitem")[0].querySelector("time") as HTMLElement;
    expect(time.textContent).toMatch(/ ago$/);
    expect(screen.queryByRole("tooltip")).toBeNull();
    await fireEvent.mouseEnter(time);
    const d = new Date(1705310400 * 1000);
    const two = (n: number) => String(n).padStart(2, "0");
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`,
    );
    await fireEvent.mouseLeave(time);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("explorer-l-historique CA-16: a one-line help bar closes the graph", () => {
    render(History, props());
    const hint = screen.getByText(/Click the branch that receives/);
    expect(hint.textContent).toMatch(/right-click/);
    expect(hint.textContent).not.toContain("\n");
    const list = screen.getAllByRole("listitem")[0];
    expect(list.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("only the rows near the viewport exist for a long history", () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({
      ...repository.commits[1],
      id: i.toString(16).padStart(40, "0"),
      summary: `Commit ${i}`,
    }));
    render(History, props({ repository: { ...repository, commits: many } }));
    const rows = screen.getAllByRole("listitem");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThan(100);
    expect(rows[0]).toHaveTextContent("Commit 0");
  });

  it("explorer-l-historique CA-7: every ref is in BranchSidebar and in a RefLabel wired to its commit", () => {
    render(History, props());
    const sidebar = screen.getByRole("navigation", { name: "Branches" });
    expect(within(sidebar).getByText("Local · 2")).toBeInTheDocument();
    expect(within(sidebar).getByText("origin · 2")).toBeInTheDocument();
    expect(within(sidebar).getByText("Tags · 1")).toBeInTheDocument();
    expect(within(sidebar).getByText("Stashes · 1")).toBeInTheDocument();
    // Les noms à chemin sont groupés en dossiers (organiser-l-espace CA-2).
    for (const name of [
      "develop",
      "feature · 1",
      "profiles",
      "spike · 1",
      "gix",
      "v1.1.0",
      "stash@{0}",
    ])
      expect(within(sidebar).getAllByText(name).length).toBeGreaterThan(0);
    expect(within(sidebar).getAllByText("develop")[0].closest(".item")).toHaveAttribute(
      "aria-current",
      "true",
    );
    const rows = screen.getAllByRole("listitem");
    const labels = (row: HTMLElement) =>
      [...row.querySelectorAll("[data-ref]")].map(
        (l) => `${l.textContent?.trim()}:${(l as HTMLElement).dataset.variant}`,
      );
    // Une seule étiquette par ligne (la prioritaire), suivie de « +n » (organiser-l-espace CA-15).
    expect(labels(rows[0])).toEqual(["develop:ahead"]);
    expect(labels(rows[1])).toEqual(["develop:remote"]);
    expect(labels(rows[2])).toEqual(["feature/profiles:synced"]);
    for (const row of rows.slice(0, 3)) {
      expect(row.querySelector("[data-more]")).toHaveTextContent("+1");
      expect(row.querySelector("[data-wire]")).not.toBeNull();
    }
  });

  it("organiser-l-espace CA-15: a row with a single ref shows no +n", () => {
    render(
      History,
      props({
        repository: { ...repository, refs: [ref({ name: "main", target: "b".repeat(40) })] },
      }),
    );
    const row = screen.getAllByRole("listitem")[1];
    expect(row.querySelectorAll("[data-ref]")).toHaveLength(1);
    expect(row.querySelector("[data-more]")).toBeNull();
  });

  it("organiser-l-espace CA-16: hovering or focusing the refs cell floats every label of the row, whole, over the graph", async () => {
    render(History, props());
    const row = screen.getAllByRole("listitem")[0];
    const cell = row.querySelector("[data-labels]") as HTMLElement;
    expect(row.querySelector("[data-floating]")).toBeNull();
    await fireEvent.mouseEnter(cell);
    const floating = row.querySelector("[data-floating]") as HTMLElement;
    expect(
      [...floating.querySelectorAll("[data-ref]")].map(
        (l) => `${l.textContent?.trim()}:${(l as HTMLElement).dataset.variant}`,
      ),
    ).toEqual(["develop:ahead", "v1.1.0:tag"]);
    await fireEvent.mouseLeave(cell);
    expect(row.querySelector("[data-floating]")).toBeNull();
    await fireEvent.focusIn(cell);
    expect(row.querySelector("[data-floating]")).not.toBeNull();
    await fireEvent.focusOut(cell);
    expect(row.querySelector("[data-floating]")).toBeNull();
  });

  it("organiser-l-espace CA-16: a floating label reports a double-click and a right-click on its own ref", async () => {
    const onrefdblclick = vi.fn();
    const onrefcontextmenu = vi.fn();
    render(History, props({ onrefdblclick, onrefcontextmenu }));
    const row = screen.getAllByRole("listitem")[0];
    await fireEvent.mouseEnter(row.querySelector("[data-labels]") as HTMLElement);
    const tag = within(row.querySelector("[data-floating]") as HTMLElement).getByText("v1.1.0");
    await fireEvent.dblClick(tag);
    await fireEvent.contextMenu(tag);
    expect(onrefdblclick).toHaveBeenCalledWith("v1.1.0");
    expect(onrefcontextmenu).toHaveBeenCalledWith("v1.1.0", expect.any(MouseEvent));
  });

  it("integrer-une-branche CA-1: a click on a label (column or floating) and on a panel branch reaches onrefclick", async () => {
    const onrefclick = vi.fn();
    render(History, props({ onrefclick }));
    const row = screen.getAllByRole("listitem")[0];
    await fireEvent.mouseEnter(row.querySelector("[data-labels]") as HTMLElement);
    const tag = within(row.querySelector("[data-floating]") as HTMLElement).getByText("v1.1.0");
    await fireEvent.click(tag);
    expect(onrefclick).toHaveBeenCalledWith("v1.1.0");
    const nav = screen.getByRole("navigation", { name: "Branches" });
    await fireEvent.click(within(nav).getAllByRole("button", { name: "develop" })[0]);
    expect(onrefclick).toHaveBeenLastCalledWith("develop");
  });

  it("organiser-l-espace CA-18: the author name has a tooltip with the address, on hover and on keyboard focus", async () => {
    const olivier = {
      ...repository.commits[0],
      author: "Valérie Olivier",
      authorEmail: "v.olivier@pro-company.fr",
      merge: false,
    };
    render(History, props({ repository: { ...repository, commits: [olivier] } }));
    const author = screen.getByText("Valérie Olivier");
    expect(author).toHaveAttribute("tabindex", "0");
    expect(screen.queryByRole("tooltip")).toBeNull();
    await fireEvent.mouseEnter(author);
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "Valérie Olivier <v.olivier@pro-company.fr>",
    );
    await fireEvent.mouseLeave(author);
    expect(screen.queryByRole("tooltip")).toBeNull();
    await fireEvent.focus(author);
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "Valérie Olivier <v.olivier@pro-company.fr>",
    );
    await fireEvent.blur(author);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("explorer-l-historique CA-8: a local branch and its remote on the same commit make one label with both icons", () => {
    const withRemote = [
      ...refs,
      ref({ name: "origin/feature/profiles", kind: "remote", target: "c".repeat(40) }),
    ];
    render(History, props({ repository: { ...repository, refs: withRemote } }));
    const row = screen.getAllByRole("listitem")[2];
    const labels = [...row.querySelectorAll<HTMLElement>("[data-ref]")];
    expect(labels.map((l) => l.textContent?.trim())).toEqual(["feature/profiles"]);
    const icons = (l: HTMLElement) =>
      [...l.querySelectorAll<HTMLElement>("[data-icon]")].map((i) => i.dataset.icon);
    expect(icons(labels[0])).toEqual(["local", "remote"]);
    expect(row.querySelector("[data-more]")).toHaveTextContent("+1");
  });

  it("explorer-l-historique CA-8: an untracked local branch and the remote of the same name on its commit make one label", () => {
    const withRemote = [
      ref({ name: "feature/profiles", target: "c".repeat(40) }),
      ref({ name: "origin/feature/profiles", kind: "remote", target: "c".repeat(40) }),
    ];
    render(History, props({ repository: { ...repository, refs: withRemote } }));
    const labels = [
      ...screen.getAllByRole("listitem")[2].querySelectorAll<HTMLElement>("[data-ref]"),
    ];
    expect(labels.map((l) => l.textContent?.trim())).toEqual(["feature/profiles"]);
    expect(labels[0].querySelectorAll("[data-icon]")).toHaveLength(2);
  });

  it("explorer-l-historique CA-7: a ref older than the commit limit stays in BranchSidebar and has no label in the graph", () => {
    // Au-delà de la limite de 10 000 commits, la ref désigne un commit absent de `commits`.
    const older = [...refs, ref({ name: "ancient", target: "f".repeat(40) })];
    render(History, props({ repository: { ...repository, refs: older } }));
    const sidebar = screen.getByRole("navigation", { name: "Branches" });
    expect(within(sidebar).getByText("ancient")).toBeInTheDocument();
    expect(within(sidebar).getByText("Local · 3")).toBeInTheDocument();
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    const labels = rows.flatMap((r) => [...r.querySelectorAll("[data-ref]")]);
    expect(labels.some((l) => l.textContent?.includes("ancient"))).toBe(false);
  });

  it("explorer-l-historique CA-10: row 1 of the Toolbar shows « ↑2 ↓3 » without hover, between FetchStatus and ProfileBadge, then ThemeSwitch, and Push has no number", () => {
    render(
      History,
      props({
        repository: { ...repository, profile: attached },
        lastFetched: Math.floor(Date.now() / 1000) - 120,
      }),
    );
    const group = screen.getByRole("group", { name: "Ahead and behind" });
    expect(group).toHaveTextContent(/^↑2\s*↓3$/);
    expect(within(group).getByLabelText("2 commits ahead")).toBeInTheDocument();
    expect(within(group).getByLabelText("3 commits behind")).toBeInTheDocument();
    const row1 = document.querySelector(".row1") as HTMLElement;
    expect(row1.contains(group)).toBe(true);
    const fetched = row1.querySelector(".fetch-status") as HTMLElement;
    const badge = screen.getByRole("button", { name: "Work" });
    const theme = screen.getByRole("radiogroup", { name: "Theme" });
    const follows = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(fetched).not.toBeNull();
    expect(follows(fetched, group)).toBe(true);
    expect(follows(group, badge)).toBe(true);
    expect(follows(badge, theme)).toBe(true);
    // Ligne 2 : aucun de ces nombres sur Push.
    const row2 = document.querySelector(".row2") as HTMLElement;
    expect(row2.contains(group)).toBe(false);
    expect(screen.getByRole("button", { name: "Push" }).textContent).not.toMatch(/\d/);
  });

  it("explorer-l-historique CA-10: a current branch without tracking shows no counters", () => {
    const untracked = refs.map((r) =>
      r.current ? { ...r, upstream: null, ahead: 0, behind: 0 } : r,
    );
    render(History, props({ repository: { ...repository, refs: untracked } }));
    expect(screen.queryByRole("group", { name: "Ahead and behind" })).toBeNull();
  });

  it("explorer-l-historique CA-11: a current branch without tracking shows Not published instead of the counter, and PushButton stays active", async () => {
    const untracked = refs.map((r) =>
      r.current ? { ...r, upstream: null, ahead: 0, behind: 0 } : r,
    );
    const onpush = vi.fn();
    render(
      History,
      props({ repository: { ...repository, refs: untracked, profile: attached }, onpush }),
    );
    // L'en-tête, pas la barre latérale (qui l'affiche aussi sur la ligne de toute locale sans suivi).
    const header = document.querySelector("header") as HTMLElement;
    expect(within(header).getByText("Not published")).toBeVisible();
    expect(screen.queryByRole("group", { name: "Ahead and behind" })).toBeNull();
    expect(screen.queryByText(/↑|↓/)).toBeNull();
    const push = screen.getByRole("button", { name: "Push" });
    expect(push).toHaveAttribute("aria-disabled", "false");
    await fireEvent.click(push);
    expect(onpush).toHaveBeenCalledTimes(1);
  });

  it("explorer-l-historique CA-11: a tracked branch shows no Not published, both numbers stay visible and PushButton counts the commits ahead", async () => {
    const onpush = vi.fn();
    render(History, props({ repository: { ...repository, profile: attached }, onpush }));
    expect(
      within(document.querySelector("header") as HTMLElement).queryByText("Not published"),
    ).toBeNull();
    const group = screen.getByRole("group", { name: "Ahead and behind" });
    expect(within(group).getByLabelText("2 commits ahead")).toBeVisible();
    expect(within(group).getByLabelText("3 commits behind")).toBeVisible();
    await fireEvent.click(screen.getByRole("button", { name: "Push" }));
    expect(onpush).toHaveBeenCalledTimes(1);
  });

  it("synchroniser CA-13: without any origin/… ref (origin may exist, never fetched), an unpublished branch keeps an active PushButton", async () => {
    const noOriginRef = refs
      .filter((r) => r.kind !== "remote")
      .map((r) => (r.current ? { ...r, upstream: null, ahead: 0, behind: 0 } : r));
    const onpush = vi.fn();
    render(
      History,
      props({ repository: { ...repository, refs: noOriginRef, profile: attached }, onpush }),
    );
    const push = screen.getByRole("button", { name: "Push" });
    expect(push).toHaveAttribute("aria-disabled", "false");
    expect(screen.queryByText("No origin remote.")).toBeNull();
    await fireEvent.click(push);
    expect(onpush).toHaveBeenCalledTimes(1);
  });

  it("proteger-l-identite CA-13, CA-19: without profile PushButton is blocked with « No profile » and a click pushes nothing", async () => {
    const onpush = vi.fn();
    render(History, props({ repository: { ...repository, profile: null }, onpush }));
    const push = screen.getByRole("button", { name: "Push" });
    expect(push).toHaveAttribute("aria-disabled", "true");
    await fireEvent.focus(push);
    expect(push).toHaveAccessibleDescription("No profile");
    await fireEvent.click(push);
    expect(onpush).not.toHaveBeenCalled();
  });

  it("proteger-l-identite CA-19: with an identity mismatch PushButton is blocked with the reason of Commit and a click pushes nothing", async () => {
    const onpush = vi.fn();
    const blocked = {
      profileName: "Work",
      path: "/tmp/my-repo",
      origin: { kind: "manual" as const },
      rows: [],
    };
    render(
      History,
      props({
        repository: { ...repository, profile: { ...attached, conform: false } },
        blocked,
        onpush,
      }),
    );
    const push = screen.getByRole("button", { name: "Push" });
    expect(push).toHaveAttribute("aria-disabled", "true");
    await fireEvent.focus(push);
    expect(push).toHaveAccessibleDescription("Identity does not match profile Work.");
    await fireEvent.click(push);
    expect(onpush).not.toHaveBeenCalled();
  });

  it("synchroniser CA-19: the busy state reaches PushButton, which keeps its label and never says Force push", () => {
    render(History, props({ pushing: true }));
    expect(screen.getByRole("button", { name: "Push" })).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText(/force push/i)).toBeNull();
  });

  it("explorer-l-historique CA-24: clicking a commit opens CommitDetail on its data", async () => {
    const p = props();
    render(History, p);
    expect(screen.queryByRole("region", { name: "Commit detail" })).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: /Main work/ }));
    const panel = await screen.findByRole("region", { name: "Commit detail" });
    expect(p.loadDetail).toHaveBeenCalledWith("b".repeat(40));
    expect(panel).toHaveTextContent("Bob Durand");
    expect(panel).toHaveTextContent("Signed");
    expect(panel).toHaveTextContent("main.txt");
    expect(screen.getByRole("button", { name: /Main work/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  describe("commits to push (J-13)", () => {
    const ahead2 = {
      ...repository,
      refs: repository.refs.map((r) =>
        r.current ? { ...r, upstream: "origin/main", ahead: 2, behind: 0 } : r,
      ),
    };
    const reason = "1 of 2 commits authored as jag@perso.fr. Profile Work expects jag@work.fr.";
    const pushCheck = {
      profileName: "Work",
      reason,
      commits: [
        {
          id: "a".repeat(40),
          shortId: "aaaaaaa",
          summary: "Merge feature/profiles",
          fault: "author",
        },
        { id: "b".repeat(40), shortId: "bbbbbbb", summary: "Main work", fault: null },
      ],
    } as const;
    const marks = (container: HTMLElement) =>
      [...container.querySelectorAll("[data-fault]")].map((n) => n.getAttribute("data-fault"));

    it("proteger-l-identite CA-20: a faulty commit to push blocks PushButton « Push » with the reason as tooltip, without list nor line", async () => {
      const { container } = render(
        History,
        props({ repository: { ...ahead2, profile: attached }, pushCheck, blocked: null }),
      );
      const button = screen.getByRole("button", { name: "Push" });
      expect(button).toHaveAttribute("aria-disabled", "true");
      await fireEvent.focus(button);
      expect(button).toHaveAccessibleDescription(reason);
      expect(screen.queryByRole("list", { name: "Commits to push" })).toBeNull();
      expect(container.querySelector("#push-reason")).toBeNull();
      expect(screen.getAllByText(reason)).toHaveLength(1);
      expect(screen.getByText(reason)).toHaveAttribute("role", "tooltip");
    });

    it("proteger-l-identite CA-23: only the faulty node carries a mark naming the field, readable without colour", () => {
      const { container } = render(
        History,
        props({ repository: { ...ahead2, profile: attached }, pushCheck }),
      );
      expect(marks(container)).toEqual(["author"]);
      const mark = container.querySelector("[data-node] [data-fault]") as HTMLElement;
      expect(mark).toHaveTextContent("✕");
      expect(mark).toHaveAccessibleName("✕ author");
      // La ligne du commit fautif dit le champ en toutes lettres ; les autres lignes ne disent rien.
      const row = screen.getByRole("button", { name: /Merge feature\/profiles/ }).closest(".row");
      expect(row).toHaveTextContent("✕ author");
      const other = screen.getByRole("button", { name: /Main work/ }).closest(".row");
      expect(other).not.toHaveTextContent("✕");
    });

    it("proteger-l-identite CA-23: a committer fault is marked ✕ committer, a colleague or an already pushed commit is not", () => {
      const committerCheck = {
        ...pushCheck,
        commits: [
          { ...pushCheck.commits[0], fault: "committer" },
          // « Add profiles » (collègue, déjà poussé) n'est pas dans la liste des commits à pousser.
          { ...pushCheck.commits[1], fault: null },
        ],
      } as const;
      const { container } = render(
        History,
        props({ repository: { ...ahead2, profile: attached }, pushCheck: committerCheck }),
      );
      expect(marks(container)).toEqual(["committer"]);
      expect(
        screen.getByRole("button", { name: /Merge feature\/profiles/ }).closest(".row"),
      ).toHaveTextContent("✕ committer");
      expect(
        screen.getByRole("button", { name: /Add profiles/ }).closest(".row"),
      ).not.toHaveTextContent("✕");
    });

    it("proteger-l-identite CA-22: without faulty commit, no mark and Push stays available", () => {
      const clean = {
        ...pushCheck,
        reason: null,
        commits: pushCheck.commits.map((c) => ({ ...c, fault: null })),
      };
      const { container } = render(
        History,
        props({ repository: { ...ahead2, profile: attached }, pushCheck: clean }),
      );
      expect(marks(container)).toEqual([]);
      expect(screen.getByRole("button", { name: "Push" })).toHaveAttribute(
        "aria-disabled",
        "false",
      );
    });

    it("proteger-l-identite CA-9, CA-24: « Fix commit identity » is in the menu of ProfileBadge, not in PushButton, asks the fix once, and is absent without faulty commit", async () => {
      const onfixcommits = vi.fn();
      const { unmount } = render(
        History,
        props({ repository: { ...ahead2, profile: attached }, pushCheck, onfixcommits }),
      );
      expect(screen.queryByRole("button", { name: "Fix commit identity" })).toBeNull();
      await fireEvent.click(screen.getByRole("button", { name: "Work" }));
      await fireEvent.click(screen.getByRole("menuitem", { name: "Fix commit identity" }));
      expect(onfixcommits).toHaveBeenCalledTimes(1);
      unmount();
      render(
        History,
        props({
          repository: { ...ahead2, profile: attached },
          pushCheck: { ...pushCheck, reason: null },
          onfixcommits,
        }),
      );
      await fireEvent.click(screen.getByRole("button", { name: "Work" }));
      expect(screen.queryByRole("menuitem", { name: "Fix commit identity" })).toBeNull();
    });

    it("proteger-l-identite CA-25: after the fix (no fault read), the marks of the graph are gone and Push is available", () => {
      const fixed = {
        ...pushCheck,
        reason: null,
        commits: pushCheck.commits.map((c) => ({ ...c, fault: null })),
      };
      const { container } = render(
        History,
        props({ repository: { ...ahead2, profile: attached }, pushCheck: fixed }),
      );
      expect(marks(container)).toEqual([]);
      expect(screen.queryByRole("button", { name: /Fix commit identity/ })).toBeNull();
      expect(screen.queryByText(/force push/i)).toBeNull();
    });
  });

  describe("tag creation (J-3)", () => {
    const field = () => screen.getByRole("textbox", { name: "Tag name" });
    const note = () => screen.getByRole("textbox", { name: "Tag message (optional)" });
    const type = (value: string) => fireEvent.input(field(), { target: { value } });
    const rows = () => screen.getAllByRole("listitem");
    const input = { commit: "b".repeat(40) };

    it("synchroniser CA-23: an input requested by the menu of a commit opens the name and the optional message on that commit", () => {
      render(History, props({ tagInput: input }));
      expect(within(rows()[1]).getByRole("textbox", { name: "Tag name" })).toHaveFocus();
      expect(
        within(rows()[1]).getByRole("textbox", { name: "Tag message (optional)" }),
      ).toBeVisible();
    });

    it("synchroniser CA-23: Enter without a message creates the tag on the commit with an empty message and closes", async () => {
      const oncreatetag = vi.fn();
      const checkTagName = vi.fn(async () => "valid" as const);
      render(History, props({ tagInput: input, oncreatetag, checkTagName }));
      await type("v1.2.0");
      await fireEvent.keyDown(field(), { key: "Enter" });
      await vi.waitFor(() => expect(oncreatetag).toHaveBeenCalledTimes(1));
      expect(oncreatetag).toHaveBeenCalledWith("v1.2.0", "b".repeat(40), "");
      expect(checkTagName).toHaveBeenCalledWith("v1.2.0");
      expect(screen.queryByRole("textbox", { name: "Tag name" })).toBeNull();
    });

    it("synchroniser CA-23: Enter with a message passes it with the name and the commit", async () => {
      const oncreatetag = vi.fn();
      render(History, props({ tagInput: input, oncreatetag }));
      await type("v1.2.0");
      await fireEvent.input(note(), { target: { value: "Release 1.2.0" } });
      await fireEvent.keyDown(note(), { key: "Enter" });
      await vi.waitFor(() =>
        expect(oncreatetag).toHaveBeenCalledWith("v1.2.0", "b".repeat(40), "Release 1.2.0"),
      );
    });

    it("synchroniser CA-23: a name already taken shows « Tag v1.1.0 already exists. » and Enter creates nothing", async () => {
      const oncreatetag = vi.fn();
      const checkTagName = vi.fn(async () => "valid" as const);
      render(History, props({ tagInput: input, oncreatetag, checkTagName }));
      await type("v1.1.0");
      expect(screen.getByRole("alert")).toHaveTextContent("Tag v1.1.0 already exists.");
      await fireEvent.keyDown(field(), { key: "Enter" });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(oncreatetag).not.toHaveBeenCalled();
      expect(field()).toBeInTheDocument();
    });

    it("synchroniser CA-23: a name refused by Git shows « Invalid tag name. » and Enter creates nothing", async () => {
      const oncreatetag = vi.fn();
      const checkTagName = vi.fn(async () => "invalid" as const);
      render(History, props({ tagInput: input, oncreatetag, checkTagName }));
      await type("v 1");
      expect(await screen.findByRole("alert")).toHaveTextContent("Invalid tag name.");
      await fireEvent.keyDown(field(), { key: "Enter" });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(oncreatetag).not.toHaveBeenCalled();
    });

    it("synchroniser CA-23: Escape closes the input without creating, and the focus returns to the commit row", async () => {
      const oncreatetag = vi.fn();
      render(History, props({ tagInput: input, oncreatetag }));
      await type("v1.2.0");
      await fireEvent.keyDown(field(), { key: "Escape" });
      expect(screen.queryByRole("textbox", { name: "Tag name" })).toBeNull();
      expect(oncreatetag).not.toHaveBeenCalled();
      expect(document.querySelector(`[data-commit="${"b".repeat(40)}"]`)).toHaveFocus();
    });
  });

  describe("branch creation (J-16)", () => {
    const tip = "a".repeat(40);
    const field = () => screen.getByRole("textbox", { name: "Branch name" });
    const type = (value: string) => fireEvent.input(field(), { target: { value } });
    const rows = () => screen.getAllByRole("listitem");

    it("gerer-les-branches CA-8: Branch puts an input in place of the label of the tip of the current branch, then Enter creates the branch there", async () => {
      const oncreatebranch = vi.fn();
      const checkBranchName = vi.fn(async () => "valid" as const);
      render(History, props({ oncreatebranch, checkBranchName }));
      expect(within(rows()[0]).getByText("develop")).toBeInTheDocument();
      await fireEvent.click(screen.getByRole("button", { name: "Branch" }));
      expect(within(rows()[0]).getByRole("textbox", { name: "Branch name" })).toHaveFocus();
      expect(within(rows()[0]).queryByText("develop")).toBeNull();
      await type("feature/graph");
      await fireEvent.keyDown(field(), { key: "Enter" });
      await vi.waitFor(() => expect(oncreatebranch).toHaveBeenCalledTimes(1));
      expect(oncreatebranch).toHaveBeenCalledWith("feature/graph", tip);
      expect(checkBranchName).toHaveBeenCalledWith("feature/graph");
      expect(screen.queryByRole("textbox", { name: "Branch name" })).toBeNull();
    });

    it("gerer-les-branches CA-9: the right-click and Maj+F10 on a commit ask for its menu, the right-click of a label does not", async () => {
      const oncommitcontextmenu = vi.fn();
      const onrefcontextmenu = vi.fn();
      render(History, props({ oncommitcontextmenu, onrefcontextmenu }));
      await fireEvent.contextMenu(rows()[1]);
      expect(oncommitcontextmenu).toHaveBeenCalledTimes(1);
      expect(oncommitcontextmenu.mock.calls[0][0]).toBe("b".repeat(40));
      await fireEvent.keyDown(within(rows()[1]).getByRole("button", { name: /Main work/ }), {
        key: "F10",
        shiftKey: true,
      });
      expect(oncommitcontextmenu).toHaveBeenCalledTimes(2);
      expect(oncommitcontextmenu.mock.calls[1][0]).toBe("b".repeat(40));
      await fireEvent.contextMenu(within(rows()[0]).getByText("develop"));
      expect(onrefcontextmenu).toHaveBeenCalledTimes(1);
      expect(oncommitcontextmenu).toHaveBeenCalledTimes(2);
    });

    it("gerer-les-branches CA-9: Create branch here of CommitDetail opens the input on that commit and Enter creates the branch on it", async () => {
      const oncreatebranch = vi.fn();
      render(History, props({ oncreatebranch }));
      await fireEvent.click(screen.getByRole("button", { name: /Main work/ }));
      await fireEvent.click(await screen.findByRole("button", { name: "Create branch here" }));
      expect(within(rows()[1]).getByRole("textbox", { name: "Branch name" })).toBeInTheDocument();
      await type("fix/graph");
      await fireEvent.keyDown(field(), { key: "Enter" });
      await vi.waitFor(() =>
        expect(oncreatebranch).toHaveBeenCalledWith("fix/graph", "b".repeat(40)),
      );
    });

    it("gerer-les-branches CA-9: an input requested from outside (menu of a commit) opens on that commit", () => {
      render(History, props({ branchInput: { commit: "c".repeat(40), source: "row" } }));
      expect(within(rows()[2]).getByRole("textbox", { name: "Branch name" })).toBeInTheDocument();
    });

    it("gerer-les-branches CA-10: a name of a local branch shows « Branch develop already exists. » at once and Enter creates nothing", async () => {
      const oncreatebranch = vi.fn();
      const checkBranchName = vi.fn(async () => "valid" as const);
      render(History, props({ oncreatebranch, checkBranchName }));
      await fireEvent.click(screen.getByRole("button", { name: "Branch" }));
      await type("develop");
      expect(screen.getByRole("alert")).toHaveTextContent("Branch develop already exists.");
      await fireEvent.keyDown(field(), { key: "Enter" });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(oncreatebranch).not.toHaveBeenCalled();
      expect(field()).toBeInTheDocument();
    });

    it("gerer-les-branches CA-10: a name refused by Git shows « Invalid branch name. », Enter creates nothing, a valid name clears it", async () => {
      const oncreatebranch = vi.fn();
      const checkBranchName = vi.fn(async (name: string) =>
        name.includes(" ") || name.includes("..") ? ("invalid" as const) : ("valid" as const),
      );
      render(History, props({ oncreatebranch, checkBranchName }));
      await fireEvent.click(screen.getByRole("button", { name: "Branch" }));
      for (const name of ["feature graph", "feature..x"]) {
        await type(name);
        expect(await screen.findByRole("alert")).toHaveTextContent("Invalid branch name.");
        await fireEvent.keyDown(field(), { key: "Enter" });
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(oncreatebranch).not.toHaveBeenCalled();
        expect(field()).toBeInTheDocument();
      }
      await type("feature/graph");
      await vi.waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    });

    it("gerer-les-branches CA-10: Enter checks the name again, so a name still being checked never slips through", async () => {
      const oncreatebranch = vi.fn();
      const checkBranchName = vi.fn(async () => "invalid" as const);
      render(History, props({ oncreatebranch, checkBranchName }));
      await fireEvent.click(screen.getByRole("button", { name: "Branch" }));
      await type("x y");
      await fireEvent.keyDown(field(), { key: "Enter" });
      await vi.waitFor(() =>
        expect(screen.getByRole("alert")).toHaveTextContent("Invalid branch name."),
      );
      expect(oncreatebranch).not.toHaveBeenCalled();
    });

    it("gerer-les-branches CA-11: Escape closes the input, creates nothing and gives the focus back to Branch", async () => {
      const oncreatebranch = vi.fn();
      render(History, props({ oncreatebranch }));
      const button = screen.getByRole("button", { name: "Branch" });
      await fireEvent.click(button);
      await type("feature/graph");
      await fireEvent.keyDown(field(), { key: "Escape" });
      expect(screen.queryByRole("textbox", { name: "Branch name" })).toBeNull();
      expect(oncreatebranch).not.toHaveBeenCalled();
      expect(button).toHaveFocus();
      expect(within(rows()[0]).getByText("develop")).toBeInTheDocument();
    });
  });

  describe("branch rename (J-16)", () => {
    const field = () => screen.getByRole("textbox", { name: "Branch name" });
    const type = (value: string) => fireEvent.input(field(), { target: { value } });
    const rows = () => screen.getAllByRole("listitem");
    const rename = { rename: "feature/profiles" };

    it("gerer-les-branches CA-12: Rename opened on a branch puts the input, filled with its name, in place of its label in the graph, then Enter renames", async () => {
      const onrenamebranch = vi.fn();
      const checkBranchName = vi.fn(async () => "valid" as const);
      render(History, props({ branchInput: rename, onrenamebranch, checkBranchName }));
      expect(within(rows()[2]).getByRole("textbox", { name: "Branch name" })).toHaveFocus();
      expect(field()).toHaveValue("feature/profiles");
      await type("feature/lanes");
      await fireEvent.keyDown(field(), { key: "Enter" });
      await vi.waitFor(() => expect(onrenamebranch).toHaveBeenCalledTimes(1));
      expect(onrenamebranch).toHaveBeenCalledWith("feature/profiles", "feature/lanes");
      expect(checkBranchName).toHaveBeenCalledWith("feature/lanes");
      expect(screen.queryByRole("textbox", { name: "Branch name" })).toBeNull();
    });

    it("gerer-les-branches CA-12: from BranchSidebar the input takes the place of the row of the branch, not the graph label", async () => {
      const onrenamebranch = vi.fn();
      render(
        History,
        props({ branchInput: { rename: "feature/profiles", source: "sidebar" }, onrenamebranch }),
      );
      const sidebar = screen.getByRole("navigation", { name: "Branches" });
      expect(within(sidebar).getByRole("textbox", { name: "Branch name" })).toHaveFocus();
      expect(screen.getAllByRole("textbox", { name: "Branch name" })).toHaveLength(1);
      await type("feature/lanes");
      await fireEvent.keyDown(field(), { key: "Enter" });
      await vi.waitFor(() =>
        expect(onrenamebranch).toHaveBeenCalledWith("feature/profiles", "feature/lanes"),
      );
    });

    it("gerer-les-branches CA-10: a taken name shows « Branch develop already exists. », the current name too, and Enter renames nothing", async () => {
      const onrenamebranch = vi.fn();
      render(History, props({ branchInput: rename, onrenamebranch }));
      await type("develop");
      expect(await screen.findByRole("alert")).toHaveTextContent("Branch develop already exists.");
      await fireEvent.keyDown(field(), { key: "Enter" });
      await type("feature/profiles");
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Branch feature/profiles already exists.",
      );
      await fireEvent.keyDown(field(), { key: "Enter" });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(onrenamebranch).not.toHaveBeenCalled();
      expect(field()).toBeInTheDocument();
    });

    it("gerer-les-branches CA-10: a name refused by Git shows « Invalid branch name. » and Enter renames nothing", async () => {
      const onrenamebranch = vi.fn();
      const checkBranchName = vi.fn(async () => "invalid" as const);
      render(History, props({ branchInput: rename, onrenamebranch, checkBranchName }));
      await type("feature graph");
      expect(await screen.findByRole("alert")).toHaveTextContent("Invalid branch name.");
      await fireEvent.keyDown(field(), { key: "Enter" });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(onrenamebranch).not.toHaveBeenCalled();
    });

    it("gerer-les-branches CA-11: Escape closes the input, renames nothing and gives the focus back to the branch row of the graph", async () => {
      const onrenamebranch = vi.fn();
      render(History, props({ branchInput: rename, onrenamebranch }));
      await type("feature/lanes");
      await fireEvent.keyDown(field(), { key: "Escape" });
      expect(screen.queryByRole("textbox", { name: "Branch name" })).toBeNull();
      expect(onrenamebranch).not.toHaveBeenCalled();
      expect(document.querySelector(`[data-commit="${"c".repeat(40)}"]`)).toHaveFocus();
      expect(within(rows()[2]).getByText("feature/profiles")).toBeInTheDocument();
    });
  });

  it("explorer-l-historique CA-25: a merge commit opens the merge variant", async () => {
    const loadDetail = vi.fn(async () => detail({ parents: ["b".repeat(40), "c".repeat(40)] }));
    render(History, props({ loadDetail }));
    await fireEvent.click(screen.getByRole("button", { name: /Merge feature\/profiles/ }));
    const panel = await screen.findByRole("region", { name: "Commit detail" });
    await vi.waitFor(() => expect(panel).toHaveAttribute("data-variant", "merge"));
  });

  describe("search (J-5)", () => {
    /** Le dépôt sans stash : `b` (« Main work ») est aussi la cible du stash de `repository`. */
    const noStash = { ...repository, refs: refs.filter((r) => r.kind !== "stash") };
    const A = "a".repeat(40);
    const B = "b".repeat(40);
    const C = "c".repeat(40);

    const box = () => screen.getByRole("searchbox", { name: "Search history" });
    const count = () => document.querySelector("[data-search-count]") as HTMLElement;
    const search = (text: string) => fireEvent.input(box(), { target: { value: text } });
    const commitRows = () => document.querySelectorAll("[data-commit]");
    const matched = () =>
      screen
        .getAllByRole("listitem")
        .filter((row) => row.hasAttribute("data-match"))
        .map((row) => row.textContent);
    const selectedSummary = () =>
      screen
        .getAllByRole("button")
        .find((b) => b.getAttribute("aria-current") === "true" && b.hasAttribute("data-commit"));

    it("explorer-l-historique CA-17: Cmd+F gives the focus to SearchBox", async () => {
      render(History, props());
      expect(box()).not.toHaveFocus();
      await fireEvent.keyDown(document.body, { key: "f", metaKey: true });
      expect(box()).toHaveFocus();
    });

    it.each(["windows", "linux"] as const)(
      "distribuer-et-mettre-a-jour CA-3: on %s Ctrl+F gives the focus to SearchBox, Cmd+F does not",
      async (os) => {
        setOsForTests(os);
        try {
          render(History, props());
          expect(document.querySelector("kbd")).toHaveTextContent("Ctrl+F");
          await fireEvent.keyDown(document.body, { key: "f", metaKey: true });
          expect(box()).not.toHaveFocus();
          await fireEvent.keyDown(document.body, { key: "f", ctrlKey: true });
          expect(box()).toHaveFocus();
        } finally {
          setOsForTests(null);
        }
      },
    );

    it("distribuer-et-mettre-a-jour CA-3: on macOS Ctrl+F alone does not take the focus", async () => {
      setOsForTests("macos");
      try {
        render(History, props());
        await fireEvent.keyDown(document.body, { key: "f", ctrlKey: true });
        expect(box()).not.toHaveFocus();
      } finally {
        setOsForTests(null);
      }
    });

    it("explorer-l-historique CA-17: a plain F does not take the focus", async () => {
      render(History, props());
      await fireEvent.keyDown(document.body, { key: "f" });
      expect(box()).not.toHaveFocus();
    });

    it("explorer-l-historique CA-18: matching rows are highlighted, case ignored, the counter reads « 1 / n »", async () => {
      render(History, props({ repository: noStash }));
      await search("PROFILES");
      await vi.waitFor(() => expect(count()).toHaveTextContent("1 / 2"));
      expect(matched()).toHaveLength(2);
      expect(matched()[0]).toContain("Merge feature/profiles");
      expect(matched()[1]).toContain("Add profiles");
    });

    it("explorer-l-historique CA-72: the search reads the raw message, :bug: finds the commit shown with its emoji", async () => {
      const [first, ...others] = noStash.commits;
      const commits = [{ ...first, summary: ":bug: fix the token check" }, ...others];
      render(History, props({ repository: { ...noStash, commits } }));
      await search(":bug:");
      await vi.waitFor(() => expect(count()).toHaveTextContent("1 / 1"));
      expect(matched()).toHaveLength(1);
      expect(matched()[0]).toContain("🐛 fix the token check");
    });

    it("explorer-l-historique CA-18: author name and SHA are searched too", async () => {
      render(History, props({ repository: noStash }));
      await search("bob durand");
      await vi.waitFor(() => expect(count()).toHaveTextContent("1 / 1"));
      expect(matched()).toHaveLength(1);
      expect(matched()[0]).toContain("Main work");
    });

    it("explorer-l-historique CA-18: a commit found only by its description is highlighted too", async () => {
      const searchMessages = vi.fn(async () => [C]);
      render(History, props({ repository: noStash, searchMessages }));
      await search("body words");
      await vi.waitFor(() => expect(count()).toHaveTextContent("1 / 1"));
      expect(searchMessages).toHaveBeenCalledWith("body words");
      expect(matched()).toHaveLength(1);
      expect(matched()[0]).toContain("Add profiles");
    });

    it("explorer-l-historique CA-18: a failing description search leaves the other matches", async () => {
      const searchMessages = vi.fn(async () => Promise.reject("boom"));
      render(History, props({ repository: noStash, searchMessages }));
      await search("profiles");
      await vi.waitFor(() => expect(count()).toHaveTextContent("1 / 2"));
    });

    it("explorer-l-historique CA-18: a stash line is never a result", async () => {
      render(History, props());
      await search("Main work");
      await vi.waitFor(() => expect(count()).toHaveTextContent("No results"));
      expect(matched()).toEqual([]);
    });

    it("explorer-l-historique CA-19: Enter selects the next result, Shift+Enter the previous, the counter follows", async () => {
      const p = props({ repository: noStash });
      render(History, p);
      await search("profiles");
      await vi.waitFor(() => expect(count()).toHaveTextContent("1 / 2"));
      expect(selectedSummary()).toHaveTextContent("Merge feature/profiles");
      await fireEvent.keyDown(box(), { key: "Enter" });
      expect(count()).toHaveTextContent("2 / 2");
      expect(selectedSummary()).toHaveTextContent("Add profiles");
      expect(p.loadDetail).toHaveBeenLastCalledWith(C);
      await fireEvent.keyDown(box(), { key: "Enter", shiftKey: true });
      expect(count()).toHaveTextContent("1 / 2");
      expect(selectedSummary()).toHaveTextContent("Merge feature/profiles");
      expect(p.loadDetail).toHaveBeenLastCalledWith(A);
    });

    it("explorer-l-historique CA-19: Enter steps from the selected commit when it is a result, not from the last search position", async () => {
      render(History, props({ repository: noStash }));
      await search("profiles");
      await vi.waitFor(() => expect(count()).toHaveTextContent("1 / 2"));
      const row = screen
        .getAllByRole("button")
        .find((b) => b.hasAttribute("data-commit") && b.textContent?.includes("Add profiles"));
      await fireEvent.click(row as HTMLElement);
      await vi.waitFor(() => expect(selectedSummary()).toHaveTextContent("Add profiles"));
      await fireEvent.keyDown(box(), { key: "Enter" });
      expect(count()).toHaveTextContent("1 / 2");
      expect(selectedSummary()).toHaveTextContent("Merge feature/profiles");
    });

    it("explorer-l-historique CA-19: Enter after the last result goes back to the first", async () => {
      render(History, props({ repository: noStash }));
      await search("profiles");
      await vi.waitFor(() => expect(count()).toHaveTextContent("1 / 2"));
      await fireEvent.keyDown(box(), { key: "Enter" });
      await fireEvent.keyDown(box(), { key: "Enter" });
      expect(count()).toHaveTextContent("1 / 2");
      expect(selectedSummary()).toHaveTextContent("Merge feature/profiles");
    });

    it("explorer-l-historique CA-20: a full SHA selects its commit and opens its detail", async () => {
      const p = props({ repository: noStash });
      render(History, p);
      await search(C);
      await vi.waitFor(() => expect(selectedSummary()).toHaveTextContent("Add profiles"));
      expect(p.loadDetail).toHaveBeenLastCalledWith(C);
      expect(count()).toHaveTextContent("1 / 1");
    });

    it("explorer-l-historique CA-20: an abbreviated SHA does the same", async () => {
      const p = props({ repository: noStash });
      render(History, p);
      await search("bbbbbbb");
      await vi.waitFor(() => expect(selectedSummary()).toHaveTextContent("Main work"));
      expect(p.loadDetail).toHaveBeenLastCalledWith(B);
    });

    it("explorer-l-historique CA-21: no result says so and the selection does not change", async () => {
      const p = props({ repository: noStash });
      render(History, p);
      await fireEvent.click(screen.getByRole("button", { name: /Add profiles/ }));
      await search("zzz");
      await vi.waitFor(() => expect(count()).toHaveTextContent("No results"));
      expect(selectedSummary()).toHaveTextContent("Add profiles");
      expect(p.loadDetail).toHaveBeenCalledTimes(1);
      expect(matched()).toEqual([]);
    });

    it("explorer-l-historique CA-22: « Show matches only » keeps only the result rows, unchecking restores all", async () => {
      render(History, props({ repository: noStash }));
      await search("profiles");
      await vi.waitFor(() => expect(count()).toHaveTextContent("1 / 2"));
      expect(commitRows()).toHaveLength(3);
      const only = screen.getByRole("checkbox", { name: "Show matches only" });
      await fireEvent.click(only);
      expect(commitRows()).toHaveLength(2);
      expect(screen.queryByRole("button", { name: /Main work/ })).toBeNull();
      await fireEvent.click(only);
      expect(commitRows()).toHaveLength(3);
    });

    it("explorer-l-historique CA-22: with no result the filter leaves every row", async () => {
      render(History, props({ repository: noStash }));
      await fireEvent.click(screen.getByRole("checkbox", { name: "Show matches only" }));
      await search("zzz");
      await vi.waitFor(() => expect(count()).toHaveTextContent("No results"));
      expect(commitRows()).toHaveLength(3);
    });

    it("clearing the search removes the highlight and the counter", async () => {
      render(History, props({ repository: noStash }));
      await search("profiles");
      await vi.waitFor(() => expect(count()).toHaveTextContent("1 / 2"));
      await search("");
      await vi.waitFor(() => expect(count().textContent).toBe(""));
      expect(matched()).toEqual([]);
    });
  });

  describe("amend of the last commit message from its CommitDetail", () => {
    const last = "a".repeat(40);
    const lastDetail = (overrides: Partial<CommitDetailView> = {}) =>
      detail({ id: last, message: "Merge feature/profiles\n\nBody.\n", ...overrides });
    const loadByRow = (id: string) => (id === last ? lastDetail() : detail({ id }));
    const summaryField = () => screen.queryByLabelText("Summary") as HTMLInputElement | null;
    const withProfile: RepositoryView = { ...repository, profile: attached };

    it("preparer-un-commit CA-27: on a clean tree the last commit gets the editable variant, another commit never", async () => {
      const loadDetail = vi.fn(async (id: string) => loadByRow(id));
      render(History, props({ workingTree: clean, loadDetail, onamendmessage: vi.fn() }));
      expect(await screen.findByLabelText("Summary")).toHaveValue("Merge feature/profiles");
      expect(screen.getByLabelText("Description")).toHaveValue("Body.");
      expect(screen.getByRole("button", { name: "Amend aaaaaaa" })).toHaveAttribute(
        "aria-disabled",
        "true",
      );
      await fireEvent.click(screen.getByRole("button", { name: /Main work/ }));
      await screen.findByRole("heading", { name: "Main work" });
      expect(summaryField()).toBeNull();
      expect(screen.queryByRole("button", { name: /^Amend/ })).toBeNull();
    });

    it("preparer-un-commit CA-27: with a change in the working tree the last commit is read-only", async () => {
      const loadDetail = vi.fn(async (id: string) => loadByRow(id));
      render(History, props({ workingTree, loadDetail, onamendmessage: vi.fn() }));
      await fireEvent.click(screen.getByRole("button", { name: /Merge feature\/profiles/ }));
      await screen.findByRole("heading", { name: "Merge feature/profiles" });
      expect(summaryField()).toBeNull();
      expect(screen.queryByRole("button", { name: /^Amend/ })).toBeNull();
    });

    it("preparer-un-commit CA-30: a change appearing keeps the form and the typed message, and another row removes it", async () => {
      const loadDetail = vi.fn(async (id: string) => loadByRow(id));
      const view = render(
        History,
        props({
          repository: withProfile,
          workingTree: clean,
          loadDetail,
          onamendmessage: vi.fn(),
        }),
      );
      await fireEvent.input(await screen.findByLabelText("Summary"), {
        target: { value: "Typed" },
      });
      await view.rerender({ workingTree: { unstaged: [extra], staged: [] } });
      expect(wipRow()).toHaveAccessibleName("WIP, 1 added");
      expect(summaryField()).toHaveValue("Typed");
      expect(screen.getByRole("button", { name: "Amend aaaaaaa" })).toHaveAttribute(
        "aria-disabled",
        "false",
      );
      await fireEvent.click(screen.getByRole("button", { name: /Main work/ }));
      await screen.findByRole("heading", { name: "Main work" });
      expect(summaryField()).toBeNull();
      // Resélectionné avec des changements : lecture seule.
      await fireEvent.click(screen.getByRole("button", { name: /Merge feature\/profiles/ }));
      await screen.findByRole("heading", { name: "Merge feature/profiles" });
      expect(summaryField()).toBeNull();
    });

    it("preparer-un-commit CA-28: after the amend the rewritten commit is selected with its message pre-filled and Amend disabled", async () => {
      const rewritten = "d".repeat(40);
      const loadDetail = vi.fn(async (id: string) =>
        id === rewritten
          ? lastDetail({ id: rewritten, message: "Reworded\n\nNew body.\n" })
          : loadByRow(id),
      );
      const newRepository: RepositoryView = {
        ...withProfile,
        refs: refs.map((r) => (r.target === last ? { ...r, target: rewritten } : r)),
        commits: repository.commits.map((c, i) => (i === 0 ? { ...c, id: rewritten } : c)),
      };
      const onamendmessage = vi.fn(async () => {
        await view.rerender({ repository: newRepository });
      });
      const view = render(
        History,
        props({ repository: withProfile, workingTree: clean, loadDetail, onamendmessage }),
      );
      await fireEvent.input(await screen.findByLabelText("Summary"), {
        target: { value: "Reworded" },
      });
      await fireEvent.click(screen.getByRole("button", { name: "Amend aaaaaaa" }));
      expect(onamendmessage).toHaveBeenCalledWith("Reworded", "Body.");
      expect(await screen.findByRole("button", { name: "Amend ddddddd" })).toHaveAttribute(
        "aria-disabled",
        "true",
      );
      expect(summaryField()).toHaveValue("Reworded");
      expect(screen.getByLabelText("Description")).toHaveValue("New body.");
    });
  });
});

describe("History arrow keys in the graph (J-1, J-4)", () => {
  const titles: Record<string, string> = {
    a: "Merge feature/profiles",
    b: "Main work",
    c: "Add profiles",
  };
  const arrows = (extra = {}) =>
    props({
      loadDetail: vi.fn(async (id: string) =>
        detail({ id, message: `${titles[id[0]]}\n`, parents: [] }),
      ),
      ...extra,
    });
  const key = (name: "ArrowUp" | "ArrowDown", target: Element = document.body, init = {}) =>
    fireEvent.keyDown(target, { key: name, ...init });
  /** Ce que le panneau montre : `WIP`, le résumé du commit, ou rien. */
  const shownInPanel = async (expected: string) => {
    if (expected === "WIP") {
      expect(await screen.findByRole("region", { name: "Working changes" })).toBeInTheDocument();
      expect(screen.queryByRole("region", { name: "Commit detail" })).toBeNull();
      return;
    }
    await vi.waitFor(() =>
      expect(screen.getByRole("region", { name: "Commit detail" })).toHaveTextContent(expected),
    );
    expect(screen.queryByRole("region", { name: "Working changes" })).toBeNull();
  };
  const current = () =>
    document
      .querySelector('button.summary[aria-current="true"]')
      ?.textContent?.replace(/\s+/g, " ")
      .trim() ?? "";

  it("explorer-l-historique CA-37: from WIP, down selects C1 then C2, up goes back to C1 then WIP, with the panel following", async () => {
    render(History, arrows({ workingTree }));
    expect(current()).toContain("WIP");
    await key("ArrowDown");
    expect(current()).toContain("Merge feature/profiles");
    await shownInPanel("Merge feature/profiles");
    await key("ArrowDown");
    expect(current()).toContain("Main work");
    await shownInPanel("Main work");
    await key("ArrowUp");
    expect(current()).toContain("Merge feature/profiles");
    await shownInPanel("Merge feature/profiles");
    await key("ArrowUp");
    expect(current()).toContain("WIP");
    await shownInPanel("WIP");
  });

  it("explorer-l-historique CA-37: without WIP (clean tree) the arrows walk the commits and stop at both ends", async () => {
    const loadDetail = vi.fn(async (id: string) =>
      detail({ id, message: `${titles[id[0]]}\n`, parents: [] }),
    );
    render(History, arrows({ workingTree: clean, loadDetail }));
    await vi.waitFor(() => expect(current()).toContain("Merge feature/profiles"));
    await key("ArrowUp");
    expect(current()).toContain("Merge feature/profiles");
    await key("ArrowDown");
    await key("ArrowDown");
    expect(current()).toContain("Add profiles");
    await shownInPanel("Add profiles");
    const loads = loadDetail.mock.calls.length;
    await key("ArrowDown");
    expect(current()).toContain("Add profiles");
    await shownInPanel("Add profiles");
    expect(loadDetail.mock.calls.length).toBe(loads);
  });

  it("explorer-l-historique CA-37: up on the WIP row and down on the last commit change nothing", async () => {
    render(History, arrows({ workingTree }));
    await key("ArrowUp");
    expect(current()).toContain("WIP");
    await shownInPanel("WIP");
    await key("ArrowDown");
    await key("ArrowDown");
    await key("ArrowDown");
    await key("ArrowDown");
    expect(current()).toContain("Add profiles");
    await shownInPanel("Add profiles");
  });

  /** Clic simple isolé (`detail` 1) puis la fenêtre de double-clic écoulée. */
  const lone = async (row: Element) => {
    await fireEvent.click(row, { detail: 1 });
    await new Promise((resolve) => setTimeout(resolve, 600));
  };
  const rowOf = (text: RegExp) => screen.getByRole("button", { name: text });
  const noPanel = () => {
    expect(document.querySelector("aside.panel")).toBeNull();
    expect(document.querySelector("[data-frame]")).toBeNull();
    expect(document.querySelector('button.summary[aria-current="true"]')).toBeNull();
  };

  it("explorer-l-historique CA-48: a lone click on the selected commit removes the panel and the frame; a click on a row brings it back", async () => {
    render(History, arrows({ workingTree }));
    await fireEvent.click(rowOf(/Main work/));
    await shownInPanel("Main work");
    await lone(rowOf(/Main work/));
    noPanel();
    await fireEvent.click(rowOf(/Add profiles/));
    await shownInPanel("Add profiles");
  });

  it("explorer-l-historique CA-48: a lone click on the selected WIP row removes the panel; the search brings it back", async () => {
    render(History, arrows({ workingTree }));
    await shownInPanel("WIP");
    await lone(wipRow());
    noPanel();
    await fireEvent.input(screen.getByRole("searchbox", { name: "Search history" }), {
      target: { value: "Add profiles" },
    });
    await shownInPanel("Add profiles");
  });

  it("explorer-l-historique CA-48: a double-click, a click then a click on a ref, or Enter never remove the panel", async () => {
    render(History, arrows({ workingTree }));
    await fireEvent.click(rowOf(/Merge feature/));
    await shownInPanel("Merge feature/profiles");
    const row = rowOf(/Merge feature/);
    const seen: boolean[] = [];
    const watch = () => seen.push(document.querySelector("aside.panel") !== null);
    for (const event of ["click", "dblclick"]) window.addEventListener(event, watch);
    await fireEvent.click(row, { detail: 1 });
    await fireEvent.click(row, { detail: 2 });
    await fireEvent.dblClick(row);
    await fireEvent.click(row, { detail: 1 });
    const label = row.closest(".row")!.querySelector<HTMLElement>("[data-ref]")!;
    await fireEvent.click(label, { detail: 1 });
    await fireEvent.dblClick(label);
    await fireEvent.click(row, { detail: 0 });
    await new Promise((resolve) => setTimeout(resolve, 600));
    for (const event of ["click", "dblclick"]) window.removeEventListener(event, watch);
    expect(seen.every(Boolean)).toBe(true);
    expect(document.querySelector("aside.panel")).not.toBeNull();
    expect(current()).toContain("Merge feature/profiles");
  });

  it("explorer-l-historique CA-49: after a deselection, either arrow selects the same row again, then CA-37 applies", async () => {
    render(History, arrows({ workingTree }));
    await fireEvent.click(rowOf(/Main work/));
    await lone(rowOf(/Main work/));
    await key("ArrowUp");
    expect(current()).toContain("Main work");
    await shownInPanel("Main work");
    await key("ArrowDown");
    expect(current()).toContain("Add profiles");

    await lone(rowOf(/Add profiles/));
    noPanel();
    await key("ArrowDown");
    expect(current()).toContain("Add profiles");
    await shownInPanel("Add profiles");
    await key("ArrowUp");
    expect(current()).toContain("Main work");
  });

  it("explorer-l-historique CA-49: a deselected WIP row comes back with either arrow, not C1", async () => {
    render(History, arrows({ workingTree }));
    await lone(wipRow());
    await key("ArrowDown");
    expect(current()).toContain("WIP");
    await shownInPanel("WIP");
    await lone(wipRow());
    await key("ArrowUp");
    expect(current()).toContain("WIP");
  });

  it("explorer-l-historique CA-49: a remembered row that disappeared leaves the usual behaviour without selection", async () => {
    const view = render(History, arrows({ workingTree }));
    await fireEvent.click(rowOf(/Main work/));
    await lone(rowOf(/Main work/));
    await view.rerender({
      repository: { ...repository, commits: repository.commits.filter((c) => c.id[0] !== "b") },
    });
    await key("ArrowUp");
    noPanel();
    await key("ArrowDown");
    expect(current()).toContain("WIP");
  });

  it("explorer-l-historique CA-37: with Show matches only, the arrows walk the displayed rows", async () => {
    const noStash = { ...repository, refs: refs.filter((r) => r.kind !== "stash") };
    render(History, arrows({ workingTree, repository: noStash }));
    await fireEvent.input(screen.getByRole("searchbox", { name: "Search history" }), {
      target: { value: "Main" },
    });
    await vi.waitFor(() =>
      expect(document.querySelector("[data-search-count]")).toHaveTextContent("1 / 1"),
    );
    await fireEvent.click(screen.getByRole("checkbox", { name: "Show matches only" }));
    expect(document.querySelectorAll("[data-commit]")).toHaveLength(1);
    await fireEvent.click(wipRow());
    await key("ArrowDown");
    expect(current()).toContain("Main work");
    await key("ArrowDown");
    expect(current()).toContain("Main work");
    await key("ArrowUp");
    expect(current()).toContain("WIP");
  });

  it("explorer-l-historique CA-37: a modifier key leaves the arrows to other handlers (Alt+arrow)", async () => {
    render(History, arrows({ workingTree }));
    await key("ArrowDown", document.body, { altKey: true });
    expect(current()).toContain("WIP");
  });

  it("explorer-l-historique CA-38: in Summary, Description and SearchBox the arrows change nothing", async () => {
    render(History, arrows({ workingTree }));
    for (const field of [
      screen.getByLabelText("Summary"),
      screen.getByLabelText("Description"),
      screen.getByRole("searchbox", { name: "Search history" }),
    ]) {
      (field as HTMLElement).focus();
      await key("ArrowDown", field);
      await key("ArrowUp", field);
      expect(current()).toContain("WIP");
      expect(screen.getByRole("region", { name: "Working changes" })).toBeInTheDocument();
    }
  });

  it("explorer-l-historique CA-38: in an inline name input the arrows change nothing", async () => {
    render(
      History,
      arrows({ workingTree, branchInput: { rename: "feature/profiles", source: "graph" } }),
    );
    const field = screen.getAllByRole("textbox", { name: "Branch name" })[0];
    await key("ArrowDown", field);
    expect(current()).toContain("WIP");
  });

  it("explorer-l-historique CA-38: with the focus in BranchSidebar the arrows change nothing", async () => {
    render(History, arrows({ workingTree }));
    const nav = screen.getByRole("navigation", { name: "Branches" });
    await key("ArrowDown", within(nav).getAllByRole("button")[0]);
    expect(current()).toContain("WIP");
  });

  it("explorer-l-historique CA-38: with a menu, a branch selector or a dialog open the arrows change nothing", async () => {
    const view = render(History, arrows({ workingTree }));
    // Menu des colonnes.
    await fireEvent.contextMenu(screen.getByRole("group", { name: "Column headers" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await key("ArrowDown", screen.getByRole("menu"));
    expect(current()).toContain("WIP");
    await key("ArrowDown");
    expect(current()).toContain("WIP");
    await key("Escape" as never);
    view.unmount();

    // Sélecteur de branche.
    render(History, arrows({ workingTree }));
    await fireEvent.click(screen.getByRole("button", { name: /Switch branch/ }));
    expect(screen.getByRole("listbox", { name: "Branches" })).toBeInTheDocument();
    await key("ArrowDown", screen.getByRole("combobox", { name: "Filter branches" }));
    await key("ArrowDown");
    expect(current()).toContain("WIP");
  });

  it("explorer-l-historique CA-38: with the BranchSidebar flyout open the arrows change nothing", async () => {
    render(History, arrows({ workingTree, panelCollapsed: true }));
    const nav = screen.getByRole("navigation", { name: "Branches" });
    const sectionButton = nav.querySelector<HTMLElement>("button[data-section]")!;
    await fireEvent.click(sectionButton);
    const flyout = document.querySelector<HTMLElement>("[data-flyout]");
    expect(flyout).not.toBeNull();
    const target = within(flyout!).queryAllByRole("button")[0] ?? flyout!;
    target.focus();
    await key("ArrowDown", target);
    await key("ArrowUp", target);
    await key("ArrowDown");
    expect(current()).toContain("WIP");
    expect(document.querySelector("[data-flyout]")).not.toBeNull();
  });

  it("explorer-l-historique CA-38: with a dialog open anywhere the arrows change nothing", async () => {
    render(History, arrows({ workingTree }));
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    document.body.appendChild(dialog);
    try {
      await key("ArrowDown");
      expect(current()).toContain("WIP");
    } finally {
      dialog.remove();
    }
  });
});

describe("History : mise en page avec la ligne WIP", () => {
  it("explorer-l-historique CA-39: the layout with the reserved lane is asked when the WIP appears and drawn; a clean tree keeps the layout of the repository", async () => {
    const reserved = repository.commits.map((c, i) => (i === 0 ? { ...c, lane: 1 } : c));
    const loadGraph = vi.fn(async () => reserved);
    const firstSlot = () =>
      (document.querySelector(".spacer .row .node-slot") as HTMLElement).style.left;
    const { rerender } = render(History, props({ workingTree: clean, loadGraph }));
    expect(loadGraph).not.toHaveBeenCalled();
    const before = firstSlot();
    await rerender({ workingTree });
    await vi.waitFor(() => expect(loadGraph).toHaveBeenCalledWith(true));
    await vi.waitFor(() => expect(firstSlot()).toBe("30px"));
    await rerender({ workingTree: clean });
    await vi.waitFor(() => expect(firstSlot()).toBe(before));
  });
});
