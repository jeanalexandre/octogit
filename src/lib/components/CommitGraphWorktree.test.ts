import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import type { RefView, WorktreeView } from "../bindings";
import CommitGraph from "./CommitGraph.svelte";

const commit = (letter: string, lane = 0) => ({
  id: letter.repeat(40),
  summary: `Commit ${letter}`,
  author: "Alice Martin",
  authorEmail: "alice@example.com",
  merge: false,
  timestamp: 1705310400,
  lane,
  color: lane,
  edges: [],
});

const ref = (name: string, target: string, over: Partial<RefView> = {}): RefView => ({
  name,
  kind: "branch",
  target: target.repeat(40),
  current: false,
  upstream: "origin/x",
  ahead: 0,
  behind: 0,
  ...over,
});

const worktree = (name: string, over: Partial<WorktreeView> = {}): WorktreeView => ({
  name,
  path: `/dev/${name}`,
  branch: null,
  head: "c".repeat(40),
  main: false,
  current: false,
  missing: false,
  locked: false,
  operation: false,
  ...over,
});
const main = worktree("repo", { main: true, current: true, branch: "main", head: "a".repeat(40) });

function draw(overrides = {}) {
  const gestures = {
    onrefclick: vi.fn(),
    onrefdblclick: vi.fn(),
    onrefcontextmenu: vi.fn(),
    onworktreeopen: vi.fn(),
    onworktreecontextmenu: vi.fn(),
  };
  const { container } = render(CommitGraph, {
    commits: [commit("a"), commit("b"), commit("c", 1)],
    refs: [ref("main", "a", { current: true }), ref("feat", "b")],
    worktrees: [main, worktree("slot-1", { branch: "feat" }), worktree("slot-2")],
    selected: null,
    hiddenColumns: [],
    onselect: vi.fn(),
    onhidecolumns: vi.fn(),
    ...gestures,
    ...overrides,
  });
  const label = (text: string) =>
    [...container.querySelectorAll<HTMLElement>("[data-ref]")].find(
      (el) => el.querySelector(".name")?.textContent === text,
    )!;
  const icons = (text: string) =>
    [...label(text).querySelectorAll<HTMLElement>("[data-icon]")].map((el) => el.dataset.icon);
  return { container, label, icons, ...gestures };
}

describe("CommitGraph worktrees", () => {
  it("utiliser-les-worktrees CA-2: a branch occupied by another worktree has the tree icon and says so, the current one keeps its target", () => {
    const { label, icons } = draw();
    expect(icons("feat")).toEqual(["worktree"]);
    expect(label("feat")).toHaveAttribute("title", "Checked out in worktree slot-1");
    expect(within(label("feat")).getByRole("img")).toHaveAccessibleName(
      "Checked out in worktree slot-1",
    );
    expect(
      screen.getByRole("group", { name: "Refs: feat (Checked out in worktree slot-1)" }),
    ).toBeInTheDocument();
    expect(icons("main")).toEqual(["current"]);
    expect(label("main")).toHaveAttribute("title", "main");
  });

  it("utiliser-les-worktrees CA-3: a detached worktree has a label named after its folder, without any branch gesture", async () => {
    const { label, icons, ...on } = draw();
    expect(icons("slot-2")).toEqual(["worktree"]);
    expect(label("slot-2")).toHaveAttribute("data-variant", "worktree");
    expect(label("slot-2")).toHaveAttribute("title", "/dev/slot-2");
    await fireEvent.click(label("slot-2"), { detail: 1 });
    await fireEvent.dblClick(label("slot-2"));
    await fireEvent.contextMenu(label("slot-2"));
    expect(on.onworktreeopen).toHaveBeenCalledWith("/dev/slot-2");
    expect(on.onworktreecontextmenu.mock.calls[0][0]).toBe("/dev/slot-2");
    for (const gesture of [on.onrefclick, on.onrefdblclick, on.onrefcontextmenu])
      expect(gesture).not.toHaveBeenCalled();
    await fireEvent.dblClick(label("feat"));
    expect(on.onrefdblclick).toHaveBeenCalledWith("feat");
  });

  it("utiliser-les-worktrees CA-10: the keyboard opens the label of a detached worktree and its menu", async () => {
    const on = draw();
    const group = screen.getByRole("group", { name: "Refs: slot-2 (detached worktree)" });
    await fireEvent.keyDown(group, { key: "Enter" });
    expect(on.onworktreeopen).toHaveBeenCalledWith("/dev/slot-2");
    await fireEvent.keyDown(group, { key: "F10", shiftKey: true });
    expect(on.onworktreecontextmenu.mock.calls[0][0]).toBe("/dev/slot-2");
    // Une branche garde ses touches : Entrée ne lance rien, la touche menu ouvre son menu.
    const feat = screen.getByRole("group", { name: /Refs: feat/ });
    await fireEvent.keyDown(feat, { key: "Enter" });
    await fireEvent.keyDown(feat, { key: "ContextMenu" });
    expect(on.onrefdblclick).not.toHaveBeenCalled();
    expect(on.onrefcontextmenu.mock.calls[0][0]).toBe("feat");
  });

  it("utiliser-les-worktrees CA-10: on a row with several labels, the worktree one takes the focus among the floating labels", async () => {
    const on = draw({
      refs: [ref("main", "a", { current: true }), ref("dev", "c")],
      // Deux dossiers de même nom sur le même commit : deux étiquettes.
      worktrees: [main, worktree("slot"), worktree("slot", { path: "/other/slot" })],
    });
    const group = screen.getByRole("group", { name: /^Refs: dev/ });
    group.focus();
    const floating = await within(group).findAllByRole("button", { name: /slot/ });
    expect(floating).toHaveLength(2);
    floating[1].focus();
    await Promise.resolve();
    expect(floating[1]).toBeInTheDocument();
    await fireEvent.keyDown(floating[1], { key: "F10", shiftKey: true });
    expect(on.onworktreecontextmenu.mock.calls.map(([path]) => path)).toEqual(["/other/slot"]);
    await fireEvent.keyDown(floating[1], { key: "Enter" });
    expect(on.onworktreeopen.mock.calls).toEqual([["/other/slot"]]);
    expect(on.onrefcontextmenu).not.toHaveBeenCalled();
    await fireEvent.keyDown(floating[1], { key: "Escape" });
    expect(group).toHaveFocus();
    expect(within(group).queryByRole("button")).toBeNull();
  });

  it("utiliser-les-worktrees CA-4: the WIP of a detached worktree stands on the lane of its commit", () => {
    const { container } = draw({
      refs: [ref("feat", "b")],
      worktrees: [{ ...main, current: false }, worktree("slot-2", { current: true })],
      wip: { counts: { modified: 1 } },
    });
    const link = container.querySelector("[data-wip-link] path")!;
    // Lane 1 (x = 16 + LANE), jusqu'au centre de la troisième ligne.
    expect(link.getAttribute("d")).not.toMatch(/^M16 /);
    expect(link.getAttribute("d")).toMatch(/V85$/);
  });

  it("utiliser-les-worktrees CA-9: the label of a missing worktree is dimmed and says its folder is gone", () => {
    const { label } = draw({ worktrees: [main, worktree("slot-2", { missing: true })] });
    expect(label("slot-2")).toHaveAttribute("title", "Folder not found: /dev/slot-2");
    expect(label("slot-2")).toHaveClass("missing");
  });
});
