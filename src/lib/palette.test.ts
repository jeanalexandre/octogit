import { describe, expect, it } from "vitest";
import type { CustomPaletteView } from "./bindings";
import {
  type Colors,
  blocker,
  BUILT_IN,
  contrasts,
  contrastText,
  failures,
  freeName,
  INTERFACE_TOKENS,
  isDark,
  readable,
  SYNTAX_TOKENS,
  TOKENS,
  usable,
} from "./palette";

const [neonDark, neonLight, krakenDark] = BUILT_IN;
const custom = (id: string, name: string, colors = neonDark.colors): CustomPaletteView => ({
  id,
  name,
  colors: { ...colors },
});

describe("palette", () => {
  it("personnaliser-les-palettes CA-2, CA-3: the four starting palettes are those of tokens.css, 22 interface and 6 syntax tokens each", () => {
    expect(BUILT_IN.map((p) => p.name)).toEqual([
      "Neon dark",
      "Neon light",
      "Kraken dark",
      "Kraken light",
    ]);
    expect(INTERFACE_TOKENS).toHaveLength(22);
    expect(SYNTAX_TOKENS).toHaveLength(6);
    for (const { colors } of BUILT_IN)
      expect(Object.keys(colors).sort()).toEqual([...INTERFACE_TOKENS, ...SYNTAX_TOKENS].sort());
    expect(neonDark.colors.surface).toBe("#141518");
    expect(neonLight.colors.surface).toBe("#ffffff");
    expect(krakenDark.colors.brand).toBe("#2dd4bf");
    expect(BUILT_IN[3].colors["syntax-comment"]).toBe("#505a69");
  });

  it("personnaliser-les-palettes CA-6: a palette is dark when white contrasts more than black with its surface", () => {
    expect(BUILT_IN.map((p) => isDark(p.colors))).toEqual([true, false, true, false]);
    // Bascule entre #757575 (blanc 4,61, noir 4,56) et #767676 (blanc 4,54, noir 4,62).
    expect(isDark({ ...neonDark.colors, surface: "#757575" })).toBe(true);
    expect(isDark({ ...neonDark.colors, surface: "#767676" })).toBe(false);
  });

  it("personnaliser-les-palettes CA-4: a low contrast names both colors, the measured and the required contrast", () => {
    const colors = { ...neonDark.colors, muted: "#83868f" };
    const pair = failures(colors).find((p) => p.front === "muted" && p.on === "selection");
    expect(contrastText(pair!)).toBe("muted on selection: 3.8:1, 4.5:1 required");
    expect(failures(neonDark.colors)).toEqual([]);
  });

  it("personnaliser-les-palettes CA-4: a contrast just under its threshold is never written as the threshold", () => {
    expect(contrastText({ front: "ink", on: "surface", ratio: 4.499, min: 4.5 })).toBe(
      "ink on surface: 4.4:1, 4.5:1 required",
    );
    expect(contrastText({ front: "focus", on: "surface", ratio: 2.96, min: 3 })).toBe(
      "focus on surface: 2.9:1, 3:1 required",
    );
  });

  it("personnaliser-les-palettes CA-5: a pair is listed once, and the row tint follows the dark or light side", () => {
    for (const { colors } of BUILT_IN) {
      const names = contrasts(colors).map((p) => `${p.front} on ${p.on}`);
      expect(new Set(names).size).toBe(names.length);
    }
    const row = (surface: string) =>
      contrasts({ ...neonDark.colors, surface, "lane-1": "#000000", ink: "#000000" }).find(
        (p) => p.front === "ink" && p.on === "lane-1 row",
      )!.ratio;
    // Noir à 14 % sur #757575 (sombre) et à 10 % sur #767676 (clair).
    expect(row("#757575")).toBeCloseTo(3.58, 2);
    expect(row("#767676")).toBeCloseTo(3.89, 2);
  });

  it("personnaliser-les-palettes CA-5: a summary that would be hard to read on a hovered row or a search result is refused", () => {
    const gray = Object.fromEntries(TOKENS.map((token) => [token, "#a0a0a0"]));
    const black = { surface: "#000000", "surface-raised": "#000000", selection: "#000000" };
    const colors = {
      ...gray,
      ...black,
      ...{ "on-label": "#000000", "on-brand": "#ffffff", brand: "#6a6a6a", focus: "#ffffff" },
      ...{ success: "#009000", warning: "#b08000", danger: "#e03838" },
    };
    const low = (c: Colors) => failures(c).map(contrastText);
    expect(low(colors)).toContain("ink on search result row: 3.5:1, 4.5:1 required");
    const lanes = Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`lane-${n}`, "#ffffff"]));
    expect(low({ ...colors, ...lanes })).toContain(
      "ink on lane-6 hovered row: 4.1:1, 4.5:1 required",
    );
  });

  it("personnaliser-les-palettes CA-5: line numbers that would be hard to read on an added line of a diff are refused", () => {
    const low = (changed: Colors, from: Colors) =>
      failures({ ...from, ...changed }).map(contrastText);
    expect(low({ muted: "#8f929a" }, neonDark.colors)).toEqual([
      "muted on added line: 4.0:1, 4.5:1 required",
    ]);
    expect(low({ muted: "#646b78", success: "#003000" }, neonLight.colors)).toEqual([
      "muted on added line: 3.7:1, 4.5:1 required",
    ]);
  });

  describe("personnaliser-les-palettes CA-5: blocker", () => {
    const others = [custom("custom-1", "Ocean"), custom("custom-2", "Été")];
    const colors = neonDark.colors;

    it("lets a named palette with valid colors and contrasts be saved, its own name included", () => {
      expect(blocker({ id: "", name: "Sand", colors }, others)).toBeNull();
      expect(blocker({ id: "custom-1", name: "OCEAN", colors }, others)).toBeNull();
    });

    it("gives one reason at a time", () => {
      expect(blocker({ id: "", name: "  ", colors: { ...colors, ink: "x" } }, others)).toBe(
        "Name is required.",
      );
      for (const name of ["ocean", " Ocean ", "éTÉ", "NEON", "kraken", "neon DARK", "Kraken light"])
        expect(blocker({ id: "", name, colors: { ...colors, ink: "x" } }, others)).toBe(
          `A palette named “${name.trim()}” already exists.`,
        );
      for (const ink of ["", "red", "#12345", "#1234567", "#12345g", "123456"])
        expect(blocker({ id: "", name: "Sand", colors: { ...colors, ink } }, others)).toBe(
          "ink is not a valid #rrggbb color.",
        );
      expect(
        blocker({ id: "", name: "Sand", colors: { ...colors, "on-brand": "#2563eb" } }, others),
      ).toBe("1 contrast is too low.");
      expect(
        blocker({ id: "", name: "Sand", colors: { ...colors, ink: colors.surface } }, others),
      ).toMatch(/^\d+ contrasts are too low\.$/);
    });
  });

  it("personnaliser-les-palettes CA-16: a taken name gets the first free number, case ignored, Neon and Kraken included", () => {
    const others = [
      custom("custom-1", "ocean"),
      custom("custom-2", "Sand"),
      custom("custom-3", "SAND 2"),
    ];
    expect(freeName("Mist", others)).toBe("Mist");
    expect(freeName("Ocean", others)).toBe("Ocean 2");
    expect(freeName("Sand", others)).toBe("Sand 3");
    expect(freeName("Neon", others)).toBe("Neon 2");
    expect(freeName("KRAKEN", [])).toBe("KRAKEN 2");
    expect(freeName("Kraken light", [])).toBe("Kraken light 2");
  });

  it("personnaliser-les-palettes CA-1, CA-10: readable keeps complete palettes only, in alphabetical order", () => {
    const incomplete = { ...neonDark.colors };
    delete incomplete.ink;
    const list = readable([
      custom("custom-1", "zinc"),
      custom("custom-2", "Été"),
      custom("custom-3", "Broken", incomplete),
      custom("custom-4", "Wrong", { ...neonDark.colors, ink: "url(x)" }),
      custom("custom-5", "Amber"),
    ]);
    expect(list.map((p) => p.name)).toEqual(["Amber", "Été", "zinc"]);
  });

  it("personnaliser-les-palettes CA-8, CA-9, CA-10: a theme whose palette is gone, unknown or on the other side goes back to Neon", () => {
    const night = custom("custom-1", "Night");
    const day = custom("custom-2", "Day", neonLight.colors);
    const both = [night, day];
    const chosen = { dark: "custom-1", light: "custom-2" };
    expect(usable(chosen, both)).toEqual(chosen);
    expect(usable({ dark: "kraken", light: "kraken" }, [])).toEqual({
      dark: "kraken",
      light: "kraken",
    });
    expect(usable(chosen, [day])).toEqual({ dark: "neon", light: "custom-2" });
    expect(usable({ dark: "custom-2", light: "sepia" }, both)).toEqual({
      dark: "neon",
      light: "neon",
    });
  });
});
