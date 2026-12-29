import { describe, expect, it } from "vitest";
import type { FileChangeView, WorkingTreeView } from "./bindings";
import { wipCounters, wipCounts } from "./wipCounts";

const file = (path: string, status: FileChangeView["status"]): FileChangeView => ({ path, status });

describe("wipCounts", () => {
  it("preparer-un-commit CA-1, CA-43: 3 modified, 1 added, 4 untracked, 2 deleted and 1 staged rename give pencil 3, + 5, − 2, → 1", () => {
    const tree: WorkingTreeView = {
      unstaged: [
        file("m1", "modified"),
        file("m2", "modified"),
        file("m3", "modified"),
        file("u1", "untracked"),
        file("u2", "untracked"),
        file("u3", "untracked"),
        file("u4", "untracked"),
        file("d1", "deleted"),
        file("d2", "deleted"),
      ],
      staged: [file("a1", "added"), file("r1", "renamed")],
    };
    expect(wipCounts(tree)).toEqual({
      modified: 3,
      added: 5,
      deleted: 2,
      renamed: 1,
      conflicted: 0,
    });
  });

  it("preparer-un-commit CA-46: a file on both sides counts once, conflict first, then deleted in Unstaged, else its Staged status", () => {
    const tree: WorkingTreeView = {
      unstaged: [
        file("a", "modified"),
        file("b", "deleted"),
        file("c", "conflicted"),
        file("d", "modified"),
      ],
      staged: [
        file("a", "added"),
        file("b", "modified"),
        file("c", "modified"),
        file("d", "renamed"),
      ],
    };
    expect(wipCounts(tree)).toEqual({
      modified: 0,
      added: 1,
      deleted: 1,
      renamed: 1,
      conflicted: 1,
    });
  });

  it("preparer-un-commit CA-49: no change gives no counter", () => {
    expect(wipCounters(wipCounts({ unstaged: [], staged: [] }))).toEqual([]);
  });

  it("preparer-un-commit CA-44, CA-45, CA-47: only non-zero counters, in order, each named, conflict last with its plural", () => {
    const counters = wipCounters({ modified: 3, added: 0, deleted: 2, renamed: 1, conflicted: 2 });
    expect(counters.map((c) => c.status)).toEqual(["modified", "deleted", "renamed", "conflicted"]);
    expect(counters.map((c) => c.label)).toEqual([
      "3 modified",
      "2 deleted",
      "1 renamed",
      "2 conflicts",
    ]);
    expect(wipCounters({ modified: 0, added: 5, deleted: 0, renamed: 0, conflicted: 1 })).toEqual([
      { status: "added", count: 5, label: "5 added" },
      { status: "conflicted", count: 1, label: "1 conflict" },
    ]);
  });
});
