import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CommitDetail from "./CommitDetail.svelte";
import FilePath from "./FilePath.svelte";
import RepoPicker from "./RepoPicker.svelte";
import ResetHardDialog from "./ResetHardDialog.svelte";

const GRAPH = "src/lib/components/graph/CommitGraph.svelte";
/** Largeur d'un caractère, celle du canevas de `test-setup.ts`. */
const CHAR = 10;

/** Colonnes disponibles : jsdom ne met rien en page, les largeurs sont simulées. */
let columns = 100;
/** Relance la mesure, comme un changement de largeur. */
let resize = () => {};

beforeEach(() => {
  columns = 100;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => columns * CHAR);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    return Math.max(columns, this.textContent?.trim().length ?? 0) * CHAR;
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      private readonly targets = new Set<Element>();
      constructor(private readonly callback: (entries: { target: Element }[]) => void) {
        resize = () => callback([...this.targets].map((target) => ({ target })));
      }
      observe(target: Element) {
        this.targets.add(target);
        this.callback([{ target }]);
      }
      unobserve(target: Element) {
        this.targets.delete(target);
      }
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const part = (name: string) =>
  document.querySelector<HTMLElement>(`.${name}[data-text]`)?.dataset.text;
const shown = () => `${part("folders")}${part("name")}`;
const tooltip = () => document.querySelector('[role="tooltip"]');

describe("FilePath", () => {
  it("explorer-l-historique CA-83: a path that fits is whole, folders and name apart, without tooltip nor tab stop", async () => {
    render(FilePath, { path: GRAPH });
    expect(part("folders")).toBe("src/lib/components/graph/");
    expect(part("name")).toBe("CommitGraph.svelte");
    const text = screen.getByText(GRAPH);
    expect(text).not.toHaveAttribute("tabindex");
    await fireEvent.mouseEnter(text.parentElement!);
    expect(tooltip()).toBeNull();
  });

  it("explorer-l-historique CA-83: a cut path keeps its whole text for assistive technologies and opens its tooltip on hover and focus", async () => {
    columns = 28;
    render(FilePath, { path: GRAPH });
    await tick();
    expect(shown()).toBe("src/lib/…/CommitGraph.svelte");
    const text = screen.getByText(GRAPH);
    expect(text).toHaveAttribute("tabindex", "0");
    expect(document.querySelector(".folders")!.closest("[aria-hidden=true]")).not.toBeNull();
    await fireEvent.mouseEnter(text.parentElement!);
    expect(screen.getByRole("tooltip")).toHaveTextContent(GRAPH);
    await fireEvent.mouseLeave(text.parentElement!);
    expect(tooltip()).toBeNull();
    await fireEvent.focus(text);
    expect(screen.getByRole("tooltip")).toHaveTextContent(GRAPH);
  });

  it("explorer-l-historique CA-83: the cut follows the width and the file", async () => {
    const { rerender } = render(FilePath, { path: GRAPH });
    columns = 20;
    resize();
    await tick();
    expect(shown()).toBe("…/CommitGraph.svelte");
    await rerender({ path: "docs/specs/ux/stack.md" });
    expect(shown()).toBe("docs/…/stack.md");
    await rerender({ path: "docs/stack.md" });
    expect(shown()).toBe("docs/stack.md");
  });
});

describe("in a list", () => {
  it("explorer-l-historique CA-83: the row that has the focus opens the tooltip, without a tab stop nor a doubled name", async () => {
    columns = 28;
    render(CommitDetail, {
      detail: {
        id: "a".repeat(40),
        message: "Rework",
        author: "Alice",
        email: "alice@example.com",
        timestamp: 0,
        parents: [],
        signed: false,
        files: [{ path: GRAPH, status: "modified" }],
      },
    });
    await tick();
    const row = screen.getByRole("button", { name: new RegExp(GRAPH) });
    expect(row.querySelector("[tabindex]")).toBeNull();
    row.focus();
    await tick();
    expect(tooltip()).toHaveTextContent(GRAPH);
    expect(screen.getByRole("button", { name: `Modified ${GRAPH}` })).toBe(row);
    row.blur();
    await tick();
    expect(tooltip()).toBeNull();
  });

  it("revenir-en-arriere CA-13: Tab reaches the cut paths of ResetHardDialog, which keeps the focus", async () => {
    columns = 28;
    render(ResetHardDialog, {
      branch: "main",
      base: "c".repeat(40),
      commits: [],
      files: [
        { path: GRAPH, status: "modified" },
        { path: "a.ts", status: "modified" },
      ],
      onreset: vi.fn(),
      oncancel: vi.fn(),
    });
    await tick();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await fireEvent.keyDown(document.activeElement!, { key: "Tab", shiftKey: true });
    expect(screen.getByText(GRAPH, { selector: ".path" })).toHaveFocus();
    await tick();
    expect(tooltip()).toHaveTextContent(GRAPH);
    await fireEvent.keyDown(document.activeElement!, { key: "Tab", shiftKey: true });
    expect(screen.getByRole("button", { name: "Hard reset" })).toHaveFocus();
  });

  it("changer-de-compte CA-10: during an operation the recent repositories have a single tooltip, the reason", async () => {
    columns = 12;
    const path = "/Users/me/Dev/Pro/octogit";
    const open = async (operationBlocked: boolean) => {
      const { unmount } = render(RepoPicker, {
        recent: [{ name: "octogit", path, lastOpened: null }],
        current: null,
        onopen: vi.fn(),
        onchoose: vi.fn(),
        operationBlocked,
      });
      await fireEvent.click(screen.getByRole("button", { name: "Recent" }));
      expect(shown()).toBe("/…/octogit");
      await fireEvent.mouseEnter(screen.getByText(path).parentElement!);
      return unmount;
    };
    const unmount = await open(false);
    expect(tooltip()).toHaveTextContent(path);
    unmount();
    await open(true);
    expect(tooltip()).toBeNull();
  });
});
