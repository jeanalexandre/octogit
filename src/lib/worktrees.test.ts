import { describe, expect, it } from "vitest";
import type { WorktreeView } from "./bindings";
import { listedWorktrees, occupantOf, worktreeHead, worktreeTitle } from "./worktrees";

const worktree = (name: string, over: Partial<WorktreeView> = {}): WorktreeView => ({
  name,
  path: `/dev/${name}`,
  branch: name,
  head: "a1b2c3d4".padEnd(40, "0"),
  main: false,
  current: false,
  missing: false,
  locked: false,
  operation: false,
  ...over,
});
const main = worktree("repo", { main: true, current: true, branch: "main" });

describe("worktrees", () => {
  it("utiliser-les-worktrees CA-1 : the main worktree comes first, then the others in alphabetical order", () => {
    const names = listedWorktrees([
      worktree("slot-10"),
      worktree("Slot-2"),
      worktree("alpha"),
      main,
      worktree("slot-1"),
    ]).map((w) => w.name);
    expect(names).toEqual(["repo", "alpha", "slot-1", "Slot-2", "slot-10"]);
  });

  it("utiliser-les-worktrees CA-1 : nothing is listed when the main worktree is alone", () => {
    expect(listedWorktrees([main])).toEqual([]);
    expect(listedWorktrees([])).toEqual([]);
    // Dépôt bare : pas de worktree principal, un lié se liste.
    expect(listedWorktrees([worktree("one", { current: true })])).toHaveLength(1);
  });

  it("utiliser-les-worktrees CA-1 : a detached worktree shows its short SHA", () => {
    expect(worktreeHead(worktree("a", { branch: "feat/x" }))).toBe("feat/x");
    expect(worktreeHead(worktree("a", { branch: null }))).toBe("a1b2c3d");
    expect(worktreeHead(worktree("a", { branch: null, head: null }))).toBe("");
  });

  it("utiliser-les-worktrees CA-5 : a branch, or the local branch of an origin/… ref, is occupied by another worktree only", () => {
    const refs = [
      { name: "main", kind: "branch" as const },
      { name: "feat/x", kind: "branch" as const },
      { name: "origin/feat/x", kind: "remote" as const },
      { name: "origin/main", kind: "remote" as const },
      { name: "v1", kind: "tag" as const },
    ];
    const slot = worktree("slot-1", { branch: "feat/x" });
    const all = [main, slot, worktree("slot-2", { branch: null }), worktree("v1")];
    expect(occupantOf(all, refs, "feat/x")).toBe(slot);
    expect(occupantOf(all, refs, "origin/feat/x")).toBe(slot);
    // La courante du worktree ouvert n'est pas « occupée » ; un tag ne l'est jamais.
    expect(occupantOf(all, refs, "main")).toBeNull();
    expect(occupantOf(all, refs, "origin/main")).toBeNull();
    expect(occupantOf(all, refs, "v1")).toBeNull();
    expect(occupantOf(all, refs, "gone")).toBeNull();
  });

  it("utiliser-les-worktrees CA-9 : a missing folder says so instead of its path", () => {
    expect(worktreeTitle(worktree("slot-1"))).toBe("/dev/slot-1");
    expect(worktreeTitle(worktree("slot-1", { missing: true }))).toBe(
      "Folder not found: /dev/slot-1",
    );
  });
});
