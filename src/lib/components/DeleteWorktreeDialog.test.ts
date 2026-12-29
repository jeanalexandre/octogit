import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import type { DeleteWorktreePlanView } from "../bindings";
import DeleteWorktreeDialog from "./DeleteWorktreeDialog.svelte";

const FOLDER = "The folder and its ignored files will be deleted. This cannot be undone.";

function open(plan: Partial<DeleteWorktreePlanView> = {}, busy = false) {
  const ondelete = vi.fn();
  const oncancel = vi.fn();
  render(DeleteWorktreeDialog, {
    plan: {
      name: "slot-1",
      path: "/work/slots/slot-1",
      branch: "feature/graph",
      unmerged: 0,
      uncommitted: 0,
      missing: false,
      deleteBranch: true,
      ...plan,
    },
    busy,
    ondelete,
    oncancel,
  });
  return { ondelete, oncancel };
}

const box = () => screen.queryByRole("checkbox");
const button = (name: string) => screen.getByRole("button", { name });
const tab = (shiftKey = false) => fireEvent.keyDown(window, { key: "Tab", shiftKey });

describe("DeleteWorktreeDialog", () => {
  it("utiliser-les-worktrees CA-11: names the worktree, its full path and what is lost; Cancel has the focus", async () => {
    const { ondelete, oncancel } = open();
    expect(screen.getByRole("dialog", { name: "Delete worktree slot-1?" })).toBeInTheDocument();
    expect(screen.getByText("/work/slots/slot-1")).toBeInTheDocument();
    expect(screen.getByText(FOLDER)).toBeInTheDocument();
    expect(screen.queryByText(/uncommitted/)).toBeNull();
    expect(button("Cancel")).toHaveFocus();
    expect(button("Delete worktree")).toHaveClass("danger");
    await fireEvent.keyDown(window, { key: "Escape" });
    await fireEvent.click(button("Cancel"));
    expect(oncancel).toHaveBeenCalledTimes(2);
    expect(ondelete).not.toHaveBeenCalled();
    await fireEvent.click(button("Delete worktree"));
    expect(ondelete).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("utiliser-les-worktrees CA-11: Tab stays in the dialog and reaches the checkbox", async () => {
    open();
    await tab();
    expect(button("Delete worktree")).toHaveFocus();
    await tab();
    expect(box()).toHaveFocus();
    await tab();
    expect(button("Cancel")).toHaveFocus();
    await tab(true);
    expect(box()).toHaveFocus();
  });

  it.each([
    [1, "1 uncommitted file will be lost."],
    [3, "3 uncommitted files will be lost."],
  ])("utiliser-les-worktrees CA-12: %i uncommitted files are counted", (uncommitted, sentence) => {
    open({ uncommitted });
    expect(screen.getByText(sentence)).toBeInTheDocument();
  });

  it("utiliser-les-worktrees CA-14: the box keeps its remembered state, a click changes it; none on a detached HEAD", async () => {
    const { ondelete } = open({ deleteBranch: false });
    expect(screen.getByLabelText("Also delete branch feature/graph")).not.toBeChecked();
    await fireEvent.click(button("Delete worktree"));
    expect(ondelete).toHaveBeenLastCalledWith(false);
    await fireEvent.click(box()!);
    await fireEvent.click(button("Delete worktree"));
    expect(ondelete).toHaveBeenLastCalledWith(true);
  });

  it("utiliser-les-worktrees CA-14: no box on a detached HEAD", async () => {
    const { ondelete } = open({ branch: null });
    expect(box()).toBeNull();
    await fireEvent.click(button("Delete worktree"));
    expect(ondelete).toHaveBeenCalledWith(false);
  });

  it.each([
    [1, "feature/graph has 1 commit not merged anywhere."],
    [3, "feature/graph has 3 commits not merged anywhere."],
  ])(
    "utiliser-les-worktrees CA-16: %i unmerged commits are announced while the box is checked",
    async (unmerged, sentence) => {
      open({ unmerged });
      expect(screen.getByText(sentence)).toHaveClass("warning");
      await fireEvent.click(box()!);
      expect(screen.queryByText(sentence)).toBeNull();
      await fireEvent.click(box()!);
      expect(screen.getByText(sentence)).toBeInTheDocument();
    },
  );

  it("utiliser-les-worktrees CA-18: a missing folder says that only its entry goes", () => {
    open({ missing: true });
    expect(
      screen.getByText("Folder not found. Only its entry will be removed."),
    ).toBeInTheDocument();
    expect(screen.queryByText(FOLDER)).toBeNull();
  });

  it("utiliser-les-worktrees CA-11, CA-12, CA-16: a screen reader is told what is lost when the dialog opens", async () => {
    open({ uncommitted: 3, unmerged: 2 });
    const dialog = screen.getByRole("dialog");
    const lost = `/work/slots/slot-1 ${FOLDER} 3 uncommitted files will be lost.`;
    expect(dialog).toHaveAccessibleDescription(
      `${lost} feature/graph has 2 commits not merged anywhere.`,
    );
    await fireEvent.click(box()!);
    expect(dialog).toHaveAccessibleDescription(lost);
  });

  it("utiliser-les-worktrees CA-13: while the folder is being deleted, nothing can be run again nor cancelled", async () => {
    const { ondelete, oncancel } = open({}, true);
    expect(button("Deleting…")).toHaveAttribute("aria-busy", "true");
    expect(box()).toBeDisabled();
    await fireEvent.click(button("Deleting…"));
    await fireEvent.click(button("Cancel"));
    await fireEvent.keyDown(window, { key: "Escape" });
    expect(ondelete).not.toHaveBeenCalled();
    expect(oncancel).not.toHaveBeenCalled();
  });
});
