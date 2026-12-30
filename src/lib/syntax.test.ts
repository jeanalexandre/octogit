import { afterEach, describe, expect, it, vi } from "vitest";
import {
  colorize,
  languageOf,
  lineParts,
  type SyntaxLine,
  type SyntaxMessage,
  type SyntaxRequest,
} from "./syntax";

describe("languageOf", () => {
  it.each([
    ["src/a.ts", "typescript"],
    ["a.mts", "typescript"],
    ["a.js", "javascript"],
    ["a.cjs", "javascript"],
    ["a.tsx", "tsx"],
    ["a.jsx", "jsx"],
    ["App.svelte", "svelte"],
    ["App.vue", "vue"],
    ["index.html", "html"],
    ["a.css", "css"],
    ["a.scss", "scss"],
    ["src/main.rs", "rust"],
    ["a.py", "python"],
    ["a.go", "go"],
    ["A.java", "java"],
    ["a.kt", "kotlin"],
    ["build.gradle.kts", "kotlin"],
    ["a.swift", "swift"],
    ["a.c", "c"],
    ["a.h", "cpp"],
    ["a.cpp", "cpp"],
    ["a.cs", "csharp"],
    ["a.php", "php"],
    ["a.rb", "ruby"],
    ["Gemfile", "ruby"],
    ["a.sql", "sql"],
    ["a.sh", "shellscript"],
    [".bashrc", "shellscript"],
    ["a.ps1", "powershell"],
    ["package.json", "json"],
    [".github/workflows/ci.yml", "yaml"],
    ["a.yaml", "yaml"],
    ["Cargo.toml", "toml"],
    ["Cargo.lock", "toml"],
    ["a.xml", "xml"],
    ["icon.svg", "xml"],
    ["README.MD", "markdown"],
    ["docker/Dockerfile", "docker"],
    ["Dockerfile.dev", "docker"],
    ["api.dockerfile", "docker"],
  ])("explorer-l-historique CA-74: %s is %s", (path, language) => {
    expect(languageOf(path)).toBe(language);
  });

  it.each([
    "notes.txt",
    "LICENSE",
    "a.unknown",
    "rs",
    "folder.ts/data",
    ".ts",
    "constructor",
    "a.constructor",
  ])("explorer-l-historique CA-74: %s has no known language", (path) => {
    expect(languageOf(path)).toBeNull();
  });
});

describe("lineParts", () => {
  // `const a = "x"` : mot-clé de 0 à 5, chaîne de 10 à 13.
  const text = 'const a = "x"';
  const spans = [0, 5, 0, 10, 13, 1];

  it("explorer-l-historique CA-73: cuts a line into its colored parts, the rest without a kind", () => {
    expect(lineParts(text, undefined, spans)).toEqual([
      { text: "const", changed: false, syntax: "keyword" },
      { text: " a = ", changed: false, syntax: null },
      { text: '"x"', changed: false, syntax: "string" },
    ]);
  });

  it("explorer-l-historique CA-76: a changed word has no syntax color, even in the middle of a colored part", () => {
    const words = [
      { text: "const ", changed: false },
      { text: "a", changed: true },
      { text: ' = "', changed: false },
      { text: "x", changed: true },
      { text: '"', changed: false },
    ];
    expect(lineParts(text, words, spans)).toEqual([
      { text: "const", changed: false, syntax: "keyword" },
      { text: " ", changed: false, syntax: null },
      { text: "a", changed: true, syntax: null },
      { text: " = ", changed: false, syntax: null },
      { text: '"', changed: false, syntax: "string" },
      { text: "x", changed: true, syntax: null },
      { text: '"', changed: false, syntax: "string" },
    ]);
  });

  it("explorer-l-historique CA-80: the parts put together are exactly the line", () => {
    for (const s of [undefined, [], spans, [0, text.length, 5]])
      expect(
        lineParts(text, undefined, s)
          .map((p) => p.text)
          .join(""),
      ).toBe(text);
  });
});

describe("colorize", () => {
  class FakeWorker {
    static all: FakeWorker[] = [];
    onmessage: ((event: { data: SyntaxMessage }) => void) | null = null;
    onerror: (() => void) | null = null;
    requests: SyntaxRequest[] = [];
    terminate = vi.fn();
    constructor() {
      FakeWorker.all.push(this);
    }
    postMessage(request: SyntaxRequest) {
      this.requests.push(request);
    }
    send(data: SyntaxMessage) {
      this.onmessage?.({ data });
    }
  }
  const line: SyntaxLine = { before: null, after: [0, 1, 0] };

  afterEach(() => {
    // Le processus au repos est gardé d'un diff à l'autre : une erreur l'arrête, le test suivant repart de zéro.
    colorize("typescript", [], () => {});
    FakeWorker.all.at(-1)?.onerror?.();
    FakeWorker.all = [];
    vi.unstubAllGlobals();
  });

  it("keeps an idle worker for the next file", () => {
    vi.stubGlobal("Worker", FakeWorker);
    const onlines = vi.fn();
    colorize("typescript", [{ kind: "added", text: "a" }], onlines);
    const [worker] = FakeWorker.all;
    expect(worker.requests).toEqual([
      { language: "typescript", lines: [{ kind: "added", text: "a" }] },
    ]);
    worker.send([line]);
    expect(onlines).toHaveBeenLastCalledWith([line]);
    worker.send("done");
    colorize("rust", [], () => {});
    expect(FakeWorker.all).toHaveLength(1);
    expect(worker.requests).toHaveLength(2);
  });

  it("explorer-l-historique CA-79: leaving a file stops its worker, and nothing it still sends is applied", () => {
    vi.stubGlobal("Worker", FakeWorker);
    const onlines = vi.fn();
    const cancel = colorize("typescript", [], onlines);
    const [worker] = FakeWorker.all;
    cancel();
    expect(worker.terminate).toHaveBeenCalled();
    worker.send([line]);
    expect(onlines).not.toHaveBeenCalled();
    colorize("typescript", [], () => {});
    expect(FakeWorker.all).toHaveLength(2);
  });

  it("explorer-l-historique CA-78: a failure clears the colors, a missing Worker gives none", () => {
    const onlines = vi.fn();
    expect(() => colorize("typescript", [], onlines)()).not.toThrow();
    vi.stubGlobal("Worker", FakeWorker);
    colorize("typescript", [], onlines);
    const [worker] = FakeWorker.all;
    worker.send([line]);
    worker.send("failed");
    expect(onlines).toHaveBeenLastCalledWith(null);
    expect(worker.terminate).toHaveBeenCalled();
  });
});
