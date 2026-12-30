import { describe, expect, it } from "vitest";
import { cutPath, splitPath } from "./pathCut";

/** Coupe à `columns` caractères, comme une police à chasse fixe ; rend le texte affiché. */
function cut(path: string, columns: number): string {
  const { folders, name } = cutPath(path, (text) => text.length <= columns);
  return folders + name;
}

const GRAPH = "src/lib/components/graph/CommitGraph.svelte";

describe("splitPath", () => {
  it("explorer-l-historique CA-83: the folders keep their final separator, a file at the root has none", () => {
    expect(splitPath("src/lib/a.ts")).toEqual({ folders: "src/lib/", name: "a.ts" });
    expect(splitPath("README.md")).toEqual({ folders: "", name: "README.md" });
  });

  it("demarrer-un-depot CA-32: the last folder of a repository is its name, on Windows too", () => {
    expect(splitPath("/Users/me/Dev/octogit")).toEqual({
      folders: "/Users/me/Dev/",
      name: "octogit",
    });
    expect(splitPath("C:\\Dev\\Pro\\octogit")).toEqual({
      folders: "C:\\Dev\\Pro\\",
      name: "octogit",
    });
  });

  it("keeps the final separator of a folder in its name, and a backslash in a file name", () => {
    expect(splitPath("libs/vendor/")).toEqual({ folders: "libs/", name: "vendor/" });
    expect(splitPath("src/a\\b.ts")).toEqual({ folders: "src/", name: "a\\b.ts" });
  });
});

describe("cutPath", () => {
  it("explorer-l-historique CA-83: whole folders go, the closest to the name first, for a single …", () => {
    expect(cut(GRAPH, 40)).toBe("src/lib/components/…/CommitGraph.svelte");
    expect(cut(GRAPH, 38)).toBe("src/lib/…/CommitGraph.svelte");
    expect(cut(GRAPH, 28)).toBe("src/lib/…/CommitGraph.svelte");
    expect(cut(GRAPH, 27)).toBe("src/…/CommitGraph.svelte");
    expect(cut(GRAPH, 20)).toBe("…/CommitGraph.svelte");
  });

  it("explorer-l-historique CA-83: a name that does not fit alone is cut in its middle and keeps its extension", () => {
    expect(cut(GRAPH, 18)).toBe("CommitGraph.svelte");
    expect(cut(GRAPH, 17)).toBe("CommitG…ph.svelte");
    expect(cut("CommitGraph.svelte", 17)).toBe("CommitG…ph.svelte");
    expect(cut(GRAPH, 12)).toBe("Comm….svelte");
    expect(cut(GRAPH, 9)).toBe("C….svelte");
    expect(cut("a-very-long-name-without-extension", 11)).toBe("a-ve…ension");
    expect(cut(".a-hidden-file-with-a-long-name", 9)).toBe(".a-…-name");
  });

  it("still ends when nothing fits, and never splits a character", () => {
    expect(cut(GRAPH, 0)).toBe("…");
    expect(cut("👩‍💻👩‍💻👩‍💻👩‍💻.ts", 14)).toBe("👩‍💻👩‍💻….ts");
  });

  it("demarrer-un-depot CA-32: a Windows path is cut on its backslashes", () => {
    expect(cut("C:\\Dev\\Pro\\octogit", 17)).toBe("C:\\Dev\\…\\octogit");
    expect(cut("C:\\Dev\\Pro\\octogit", 14)).toBe("C:\\…\\octogit");
    expect(cut("C:\\Dev\\Pro\\octogit", 10)).toBe("…\\octogit");
    expect(cut("/Users/me/octogit", 16)).toBe("/Users/…/octogit");
  });
});
