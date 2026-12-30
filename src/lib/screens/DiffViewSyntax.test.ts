import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DiffView from "./DiffView.svelte";
import type {
  DiffLineView_Serialize as DiffLineView,
  FileChangeView,
  FileDiffView_Serialize as FileDiffView,
} from "../bindings";
import type { SyntaxMessage, SyntaxRequest } from "../syntax";
import { tokenizeDiff } from "../syntaxGrammars";

/** Le Web Worker, que jsdom n'a pas : `run` colore pour de vrai ce qui lui a été demandé. */
class FakeWorker {
  static all: FakeWorker[] = [];
  onmessage: ((event: { data: SyntaxMessage }) => void) | null = null;
  onerror: (() => void) | null = null;
  request: SyntaxRequest | null = null;
  terminated = false;
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage(request: SyntaxRequest) {
    this.request = structuredClone(request);
  }
  terminate() {
    this.terminated = true;
  }
  async run() {
    const { language, lines } = this.request!;
    this.request = null;
    await tokenizeDiff(language, lines, (data) => this.onmessage?.({ data }));
    this.onmessage?.({ data: "done" });
    await tick();
  }
}

/** Le processus à qui un travail vient d'être donné. */
async function worker(): Promise<FakeWorker> {
  await waitFor(() => expect(FakeWorker.all.some((w) => w.request && !w.terminated)).toBe(true));
  return FakeWorker.all.find((w) => w.request && !w.terminated)!;
}

beforeEach(() => vi.stubGlobal("Worker", FakeWorker));
afterEach(() => {
  // Un processus au repos resterait dans le module : ses erreurs l'arrêtent.
  for (const w of FakeWorker.all) w.onerror?.();
  FakeWorker.all = [];
  vi.unstubAllGlobals();
});

const L = (
  kind: DiffLineView["kind"],
  oldNumber: number | null,
  newNumber: number | null,
  text: string,
): DiffLineView => ({ kind, oldNumber, newNumber, text });

const diffOf = (path: string, lines: DiffLineView[], status = "modified"): FileDiffView =>
  ({ path, status, binary: false, oldSize: null, newSize: null, lines }) as FileDiffView;

const LINES = [
  L("context", 1, 1, "let a = 1;"),
  L("removed", 2, null, "return getUser(id); // c"),
  L("added", null, 2, "return getUsers(id); // c"),
  L("context", 3, 3, "let c;"),
];

const diffs: Record<string, FileDiffView> = {
  "user.ts": diffOf("user.ts", LINES),
  "other.rs": diffOf("other.rs", [L("added", null, 1, "fn go() {}")]),
  "notes.txt": diffOf("notes.txt", LINES),
};

const files: FileChangeView[] = [
  { path: "user.ts", status: "modified" },
  { path: "other.rs", status: "modified" },
  { path: "notes.txt", status: "modified" },
];

function open(start = 0, extra: Record<string, unknown> = {}) {
  return render(DiffView, {
    files,
    start,
    loadDiff: async (file: string) => diffs[file],
    onclose: () => {},
    ...extra,
  });
}

/** Les parties colorées (« keyword:let ») et le texte de chaque ligne, dans l'ordre d'affichage. */
const shown = (root: ParentNode = document) =>
  [...root.querySelectorAll("[data-kind]")].map((row) => ({
    text: row.querySelector(".t")!.textContent,
    syntax: [...row.querySelectorAll<HTMLElement>("[data-syntax]")].map(
      (part) => `${part.dataset.syntax}:${part.textContent}`,
    ),
  }));

const COLORED = [
  { text: "let a = 1;", syntax: ["keyword:let", "number:1"] },
  { text: "return getUser(id); // c", syntax: ["keyword:return", "comment:// c"] },
  { text: "return getUsers(id); // c", syntax: ["keyword:return", "comment:// c"] },
  { text: "let c;", syntax: ["keyword:let"] },
];
const PLAIN = LINES.map((line) => ({ text: line.text, syntax: [] }));

describe("DiffView, syntax colors", () => {
  it.each(["commit", "work", "staged"])(
    "explorer-l-historique CA-73, CA-76, CA-78, CA-80: in %s mode the text shows first, then its colors, a changed word staying without",
    async (mode) => {
      open(0, { mode });
      await screen.findByText("let c;");
      expect(shown()).toEqual(PLAIN);
      await (await worker()).run();
      expect(shown()).toEqual(COLORED);
      const words = [...document.querySelectorAll(".word")];
      expect(words.map((word) => word.textContent)).toEqual(["getUser", "getUsers"]);
      for (const word of words) expect(word.closest("[data-syntax]")).toBeNull();
    },
  );

  it("explorer-l-historique CA-73, CA-75: side by side, each side takes the colors of its own version", async () => {
    const lines = [
      L("added", null, 1, "/*"),
      L("context", 1, 2, "let a;"),
      L("added", null, 3, "*/"),
      L("context", 2, 4, "let b;"),
    ];
    open(0, { layout: "split", loadDiff: async () => diffOf("user.ts", lines) });
    await screen.findAllByText("let b;");
    await (await worker()).run();
    const side = (name: string) =>
      shown(document.querySelector(`[data-side=${name}]`)!).map((row) => row.syntax);
    expect(side("before")).toEqual([["keyword:let"], ["keyword:let"]]);
    expect(side("after")).toEqual([
      ["comment:/*"],
      ["comment:let a;"],
      ["comment:*/"],
      ["keyword:let"],
    ]);
  });

  it.each(["added", "deleted"])(
    "explorer-l-historique CA-73: a file only %s is colored too, unified and side by side",
    async (status) => {
      const line =
        status === "added" ? L("added", null, 1, "let a;") : L("removed", 1, null, "let a;");
      open(0, { loadDiff: async () => diffOf("user.ts", [line], status) });
      await screen.findByText("let a;");
      await (await worker()).run();
      expect(shown()).toEqual([{ text: "let a;", syntax: ["keyword:let"] }]);
      await fireEvent.click(screen.getByRole("radio", { name: "Side by side" }));
      await waitFor(() => expect(shown()).toEqual([{ text: "let a;", syntax: ["keyword:let"] }]));
    },
  );

  it("explorer-l-historique CA-74: a file of another type shows as plain text, without asking for colors", async () => {
    open(2);
    await screen.findByText("let c;");
    expect(FakeWorker.all).toEqual([]);
    expect(shown()).toEqual(PLAIN);
  });

  it("explorer-l-historique CA-78: when coloring fails the diff stays readable, without a message", async () => {
    open(0);
    await screen.findByText("let c;");
    (await worker()).onmessage?.({ data: "failed" });
    await tick();
    expect(shown()).toEqual(PLAIN);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("explorer-l-historique CA-78: the colors keep the chosen lines", async () => {
    open(0, { mode: "work" });
    await fireEvent.click(await screen.findByRole("button", { name: "Select added line 2" }));
    await (await worker()).run();
    expect(shown()).toEqual(COLORED);
    expect(document.querySelectorAll("[data-selected=true]")).toHaveLength(1);
  });

  it("explorer-l-historique CA-79: the colors of a file that was left never reach the file on screen", async () => {
    open(0);
    await screen.findByText("let c;");
    const left = await worker();
    const send = left.onmessage;
    await fireEvent.click(screen.getByRole("button", { name: "Next file" }));
    await screen.findByText("fn go() {}");
    expect(left.terminated).toBe(true);
    send?.({ data: [{ before: null, after: [0, 8, 5] }] });
    await tick();
    expect(shown()).toEqual([{ text: "fn go() {}", syntax: [] }]);
    await (await worker()).run();
    expect(shown()).toEqual([{ text: "fn go() {}", syntax: ["keyword:fn", "function:go"] }]);
  });

  it("explorer-l-historique CA-78: reading again an unchanged diff keeps its colors", async () => {
    const loadDiff = vi.fn(async () => structuredClone(diffs["user.ts"]));
    const { rerender } = open(0, { mode: "work", loadDiff, revision: 1 });
    await screen.findByText("let c;");
    await (await worker()).run();
    await rerender({ revision: 2 });
    await waitFor(() => expect(loadDiff).toHaveBeenCalledTimes(2));
    await tick();
    expect(shown()).toEqual(COLORED);
    expect(FakeWorker.all.every((w) => w.request === null)).toBe(true);
  });

  it("explorer-l-historique CA-81: 5 000 lines are colored, 5 001 shown by Show diff are not", async () => {
    const big = (count: number) =>
      diffOf(
        "user.ts",
        Array.from({ length: count }, (_, i) => L("added", null, i + 1, "")),
      );
    const { unmount } = open(0, { loadDiff: async () => big(5000) });
    expect((await worker()).request!.lines).toHaveLength(5000);
    unmount();
    const before = FakeWorker.all.length;
    open(0, { loadDiff: async () => big(5001) });
    await fireEvent.click(await screen.findByRole("button", { name: "Show diff" }));
    await waitFor(() => expect(document.querySelectorAll("[data-kind]")).toHaveLength(5001));
    expect(FakeWorker.all).toHaveLength(before);
  }, 30_000);

  it("explorer-l-historique CA-81: only the lines near the visible area are colored, each block in its turn", async () => {
    const observers: ((isIntersecting: boolean) => void)[] = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
        observe() {
          this.callback([{ isIntersecting: false }]);
          observers.push((isIntersecting) => this.callback([{ isIntersecting }]));
        }
        disconnect() {}
      },
    );
    const lines = Array.from({ length: 25 }, (_, i) => L("added", null, i + 1, "let a;"));
    open(0, { loadDiff: async () => diffOf("user.ts", lines) });
    await screen.findAllByText("let a;");
    await (await worker()).run();
    const count = () => document.querySelectorAll("[data-syntax]").length;
    expect(observers).toHaveLength(3);
    expect(count()).toBe(0);
    observers[1](true);
    await tick();
    expect(count()).toBe(10);
    const rows = [...document.querySelectorAll("[data-kind]")];
    expect(rows[9].querySelector("[data-syntax]")).toBeNull();
    expect(rows[10].querySelector("[data-syntax]")).not.toBeNull();
    observers[1](false);
    await tick();
    expect(count()).toBe(0);
    expect(shown().every((row) => row.text === "let a;")).toBe(true);
  });
});
