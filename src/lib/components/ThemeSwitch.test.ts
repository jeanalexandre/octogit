import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { BUILT_IN } from "../palette";
import ThemeSwitch from "./ThemeSwitch.svelte";

/** Une entrée d'un groupe du menu : Neon et Kraken existent dans « Dark palette » et dans « Light palette ». */
const inGroup = (group: string, name: string) =>
  within(screen.getByRole("group", { name: group })).getByRole("menuitemradio", { name });

describe("ThemeSwitch", () => {
  it("choisir-l-apparence CA-1: renders three icon-only radios Light, Dark, System followed by the arrow, and marks the active theme", () => {
    render(ThemeSwitch, { theme: "dark", onchange: vi.fn() });
    const buttons = screen.getAllByRole("radio");
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["Light", "Dark", "System"]);
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(["", "", ""]);
    for (const b of buttons) expect(b.querySelector("svg")).not.toBeNull();
    expect(buttons.map((b) => b.getAttribute("aria-checked"))).toEqual(["false", "true", "false"]);
    expect(buttons.map((b) => b.classList.contains("on"))).toEqual([false, true, false]);
    expect(screen.getByRole("radiogroup", { name: "Theme" })).toBeVisible();
    const arrow = screen.getByRole("button", { name: "Appearance" });
    expect(
      buttons[2].compareDocumentPosition(arrow) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("choisir-l-apparence CA-2: a click on each icon reports light, dark or system", async () => {
    const onchange = vi.fn();
    render(ThemeSwitch, { theme: "system", onchange });
    await fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(onchange).toHaveBeenLastCalledWith("dark");
    await fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(onchange).toHaveBeenLastCalledWith("light");
    await fireEvent.click(screen.getByRole("radio", { name: "System" }));
    expect(onchange).toHaveBeenLastCalledWith("system");
  });

  it("choisir-l-apparence CA-19: hovering or focusing an icon shows a tooltip with the theme name, no visible text beside it", async () => {
    render(ThemeSwitch, { theme: "dark" });
    expect(screen.queryByRole("tooltip")).toBeNull();
    for (const name of ["Light", "Dark", "System"]) {
      const radio = screen.getByRole("radio", { name });
      await fireEvent.mouseEnter(radio.parentElement!);
      expect(screen.getByRole("tooltip")).toHaveTextContent(name);
      await fireEvent.mouseLeave(radio.parentElement!);
      expect(screen.queryByRole("tooltip")).toBeNull();
      await fireEvent.focus(radio);
      expect(screen.getByRole("tooltip")).toHaveTextContent(name);
      await fireEvent.blur(radio);
      expect(screen.queryByRole("tooltip")).toBeNull();
    }
  });

  it("choisir-l-apparence CA-20: the icons have a 1.8 px stroke and no fill", () => {
    render(ThemeSwitch, { theme: "dark" });
    for (const radio of screen.getAllByRole("radio")) {
      const svg = radio.querySelector("svg")!;
      expect(svg.getAttribute("stroke-width")).toBe("1.8");
      expect(svg.getAttribute("fill")).toBe("none");
    }
  });

  it("choisir-l-apparence CA-4: the arrow opens a menu with Theme, Dark palette, Light palette and the Halo box, the chosen palette checked in each group", async () => {
    render(ThemeSwitch, {
      theme: "dark",
      palettes: { dark: "neon", light: "kraken" },
      halo: true,
    });
    expect(screen.queryByRole("menu")).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    expect(screen.getByRole("menu")).toBeVisible();
    const groups = screen.getAllByRole("group").map((group) => ({
      name: group.getAttribute("aria-label"),
      entries: within(group)
        .getAllByRole("menuitemradio")
        .map((e) => `${e.textContent?.trim()} ${e.getAttribute("aria-checked")}`),
    }));
    expect(groups).toEqual([
      { name: "Theme", entries: ["Dark true", "Light false", "System false"] },
      { name: "Dark palette", entries: ["Neon true", "Kraken false"] },
      { name: "Light palette", entries: ["Neon false", "Kraken true"] },
    ]);
    for (const { name } of groups) expect(screen.getByText(name!)).toBeVisible();
    const halo = screen.getByRole("menuitemcheckbox", { name: "Halo (dark theme only)" });
    expect(halo.getAttribute("aria-checked")).toBe("true");
    expect(
      screen.getAllByRole("group")[2].compareDocumentPosition(halo) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("choisir-l-apparence CA-4: the menu marks the chosen Theme and palettes by radio dots, not by a tick", async () => {
    render(ThemeSwitch, {
      theme: "light",
      palettes: { dark: "neon", light: "kraken" },
      halo: true,
    });
    await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    const radios = screen.getAllByRole("menuitemradio");
    for (const radio of radios) {
      expect(radio.textContent).not.toContain("✓");
      expect(radio.querySelector(".radio")).not.toBeNull();
    }
    const on = radios.filter((r) => r.querySelector(".radio.on")).map((r) => r.textContent?.trim());
    expect(on).toEqual(["Light", "Neon", "Kraken"]);
  });

  it("choisir-l-apparence CA-4: Escape and a click outside close the menu without changing anything", async () => {
    const onchange = vi.fn();
    const onpaletteschange = vi.fn();
    const onhalochange = vi.fn();
    render(ThemeSwitch, {
      theme: "dark",
      palettes: { dark: "neon", light: "neon" },
      halo: true,
      onchange,
      onpaletteschange,
      onhalochange,
    });
    await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    await fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    expect(screen.getByRole("menu")).toBeVisible();
    await fireEvent.click(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(onchange).not.toHaveBeenCalled();
    expect(onpaletteschange).not.toHaveBeenCalled();
    expect(onhalochange).not.toHaveBeenCalled();
  });

  it("choisir-l-apparence CA-6: choosing a palette, a theme or the Halo box reports it", async () => {
    const onchange = vi.fn();
    const onpaletteschange = vi.fn();
    const onhalochange = vi.fn();
    render(ThemeSwitch, {
      theme: "dark",
      palettes: { dark: "neon", light: "neon" },
      halo: true,
      onchange,
      onpaletteschange,
      onhalochange,
    });
    await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    await fireEvent.click(inGroup("Dark palette", "Kraken"));
    expect(onpaletteschange).toHaveBeenLastCalledWith({ dark: "kraken", light: "neon" });
    await fireEvent.click(inGroup("Light palette", "Kraken"));
    expect(onpaletteschange).toHaveBeenLastCalledWith({ dark: "neon", light: "kraken" });
    await fireEvent.click(screen.getByRole("menuitemradio", { name: "Light" }));
    expect(onchange).toHaveBeenCalledWith("light");
    await fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Halo (dark theme only)" }));
    expect(onhalochange).toHaveBeenCalledWith(false);
  });

  it("choisir-l-apparence CA-14: the arrow, the arrow keys and Escape reach every choice of the menu and give the focus back to the arrow", async () => {
    render(ThemeSwitch, { theme: "dark", palettes: { dark: "neon", light: "neon" }, halo: true });
    const arrow = screen.getByRole("button", { name: "Appearance" });
    // Les segments et la flèche sont de vrais boutons : Tab les atteint, Entrée et Espace les activent.
    for (const button of [...screen.getAllByRole("radio"), arrow]) {
      expect((button as HTMLButtonElement).tabIndex).toBe(0);
    }
    await fireEvent.click(arrow);
    const entries = [
      ...screen.getAllByRole("menuitemradio"),
      screen.getByRole("menuitemcheckbox"),
    ].map((el) => el.textContent?.trim());
    expect(entries).toEqual([
      "Dark",
      "Light",
      "System",
      "Neon",
      "Kraken",
      "Neon",
      "Kraken",
      "✓ Halo (dark theme only)",
    ]);
    // Le focus va à l'entrée cochée, les flèches font le tour des sept choix et de la case.
    const menu = screen.getByRole("menu");
    await vi.waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe("Dark"));
    const seen: string[] = [];
    for (let i = 0; i < entries.length; i++) {
      seen.push(document.activeElement?.textContent?.trim() ?? "");
      await fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    }
    expect(seen).toEqual(entries);
    expect(menu.contains(document.activeElement)).toBe(true);
    await fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
    expect(document.activeElement?.textContent?.trim()).toBe("✓ Halo (dark theme only)");

    await fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(arrow);
  });

  it("choisir-l-apparence CA-9: the Halo box stays enabled with a light theme", async () => {
    render(ThemeSwitch, { theme: "light", palettes: { dark: "neon", light: "neon" }, halo: true });
    await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    const halo = screen.getByRole("menuitemcheckbox", { name: "Halo (dark theme only)" });
    expect(halo.getAttribute("aria-disabled")).not.toBe("true");
    expect((halo as HTMLButtonElement).disabled).toBe(false);
  });

  it("personnaliser-les-palettes CA-1, CA-6: the personal palettes are in the group of their side, and Edit palettes… ends the menu", async () => {
    const onpaletteschange = vi.fn();
    const oneditpalettes = vi.fn();
    render(ThemeSwitch, {
      theme: "dark",
      palettes: { dark: "custom-1", light: "neon" },
      customPalettes: [
        { id: "custom-2", name: "Day", colors: BUILT_IN[1].colors },
        { id: "custom-1", name: "Night", colors: BUILT_IN[0].colors },
      ],
      onpaletteschange,
      oneditpalettes,
    });
    await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    const names = (group: string) =>
      within(screen.getByRole("group", { name: group }))
        .getAllByRole("menuitemradio")
        .map((e) => e.textContent?.trim());
    expect(names("Dark palette")).toEqual(["Neon", "Kraken", "Night"]);
    expect(names("Light palette")).toEqual(["Neon", "Kraken", "Day"]);
    expect(inGroup("Dark palette", "Night")).toHaveAttribute("aria-checked", "true");
    await fireEvent.click(inGroup("Light palette", "Day"));
    expect(onpaletteschange).toHaveBeenLastCalledWith({ dark: "custom-1", light: "custom-2" });

    const entries = [...screen.getByRole("menu").querySelectorAll("button")];
    const edit = screen.getByRole("menuitem", { name: "Edit palettes…" });
    expect(entries.at(-1)).toBe(edit);
    entries.at(-2)!.focus();
    await fireEvent.keyDown(entries.at(-2)!, { key: "ArrowDown" });
    expect(edit).toHaveFocus();
    await fireEvent.click(edit);
    expect(oneditpalettes).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
