import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import ThemeSwitch from "./ThemeSwitch.svelte";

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

  it("choisir-l-apparence CA-4: the arrow opens a menu with Theme, Palette and the Halo box", async () => {
    render(ThemeSwitch, { theme: "dark", palette: "neon", halo: true });
    expect(screen.queryByRole("menu")).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    expect(screen.getByRole("menu")).toBeVisible();
    const themes = screen
      .getAllByRole("menuitemradio")
      .map((e) => e.textContent?.replace("✓", "").trim());
    expect(themes).toEqual(["Dark", "Light", "System", "Neon", "Kraken"]);
    const halo = screen.getByRole("menuitemcheckbox", { name: "Halo (dark theme only)" });
    expect(halo.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("menuitemradio", { name: "Neon" }).getAttribute("aria-checked")).toBe(
      "true",
    );
  });

  it("choisir-l-apparence CA-4: the menu marks the chosen Theme and Palette by radio dots, not by a tick", async () => {
    render(ThemeSwitch, { theme: "light", palette: "kraken", halo: true });
    await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    const radios = screen.getAllByRole("menuitemradio");
    for (const radio of radios) {
      expect(radio.textContent).not.toContain("✓");
      expect(radio.querySelector(".radio")).not.toBeNull();
    }
    const on = radios.filter((r) => r.querySelector(".radio.on")).map((r) => r.textContent?.trim());
    expect(on).toEqual(["Light", "Kraken"]);
  });

  it("choisir-l-apparence CA-4: Escape and a click outside close the menu without changing anything", async () => {
    const onchange = vi.fn();
    const onpalettechange = vi.fn();
    const onhalochange = vi.fn();
    render(ThemeSwitch, {
      theme: "dark",
      palette: "neon",
      halo: true,
      onchange,
      onpalettechange,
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
    expect(onpalettechange).not.toHaveBeenCalled();
    expect(onhalochange).not.toHaveBeenCalled();
  });

  it("choisir-l-apparence CA-6: choosing a palette, a theme or the Halo box reports it", async () => {
    const onchange = vi.fn();
    const onpalettechange = vi.fn();
    const onhalochange = vi.fn();
    render(ThemeSwitch, {
      theme: "dark",
      palette: "neon",
      halo: true,
      onchange,
      onpalettechange,
      onhalochange,
    });
    await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    await fireEvent.click(screen.getByRole("menuitemradio", { name: "Kraken" }));
    expect(onpalettechange).toHaveBeenCalledWith("kraken");
    await fireEvent.click(screen.getByRole("menuitemradio", { name: "Light" }));
    expect(onchange).toHaveBeenCalledWith("light");
    await fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Halo (dark theme only)" }));
    expect(onhalochange).toHaveBeenCalledWith(false);
  });

  it("choisir-l-apparence CA-14: the arrow, the arrow keys and Escape reach every choice of the menu and give the focus back to the arrow", async () => {
    render(ThemeSwitch, { theme: "dark", palette: "neon", halo: true });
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
      "✓ Halo (dark theme only)",
    ]);
    // Le focus va à l'entrée cochée, les flèches font le tour des cinq choix et de la case.
    const menu = screen.getByRole("menu");
    await vi.waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe("Dark"));
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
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
    render(ThemeSwitch, { theme: "light", palette: "neon", halo: true });
    await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    const halo = screen.getByRole("menuitemcheckbox", { name: "Halo (dark theme only)" });
    expect(halo.getAttribute("aria-disabled")).not.toBe("true");
    expect((halo as HTMLButtonElement).disabled).toBe(false);
  });
});
