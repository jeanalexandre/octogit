import { describe, expect, it } from "vitest";
import { BUILT_IN, INTERFACE_TOKENS, SYNTAX_TOKENS } from "./palette";
import { exportText, fileName, parseFile } from "./paletteFile";

const [neonDark] = BUILT_IN;
const ocean = { id: "custom-1", name: "Ocean", colors: { ...neonDark.colors, ink: "#fafafa" } };

type File = Record<string, unknown> & {
  interface: Record<string, unknown>;
  syntax: Record<string, unknown>;
};
/** Fichier d'Ocean, modifié par `change`. */
function file(change: (file: File) => void = () => undefined): string {
  const content = JSON.parse(exportText(ocean)) as File;
  change(content);
  return JSON.stringify(content);
}
function refusal(text: string): unknown {
  try {
    parseFile(text);
  } catch (error) {
    return error;
  }
  return null;
}

describe("palette file", () => {
  it("personnaliser-les-palettes CA-12: the proposed file name loses the characters a file name forbids", () => {
    expect(fileName("Ocean")).toBe("Ocean.json");
    expect(fileName("Été à deux")).toBe("Été à deux.json");
    expect(fileName('a/b\\c:d*e?f"g<h>i|j\n\u0000k')).toBe("abcdefghijk.json");
    expect(fileName("../../etc")).toBe("....etc.json");
    expect(fileName(" ?/ ")).toBe("palette.json");
  });

  it("personnaliser-les-palettes CA-13: the file holds the format, its version, the name and the 28 colors, nothing else", () => {
    const content = JSON.parse(exportText(ocean)) as File;
    expect(Object.keys(content)).toEqual(["format", "version", "name", "interface", "syntax"]);
    expect(content).toMatchObject({ format: "octogit-palette", version: 1, name: "Ocean" });
    expect(Object.keys(content.interface)).toEqual(INTERFACE_TOKENS);
    expect(Object.keys(content.interface)).toHaveLength(22);
    expect(Object.keys(content.syntax).map((key) => `syntax-${key}`)).toEqual(SYNTAX_TOKENS);
    expect(Object.keys(content.syntax)).toHaveLength(6);
    expect(content.interface.ink).toBe("#fafafa");
    expect(content.syntax.keyword).toBe(neonDark.colors["syntax-keyword"]);
  });

  it("personnaliser-les-palettes CA-13: an exported palette comes back with the same name and colors", () => {
    expect(parseFile(exportText(ocean))).toEqual({ name: "Ocean", colors: ocean.colors });
  });

  it("personnaliser-les-palettes CA-17: an unknown field is ignored, a color may be written in capitals", () => {
    const text = file((f) => {
      f.author = "Alice";
      f.interface["lane-7"] = "url(https://example.com)";
      f.syntax.regexp = 3;
      f.interface.ink = "#FAFAFA";
    });
    expect(parseFile(text)).toEqual({ name: "Ocean", colors: ocean.colors });
  });

  it.each<[string, string, string]>([
    ["text", "hello", "This file is not JSON."],
    ["an empty file", "", "This file is not JSON."],
    ["null", "null", "This file is not an Octogit palette."],
    ["an array", "[]", "This file is not an Octogit palette."],
    ["another format", '{"format":"vscode"}', "This file is not an Octogit palette."],
    ["no version", file((f) => delete f.version), "This file is not an Octogit palette."],
    ["a version in text", file((f) => (f.version = "1")), "This file is not an Octogit palette."],
    ["version 0", file((f) => (f.version = 0)), "This file is not an Octogit palette."],
    [
      "a newer version, whatever the rest",
      '{"format":"octogit-palette","version":2}',
      "This palette comes from a newer version of Octogit.",
    ],
    ["no name", file((f) => delete f.name), "This palette has no name."],
    ["a blank name", file((f) => (f.name = "  ")), "This palette has no name."],
    ["a name that is not text", file((f) => (f.name = 12)), "This palette has no name."],
    ["a missing color", file((f) => delete f.interface.muted), "Missing color: interface.muted."],
    ["a missing part", file((f) => (f.syntax = null as never)), "Missing color: syntax.keyword."],
    [
      "two causes: the first only",
      file((f) => {
        delete f.interface.muted;
        f.syntax.keyword = "red";
      }),
      "Missing color: interface.muted.",
    ],
    ...["red", "#fff", "#12345g", "#1234567", "#123456;}", " #123456", 3, null, ["#123456"]].map(
      (color): [string, string, string] => [
        `the color ${JSON.stringify(color)}`,
        file((f) => (f.syntax.keyword = color)),
        "Invalid color: syntax.keyword is not #rrggbb.",
      ],
    ),
  ])("personnaliser-les-palettes CA-17: %s is refused, with the first cause", (_, text, cause) => {
    expect(refusal(text)).toBe(cause);
  });
});
