import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ConflictResolver from "./ConflictResolver.svelte";
import { resetToasts, toastState } from "../toasts.svelte";
import type { ConflictListView, ConflictContentView } from "../bindings";

const ours = { name: "feature/profiles", sha: "a3f9c21" };
const theirs = { name: "develop", sha: "e92a6b3" };

const list = (
  conflicted: string[],
  resolved: string[],
  auto: string[],
  notMergeable: string[] = [],
  autoStatus: Record<string, "modified" | "added" | "deleted" | "renamed"> = {},
): ConflictListView => ({
  ours,
  theirs,
  files: [
    ...conflicted.map((path) => ({
      path,
      group: "conflicted" as const,
      mergeable: !notMergeable.includes(path),
      kind: notMergeable.includes(path) ? kindOf(path) : null,
    })),
    ...resolved.map((path) => ({
      path,
      group: "resolved" as const,
      mergeable: true,
      kind: null,
    })),
    ...auto.map((path) => ({
      path,
      group: "autoMerged" as const,
      status: autoStatus[path] ?? ("modified" as const),
      mergeable: true,
      kind: null,
    })),
  ],
});

/** Type d'un fichier non fusionnable du test : `gone.txt` est supprimé d'un côté, `moved.txt` renommé. */
const kindOf = (path: string) =>
  path === "gone.txt"
    ? ("deletedOnOneSide" as const)
    : path === "moved.txt"
      ? ("renamed" as const)
      : ("binary" as const);

const content = (name: string): ConflictContentView => ({
  mergeable: true,
  ours: `${name} ours\n`,
  theirs: `${name} theirs\n`,
  result: `<<<<<<< HEAD\n${name} ours\n=======\n${name} theirs\n>>>>>>> develop\n`,
});

function open(
  initial = list(["a.txt", "b.txt"], [], ["c.txt"]),
  notMergeable: string[] = [],
  after?: ConflictListView,
  extra: Record<string, unknown> = {},
) {
  const loadList = vi.fn(async () => initial);
  const loadFile = vi.fn(async (file: string) =>
    notMergeable.includes(file)
      ? { mergeable: false, ours: "", theirs: "", result: "" }
      : content(file),
  );
  const resolve = vi.fn<
    (file: string, content: string, seen: string[]) => Promise<ConflictListView>
  >(
    async (file) =>
      after ??
      (file === "a.txt"
        ? list(["b.txt"], ["a.txt"], ["c.txt"])
        : list([], ["a.txt", "b.txt"], ["c.txt"])),
  );
  const onback = vi.fn();
  const onlist = vi.fn();
  render(ConflictResolver, {
    oursLane: 0,
    theirsLane: 1,
    loadList,
    loadFile,
    resolve,
    onback,
    onlist,
    ...extra,
  });
  return { loadList, loadFile, resolve, onback, onlist };
}

const group = (name: RegExp) => screen.getByRole("group", { name });

describe("resoudre-les-conflits CA-1 : fichiers par statut", () => {
  it("groups the files as Conflicted, Resolved and Auto-merged with their counts", async () => {
    open();

    await waitFor(() => expect(screen.getByText("Conflicted · 2")).toBeTruthy());
    expect(screen.getByText("Resolved · 0")).toBeTruthy();
    expect(screen.getByText("Auto-merged · 1")).toBeTruthy();
    expect(within(group(/^Conflicted/)).getByText("a.txt")).toBeTruthy();
    expect(within(group(/^Conflicted/)).getByText("b.txt")).toBeTruthy();
    expect(within(group(/^Auto-merged/)).getByText("c.txt")).toBeTruthy();
  });

  it("marks each file with a 16 px status icon and a tooltip, not the color alone, and no ! or · mark", async () => {
    open(
      list(["a.txt"], ["r.txt"], ["c.txt", "n.txt", "d.txt", "m.txt"], [], {
        "n.txt": "added",
        "d.txt": "deleted",
        "m.txt": "renamed",
      }),
    );

    await waitFor(() => expect(screen.getByText("Conflicted · 1")).toBeTruthy());
    const title = (name: RegExp) =>
      within(group(name))
        .getAllByRole("img")
        .map((i) => i.getAttribute("title"));
    expect(title(/^Conflicted/)).toEqual(["Conflict"]);
    expect(title(/^Resolved/)).toEqual(["Resolved"]);
    expect(title(/^Auto-merged/)).toEqual(["Modified", "Added", "Deleted", "Renamed"]);
    for (const icon of screen.getAllByRole("img")) {
      expect(icon.textContent?.trim()).toBe("");
      expect(icon.querySelector("svg")?.getAttribute("width")).toBe("16");
    }
    expect(screen.queryByText("!")).toBeNull();
    expect(screen.queryByText("·")).toBeNull();
  });

  it("selects the first conflicted file and shows it", async () => {
    const { loadFile } = open();

    await waitFor(() => expect(loadFile).toHaveBeenCalledWith("a.txt"));
    expect(await screen.findByRole("textbox", { name: "Result" })).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: /b\.txt/ }));
    await waitFor(() => expect(loadFile).toHaveBeenCalledWith("b.txt"));
  });
});

describe("resoudre-les-conflits CA-2 : étiquettes de branche", () => {
  it("shows branch and short SHA on both sides", async () => {
    open();

    expect((await screen.findByRole("region", { name: "Ours" })).textContent).toContain(
      "feature/profiles · a3f9c21",
    );
    expect(screen.getByRole("region", { name: "Theirs" }).textContent).toContain(
      "develop · e92a6b3",
    );
  });
});

describe("resoudre-les-conflits CA-5 : Mark as resolved", () => {
  it("writes Result, moves the file to Resolved and shows the next conflicted file", async () => {
    const { resolve, loadFile } = open();
    await screen.findByRole("textbox", { name: "Result" });
    await fireEvent.click(screen.getByRole("button", { name: "Take all ours" }));

    await fireEvent.click(screen.getByRole("button", { name: "Mark as resolved" }));

    await waitFor(() => expect(resolve).toHaveBeenCalled());
    expect(resolve.mock.calls[0][0]).toBe("a.txt");
    expect(resolve.mock.calls[0][1]).toBe("a.txt ours\n");
    expect(resolve.mock.calls[0][2]).toEqual(["a.txt", "b.txt"]);
    await waitFor(() => expect(screen.getByText("Resolved · 1")).toBeTruthy());
    expect(screen.getByText("Conflicted · 1")).toBeTruthy();
    await waitFor(() => expect(loadFile).toHaveBeenLastCalledWith("b.txt"));
  });

  it("opens the next conflicted file aligned on its first block (CA-24)", async () => {
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
      const style = real(el, pseudo);
      return new Proxy(style, {
        get: (target, key) => {
          if (key === "lineHeight") return "20px";
          const value = Reflect.get(target, key, target);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    });
    const filler = Array.from({ length: 119 }, (_, i) => `f${i}`);
    const longFile = (name: string): ConflictContentView =>
      name === "a.txt"
        ? content(name)
        : {
            mergeable: true,
            ours: [...filler, "o"].join("\n") + "\n",
            theirs: [...filler, "t"].join("\n") + "\n",
            result:
              [...filler, "<<<<<<< HEAD", "o", "=======", "t", ">>>>>>> develop"].join("\n") + "\n",
          };
    const loadFile = vi.fn(async (file: string) => longFile(file));
    open(undefined, [], undefined, { loadFile });
    await screen.findByRole("textbox", { name: "Result" });
    await fireEvent.click(screen.getByRole("button", { name: "Take all ours" }));

    await fireEvent.click(screen.getByRole("button", { name: "Mark as resolved" }));

    await waitFor(() => expect(loadFile).toHaveBeenLastCalledWith("b.txt"));
    await waitFor(() =>
      expect(
        (screen.getByRole("textbox", { name: "Result" }) as HTMLTextAreaElement).scrollTop,
      ).toBe(116 * 20),
    );
    vi.restoreAllMocks();
  });

  it("shows the all-resolved count when nothing is left in conflict", async () => {
    open(list(["a.txt"], [], ["c.txt"]), [], list([], ["a.txt"], ["c.txt"]));
    await screen.findByRole("textbox", { name: "Result" });
    await fireEvent.click(screen.getByRole("button", { name: "Take all theirs" }));
    await fireEvent.click(screen.getByRole("button", { name: "Mark as resolved" }));

    expect(await screen.findByText("✓ 1 resolved · 1 auto-merged")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Result" })).toBeNull();
  });
});

describe("resoudre-les-conflits CA-14 : Back to graph", () => {
  it("has no Back to graph button of its own: it lives in OperationBanner", async () => {
    open();
    await screen.findByRole("textbox", { name: "Result" });

    expect(screen.queryByRole("button", { name: /Back to graph/ })).toBeNull();
  });

  it("leaves through Escape", async () => {
    const { onback } = open();
    await screen.findByRole("textbox", { name: "Result" });

    await fireEvent.keyDown(window, { key: "Escape" });

    expect(onback).toHaveBeenCalledTimes(1);
  });

  it("reports the files and the files seen in conflict to the parent after the opening and after Mark as resolved", async () => {
    const { onlist } = open();
    await screen.findByRole("textbox", { name: "Result" });
    expect(onlist).toHaveBeenLastCalledWith(expect.objectContaining({ ours }), ["a.txt", "b.txt"]);

    await fireEvent.click(screen.getByRole("button", { name: "Take all ours" }));
    await fireEvent.click(screen.getByRole("button", { name: "Mark as resolved" }));

    await waitFor(() => expect(screen.getByText("Resolved · 1")).toBeTruthy());
    const [last, seen] = onlist.mock.lastCall as [ConflictListView, string[]];
    expect(last.files.filter((f) => f.group === "resolved").map((f) => f.path)).toEqual(["a.txt"]);
    expect(seen).toEqual(["a.txt", "b.txt"]);
  });

  it("reopens with the files already marked resolved in Resolved", async () => {
    const { loadList } = open(list(["b.txt"], ["a.txt"], ["c.txt"]), [], undefined, {
      initialSeen: ["a.txt", "b.txt"],
    });

    await waitFor(() => expect(screen.getByText("Resolved · 1")).toBeTruthy());
    expect(loadList).toHaveBeenCalledWith(["a.txt", "b.txt"]);
    expect(within(group(/^Resolved/)).getByText("a.txt")).toBeTruthy();
  });
});

describe("resoudre-les-conflits CA-20 : un fichier non fusionnable", () => {
  it("is listed in Conflicted with its kind and no Result", async () => {
    open(list(["bin.dat"], [], [], ["bin.dat"]), ["bin.dat"]);

    expect(await screen.findByText("binary file")).toBeTruthy();
    expect(screen.getByText("Conflicted · 1")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Result" })).toBeNull();
  });

  it("moves to Resolved after Keep theirs, and the next conflicted file is shown", async () => {
    const keep = vi.fn(async () => list(["b.txt"], ["bin.dat"], []));
    open(list(["bin.dat", "b.txt"], [], [], ["bin.dat"]), ["bin.dat"], undefined, { keep });

    await fireEvent.click(await screen.findByRole("button", { name: "Keep theirs" }));

    expect(keep).toHaveBeenCalledWith("bin.dat", "theirs", ["bin.dat", "b.txt"]);
    await waitFor(() => expect(screen.getByText("Resolved · 1")).toBeTruthy());
    expect(await screen.findByRole("textbox", { name: "Result" })).toBeTruthy();
  });
});

describe("resoudre-les-conflits CA-17 : Done", () => {
  it("is inactive while a file is in Conflicted: tooltip with the count, no text added, no click passes", async () => {
    const ondone = vi.fn();
    open(list(["a.txt", "b.txt"], [], []), [], undefined, { ondone });
    const done = () => screen.getByRole("button", { name: "Done" });

    await screen.findByText("Conflicted · 2");
    expect(done()).toHaveAttribute("aria-disabled", "true");
    expect(done()).not.toBeDisabled();
    expect(done().textContent?.trim()).toBe("Done");
    expect(screen.queryByRole("tooltip")).toBeNull();
    await fireEvent.focus(done());
    expect(screen.getByRole("tooltip")).toHaveTextContent("2 files still conflicted.");
    expect(done()).toHaveAccessibleDescription("2 files still conflicted.");
    await fireEvent.blur(done());
    await fireEvent.mouseEnter(done().parentElement as HTMLElement);
    expect(screen.getByRole("tooltip")).toHaveTextContent("2 files still conflicted.");
    await fireEvent.mouseLeave(done().parentElement as HTMLElement);
    await fireEvent.click(done());
    expect(ondone).not.toHaveBeenCalled();
  });

  it("uses the singular for one file", async () => {
    open(list(["a.txt"], [], []), [], undefined, { ondone: vi.fn() });
    await screen.findByText("Conflicted · 1");
    await fireEvent.focus(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("tooltip")).toHaveTextContent("1 file still conflicted.");
  });

  it("is enabled once nothing is in Conflicted", async () => {
    const ondone = vi.fn();
    open(list([], ["a.txt"], []), [], undefined, { ondone });

    await screen.findByText("Resolved · 1");
    const done = screen.getByRole("button", { name: "Done" });
    expect(done).toHaveAttribute("aria-disabled", "false");
    await fireEvent.focus(done);
    expect(screen.queryByRole("tooltip")).toBeNull();
    await fireEvent.click(done);
    expect(ondone).toHaveBeenCalledTimes(1);
  });

  it("is absent for a merge", async () => {
    open(list(["a.txt"], [], []));

    await screen.findByText("Conflicted · 1");
    expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
  });
});

describe("resoudre-les-conflits CA-22 : échecs en Toast", () => {
  const raw = "error: could not write 'a.txt'\nhint: disk full";

  beforeEach(resetToasts);

  it("Mark as resolved failing emits an error Toast with Details, no line in the screen, file stays in Conflicted", async () => {
    const { resolve } = open(list(["a.txt", "b.txt"], [], []));
    resolve.mockRejectedValueOnce(raw);
    await screen.findByRole("textbox", { name: "Result" });
    await fireEvent.click(screen.getByRole("button", { name: "Take all ours" }));

    await fireEvent.click(screen.getByRole("button", { name: "Mark as resolved" }));

    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expect(toastState.items[0]).toMatchObject({
      variant: "error",
      text: "error: could not write 'a.txt'",
      details: "hint: disk full",
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Conflicted · 2")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Result" })).toHaveValue("a.txt ours\n");
  });

  it("Keep theirs failing emits an error Toast, the file stays in Conflicted", async () => {
    const keep = vi.fn(async () => {
      throw raw;
    });
    open(list(["bin.dat"], [], [], ["bin.dat"]), ["bin.dat"], undefined, { keep });

    await fireEvent.click(await screen.findByRole("button", { name: "Keep theirs" }));

    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expect(toastState.items[0]).toMatchObject({ variant: "error", details: "hint: disk full" });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Conflicted · 1")).toBeTruthy();
  });

  it("Delete failing emits an error Toast with Details, the file stays in Conflicted", async () => {
    const keep = vi.fn(async () => {
      throw raw;
    });
    open(list(["gone.txt"], [], [], ["gone.txt"]), ["gone.txt"], undefined, { keep });

    await fireEvent.click(await screen.findByRole("button", { name: "Delete" }));

    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expect(keep).toHaveBeenCalledWith("gone.txt", "delete", ["gone.txt"]);
    expect(toastState.items[0]).toMatchObject({
      variant: "error",
      text: "error: could not write 'a.txt'",
      details: "hint: disk full",
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Conflicted · 1")).toBeTruthy();
  });

  it("a success emits no Toast", async () => {
    open(list(["a.txt"], [], []), [], list([], ["a.txt"], []));
    await screen.findByRole("textbox", { name: "Result" });
    await fireEvent.click(screen.getByRole("button", { name: "Take all ours" }));
    await fireEvent.click(screen.getByRole("button", { name: "Mark as resolved" }));
    await screen.findByText("Resolved · 1");
    expect(toastState.items).toHaveLength(0);
  });
});

describe("resoudre-les-conflits CA-6 : Open in external editor", () => {
  it("asks to open the selected file and does nothing else", async () => {
    const openFile = vi.fn(async () => undefined);
    const { loadFile } = open(list(["a.txt"], [], []), [], undefined, { openFile });

    await fireEvent.click(await screen.findByRole("button", { name: "Open in external editor" }));

    expect(openFile).toHaveBeenCalledWith("a.txt");
    expect(loadFile).toHaveBeenCalledTimes(1);
  });

  it("reads Result again when the window gets the focus back, only if the file changed", async () => {
    const edited = "edited in the editor\n";
    let current = content("a.txt");
    const loadList = vi.fn(async () => list(["a.txt"], [], []));
    const loadFile = vi.fn(async () => current);
    render(ConflictResolver, {
      oursLane: 0,
      theirsLane: 1,
      loadList,
      loadFile,
      resolve: vi.fn(),
      onback: vi.fn(),
      openFile: vi.fn(),
    });
    const box = async () =>
      (await screen.findByRole("textbox", { name: "Result" })) as HTMLTextAreaElement;
    await fireEvent.input(await box(), { target: { value: "unsaved typing\n" } });

    // Rien n'a changé sur le disque : les saisies restent.
    window.dispatchEvent(new Event("focus"));
    await waitFor(() => expect(loadFile).toHaveBeenCalledTimes(2));
    expect((await box()).value).toBe("unsaved typing\n");

    current = { ...current, result: edited };
    window.dispatchEvent(new Event("focus"));
    await waitFor(() => expect(loadFile).toHaveBeenCalledTimes(3));
    await waitFor(async () => expect((await box()).value).toBe(edited));
  });

  it("moves a file resolved at the terminal to Resolved when the window gets the focus back", async () => {
    let after = false;
    const loadList = vi.fn(async () =>
      after ? list(["b.txt"], ["a.txt"], []) : list(["a.txt", "b.txt"], [], []),
    );
    const loadFile = vi.fn(async (file: string) => content(file));
    render(ConflictResolver, {
      oursLane: 0,
      theirsLane: 1,
      loadList,
      loadFile,
      resolve: vi.fn(),
      onback: vi.fn(),
    });
    await screen.findByText("Conflicted · 2");

    after = true;
    window.dispatchEvent(new Event("focus"));

    await waitFor(() => expect(screen.getByText("Resolved · 1")).toBeTruthy());
    expect(within(group(/^Resolved/)).getByText("a.txt")).toBeTruthy();
    expect(loadList).toHaveBeenLastCalledWith(["a.txt", "b.txt"]);
    await waitFor(() => expect(loadFile).toHaveBeenLastCalledWith("b.txt"));
  });
});
