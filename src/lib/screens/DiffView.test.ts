import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import DiffView from "./DiffView.svelte";
import type { FileChangeView, FileDiffView_Serialize as FileDiffView } from "../bindings";

const files: FileChangeView[] = [
  { path: "added.txt", status: "added" },
  { path: "gone.txt", status: "deleted" },
  { path: "logo.bin", status: "modified" },
  { path: "notes.txt", status: "modified" },
];

const diffs: Record<string, FileDiffView> = {
  "added.txt": {
    path: "added.txt",
    status: "added",
    binary: false,
    oldSize: null,
    newSize: null,
    lines: [
      { kind: "added", oldNumber: null, newNumber: 1, text: "alpha" },
      { kind: "added", oldNumber: null, newNumber: 2, text: "beta" },
    ],
  },
  "gone.txt": {
    path: "gone.txt",
    status: "deleted",
    binary: false,
    oldSize: null,
    newSize: null,
    lines: [{ kind: "removed", oldNumber: 1, newNumber: null, text: "old" }],
  },
  "logo.bin": {
    path: "logo.bin",
    status: "modified",
    binary: true,
    oldSize: 7,
    newSize: 11,
    lines: [],
  },
  "notes.txt": {
    path: "notes.txt",
    status: "modified",
    binary: false,
    oldSize: null,
    newSize: null,
    lines: [
      { kind: "context", oldNumber: 1, newNumber: 1, text: "one" },
      { kind: "removed", oldNumber: 2, newNumber: null, text: "two" },
      { kind: "added", oldNumber: null, newNumber: 2, text: "TWO" },
      { kind: "context", oldNumber: 3, newNumber: 3, text: "three" },
    ],
  },
};

function open(start: number, extra: Record<string, unknown> = {}) {
  const loadDiff = vi.fn(async (file: string) => diffs[file]);
  const onclose = vi.fn();
  render(DiffView, {
    commit: "a3f9c21".padEnd(40, "0"),
    parent: "c41d8e0".padEnd(40, "1"),
    summary: "Rework notes and logo",
    files,
    start,
    loadDiff,
    onclose,
    ...extra,
  });
  return { loadDiff, onclose };
}

/** Une ligne modifiée (indentation et identifiant), puis une ligne seulement ajoutée. */
const reworded: FileDiffView = {
  path: "notes.txt",
  status: "modified",
  binary: false,
  oldSize: null,
  newSize: null,
  lines: [
    { kind: "context", oldNumber: 1, newNumber: 1, text: "top" },
    { kind: "removed", oldNumber: 2, newNumber: null, text: "  if getUser(id)" },
    { kind: "added", oldNumber: null, newNumber: 2, text: "    if getUsers(id)" },
    { kind: "added", oldNumber: null, newNumber: 3, text: "  if getUser(all)" },
  ],
};

/** Texte exact et mots surlignés de chaque ligne modifiée, dans l'ordre d'affichage. */
const marked = () =>
  [...document.querySelectorAll("[data-kind]:not([data-kind=context])")].map((row) => ({
    text: row.querySelector(".t")!.textContent,
    words: [...row.querySelectorAll(".word")].map((w) => w.textContent),
  }));

const region = () => screen.getByRole("region", { name: "File diff" });
/** La zone qui défile : le navigateur n'y fait agir Page suivante que si elle a le focus. */
const content = () => within(region()).getByRole("group", { name: "Diff content" });

const rows = (container: Element) =>
  [...container.querySelectorAll("[data-kind]")].map((r) => ({
    kind: r.getAttribute("data-kind"),
    text: r.textContent?.replace(/\s+/g, " ").trim(),
  }));

describe("DiffView", () => {
  it("explorer-l-historique CA-26: shows the diff of the file, side by side, and a command switches to unified", async () => {
    open(3, { layout: "split" });
    await screen.findByText("TWO");
    expect(screen.getByText("notes.txt")).toBeInTheDocument();
    const before = document.querySelector("[data-side=before]")!;
    const after = document.querySelector("[data-side=after]")!;
    expect(rows(before)).toEqual([
      { kind: "context", text: "1 one" },
      { kind: "removed", text: "2 − two" },
      { kind: "context", text: "3 three" },
    ]);
    expect(rows(after)).toEqual([
      { kind: "context", text: "1 one" },
      { kind: "added", text: "2 + TWO" },
      { kind: "context", text: "3 three" },
    ]);
    expect(screen.getByRole("radio", { name: "Side by side" })).toBeChecked();
    expect(before.querySelector(".hunk")?.textContent).toBe("c41d8e0 (before)");
    expect(after.querySelector(".hunk")?.textContent).toBe("a3f9c21 (after)");

    await fireEvent.click(screen.getByRole("radio", { name: "Unified" }));
    expect(screen.getByRole("radio", { name: "Unified" })).toBeChecked();
    expect(document.querySelector("[data-side]")).toBeNull();
    const unified = document.querySelector("[data-layout=unified]")!;
    expect(rows(unified).map((r) => r.kind)).toEqual(["context", "removed", "added", "context"]);
  });

  it("explorer-l-historique CA-42: the header shows the status icon of the file, no letter, and it follows the file", async () => {
    open(3);
    await screen.findByText("TWO");
    const header = document.querySelector("header")!;
    const icon = () => within(header as HTMLElement).getByRole("img");
    expect(icon()).toHaveAttribute("title", "Modified");
    expect(icon().textContent?.trim()).toBe("");
    expect(icon().nextElementSibling).toHaveTextContent("notes.txt");

    await fireEvent.click(screen.getByRole("button", { name: "Previous file" }));
    await fireEvent.click(screen.getByRole("button", { name: "Previous file" }));
    await screen.findByText("old");
    expect(icon()).toHaveAttribute("title", "Deleted");
    await fireEvent.click(screen.getByRole("button", { name: "Previous file" }));
    await screen.findByText("alpha");
    expect(icon()).toHaveAttribute("title", "Added");
  });

  it("explorer-l-historique CA-42: a renamed file shows the Renamed icon and its new path only, and File i / n counts it once", async () => {
    const moved: FileChangeView[] = [
      { path: "docs/notes.txt", oldPath: "notes.txt", status: "renamed" },
      { path: "tiny.txt", status: "added" },
    ];
    const loadDiff = vi.fn(async (file: string) => ({
      path: file,
      oldPath: file === "docs/notes.txt" ? "notes.txt" : undefined,
      status: file === "docs/notes.txt" ? ("renamed" as const) : ("added" as const),
      binary: false,
      oldSize: null,
      newSize: null,
      lines: [{ kind: "context" as const, oldNumber: 1, newNumber: 1, text: "same" }],
    }));
    open(0, { files: moved, loadDiff });
    await screen.findAllByText("same");
    const header = document.querySelector("header") as HTMLElement;
    const icon = within(header).getByRole("img");
    expect(icon).toHaveAttribute("title", "Renamed");
    expect(icon.nextElementSibling).toHaveTextContent("docs/notes.txt");
    expect(header).not.toHaveTextContent("→ docs");
    expect(screen.getByText("File 1 / 2")).toBeInTheDocument();
    await fireEvent.click(screen.getByRole("button", { name: "Next file" }));
    await waitFor(() => expect(loadDiff).toHaveBeenLastCalledWith("tiny.txt"));
    expect(screen.getByText("File 2 / 2")).toBeInTheDocument();
    expect(within(header).getByRole("img")).toHaveAttribute("title", "Added");
  });

  it("explorer-l-historique CA-27: File i / n, next and previous show the neighbouring file of the commit", async () => {
    const { loadDiff } = open(2);
    await screen.findByText("Binary file", { exact: false });
    expect(screen.getByText("File 3 / 4")).toBeInTheDocument();

    await fireEvent.click(screen.getByRole("button", { name: "Next file" }));
    await screen.findByText("TWO");
    expect(screen.getByText("File 4 / 4")).toBeInTheDocument();
    expect(loadDiff).toHaveBeenLastCalledWith("notes.txt");
    expect(screen.getByRole("button", { name: "Next file" })).toBeDisabled();

    await fireEvent.click(screen.getByRole("button", { name: "Previous file" }));
    await screen.findByText("Binary file", { exact: false });
    await fireEvent.click(screen.getByRole("button", { name: "Previous file" }));
    await screen.findByText("old");
    expect(screen.getByText("File 2 / 4")).toBeInTheDocument();
    await fireEvent.click(screen.getByRole("button", { name: "Previous file" }));
    await screen.findByText("alpha");
    expect(screen.getByText("File 1 / 4")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous file" })).toBeDisabled();
  });

  it("explorer-l-historique CA-28: an added file shows only its after side, a deleted one only its before side", async () => {
    open(0, { layout: "split" });
    await screen.findByText("alpha");
    expect(document.querySelector("[data-side=before]")).toBeNull();
    expect(document.querySelector("[data-side=after]")).not.toBeNull();

    await fireEvent.click(screen.getByRole("button", { name: "Next file" }));
    await screen.findByText("old");
    expect(document.querySelector("[data-side=before]")).not.toBeNull();
    expect(document.querySelector("[data-side=after]")).toBeNull();
  });

  it("explorer-l-historique CA-28: a binary file shows Binary file with its sizes instead of content", async () => {
    open(2);
    const state = await screen.findByText("Binary file", { exact: false });
    expect(state).toHaveTextContent("7 B → 11 B");
    expect(document.querySelector("[data-kind]")).toBeNull();
  });

  it("preparer-un-commit CA-10: in a commit, a diff of more than 5 000 lines is folded without rendering a line, and Show diff reveals it", async () => {
    const big: FileDiffView = {
      path: "big.txt",
      status: "added",
      binary: false,
      oldSize: null,
      newSize: null,
      lines: Array.from({ length: 10_000 }, (_, i) => ({
        kind: "added" as const,
        oldNumber: null,
        newNumber: i + 1,
        text: `row ${i + 1}`,
      })),
    };
    open(0, { loadDiff: async () => big });
    await screen.findByText("Diff too large to display (10 000 lines).");
    expect(document.querySelector("[data-kind]")).toBeNull();
    // Pas de bouton Stage en lecture seule.
    expect(screen.queryByRole("button", { name: /Stage/ })).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: "Show diff" }));
    await screen.findByText("row 10000");
    expect(screen.queryByText(/Diff too large/)).toBeNull();
    // Rendre 10 000 lignes dans jsdom dépasse le délai par défaut (5 s) sur une machine lente.
  }, 20_000);

  it("explorer-l-historique CA-63, CA-66, CA-67: the changed words are marked, the same unified and side by side, and the text of a line stays exact", async () => {
    open(3, { loadDiff: async () => reworded });
    await screen.findByText("top");
    const expected = [
      { text: "  if getUser(id)", words: ["getUser"] },
      { text: "    if getUsers(id)", words: ["  ", "getUsers"] },
      { text: "  if getUser(all)", words: [] },
    ];
    expect(document.querySelector("[data-side]")).toBeNull();
    expect(marked()).toEqual(expected);

    await fireEvent.click(screen.getByRole("radio", { name: "Side by side" }));
    expect(document.querySelector("[data-side=before]")).not.toBeNull();
    expect(marked()).toEqual(expected);
    // Les signes restent affichés : la couleur n'est jamais seule.
    expect(rows(document.body).map((r) => r.text)).toEqual([
      "1 top",
      "2 − if getUser(id)",
      "1 top",
      "2 + if getUsers(id)",
      "3 + if getUser(all)",
    ]);
  });

  it("explorer-l-historique CA-68: a folded diff shows the changed words after Show diff", async () => {
    const big: FileDiffView = {
      ...reworded,
      lines: [
        ...reworded.lines,
        ...Array.from({ length: 5000 }, (_, i) => ({
          kind: "context" as const,
          oldNumber: i + 3,
          newNumber: i + 4,
          text: `row ${i + 1}`,
        })),
      ],
    };
    open(3, { loadDiff: async () => big });
    await screen.findByText("Diff too large to display (5 004 lines).");
    expect(document.querySelector(".word")).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: "Show diff" }));
    expect(marked().map((l) => l.words)).toEqual([["getUser"], ["  ", "getUsers"], []]);
  }, 20_000);

  it("explorer-l-historique CA-29: Escape and Back to graph ask to close", async () => {
    const { onclose } = open(3);
    await screen.findByText("TWO");
    await fireEvent.keyDown(window, { key: "Escape" });
    expect(onclose).toHaveBeenCalledTimes(1);
    await fireEvent.click(screen.getByRole("button", { name: /Back to graph/ }));
    expect(onclose).toHaveBeenCalledTimes(2);
  });

  it("explorer-l-historique CA-29: Escape with a menu open, a dialog open or a field focused does not ask to close", async () => {
    const { onclose } = open(3);
    await screen.findByText("TWO");
    for (const role of ["menu", "listbox", "dialog"]) {
      const overlay = document.createElement("div");
      overlay.setAttribute("role", role);
      document.body.appendChild(overlay);
      // Le menu se ferme pendant l'événement, sans `preventDefault` : comme `RepoPicker` ou `SyncButton`.
      const close = () => overlay.remove();
      document.body.addEventListener("keydown", close, { once: true });
      await fireEvent.keyDown(document.body, { key: "Escape" });
      expect(onclose).not.toHaveBeenCalled();
    }
    const field = document.createElement("textarea");
    document.body.appendChild(field);
    field.focus();
    await fireEvent.keyDown(field, { key: "Escape" });
    field.remove();
    expect(onclose).not.toHaveBeenCalled();
    expect(content()).toHaveFocus();
    await fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(onclose).toHaveBeenCalledTimes(1);
  });

  it("explorer-l-historique CA-60: unified by default, a click on the other layout is reported", async () => {
    const onlayout = vi.fn();
    open(3, { onlayout });
    await screen.findByText("TWO");
    expect(screen.getByRole("radio", { name: "Unified" })).toBeChecked();
    expect(document.querySelector("[data-side]")).toBeNull();
    await fireEvent.click(screen.getByRole("radio", { name: "Side by side" }));
    expect(onlayout).toHaveBeenCalledWith("split");
    expect(document.querySelector("[data-side=before]")).not.toBeNull();
  });

  it("explorer-l-historique CA-61: a title or a path that is cut can be read whole on hover and on focus", async () => {
    const cut = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(900);
    try {
      open(3);
      await screen.findByText("TWO");
      for (const text of ["Rework notes and logo", "notes.txt"]) {
        const shown = screen.getByText(text);
        expect(shown).toHaveAttribute("tabindex", "0");
        await fireEvent.focus(shown);
        expect(screen.getByRole("tooltip")).toHaveTextContent(text);
        await fireEvent.blur(shown);
        expect(screen.queryByRole("tooltip")).toBeNull();
        // Le survol est celui du texte et de son infobulle ensemble : leur parent.
        await fireEvent.mouseEnter(shown.parentElement!);
        expect(screen.getByRole("tooltip")).toHaveTextContent(text);
        await fireEvent.mouseLeave(shown.parentElement!);
        expect(screen.queryByRole("tooltip")).toBeNull();
      }
    } finally {
      cut.mockRestore();
    }
  });

  it("explorer-l-historique CA-29: Escape closes the tooltip of a cut text first, but still leaves a field at once", async () => {
    const cut = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(900);
    const field = document.createElement("textarea");
    document.body.appendChild(field);
    try {
      const { onclose } = open(3);
      await screen.findByText("TWO");
      const shown = screen.getByText("notes.txt");
      await fireEvent.focus(shown);
      await fireEvent.keyDown(shown, { key: "Escape" });
      expect(screen.queryByRole("tooltip")).toBeNull();
      expect(onclose).not.toHaveBeenCalled();
      await fireEvent.keyDown(shown, { key: "Escape" });
      expect(onclose).toHaveBeenCalledTimes(1);

      await fireEvent.mouseEnter(shown.parentElement!);
      expect(screen.getByRole("tooltip")).toBeInTheDocument();
      field.focus();
      await fireEvent.keyDown(field, { key: "Escape" });
      expect(screen.queryByRole("tooltip")).toBeNull();
      expect(content()).toHaveFocus();
      expect(onclose).toHaveBeenCalledTimes(1);
    } finally {
      field.remove();
      cut.mockRestore();
    }
  });

  it("explorer-l-historique CA-61: a title that fits has no tooltip and is not a tab stop", async () => {
    open(3);
    await screen.findByText("TWO");
    const shown = screen.getByText("Rework notes and logo");
    expect(shown).not.toHaveAttribute("tabindex");
    await fireEvent.mouseEnter(shown.parentElement!);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  for (const mode of ["commit", "work", "staged"] as const) {
    it(`explorer-l-historique CA-92: in ${mode} mode the area that scrolls has the focus once the diff is read`, async () => {
      open(3, { mode });
      expect(region()).toHaveFocus();
      await screen.findByText("TWO");
      expect(content()).toHaveFocus();
    });
  }

  it("explorer-l-historique CA-92: a diff that opens does not take back a focus moved elsewhere while it was read", async () => {
    const field = document.createElement("textarea");
    document.body.appendChild(field);
    try {
      open(3);
      field.focus();
      await screen.findByText("TWO");
      expect(field).toHaveFocus();
    } finally {
      field.remove();
    }
  });

  it("explorer-l-historique CA-92: another file or another reading leaves the focus where it is, in the diff or elsewhere", async () => {
    const button = document.createElement("button");
    document.body.appendChild(button);
    try {
      let read = diffs;
      const props = { mode: "work" as const, files, loadDiff: async (f: string) => read[f] };
      const { rerender } = render(DiffView, { ...props, start: 3, revision: 1, onclose: vi.fn() });
      await screen.findByText("TWO");

      await rerender({ start: 0 });
      await screen.findByText("beta");
      expect(content()).toHaveFocus();
      // Sans zone qui défile, le focus reste dans le diff, et la zone suivante le reprend.
      await rerender({ start: 2 });
      await screen.findByText(/^Binary file/);
      expect(region()).toHaveFocus();
      await rerender({ start: 3 });
      await screen.findByText("TWO");
      expect(content()).toHaveFocus();

      read = { ...diffs, "notes.txt": reworded };
      await rerender({ revision: 2 });
      await screen.findByText("top");
      expect(content()).toHaveFocus();

      button.focus();
      await rerender({ start: 0 });
      await screen.findByText("beta");
      expect(button).toHaveFocus();
      read = { ...diffs, "added.txt": { ...reworded, path: "added.txt" } };
      await rerender({ revision: 3 });
      await screen.findByText("top");
      expect(button).toHaveFocus();
    } finally {
      button.remove();
    }
  });

  it("a diff that cannot be read says so", async () => {
    open(3, {
      loadDiff: async () => {
        throw "boom";
      },
    });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("boom"));
  });
});

describe("DiffView gitmoji", () => {
  it("explorer-l-historique CA-70: the commit summary reads with emoji, cut or whole in its tooltip", async () => {
    const cut = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(900);
    try {
      open(0, { summary: ":bug: fix the token check" });
      const text = screen.getByText("🐛 fix the token check");
      await fireEvent.focus(text);
      expect(screen.getByRole("tooltip")).toHaveTextContent("🐛 fix the token check");
    } finally {
      cut.mockRestore();
    }
  });
});
