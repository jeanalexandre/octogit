import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import type { WorktreeView } from "../bindings";
import RefContextMenu from "./RefContextMenu.svelte";

const slot: WorktreeView = {
  name: "slot-1",
  path: "/dev/slot-1",
  branch: "feature/graph",
  head: "a".repeat(40),
  main: false,
  current: false,
  missing: false,
  locked: false,
  operation: false,
};

function props(overrides = {}) {
  return {
    menu: null,
    worktree: slot,
    oncheckout: vi.fn(),
    onclose: vi.fn(),
    onopenworktree: vi.fn(),
    ondeleteworktree: vi.fn(),
    ondeletebranch: vi.fn(),
    oninteractiverebase: vi.fn(),
    oncreatetag: vi.fn(),
    currentBranch: "main",
    receiving: { name: "main", kind: "branch" as const },
    ...overrides,
  };
}

const branch = { name: "feature/graph", kind: "branch" as const, x: 40, y: 60 };
const remote = { name: "origin/feature/graph", kind: "remote" as const, x: 40, y: 60 };
const worktree = { name: "slot-1", kind: "worktree" as const, path: slot.path, x: 40, y: 60 };
const labels = () => screen.getAllByRole("menuitem").map((i) => i.textContent?.trim());
const entry = (name: string) => screen.getByRole("menuitem", { name });

async function tipOf(name: string) {
  await fireEvent.mouseEnter(entry(name).parentElement as HTMLElement);
  // La première entrée, désactivée aussi, a le focus et montre sa propre raison : l'infobulle est lue par son lien.
  return document.getElementById(entry(name).getAttribute("aria-describedby")!)?.textContent.trim();
}

describe("RefContextMenu and worktrees", () => {
  it("utiliser-les-worktrees CA-3, CA-4, CA-11: the menu of a worktree has only Open worktree, focused, and Delete worktree, run by Enter or a click", async () => {
    const p = props({ menu: worktree });
    render(RefContextMenu, p);
    expect(labels()).toEqual(["Open worktree", "Delete worktree"]);
    expect(entry("Open worktree")).toHaveFocus();
    await fireEvent.click(entry("Open worktree"));
    expect(p.onopenworktree).toHaveBeenCalledWith("/dev/slot-1");
    expect(p.onclose).toHaveBeenCalledTimes(1);
  });

  it("utiliser-les-worktrees CA-5: Open worktree takes the place of Checkout on an occupied branch and on its origin/…", async () => {
    for (const menu of [branch, remote]) {
      const p = props({ menu });
      const { unmount } = render(RefContextMenu, p);
      expect(labels()[0]).toBe("Open worktree");
      expect(labels()).not.toContain("Checkout");
      // Le reste du menu ne change pas.
      expect(labels()).toContain(`Merge ${menu.name} into main`);
      await fireEvent.click(entry("Open worktree"));
      expect(p.onopenworktree).toHaveBeenCalledWith("/dev/slot-1");
      expect(p.oncheckout).not.toHaveBeenCalled();
      unmount();
    }
    render(RefContextMenu, props({ menu: branch, worktree: null }));
    expect(labels()[0]).toBe("Checkout");
  });

  it("utiliser-les-worktrees CA-6: Delete local of an occupied branch is disabled and names the worktree", async () => {
    const p = props({ menu: branch });
    render(RefContextMenu, p);
    expect(entry("Delete local")).toHaveAttribute("aria-disabled", "true");
    expect(await tipOf("Delete local")).toBe("Checked out in worktree slot-1.");
    await fireEvent.click(entry("Delete local"));
    expect(p.ondeletebranch).not.toHaveBeenCalled();
  });

  it("utiliser-les-worktrees CA-4, CA-9: Open worktree is disabled with its reason: open already, folder gone, operation in progress", async () => {
    for (const [over, reason] of [
      [{ worktree: { ...slot, current: true } }, "This worktree is already open."],
      [{ worktree: { ...slot, missing: true } }, "Folder not found: /dev/slot-1"],
      [{ operationBlocked: true }, "Operation in progress."],
    ] as const) {
      const p = props({ menu: worktree, ...over });
      const { unmount } = render(RefContextMenu, p);
      await fireEvent.click(entry("Open worktree"));
      expect(p.onopenworktree).not.toHaveBeenCalled();
      expect(await tipOf("Open worktree")).toBe(reason);
      unmount();
    }
  });

  it("utiliser-les-worktrees CA-11: Delete worktree is in the menu of a worktree and of the branch it occupies, folder gone or not", async () => {
    for (const over of [
      { menu: worktree },
      { menu: branch },
      { menu: worktree, worktree: { ...slot, missing: true } },
    ]) {
      const p = props(over);
      const { unmount } = render(RefContextMenu, p);
      await fireEvent.click(entry("Delete worktree"));
      expect(p.ondeleteworktree).toHaveBeenCalledExactlyOnceWith("/dev/slot-1");
      expect(p.onclose).toHaveBeenCalledTimes(1);
      unmount();
    }
    // Ni sur une branche libre, ni sur une `origin/…` : leur étiquette n'a pas l'icône d'arbre.
    for (const over of [{ menu: branch, worktree: null }, { menu: remote }]) {
      const { unmount } = render(RefContextMenu, props(over));
      expect(labels()).not.toContain("Delete worktree");
      unmount();
    }
  });

  it("utiliser-les-worktrees CA-17: Delete worktree is disabled with its reason: main, open, locked, operation in progress", async () => {
    for (const [over, reason] of [
      [{ worktree: { ...slot, main: true, current: true } }, "Main worktree cannot be deleted."],
      [{ worktree: { ...slot, main: true }, menu: branch }, "Main worktree cannot be deleted."],
      [{ worktree: { ...slot, current: true } }, "Current worktree cannot be deleted."],
      [{ worktree: { ...slot, locked: true } }, "Worktree is locked."],
      [{ worktree: { ...slot, operation: true } }, "Operation in progress."],
      [{ operationBlocked: true }, "Operation in progress."],
    ] as const) {
      const p = props({ menu: worktree, ...over });
      const { unmount } = render(RefContextMenu, p);
      expect(entry("Delete worktree")).toHaveAttribute("aria-disabled", "true");
      await fireEvent.click(entry("Delete worktree"));
      expect(p.ondeleteworktree).not.toHaveBeenCalled();
      expect(await tipOf("Delete worktree")).toBe(reason);
      unmount();
    }
  });
});
