import { fireEvent, render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { describe, expect, it, vi } from "vitest";
import type { RefView } from "../bindings";
import Toolbar from "./Toolbar.svelte";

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
  ref("develop", "branch", true),
  ref("feature/graph", "branch"),
  ref("feature/profiles", "branch"),
  ref("main", "branch"),
  ref("origin/develop", "remote"),
  ref("origin/feature/graph", "remote"),
  ref("origin/main", "remote"),
  ref("v1.0.0", "tag"),
  ref("stash@{0}", "stash"),
];

const names = () => screen.getAllByRole("option").map((o) => o.textContent?.trim());

async function open() {
  await fireEvent.click(screen.getByRole("button", { name: /Switch branch/ }));
}

/** Tape `text` dans le champ de filtre. */
async function type(text: string) {
  await fireEvent.input(screen.getByRole("combobox"), { target: { value: text } });
}

async function key(name: string) {
  await fireEvent.keyDown(screen.getByRole("combobox"), { key: name });
}

describe("Toolbar branch selector", () => {
  it("gerer-les-branches CA-2: the button names the current branch and opens the list of local and origin/… branches, never tags or stashes", async () => {
    render(Toolbar, { refs, onselect: vi.fn() });
    expect(screen.getByRole("button", { name: /Switch branch/ })).toHaveTextContent("develop");
    expect(screen.queryByRole("listbox")).toBeNull();
    await open();
    expect(names()).toEqual([
      "develop",
      "feature/graph",
      "feature/profiles",
      "main",
      "origin/develop",
      "origin/feature/graph",
      "origin/main",
    ]);
  });

  it("gerer-les-branches CA-2: typing `graph` leaves only feature/graph and origin/feature/graph", async () => {
    render(Toolbar, { refs, onselect: vi.fn() });
    await open();
    await type("graph");
    expect(names()).toEqual(["feature/graph", "origin/feature/graph"]);
    await type("GRAPH");
    expect(names()).toEqual(["feature/graph", "origin/feature/graph"]);
  });

  it("gerer-les-branches CA-2: a filter that matches nothing says so and offers no option", async () => {
    const onselect = vi.fn();
    render(Toolbar, { refs, onselect });
    await open();
    await type("zzz");
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByText("No matching branch")).toBeVisible();
    await key("Enter");
    expect(onselect).not.toHaveBeenCalled();
  });

  it("gerer-les-branches CA-2: choosing an entry asks for its checkout and closes the list", async () => {
    const onselect = vi.fn();
    render(Toolbar, { refs, onselect });
    await open();
    await type("graph");
    await fireEvent.click(screen.getByRole("option", { name: "origin/feature/graph" }));
    expect(onselect).toHaveBeenCalledTimes(1);
    expect(onselect).toHaveBeenCalledWith("origin/feature/graph");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("gerer-les-branches CA-2: all by keyboard: type, arrows, Enter; Escape closes without a checkout", async () => {
    const onselect = vi.fn();
    render(Toolbar, { refs, onselect });
    await open();
    expect(screen.getByRole("combobox")).toHaveFocus();
    await type("graph");
    await key("ArrowDown");
    await key("Enter");
    expect(onselect).toHaveBeenLastCalledWith("origin/feature/graph");

    await open();
    await type("graph");
    await key("Enter");
    expect(onselect).toHaveBeenLastCalledWith("feature/graph");

    await open();
    await type("graph");
    await key("Escape");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("button", { name: /Switch branch/ })).toHaveFocus();
    expect(onselect).toHaveBeenCalledTimes(2);
  });

  it("gerer-les-branches CA-8: Branch asks to create a branch and closes the list of branches", async () => {
    const onbranch = vi.fn();
    render(Toolbar, { refs, onselect: vi.fn(), onbranch });
    await open();
    await fireEvent.click(screen.getByRole("button", { name: "Branch" }));
    expect(onbranch).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("gerer-les-branches CA-8: Branch is unavailable without a current branch", async () => {
    const onbranch = vi.fn();
    render(Toolbar, { refs: refs.filter((r) => !r.current), onselect: vi.fn(), onbranch });
    const branch = screen.getByRole("button", { name: "Branch" });
    expect(branch).toHaveAttribute("aria-disabled", "true");
    await fireEvent.click(branch);
    expect(onbranch).not.toHaveBeenCalled();
  });

  it("choisir-l-apparence CA-24: Branch has a 16 px icon before its label, in row 2", () => {
    render(Toolbar, { refs, onselect: vi.fn(), onbranch: vi.fn() });
    const branch = screen.getByRole("button", { name: "Branch" });
    expect(branch).toHaveAttribute("data-branch-button");
    const label = branch.querySelector(".label") as HTMLElement;
    expect(label).toHaveTextContent("Branch");
    const icon = branch.querySelector("svg") as SVGElement;
    expect(icon.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(branch.querySelector("svg")).toHaveAttribute("width", "16");
    expect(branch.querySelector("svg")).toHaveAttribute("stroke-width", "1.8");
    // Ligne 1 : le sélecteur ; ligne 2 : les boutons d'action.
    const row1 = screen.getByRole("button", { name: /Switch branch/ }).closest(".row1");
    const row2 = branch.closest(".row2");
    expect(row1).not.toBeNull();
    expect(row2).not.toBeNull();
    expect(row1).not.toBe(row2);
    expect(row1?.contains(branch)).toBe(false);
  });

  it("choisir-l-apparence CA-24 / preparer-un-commit CA-32: row 2 orders the slots Fetch, Push, Branch, Stash, Pop", () => {
    render(Toolbar, {
      refs,
      onselect: vi.fn(),
      before: createRawSnippet(() => ({
        render: () => "<span data-testid='before'>Fetch Push</span>",
      })),
      after: createRawSnippet(() => ({
        render: () => "<span data-testid='after'>Stash Pop</span>",
      })),
    });
    const before = screen.getByTestId("before");
    const branch = screen.getByRole("button", { name: "Branch" });
    const after = screen.getByTestId("after");
    expect(before.compareDocumentPosition(branch) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(branch.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("preparer-un-commit CA-34 / choisir-l-apparence CA-24: an operation in progress disables Branch and the selector with « Operation in progress. »", async () => {
    const onbranch = vi.fn();
    render(Toolbar, { refs, onselect: vi.fn(), onbranch, operationBlocked: true });
    const branch = screen.getByRole("button", { name: "Branch" });
    expect(branch).toHaveAttribute("aria-disabled", "true");
    expect(branch).not.toHaveAttribute("title");
    await fireEvent.focus(branch);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Operation in progress.");
    await fireEvent.click(branch);
    expect(onbranch).not.toHaveBeenCalled();
  });

  it("gerer-les-branches CA-2: a click outside closes the list", async () => {
    const onselect = vi.fn();
    render(Toolbar, { refs, onselect });
    await open();
    await fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onselect).not.toHaveBeenCalled();
  });

  it("signaler-un-bug CA-1: an icon alone at the right of row 1, after the status, tooltip « Report a bug »", async () => {
    const onreportbug = vi.fn();
    render(Toolbar, {
      refs,
      onselect: vi.fn(),
      onreportbug,
      status: createRawSnippet(() => ({
        render: () => '<span data-testid="status">status</span>',
      })),
    });
    const button = screen.getByRole("button", { name: "Report a bug" });
    expect(button).toHaveTextContent("");
    expect(button.querySelector("svg")).not.toBeNull();
    const status = screen.getByTestId("status");
    expect(status.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button.closest(".row1")).not.toBeNull();
    expect(screen.queryByRole("tooltip")).toBeNull();
    await fireEvent.mouseEnter(button.parentElement!);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Report a bug");
    await fireEvent.mouseLeave(button.parentElement!);
    await fireEvent.focus(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Report a bug");
    expect(button).toHaveAttribute("aria-describedby", screen.getByRole("tooltip").id);
    await fireEvent.click(button);
    expect(onreportbug).toHaveBeenCalledTimes(1);
  });

  it("signaler-un-bug CA-1: no handler, no icon", () => {
    render(Toolbar, { refs, onselect: vi.fn() });
    expect(screen.queryByRole("button", { name: "Report a bug" })).toBeNull();
  });
});
