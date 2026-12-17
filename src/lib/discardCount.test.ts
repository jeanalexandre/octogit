import { describe, expect, it } from "vitest";
import type { FileChangeView } from "./bindings";
import { discardCounts, discardSentence } from "./discardCount";

const f = (path: string, status: FileChangeView["status"] = "modified"): FileChangeView => ({
  path,
  status,
});

describe("discardCounts", () => {
  it("preparer-un-commit CA-37: a file in both groups counts once, as staged", () => {
    const counts = discardCounts({
      staged: [f("git/command.rs"), f("other.rs")],
      unstaged: [f("git/command.rs"), f("keep.txt"), f("lib/ProfileBadge.svelte", "untracked")],
    });
    expect(counts).toEqual({ staged: 2, unstaged: 1, untracked: 1 });
  });
});

describe("discardSentence", () => {
  it("preparer-un-commit CA-37: three types, plural, untracked files are deleted", () => {
    expect(discardSentence({ staged: 2, unstaged: 1, untracked: 1 })).toBe(
      "2 staged, 1 unstaged and 1 untracked files will be lost. Untracked files will be deleted.",
    );
  });

  it("preparer-un-commit CA-37: one tracked file, singular, no sentence about untracked files", () => {
    const sentence = discardSentence({ staged: 0, unstaged: 1, untracked: 0 });
    expect(sentence).toBe("1 unstaged file will be lost.");
    expect(sentence).not.toContain("Untracked");
  });

  it("preparer-un-commit CA-37: a zero total never reads « undefined »", () => {
    const sentence = discardSentence({ staged: 0, unstaged: 0, untracked: 0 });
    expect(sentence).not.toContain("undefined");
    expect(sentence).toBe("Nothing will be lost.");
  });

  it("preparer-un-commit CA-37: two types use « and », only non-zero types are listed", () => {
    expect(discardSentence({ staged: 3, unstaged: 0, untracked: 1 })).toBe(
      "3 staged and 1 untracked files will be lost. Untracked files will be deleted.",
    );
    expect(discardSentence({ staged: 0, unstaged: 0, untracked: 1 })).toBe(
      "1 untracked file will be lost. Untracked files will be deleted.",
    );
  });
});
