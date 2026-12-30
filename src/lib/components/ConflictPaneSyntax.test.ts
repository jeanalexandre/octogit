import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";
import { FakeWorker, useFakeWorker, worker } from "../../test-syntax-worker";
import type { ConflictContentView } from "../bindings";
import ConflictResolver from "../screens/ConflictResolver.svelte";
import ConflictPane from "./ConflictPane.svelte";

useFakeWorker();

/** Ours ouvre un commentaire que Theirs n'a pas : `let b;`, commune, se lit autrement de chaque côté. */
const content: ConflictContentView = {
  mergeable: true,
  ours: "let a = 1;\n/* open\nlet b;\n*/\nlet ours;\n",
  theirs: "let a = 1;\nreturn;\nlet b;\nlet theirs;\n",
  result: [
    "let a = 1;",
    "<<<<<<< HEAD",
    "/* open",
    "=======",
    "return;",
    ">>>>>>> develop",
    "let b;",
    "<<<<<<< HEAD",
    "*/",
    "let ours;",
    "=======",
    "let theirs;",
    ">>>>>>> develop",
    "",
  ].join("\n"),
};

const side = { name: "x", sha: "a3f9c21" };

function open(extra: Record<string, unknown> = {}) {
  const onresolve = vi.fn();
  render(ConflictPane, {
    file: "user.ts",
    content,
    ours: side,
    theirs: side,
    oursLane: 0,
    theirsLane: 1,
    onresolve,
    ...extra,
  });
  return { onresolve };
}

const zone = (name: string) => screen.getByRole("region", { name });
const resultBox = () => screen.getByRole("textbox", { name: "Result" }) as HTMLTextAreaElement;

/** Le texte de chaque ligne d'un volet, puis ses parties colorées (« keyword:let »). */
const shown = (name: string) =>
  [...zone(name).querySelectorAll(".ln")].map((row) => [
    row.textContent,
    ...[...row.querySelectorAll<HTMLElement>("[data-syntax]")].map(
      (part) => `${part.dataset.syntax}:${part.textContent}`,
    ),
  ]);

const OURS = [
  ["let a = 1;", "keyword:let", "number:1"],
  ["/* open", "comment:/* open"],
  ["let b;", "comment:let b;"],
  ["*/", "comment:*/"],
  ["let ours;", "keyword:let"],
];
const THEIRS = [
  ["let a = 1;", "keyword:let", "number:1"],
  ["return;", "keyword:return"],
  ["let b;", "keyword:let"],
  ["let theirs;", "keyword:let"],
];
const plain = (rows: string[][]) => rows.map(([text]) => [text]);

describe("ConflictPane, syntax colors", () => {
  it("resoudre-les-conflits CA-27, CA-30: the text shows first, then each side takes the colors of its own version", async () => {
    open();
    expect(shown("Ours")).toEqual(plain(OURS));
    expect(shown("Theirs")).toEqual(plain(THEIRS));
    await (await worker()).run();
    expect(shown("Ours")).toEqual(OURS);
    expect(shown("Theirs")).toEqual(THEIRS);
    expect(zone("Ours").querySelector("pre")!.textContent).toBe(
      OURS.map(([text]) => text).join(""),
    );
  });

  it("resoudre-les-conflits CA-28: Result stays a plain text field and is written as it is", async () => {
    const { onresolve } = open();
    await (await worker()).run();
    expect(resultBox().value).toBe(content.result);
    await fireEvent.input(resultBox(), { target: { value: "let typed;\n" } });
    await fireEvent.click(screen.getByRole("button", { name: "Mark as resolved" }));
    expect(onresolve).toHaveBeenCalledWith("let typed;\n");
  });

  it("resoudre-les-conflits CA-29, CA-31: Take this block and Take all give the same Result, the colors stay right and the lines to do keep their highlight", async () => {
    open();
    await (await worker()).run();
    const lit = (name: string) =>
      [...zone(name).querySelectorAll(".hl")].map((row) => row.textContent);
    expect(lit("Ours")).toEqual(["/* open", "*/", "let ours;"]);
    expect(lit("Theirs")).toEqual(["return;", "let theirs;"]);

    await fireEvent.click(screen.getByRole("button", { name: "Take theirs" }));
    expect(lit("Ours")).toEqual(["*/", "let ours;"]);
    expect(shown("Ours")).toEqual(OURS);
    expect(shown("Theirs")).toEqual(THEIRS);

    await fireEvent.click(screen.getByRole("button", { name: "Take all ours" }));
    expect(lit("Ours")).toEqual([]);
    expect(resultBox().value).toBe("let a = 1;\nreturn;\nlet b;\n*/\nlet ours;\n");
    expect(shown("Ours")).toEqual(OURS);
    expect(shown("Theirs")).toEqual(THEIRS);
    expect(FakeWorker.all).toHaveLength(1);
  });

  it("resoudre-les-conflits CA-32: a file of another type or a non-mergeable one asks for no color", () => {
    open({ file: "notes.txt" });
    expect(shown("Ours")).toEqual(plain(OURS));
    open({ content: { ...content, mergeable: false }, kind: "deletedOnOneSide" });
    expect(FakeWorker.all).toEqual([]);
  });

  it("resoudre-les-conflits CA-32: 5 000 lines are colored; a longer version stays plain, the other one keeps its colors", async () => {
    const long = (count: number) => ({ content: { ...content, ours: "let a;\n".repeat(count) } });
    // `getByRole` prend des minutes sur autant de lignes.
    const colored = (name: string) =>
      document.querySelectorAll(`[aria-label=${name}] [data-syntax]`).length;
    open(long(5000));
    expect((await worker()).request!.lines).toHaveLength(5000 + THEIRS.length);
    cleanup();
    open(long(5001));
    const next = await worker();
    expect(next.request!.lines).toHaveLength(THEIRS.length);
    await next.run();
    expect(colored("Ours")).toBe(0);
    expect(colored("Theirs")).toBe(5);
  }, 30_000);

  it("resoudre-les-conflits CA-32: a line of more than 1 000 characters stays plain", async () => {
    const long = `let a = "${"x".repeat(1000)}";`;
    open({ content: { ...content, ours: `${long}\nlet b;\n` } });
    await (await worker()).run();
    expect(shown("Ours")).toEqual([[long], ["let b;", "keyword:let"]]);
  });

  it("resoudre-les-conflits CA-32: when coloring fails, even halfway, both sides stay readable without a message", async () => {
    open();
    const { onmessage } = await worker();
    onmessage?.({ data: [{ before: [0, 3, 0], after: null }] });
    await tick();
    expect(zone("Ours").querySelectorAll("[data-syntax]")).toHaveLength(1);
    onmessage?.({ data: "failed" });
    await tick();
    expect(shown("Ours")).toEqual(plain(OURS));
    expect(shown("Theirs")).toEqual(plain(THEIRS));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("resoudre-les-conflits CA-30: the colors keep the text selected in a side", async () => {
    open();
    const line = zone("Ours").querySelector(".ln")!;
    const text = [...line.childNodes].find((node) => node.textContent === "let a = 1;")!;
    window.getSelection()!.setBaseAndExtent(text, 2, text, 9);
    await (await worker()).run();
    expect(shown("Ours")).toEqual(OURS);
    expect(window.getSelection()!.toString()).toBe("t a = 1");
  });

  it("resoudre-les-conflits CA-33: the colors of a file that was left never reach the file on screen", async () => {
    const files = ["user.ts", "other.rs"];
    const other = { mergeable: true, ours: "fn a() {}\n", theirs: "fn b() {}\n", result: "" };
    render(ConflictResolver, {
      oursLane: 0,
      theirsLane: 1,
      loadList: async () => ({
        ours: side,
        theirs: side,
        files: files.map((path) => ({
          path,
          group: "conflicted" as const,
          status: null,
          mergeable: true,
          kind: null,
        })),
      }),
      loadFile: async (path: string) => (path === "user.ts" ? content : other),
      resolve: vi.fn(),
      onback: () => {},
    });
    const left = await worker();
    const send = left.onmessage;
    await fireEvent.click(screen.getByRole("button", { name: /other\.rs/ }));
    await screen.findByText("fn a() {}");
    expect(left.terminated).toBe(true);
    send?.({ data: [{ before: [0, 9, 5], after: null }] });
    await tick();
    expect(shown("Ours")).toEqual([["fn a() {}"]]);
    await (await worker()).run();
    expect(shown("Ours")).toEqual([["fn a() {}", "keyword:fn", "function:a"]]);
    expect(shown("Theirs")).toEqual([["fn b() {}", "keyword:fn", "function:b"]]);
  });
});
