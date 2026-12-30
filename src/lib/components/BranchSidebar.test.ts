import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import BranchSidebar from "./BranchSidebar.svelte";
import type { RefView, WorktreeView } from "../bindings";

const ref = (name: string, kind: RefView["kind"], current = false): RefView => ({
  name,
  kind,
  target: "c1",
  current,
  upstream: null,
  ahead: 0,
  behind: 0,
});

const refs: RefView[] = [
  { ...ref("main", "branch", true), upstream: "origin/main" },
  ref("origin/main", "remote"),
  ref("upstream/dev", "remote"),
  ref("v1.0.0", "tag"),
  ref("stash@{0}", "stash"),
];

function props(overrides = {}) {
  return { refs, stashTitles: {}, ...overrides };
}

const titles = ["Local", "Worktrees", "origin", "upstream", "Tags", "Stashes"];

const worktree = (name: string, over: Partial<WorktreeView> = {}): WorktreeView => ({
  name,
  path: `/dev/${name}`,
  branch: `feat/${name}`,
  head: "a1b2c3d4e5",
  main: false,
  current: false,
  missing: false,
  locked: false,
  operation: false,
  ...over,
});
const worktrees = [
  worktree("repo", { main: true, current: true, branch: "main" }),
  worktree("slot-1"),
  worktree("slot-2", { branch: null }),
  worktree("slot-3", { missing: true }),
];

describe("BranchSidebar Worktrees section", () => {
  const row = (name: RegExp) => screen.getByRole("button", { name });

  it("utiliser-les-worktrees CA-1: the section follows Local, with the folder, its branch or short SHA, and the path as tooltip", () => {
    render(BranchSidebar, props({ worktrees }));
    const headings = screen.getAllByRole("heading").map((h) => h.textContent?.trim());
    expect(headings.slice(0, 2)).toEqual(["Local · 1", "Worktrees · 4"]);
    expect(row(/slot-1/)).toHaveTextContent("feat/slot-1");
    expect(row(/slot-1/)).toHaveAttribute("title", "/dev/slot-1");
    expect(row(/slot-2/)).toHaveTextContent("a1b2c3d");
    expect(row(/slot-2/)).not.toHaveTextContent("a1b2c3d4");
    expect(row(/^repo/)).toHaveAttribute("aria-current", "true");
    expect(row(/slot-1/)).not.toHaveAttribute("aria-current");
  });

  it("utiliser-les-worktrees CA-1: with the main worktree only, the header stands alone", () => {
    const { container } = render(BranchSidebar, props({ worktrees: worktrees.slice(0, 1) }));
    expect(screen.getByRole("heading", { name: "Worktrees · 0" })).toBeInTheDocument();
    expect(container.querySelector("[data-worktree]")).toBeNull();
    expect(screen.queryByRole("separator", { name: "Resize Worktrees" })).toBeNull();
  });

  it("utiliser-les-worktrees CA-1: the section folds and resizes like the others", async () => {
    const [onsectiontoggle, onheight] = [vi.fn(), vi.fn()];
    render(BranchSidebar, props({ worktrees, onsectiontoggle, onheight }));
    await fireEvent.keyDown(screen.getByRole("separator", { name: "Resize Worktrees" }), {
      key: "ArrowUp",
    });
    expect(onheight).toHaveBeenCalledWith("worktrees", 72);
    await fireEvent.click(screen.getByRole("button", { name: "Worktrees · 4" }));
    expect(onsectiontoggle).toHaveBeenCalledWith("worktrees", true);
    expect(screen.queryByRole("button", { name: /slot-1/ })).toBeNull();
  });

  it("utiliser-les-worktrees CA-4, CA-10: a double click or Enter opens the worktree, a right click or Shift+F10 opens its menu", async () => {
    const [onworktreeopen, onworktreecontextmenu] = [vi.fn(), vi.fn()];
    render(BranchSidebar, props({ worktrees, onworktreeopen, onworktreecontextmenu }));
    await fireEvent.dblClick(row(/slot-1/));
    await fireEvent.keyDown(row(/slot-2/), { key: "Enter" });
    expect(onworktreeopen.mock.calls).toEqual([["/dev/slot-1"], ["/dev/slot-2"]]);
    expect(row(/slot-1/)).toHaveAttribute("tabindex", "0");
    await fireEvent.contextMenu(row(/slot-1/));
    await fireEvent.keyDown(row(/slot-2/), { key: "F10", shiftKey: true });
    expect(onworktreecontextmenu.mock.calls.map(([path]) => path)).toEqual([
      "/dev/slot-1",
      "/dev/slot-2",
    ]);
  });

  it("utiliser-les-worktrees CA-9: a missing folder stays listed, dimmed, and says it is not found", () => {
    render(BranchSidebar, props({ worktrees }));
    expect(row(/slot-3/)).toHaveAttribute("aria-disabled", "true");
    expect(row(/slot-3/)).toHaveAttribute("title", "Folder not found: /dev/slot-3");
    expect(row(/slot-3/)).toHaveClass("missing");
  });
});

describe("BranchSidebar collapse and floating pane", () => {
  it("organiser-l-espace CA-9: the header button folds the panel into one icon per section named by a tooltip, and unfolds it", async () => {
    const onpaneltoggle = vi.fn();
    const { rerender } = render(BranchSidebar, props({ onpaneltoggle }));
    expect(screen.getByRole("heading", { name: /Local/ })).toBeInTheDocument();

    await fireEvent.click(screen.getByRole("button", { name: "Collapse branches panel" }));
    expect(onpaneltoggle).toHaveBeenLastCalledWith(true);

    await rerender(props({ onpaneltoggle, panelCollapsed: true }));
    expect(screen.queryByRole("heading")).toBeNull();
    for (const title of titles) {
      const icon = screen.getByRole("button", { name: title });
      expect(icon).toHaveAttribute("title", title);
      expect(icon.querySelector("svg")).not.toBeNull();
    }

    await fireEvent.click(screen.getByRole("button", { name: "Expand branches panel" }));
    expect(onpaneltoggle).toHaveBeenLastCalledWith(false);
    await rerender(props({ onpaneltoggle, panelCollapsed: false }));
    expect(screen.getByRole("heading", { name: /Local/ })).toBeInTheDocument();
  });

  it("organiser-l-espace CA-9: no keyboard shortcut folds the panel", async () => {
    const onpaneltoggle = vi.fn();
    render(BranchSidebar, props({ onpaneltoggle }));
    for (const init of [
      { key: "b", metaKey: true },
      { key: "\\", metaKey: true },
      { key: "b", ctrlKey: true },
      { key: "b", metaKey: true, shiftKey: true },
    ]) {
      await fireEvent.keyDown(document.body, init);
      await fireEvent.keyDown(screen.getByRole("navigation"), init);
    }
    expect(onpaneltoggle).not.toHaveBeenCalled();
  });

  it("organiser-l-espace CA-10: an icon opens its section in a floating pane, Escape closes it and gives the focus back to the icon", async () => {
    render(BranchSidebar, props({ panelCollapsed: true }));
    expect(screen.queryByRole("region")).toBeNull();

    const icon = screen.getByRole("button", { name: "origin" });
    await fireEvent.click(icon);
    const pane = screen.getByRole("region", { name: "origin" });
    expect(pane).toHaveTextContent("main");
    expect(icon).toHaveAttribute("aria-expanded", "true");

    await fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("region")).toBeNull();
    expect(icon).toHaveFocus();
  });

  it("organiser-l-espace CA-10: a click outside closes the pane, a click inside keeps it, another icon switches section", async () => {
    render(BranchSidebar, props({ panelCollapsed: true }));
    await fireEvent.click(screen.getByRole("button", { name: "Local" }));
    const pane = screen.getByRole("region", { name: "Local" });

    await fireEvent.pointerDown(pane);
    expect(screen.getByRole("region", { name: "Local" })).toBeInTheDocument();

    await fireEvent.click(screen.getByRole("button", { name: "Tags" }));
    expect(screen.getByRole("region", { name: "Tags" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Local" })).toBeNull();

    await fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("organiser-l-espace CA-10: the pane keeps the gestures of the panel (section fold)", async () => {
    const onsectiontoggle = vi.fn();
    render(BranchSidebar, props({ panelCollapsed: true, onsectiontoggle }));
    await fireEvent.click(screen.getByRole("button", { name: "Local" }));
    const pane = screen.getByRole("region", { name: "Local" });
    await fireEvent.click(pane.querySelector(".section-toggle") as HTMLElement);
    expect(onsectiontoggle).toHaveBeenCalledWith("local", true);
  });
});

describe("BranchSidebar Not published", () => {
  it("gerer-les-branches CA-18: a local branch without tracking shows Not published, a tracked one and remotes do not", () => {
    const tracked: RefView = { ...ref("develop", "branch"), upstream: "origin/develop" };
    render(BranchSidebar, {
      refs: [
        ref("main", "branch", true),
        ref("feature/profiles", "branch"),
        tracked,
        ref("origin/develop", "remote"),
      ],
      stashTitles: {},
    });
    const row = (name: string) =>
      document.querySelector(`[data-ref-name="${name}"]`) as HTMLElement;
    expect(within(row("feature/profiles")).getByText("Not published")).toBeVisible();
    expect(within(row("main")).getByText("Not published")).toBeVisible();
    expect(within(row("develop")).queryByText("Not published")).toBeNull();
    expect(within(row("origin/develop")).queryByText("Not published")).toBeNull();
  });
});

describe("BranchSidebar receiving branch", () => {
  it("integrer-une-branche CA-1: a click on a local branch or an origin/… branch reports its name", async () => {
    const onrefclick = vi.fn();
    render(BranchSidebar, props({ onrefclick }));
    const [local, remote] = screen.getAllByRole("button", { name: "main" });
    await fireEvent.click(local);
    expect(onrefclick).toHaveBeenLastCalledWith("main");
    await fireEvent.click(remote);
    expect(onrefclick).toHaveBeenLastCalledWith("origin/main");
    await fireEvent.click(local, { detail: 2 });
    expect(onrefclick).toHaveBeenCalledTimes(2);
  });

  it("integrer-une-branche CA-1: the selected branch carries a non-colour mark", async () => {
    const { rerender } = render(BranchSidebar, props({ selectedRef: "origin/main" }));
    const [local, remote] = screen.getAllByRole("button", { name: "main" });
    expect(remote).toHaveAttribute("aria-pressed", "true");
    expect(remote.querySelector("[data-receiving]")).not.toBeNull();
    expect(local).not.toHaveAttribute("aria-pressed", "true");
    expect(local.querySelector("[data-receiving]")).toBeNull();
    await rerender(props({ selectedRef: null }));
    expect(screen.queryByText("▸")).toBeNull();
  });
});

describe("BranchSidebar checkout gestures", () => {
  const rows = () => screen.getAllByRole("button", { name: "main" });

  it("gerer-les-branches CA-1: a double-click on a local branch or an origin/… branch asks for its checkout by its full name", async () => {
    const onrefdblclick = vi.fn();
    render(BranchSidebar, props({ onrefdblclick }));
    const [local, remote] = rows();
    await fireEvent.dblClick(local);
    expect(onrefdblclick).toHaveBeenLastCalledWith("main");
    await fireEvent.dblClick(remote);
    expect(onrefdblclick).toHaveBeenLastCalledWith("origin/main");
    expect(onrefdblclick).toHaveBeenCalledTimes(2);
  });

  it("gerer-les-branches CA-23: tags and stashes have no checkout gesture", async () => {
    const onrefdblclick = vi.fn();
    const onrefcontextmenu = vi.fn();
    render(BranchSidebar, props({ onrefdblclick, onrefcontextmenu }));
    for (const text of ["v1.0.0", "stash@{0}"]) {
      const row = screen.getByText(text);
      await fireEvent.dblClick(row);
      await fireEvent.keyDown(row, { key: "Enter" });
    }
    // Les menus d'un stash et d'un tag sont testés plus bas (preparer-un-commit CA-19, synchroniser CA-24).
    expect(onrefdblclick).not.toHaveBeenCalled();
    expect(onrefcontextmenu).not.toHaveBeenCalled();
  });

  it("synchroniser CA-24: a right-click, the menu key or Shift+F10 on a tag asks for its menu with its name", async () => {
    const onrefcontextmenu = vi.fn();
    render(BranchSidebar, props({ onrefcontextmenu }));
    const row = screen.getByText("v1.0.0");
    await fireEvent.contextMenu(row);
    expect(onrefcontextmenu).toHaveBeenLastCalledWith("v1.0.0", expect.any(MouseEvent));
    const item = row.closest("[tabindex]") as HTMLElement;
    await fireEvent.keyDown(item, { key: "F10", shiftKey: true });
    await fireEvent.keyDown(item, { key: "ContextMenu" });
    expect(onrefcontextmenu).toHaveBeenCalledTimes(3);
  });

  it("preparer-un-commit CA-19: a right-click, the menu key or Shift+F10 on a stash asks for its menu with its name", async () => {
    const onrefcontextmenu = vi.fn();
    render(BranchSidebar, props({ onrefcontextmenu }));
    const row = screen.getByText("stash@{0}");
    await fireEvent.contextMenu(row);
    expect(onrefcontextmenu).toHaveBeenLastCalledWith("stash@{0}", expect.any(MouseEvent));
    const item = row.closest("[tabindex]") as HTMLElement;
    await fireEvent.keyDown(item, { key: "F10", shiftKey: true });
    await fireEvent.keyDown(item, { key: "ContextMenu" });
    expect(onrefcontextmenu).toHaveBeenCalledTimes(3);
  });

  it("gerer-les-branches CA-3: a right-click or Shift+F10 on a branch asks for its menu with its name", async () => {
    const onrefcontextmenu = vi.fn();
    render(BranchSidebar, props({ onrefcontextmenu }));
    const [local, remote] = rows();
    await fireEvent.contextMenu(remote);
    expect(onrefcontextmenu).toHaveBeenLastCalledWith("origin/main", expect.any(MouseEvent));
    await fireEvent.keyDown(local, { key: "F10", shiftKey: true });
    expect(onrefcontextmenu).toHaveBeenLastCalledWith("main", expect.any(MouseEvent));
    await fireEvent.keyDown(local, { key: "ContextMenu" });
    expect(onrefcontextmenu).toHaveBeenCalledTimes(3);
  });

  it("gerer-les-branches CA-1: Enter on a focused branch is the double-click, for the keyboard", async () => {
    const onrefdblclick = vi.fn();
    render(BranchSidebar, props({ onrefdblclick }));
    const [, remote] = rows();
    remote.focus();
    await fireEvent.keyDown(remote, { key: "Enter" });
    expect(onrefdblclick).toHaveBeenCalledWith("origin/main");
  });

  it("organiser-l-espace CA-10: a checkout from the floating pane closes it and gives the focus back to its icon", async () => {
    const onrefdblclick = vi.fn();
    render(BranchSidebar, props({ panelCollapsed: true, onrefdblclick }));
    const icon = screen.getByRole("button", { name: "origin" });
    await fireEvent.click(icon);
    const pane = screen.getByRole("region", { name: "origin" });
    await fireEvent.dblClick(within(pane).getByRole("button", { name: "main" }));
    expect(onrefdblclick).toHaveBeenCalledWith("origin/main");
    expect(screen.queryByRole("region")).toBeNull();
    expect(icon).toHaveFocus();
  });

  it("organiser-l-espace CA-10: a checkout started from the menu opened by Shift+F10 in the floating pane closes it", async () => {
    const onrefcontextmenu = vi.fn();
    const { rerender } = render(
      BranchSidebar,
      props({ panelCollapsed: true, onrefcontextmenu, checkoutStarts: 0 }),
    );
    const icon = screen.getByRole("button", { name: "origin" });
    await fireEvent.click(icon);
    const row = within(screen.getByRole("region", { name: "origin" })).getByRole("button", {
      name: "main",
    });
    await fireEvent.keyDown(row, { key: "F10", shiftKey: true });
    expect(onrefcontextmenu).toHaveBeenCalledWith("origin/main", expect.any(MouseEvent));
    expect(screen.getByRole("region", { name: "origin" })).toBeInTheDocument();
    await rerender({ checkoutStarts: 1 });
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("organiser-l-espace CA-10: a checkout from the unfolded panel closes nothing", async () => {
    const onpaneltoggle = vi.fn();
    const onrefdblclick = vi.fn();
    render(BranchSidebar, props({ onpaneltoggle, onrefdblclick }));
    await fireEvent.dblClick(rows()[0]);
    expect(onrefdblclick).toHaveBeenCalledWith("main");
    expect(onpaneltoggle).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: /Local/ })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Branches" })).toBeInTheDocument();
  });
});

describe("BranchSidebar gitmoji", () => {
  it("explorer-l-historique CA-70: a stash summary reads with emoji, a branch name does not change", () => {
    render(
      BranchSidebar,
      props({
        refs: [ref("fix/:bug:", "branch"), ref("stash@{0}", "stash")],
        stashTitles: { "stash@{0}": "On main: :bug: token check" },
      }),
    );
    expect(screen.getByRole("button", { name: /stash@\{0\}/ })).toHaveTextContent(
      "On main: 🐛 token check",
    );
    expect(document.querySelector('[data-ref-name="fix/:bug:"]')).toHaveTextContent(":bug:");
  });
});
