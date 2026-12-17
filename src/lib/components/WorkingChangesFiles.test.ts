import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import WorkingChanges from "./WorkingChanges.svelte";
import type { WorkingTreeView } from "../bindings";

const tree: WorkingTreeView = {
  unstaged: [
    { path: "file.txt", status: "modified" },
    { path: "lib/ProfileBadge.svelte", status: "added" },
  ],
  staged: [{ path: "keep.txt", status: "modified" }],
};

function open(extra: Record<string, unknown> = {}) {
  const onopenfile = vi.fn();
  const onfilecontextmenu = vi.fn();
  render(WorkingChanges, {
    tree,
    onstageall: () => {},
    onunstageall: () => {},
    oncommit: async () => {},
    onloadlast: async () => "",
    onopenfile,
    onfilecontextmenu,
    ...extra,
  });
  return { onopenfile, onfilecontextmenu };
}

describe("WorkingChanges, files", () => {
  it("preparer-un-commit CA-6 and CA-24: a click on a file opens it with its group and its rank in that group", async () => {
    const { onopenfile } = open();
    await fireEvent.click(screen.getByRole("button", { name: /ProfileBadge\.svelte/ }));
    expect(onopenfile).toHaveBeenLastCalledWith("unstaged", 1);
    await fireEvent.click(screen.getByRole("button", { name: /keep\.txt/ }));
    expect(onopenfile).toHaveBeenLastCalledWith("staged", 0);
  });

  it("preparer-un-commit CA-25, CA-26 and CA-39: the context menu is offered on files of both groups, with their group", async () => {
    const { onfilecontextmenu } = open();
    await fireEvent.contextMenu(screen.getByRole("button", { name: /ProfileBadge\.svelte/ }));
    expect(onfilecontextmenu).toHaveBeenCalledTimes(1);
    expect(onfilecontextmenu.mock.calls[0][0]).toBe("unstaged");
    expect(onfilecontextmenu.mock.calls[0][1]).toEqual({
      path: "lib/ProfileBadge.svelte",
      status: "added",
    });
    await fireEvent.contextMenu(screen.getByRole("button", { name: /keep\.txt/ }));
    expect(onfilecontextmenu).toHaveBeenCalledTimes(2);
    expect(onfilecontextmenu.mock.calls[1][0]).toBe("staged");
    expect(onfilecontextmenu.mock.calls[1][1]).toEqual({ path: "keep.txt", status: "modified" });
  });
});
