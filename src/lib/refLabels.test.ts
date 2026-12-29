import { describe, expect, it } from "vitest";
import type { RefView, WorktreeView } from "./bindings";
import { accessibleName, displayName, labelsByCommit } from "./refLabels";

describe("displayName", () => {
  it("explorer-l-historique CA-8: a remote-only label of origin loses its first origin/ segment only", () => {
    expect(displayName("origin/a/b", "remote")).toBe("a/b");
    expect(displayName("origin/origin/a", "remote")).toBe("origin/a");
  });

  it("explorer-l-historique CA-8: another remote keeps its prefix, and other variants are untouched", () => {
    expect(displayName("upstream/a", "remote")).toBe("upstream/a");
    expect(displayName("a", "remote")).toBe("a");
    expect(displayName("origin/a", "synced")).toBe("origin/a");
    expect(displayName("origin/a", "tag")).toBe("origin/a");
  });
});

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

const names = (refs: RefView[]) => labelsByCommit(refs)["a".repeat(40)].map((l) => l.name);

describe("labelsByCommit with worktrees", () => {
  const at = "a".repeat(40);
  const worktree = (name: string, over: Partial<WorktreeView> = {}): WorktreeView => ({
    name,
    path: `/dev/${name}`,
    branch: null,
    head: at,
    main: false,
    current: false,
    missing: false,
    locked: false,
    operation: false,
    ...over,
  });
  const main = worktree("repo", { main: true, current: true, branch: "main" });

  it("utiliser-les-worktrees CA-2: a branch checked out in another worktree names it, the current branch does not", () => {
    const slot = worktree("slot-1", { branch: "feat" });
    const refs = [ref({ name: "main", current: true, upstream: "x" }), ref({ name: "feat" })];
    const labels = labelsByCommit(refs, [main, slot])[at];
    expect(labels.map((l) => [l.name, l.worktree])).toEqual([
      ["main", undefined],
      ["feat", slot],
    ]);
    expect(labels.map(accessibleName)).toEqual(["main", "feat (Checked out in worktree slot-1)"]);
  });

  it("utiliser-les-worktrees CA-3: detached worktrees have a label on their commit, after the local branches, in alphabetical order", () => {
    const refs = [
      ref({ name: "v1", kind: "tag" }),
      ref({ name: "origin/x", kind: "remote" }),
      ref({ name: "main", current: true }),
    ];
    const labels = labelsByCommit(refs, [main, worktree("slot-10"), worktree("slot-2")])[at];
    expect(labels.map((l) => l.name)).toEqual(["main", "slot-2", "slot-10", "origin/x", "v1"]);
    expect(labels[1]).toMatchObject({ variant: "worktree", current: false });
    expect(accessibleName(labels[1])).toBe("slot-2 (detached worktree)");
  });

  it("utiliser-les-worktrees CA-3: a repository without linked worktree has no such label, even detached", () => {
    expect(labelsByCommit([], [{ ...main, branch: null }])).toEqual({});
    expect(labelsByCommit([], [main, worktree("slot", { head: null })])).toEqual({});
  });
});

describe("labelsByCommit", () => {
  it("organiser-l-espace CA-15: the current branch comes first, then locals, remote-only, tags, stashes", () => {
    const refs = [
      ref({ name: "stash@{0}", kind: "stash" }),
      ref({ name: "v1.0.0", kind: "tag" }),
      ref({ name: "origin/gix", kind: "remote" }),
      ref({ name: "zeta" }),
      ref({ name: "alpha" }),
      ref({ name: "develop", current: true }),
    ];
    expect(names(refs)).toEqual(["develop", "alpha", "zeta", "origin/gix", "v1.0.0", "stash@{0}"]);
  });

  it("organiser-l-espace CA-15: without a current or local branch, a remote-only comes before a tag", () => {
    const refs = [ref({ name: "v1", kind: "tag" }), ref({ name: "origin/x", kind: "remote" })];
    expect(names(refs)).toEqual(["origin/x", "v1"]);
    expect(names([ref({ name: "v1", kind: "tag" }), ref({ name: "feat" })])).toEqual([
      "feat",
      "v1",
    ]);
  });

  it("organiser-l-espace CA-15: a local branch and its origin/ on the same commit are one label with both icons", () => {
    const refs = [
      ref({ name: "origin/feat", kind: "remote" }),
      ref({ name: "feat", upstream: "origin/feat" }),
      ref({ name: "v1", kind: "tag" }),
    ];
    const labels = labelsByCommit(refs)["a".repeat(40)];
    expect(labels.map((l) => l.name)).toEqual(["feat", "v1"]);
    expect(labels[0].published).toBe(true);
  });

  it("organiser-l-espace CA-15: the variant of a current branch ahead of its remote is ahead", () => {
    const labels = labelsByCommit([ref({ name: "develop", current: true, ahead: 2 })]);
    expect(labels["a".repeat(40)][0].variant).toBe("ahead");
  });

  it("explorer-l-historique CA-40: only the current local branch is flagged current", () => {
    const labels = labelsByCommit([
      ref({ name: "feat", current: true }),
      ref({ name: "other" }),
      ref({ name: "origin/feat", kind: "remote" }),
    ])["a".repeat(40)];
    expect(labels.map((l) => [l.name, l.current])).toEqual([
      ["feat", true],
      ["other", false],
    ]);
  });

  it("synchroniser CA-13: a current branch without upstream is ahead (not published), and synced once it tracks a branch", () => {
    const unpublished = labelsByCommit([ref({ name: "local-only", current: true })]);
    expect(unpublished["a".repeat(40)][0].variant).toBe("ahead");
    const published = labelsByCommit([
      ref({ name: "origin/local-only", kind: "remote" }),
      ref({ name: "local-only", current: true, upstream: "origin/local-only" }),
    ]);
    expect(published["a".repeat(40)][0].variant).toBe("synced");
    expect(published["a".repeat(40)][0].published).toBe(true);
  });

  it("synchroniser CA-13: a local branch that is not current keeps its variant without upstream", () => {
    const labels = labelsByCommit([ref({ name: "feature/profiles" })]);
    expect(labels["a".repeat(40)][0].variant).toBe("synced");
  });
});
