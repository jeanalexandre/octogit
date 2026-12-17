import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import type { ChangeStatusView } from "../bindings";
import DiscardDialog from "./DiscardDialog.svelte";

function open(group: "unstaged" | "staged", status: ChangeStatusView, file = "git/command.rs") {
  const ondiscard = vi.fn();
  const oncancel = vi.fn();
  render(DiscardDialog, { file, group, status, ondiscard, oncancel });
  return { ondiscard, oncancel };
}

function expectTexts(title: string, sentence: string) {
  expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
  expect(screen.getByText(sentence)).toBeInTheDocument();
  expect(screen.getByText("This cannot be undone.")).toBeInTheDocument();
}

describe("DiscardDialog", () => {
  it("preparer-un-commit CA-25: a tracked unstaged file says its unstaged changes will be lost", () => {
    open("unstaged", "modified");
    expectTexts("Discard command.rs?", "Unstaged changes will be lost.");
  });

  it("preparer-un-commit CA-26: an untracked file says it will be deleted", () => {
    open("unstaged", "untracked", "lib/ProfileBadge.svelte");
    expectTexts("Discard ProfileBadge.svelte?", "ProfileBadge.svelte will be deleted.");
  });

  it("preparer-un-commit CA-39: a staged file says staged and unstaged changes will be lost", () => {
    open("staged", "modified");
    expectTexts("Discard command.rs?", "Staged and unstaged changes will be lost.");
  });

  it("preparer-un-commit CA-39: a file added to the index says it will be deleted", () => {
    open("staged", "added", "lib/Toast.svelte");
    expectTexts("Discard Toast.svelte?", "Toast.svelte will be deleted.");
  });

  it("preparer-un-commit CA-42: a staged rename says the rename and its changes will be lost", () => {
    open("staged", "renamed", "src/b.ts");
    expectTexts("Discard b.ts?", "The rename and its changes will be lost.");
  });

  it("preparer-un-commit CA-42: a staged deletion says staged and unstaged changes will be lost", () => {
    open("staged", "deleted", "gone.txt");
    expectTexts("Discard gone.txt?", "Staged and unstaged changes will be lost.");
  });

  it("preparer-un-commit CA-37: the all variant counts the files and offers Discard all", async () => {
    const ondiscard = vi.fn();
    const oncancel = vi.fn();
    render(DiscardDialog, {
      counts: { staged: 2, unstaged: 1, untracked: 1 },
      ondiscard,
      oncancel,
    });
    expect(screen.getByRole("dialog", { name: "Discard all changes?" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "2 staged, 1 unstaged and 1 untracked files will be lost. Untracked files will be deleted.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("This cannot be undone.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Discard" })).toBeNull();
    await fireEvent.keyDown(window, { key: "Escape" });
    expect(oncancel).toHaveBeenCalledTimes(1);
    expect(ondiscard).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole("button", { name: "Discard all" }));
    expect(ondiscard).toHaveBeenCalledTimes(1);
  });

  it("preparer-un-commit CA-25: Cancel has the focus, Cancel and Escape change nothing, Discard confirms", async () => {
    const { ondiscard, oncancel } = open("unstaged", "modified");
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await fireEvent.keyDown(window, { key: "Escape" });
    expect(oncancel).toHaveBeenCalledTimes(1);
    await fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(oncancel).toHaveBeenCalledTimes(2);
    expect(ondiscard).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(ondiscard).toHaveBeenCalledTimes(1);
  });
});
