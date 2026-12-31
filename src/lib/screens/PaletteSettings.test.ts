import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CustomPaletteView, Palettes } from "../bindings";
import { BUILT_IN, INTERFACE_TOKENS, SYNTAX_TOKENS, TOKENS } from "../palette";
import { exportText } from "../paletteFile";
import { resetToasts, toastState } from "../toasts.svelte";
import PaletteSettings from "./PaletteSettings.svelte";

const [neonDark, neonLight, krakenDark] = BUILT_IN;
const night: CustomPaletteView = { id: "custom-1", name: "Night", colors: { ...neonDark.colors } };
const day: CustomPaletteView = { id: "custom-2", name: "Day", colors: { ...neonLight.colors } };

type Options = Partial<{
  palettes: CustomPaletteView[];
  chosen: Palettes;
  theme: "dark" | "light";
  halo: boolean;
}>;

/** L'écran, avec un parent qui tient la liste comme `App`. */
function open(options: Options = {}) {
  let palettes = options.palettes ?? [day, night];
  const onsave = vi.fn(async (palette: CustomPaletteView) => {
    const saved = { ...palette, id: palette.id || "custom-9" };
    palettes = [...palettes.filter((p) => p.id !== saved.id), saved];
    await view.rerender({ palettes });
    return saved;
  });
  const ondelete = vi.fn(async (id: string) => {
    palettes = palettes.filter((p) => p.id !== id);
    await view.rerender({ palettes });
  });
  const onexport = vi.fn(async () => undefined);
  const onimport = vi.fn(async (): Promise<string | null> => null);
  const onclose = vi.fn();
  const view = render(PaletteSettings, {
    palettes,
    chosen: options.chosen ?? { dark: "neon", light: "neon" },
    theme: options.theme ?? "dark",
    halo: options.halo ?? true,
    onsave,
    ondelete,
    onexport,
    onimport,
    onclose,
  });
  return { onsave, ondelete, onexport, onimport, onclose };
}

const list = () => screen.getByRole("list", { name: "Palettes" });
const entry = (name: string) => within(list()).getByRole("button", { name });
const current = () =>
  within(list())
    .getAllByRole("button")
    .find((b) => b.getAttribute("aria-current") === "true")
    ?.textContent?.trim();
const nameField = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Name" });
const field = (token: string) => screen.getByRole<HTMLInputElement>("textbox", { name: token });
const picker = (token: string) => screen.getByLabelText<HTMLInputElement>(`Pick ${token}`);
const type = (input: HTMLInputElement, value: string) =>
  fireEvent.input(input, { target: { value } });
const part = (name: string) => screen.getByRole("group", { name });
const copyFrom = (name: string) => within(part(name)).getByRole("button", { name: "Copy from…" });
const save = () => screen.getByRole("button", { name: "Save" });
const preview = () => screen.getByRole("group", { name: "Preview" });
const lowContrasts = () =>
  within(screen.getByRole("region", { name: "Contrasts" }))
    .queryAllByRole("listitem")
    .map((li) => li.textContent?.trim());
const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

const exportButton = () => screen.getByRole("button", { name: "Export…" });
const importButton = () => screen.getByRole("button", { name: "Import…" });
const file = (name: string, colors = krakenDark.colors) => exportText({ id: "", name, colors });

async function start(from: string) {
  await fireEvent.click(screen.getByRole("button", { name: "New palette" }));
  await fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: from }));
}

async function reasonOf(button: HTMLElement) {
  await fireEvent.focus(button);
  const reason = screen.queryByRole("tooltip")?.textContent?.trim();
  await fireEvent.blur(button);
  return reason;
}

beforeEach(resetToasts);
afterEach(resetToasts);

describe("PaletteSettings", () => {
  it("personnaliser-les-palettes CA-1: lists Neon and Kraken first, read-only, then the personal palettes", async () => {
    open();
    expect(
      within(list())
        .getAllByRole("button")
        .map((b) => b.textContent?.trim()),
    ).toEqual(["Neon dark", "Neon light", "Kraken dark", "Kraken light", "Day", "Night"]);
    expect(current()).toBe("Neon dark");
    expect(entry("Neon dark")).toHaveFocus();
    expect(nameField()).toHaveValue("Neon dark");
    expect(nameField()).toHaveAttribute("readonly");
    for (const token of TOKENS) {
      expect(field(token)).toHaveAttribute("readonly");
      expect(screen.queryByLabelText(`Pick ${token}`)).toBeNull();
    }
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Copy from/ })).toBeNull();
    const remove = screen.getByRole("button", { name: "Delete palette" });
    expect(remove).toHaveAttribute("aria-disabled", "true");
    expect(await reasonOf(remove)).toBe("Neon and Kraken cannot be deleted.");
    await fireEvent.click(remove);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("personnaliser-les-palettes CA-1: opens on the palette of the theme on screen", () => {
    open({ chosen: { dark: "neon", light: "custom-2" }, theme: "light" });
    expect(current()).toBe("Day");
    expect(nameField()).toHaveValue("Day");
    expect(nameField()).not.toHaveAttribute("readonly");
  });

  it("personnaliser-les-palettes CA-1: Escape and History leave the screen", async () => {
    const { onclose } = open();
    await escape();
    expect(onclose).toHaveBeenCalledTimes(1);
    await fireEvent.click(screen.getByRole("button", { name: /^History/ }));
    expect(onclose).toHaveBeenCalledTimes(2);
  });

  it("personnaliser-les-palettes CA-2: New palette starts from any palette, with all its colors, and saves as soon as it has a name", async () => {
    const { onsave } = open();
    await fireEvent.click(screen.getByRole("button", { name: "New palette" }));
    expect(screen.getAllByRole("menuitem").map((e) => e.textContent?.trim())).toEqual([
      "Neon dark",
      "Neon light",
      "Kraken dark",
      "Kraken light",
      "Day",
      "Night",
    ]);
    await fireEvent.click(screen.getByRole("menuitem", { name: "Kraken dark" }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(current()).toBeUndefined();
    expect(nameField()).toHaveValue("");
    expect(nameField()).toHaveFocus();
    for (const token of TOKENS) expect(field(token)).toHaveValue(krakenDark.colors[token]);

    expect(save()).toHaveAttribute("aria-disabled", "true");
    expect(await reasonOf(save())).toBe("Name is required.");
    await fireEvent.click(save());
    expect(onsave).not.toHaveBeenCalled();

    await type(nameField(), " Ocean ");
    expect(save()).toHaveAttribute("aria-disabled", "false");
    await fireEvent.click(save());
    expect(onsave).toHaveBeenCalledExactlyOnceWith({
      id: "",
      name: "Ocean",
      colors: krakenDark.colors,
    });
    await waitFor(() => expect(current()).toBe("Ocean"));
    expect(nameField()).toHaveValue("Ocean");
  });

  it("personnaliser-les-palettes CA-3: Interface holds 22 colors, Syntax 6, each with a picker and a field that follow each other", async () => {
    const { onsave } = open({ chosen: { dark: "custom-1", light: "neon" } });
    for (const [name, tokens] of [
      ["Interface", INTERFACE_TOKENS],
      ["Syntax", SYNTAX_TOKENS],
    ] as const)
      expect(
        within(part(name))
          .getAllByRole("textbox")
          .map((f) => (f as HTMLInputElement).labels![0].textContent),
      ).toEqual(tokens);

    await type(field("ink"), "#F0F0F0");
    expect(picker("ink")).toHaveValue("#f0f0f0");
    await type(picker("muted"), "#b0b0b0");
    expect(field("muted")).toHaveValue("#b0b0b0");
    await fireEvent.click(save());
    expect(onsave.mock.calls[0][0]).toEqual({
      id: "custom-1",
      name: "Night",
      colors: { ...night.colors, ink: "#f0f0f0", muted: "#b0b0b0" },
    });
  });

  it("personnaliser-les-palettes CA-3: Copy from… replaces all the colors of one part only", async () => {
    open({ chosen: { dark: "custom-1", light: "neon" } });
    await type(field("ink"), "nope");
    await fireEvent.click(copyFrom("Syntax"));
    // « Une autre palette » : jamais celle qu'on modifie.
    expect(screen.queryByRole("menuitem", { name: "Night" })).toBeNull();
    await fireEvent.click(screen.getByRole("menuitem", { name: "Kraken dark" }));
    for (const token of SYNTAX_TOKENS) expect(field(token)).toHaveValue(krakenDark.colors[token]);
    expect(field("ink")).toHaveValue("nope");
    expect(field("brand")).toHaveValue(night.colors.brand);

    await type(field("syntax-type"), "#ffffff");
    await fireEvent.click(copyFrom("Interface"));
    await fireEvent.click(screen.getByRole("menuitem", { name: "Day" }));
    for (const token of INTERFACE_TOKENS) expect(field(token)).toHaveValue(day.colors[token]);
    expect(field("syntax-type")).toHaveValue("#ffffff");
  });

  it("personnaliser-les-palettes CA-4: the preview and the low contrasts follow each change, the application does not", async () => {
    open({ chosen: { dark: "custom-1", light: "neon" } });
    expect(lowContrasts()).toEqual([]);
    expect(preview().querySelectorAll("[data-node]")).toHaveLength(6);
    expect(preview().querySelectorAll("[data-ref]").length).toBeGreaterThanOrEqual(4);
    for (const status of ["Modified", "Added", "Deleted", "Renamed", "Untracked", "Conflict"])
      expect(within(preview()).getByRole("img", { name: status })).toBeInTheDocument();
    for (const kind of ["keyword", "string", "number", "function", "type", "comment"])
      expect(preview().querySelector(`[data-syntax=${kind}]`)).not.toBeNull();

    await type(field("muted"), "#83868f");
    expect(preview().style.getPropertyValue("--muted")).toBe("#83868f");
    expect(lowContrasts()).toContain("muted on selection: 3.8:1, 4.5:1 required");
    expect(document.documentElement.style.getPropertyValue("--muted")).toBe("");
    expect(await reasonOf(save())).toMatch(/^\d+ contrasts are too low\.$/);

    // Une saisie en cours, pas encore une couleur : l'aperçu garde la dernière couleur valide.
    await type(field("muted"), "#83868");
    expect(preview().style.getPropertyValue("--muted")).toBe("#83868f");
    expect(field("muted")).toHaveAttribute("aria-invalid", "true");
    expect(await reasonOf(save())).toBe("muted is not a valid #rrggbb color.");

    await type(field("muted"), night.colors.muted);
    expect(lowContrasts()).toEqual([]);
    expect(save()).toHaveAttribute("aria-disabled", "false");
  });

  it("personnaliser-les-palettes CA-4: the number of low contrasts is announced as it changes", async () => {
    open({ chosen: { dark: "custom-1", light: "neon" } });
    const contrasts = within(screen.getByRole("region", { name: "Contrasts" }));
    const announced = contrasts.getByText("Every contrast is high enough.");
    expect(announced).toHaveAttribute("aria-live", "polite");
    await type(field("on-brand"), night.colors.brand);
    // Le même élément change de texte : une région ajoutée avec son texte ne serait pas lue.
    expect(announced).toHaveTextContent("1 contrast is too low.");
    await type(field("muted"), "#83868f");
    expect(announced).toHaveTextContent(`${lowContrasts().length} contrasts are too low.`);
  });

  it("personnaliser-les-palettes CA-5: a name taken by another palette, Neon and Kraken included, disables Save", async () => {
    const { onsave } = open({ chosen: { dark: "custom-1", light: "neon" } });
    for (const name of ["day", "NEON", "Kraken", "Neon dark"]) {
      await type(nameField(), name);
      expect(save()).toHaveAttribute("aria-disabled", "true");
      expect(await reasonOf(save())).toBe(`A palette named “${name}” already exists.`);
    }
    await fireEvent.click(save());
    expect(onsave).not.toHaveBeenCalled();
    await type(nameField(), "NIGHT");
    expect(save()).toHaveAttribute("aria-disabled", "false");
  });

  it("personnaliser-les-palettes CA-6, CA-7: the side follows the surface while editing, the glow shows on a dark palette with Halo checked only", async () => {
    open({ chosen: { dark: "custom-1", light: "neon" }, halo: true });
    const side = () => screen.getByRole("status").textContent?.replace(/\s+/g, " ").trim();
    expect(side()).toBe("Dark palette");
    expect(preview().dataset).toMatchObject({ theme: "dark", halo: "on" });
    await type(field("surface"), "#ffffff");
    expect(side()).toMatch(/^Light palette/);
    expect(preview().dataset).toMatchObject({ theme: "light", halo: "on" });
  });

  it("personnaliser-les-palettes CA-7: no glow in the preview with Halo unchecked", () => {
    open({ halo: false });
    expect(preview().dataset.halo).toBe("off");
  });

  it("personnaliser-les-palettes CA-8: a change of side is announced before Save, with the theme that goes back to Neon", async () => {
    open({ chosen: { dark: "custom-1", light: "neon" } });
    const status = () => screen.getByRole("status").textContent?.replace(/\s+/g, " ").trim();
    await fireEvent.click(copyFrom("Interface"));
    await fireEvent.click(screen.getByRole("menuitem", { name: "Neon light" }));
    expect(status()).toBe(
      "Light palette After Save, this palette moves to “Light palette” and the dark theme goes back to Neon.",
    );
    await fireEvent.click(copyFrom("Interface"));
    await fireEvent.click(screen.getByRole("menuitem", { name: "Kraken dark" }));
    expect(status()).toBe("Dark palette");
  });

  it("personnaliser-les-palettes CA-8: an unused palette that changes side only moves", async () => {
    open();
    await fireEvent.click(entry("Night"));
    await type(field("surface"), "#ffffff");
    expect(screen.getByRole("status")).toHaveTextContent(
      /After Save, this palette moves to “Light palette”\.$/,
    );
  });

  it("personnaliser-les-palettes CA-9: Delete palette names the palette, says which theme goes back to Neon, and waits for the confirmation", async () => {
    const { ondelete } = open({ chosen: { dark: "custom-1", light: "neon" } });
    await fireEvent.click(screen.getByRole("button", { name: "Delete palette" }));
    let dialog = screen.getByRole("dialog", { name: "Delete palette Night?" });
    expect(dialog).toHaveTextContent("The dark theme goes back to Neon.");
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    await escape();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(ondelete).not.toHaveBeenCalled();

    await fireEvent.click(screen.getByRole("button", { name: "Delete palette" }));
    dialog = screen.getByRole("dialog");
    await fireEvent.click(within(dialog).getByRole("button", { name: "Delete palette" }));
    expect(ondelete).toHaveBeenCalledExactlyOnceWith("custom-1");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(within(list()).queryByRole("button", { name: "Night" })).toBeNull();
    expect(current()).toBe("Neon dark");
  });

  it("personnaliser-les-palettes CA-9: a new draft cannot be deleted, with its reason", async () => {
    open();
    await start("Neon dark");
    const remove = screen.getByRole("button", { name: "Delete palette" });
    expect(await reasonOf(remove)).toBe("This palette is not saved yet.");
  });

  it("personnaliser-les-palettes CA-9: leaving an unchanged palette or draft asks nothing", async () => {
    const { onclose } = open();
    await fireEvent.click(entry("Night"));
    await start("Day");
    await fireEvent.click(entry("Day"));
    expect(screen.queryByRole("dialog")).toBeNull();
    await escape();
    expect(onclose).toHaveBeenCalledOnce();
  });

  it("personnaliser-les-palettes CA-9: leaving with unsaved changes proposes Save, Discard and Cancel", async () => {
    const { onclose, onsave } = open({ chosen: { dark: "custom-1", light: "neon" } });
    await type(field("ink"), "#ffffff");
    await escape();
    let dialog = screen.getByRole("dialog", { name: "Discard changes to palette Night?" });
    expect(
      within(dialog)
        .getAllByRole("button")
        .map((b) => b.textContent?.trim()),
    ).toEqual(["Cancel", "Discard", "Save"]);
    await fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(field("ink")).toHaveValue("#ffffff");
    expect(onclose).not.toHaveBeenCalled();

    await fireEvent.click(entry("Day"));
    dialog = screen.getByRole("dialog");
    await fireEvent.click(within(dialog).getByRole("button", { name: "Discard" }));
    expect(current()).toBe("Day");
    await fireEvent.click(entry("Night"));
    expect(field("ink")).toHaveValue(night.colors.ink);

    await type(field("ink"), "#ffffff");
    await escape();
    dialog = screen.getByRole("dialog");
    await fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(onsave).toHaveBeenCalledOnce();
    await waitFor(() => expect(onclose).toHaveBeenCalledOnce());
  });

  it("personnaliser-les-palettes CA-9: Save of the dialog is disabled in the same cases, with the same reason", async () => {
    const { onsave, onclose } = open();
    await start("Neon dark");
    await type(field("ink"), "#141518");
    await fireEvent.click(entry("Night"));
    const dialog = screen.getByRole("dialog", { name: "Discard changes to the new palette?" });
    const button = within(dialog).getByRole("button", { name: "Save" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(await reasonOf(button)).toBe("Name is required.");
    await fireEvent.click(button);
    expect(onsave).not.toHaveBeenCalled();
    expect(onclose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("personnaliser-les-palettes CA-9: New palette from a changed palette starts from its saved colors", async () => {
    open({ chosen: { dark: "custom-1", light: "neon" } });
    await type(field("ink"), "#ffffff");
    await start("Night");
    await fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(nameField()).toHaveValue(""));
    expect(field("ink")).toHaveValue("#ffffff");
  });

  it("personnaliser-les-palettes CA-10: a refused write shows an error Toast and keeps the draft", async () => {
    const { onsave, onclose, ondelete } = open({ chosen: { dark: "custom-1", light: "neon" } });
    onsave.mockRejectedValue("Palettes could not be saved: disk full");
    await type(field("ink"), "#ffffff");
    await fireEvent.click(save());
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expect(toastState.items[0]).toMatchObject({
      variant: "error",
      text: "Palettes could not be saved: disk full",
    });
    expect(field("ink")).toHaveValue("#ffffff");

    await escape();
    await fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onclose).not.toHaveBeenCalled();
    expect(field("ink")).toHaveValue("#ffffff");

    ondelete.mockRejectedValue("Palettes could not be saved: read-only");
    await fireEvent.click(screen.getByRole("button", { name: "Delete palette" }));
    await fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Delete palette" }),
    );
    await waitFor(() =>
      expect(toastState.items.at(-1)?.text).toBe("Palettes could not be saved: read-only"),
    );
    expect(current()).toBe("Night");
    expect(field("ink")).toHaveValue("#ffffff");
  });

  it("personnaliser-les-palettes CA-10: two quick clicks on Save write once", async () => {
    const { onsave } = open();
    await start("Neon dark");
    await type(nameField(), "Ocean");
    void fireEvent.click(save());
    void fireEvent.click(save());
    await waitFor(() => expect(current()).toBe("Ocean"));
    expect(onsave).toHaveBeenCalledOnce();
  });

  it("personnaliser-les-palettes CA-12: Export… gives the name and the content of the file of a saved palette", async () => {
    const slashed = { ...night, name: "Night/2" };
    const { onexport } = open({
      palettes: [slashed],
      chosen: { dark: "custom-1", light: "neon" },
    });
    expect(exportButton()).toHaveAttribute("aria-disabled", "false");
    expect(await reasonOf(exportButton())).toBeUndefined();
    await fireEvent.click(exportButton());
    expect(onexport).toHaveBeenCalledExactlyOnceWith("Night2.json", exportText(slashed));
    expect(toastState.items).toEqual([]);
  });

  it("personnaliser-les-palettes CA-12: Export… is disabled on Neon and Kraken and on an unsaved draft, with its reason", async () => {
    const { onexport } = open();
    const disabled = async (reason: string) => {
      expect(exportButton()).toHaveAttribute("aria-disabled", "true");
      expect(await reasonOf(exportButton())).toBe(reason);
      await fireEvent.click(exportButton());
    };
    await disabled("Built-in palettes cannot be exported.");
    await start("Neon dark");
    await disabled("Save changes first.");
    await fireEvent.click(entry("Night"));
    expect(exportButton()).toHaveAttribute("aria-disabled", "false");
    await type(field("ink"), "#ffffff");
    await disabled("Save changes first.");
    await fireEvent.click(save());
    await waitFor(() => expect(exportButton()).toHaveAttribute("aria-disabled", "false"));
    expect(onexport).not.toHaveBeenCalled();
  });

  it("personnaliser-les-palettes CA-12: a refused export shows an error Toast", async () => {
    const { onexport } = open({ chosen: { dark: "custom-1", light: "neon" } });
    onexport.mockRejectedValue("The palette could not be exported: disk full");
    await fireEvent.click(exportButton());
    await waitFor(() =>
      expect(toastState.items.map((t) => [t.variant, t.text])).toEqual([
        ["error", "The palette could not be exported: disk full"],
      ]),
    );
  });

  it("personnaliser-les-palettes CA-14: a valid file is saved at once and selected, a cancelled choice changes nothing", async () => {
    const { onsave, onimport } = open();
    await fireEvent.click(importButton());
    await waitFor(() => expect(importButton()).toHaveFocus());
    expect(current()).toBe("Neon dark");
    onimport.mockResolvedValue(file("Ocean"));
    await fireEvent.click(importButton());
    await waitFor(() => expect(current()).toBe("Ocean"));
    expect(onsave).toHaveBeenCalledExactlyOnceWith({
      id: "",
      name: "Ocean",
      colors: krakenDark.colors,
    });
    expect(save()).toBeInTheDocument();
    await waitFor(() => expect(importButton()).toHaveFocus());
    await fireEvent.click(entry("Neon dark"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("personnaliser-les-palettes CA-15: a file with a low contrast opens as a draft, which is only left after a confirmation", async () => {
    const { onsave, onimport } = open();
    onimport.mockResolvedValue(file("Fog", { ...neonDark.colors, "on-brand": "#2563eb" }));
    await fireEvent.click(importButton());
    await waitFor(() => expect(nameField()).toHaveValue("Fog"));
    expect(current()).toBeUndefined();
    expect(lowContrasts()).toEqual(["on-brand on brand: 1.0:1, 4.5:1 required"]);
    expect(save()).toHaveAttribute("aria-disabled", "true");
    expect(await reasonOf(save())).toBe("1 contrast is too low.");
    // Même sans nom, les couleurs importées ne se perdent pas sans confirmation.
    await type(nameField(), "");
    await fireEvent.click(entry("Night"));
    const dialog = screen.getByRole("dialog", { name: "Discard changes to the new palette?" });
    await fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(onsave).not.toHaveBeenCalled();

    await type(nameField(), "Fog");
    await type(field("on-brand"), "#ffffff");
    await fireEvent.click(save());
    await waitFor(() => expect(current()).toBe("Fog"));
  });

  it("personnaliser-les-palettes CA-16: a taken name gets a number and replaces nothing", async () => {
    const { onsave, onimport } = open();
    onimport.mockResolvedValue(file("NIGHT"));
    await fireEvent.click(importButton());
    await waitFor(() => expect(current()).toBe("NIGHT 2"));
    expect(onsave.mock.calls[0][0]).toMatchObject({ id: "", name: "NIGHT 2" });
    expect(entry("Night")).toBeInTheDocument();
  });

  it("personnaliser-les-palettes CA-17: a refused file shows its cause in an error Toast, and nothing else changes", async () => {
    const { onsave, onimport } = open({ chosen: { dark: "custom-1", light: "neon" } });
    const { muted, ...rest } = krakenDark.colors;
    expect(muted).toBeDefined();
    onimport.mockResolvedValueOnce(file("Ocean", rest));
    await fireEvent.click(importButton());
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    onimport.mockRejectedValueOnce("This file is larger than 1 MB.");
    await waitFor(() => expect(importButton()).toHaveFocus());
    await fireEvent.click(importButton());
    await waitFor(() => expect(toastState.items).toHaveLength(2));
    expect(toastState.items.map((t) => [t.variant, t.text])).toEqual([
      ["error", "Missing color: interface.muted."],
      ["error", "This file is larger than 1 MB."],
    ]);
    expect(onsave).not.toHaveBeenCalled();
    expect(current()).toBe("Night");
  });

  it("personnaliser-les-palettes CA-17: a name written like HTML is shown as text", async () => {
    const { onimport } = open();
    onimport.mockResolvedValue(file("<img src=x>"));
    await fireEvent.click(importButton());
    await waitFor(() => expect(current()).toBe("<img src=x>"));
    expect(document.querySelector("img")).toBeNull();
  });

  it("personnaliser-les-palettes CA-18: Import… on an unsaved draft first proposes Save, Discard and Cancel", async () => {
    const { onsave, onimport } = open({ chosen: { dark: "custom-1", light: "neon" } });
    onimport.mockResolvedValue(file("Ocean"));
    const ask = async (answer: string) => {
      await fireEvent.click(importButton());
      const dialog = screen.getByRole("dialog", { name: "Discard changes to palette Night?" });
      expect(onimport).not.toHaveBeenCalled();
      await fireEvent.click(within(dialog).getByRole("button", { name: answer }));
    };
    await type(field("ink"), "#ffffff");
    await ask("Cancel");
    expect(field("ink")).toHaveValue("#ffffff");
    await ask("Save");
    await waitFor(() => expect(current()).toBe("Ocean"));
    expect(onsave.mock.calls.map(([p]) => p.name)).toEqual(["Night", "Ocean"]);

    onimport.mockClear();
    await fireEvent.click(entry("Night"));
    expect(field("ink")).toHaveValue("#ffffff");
    await type(field("ink"), "#eeeeee");
    await ask("Discard");
    await waitFor(() => expect(current()).toBe("Ocean 2"));
    await fireEvent.click(entry("Night"));
    expect(field("ink")).toHaveValue("#ffffff");
  });

  it("personnaliser-les-palettes CA-18: the screen waits while the file is being chosen", async () => {
    const { onimport, onclose } = open();
    let choose: (text: string | null) => void = () => undefined;
    onimport.mockReturnValue(new Promise((resolve) => (choose = resolve)));
    await fireEvent.click(importButton());
    const page = list().closest<HTMLElement>(".page")!;
    expect(page.inert).toBe(true);
    await escape();
    expect(onclose).not.toHaveBeenCalled();
    choose(null);
    await waitFor(() => expect(importButton()).toHaveFocus());
    expect(page.inert).toBe(false);
  });

  it("personnaliser-les-palettes CA-11: a menu opens on its first entry, takes the arrows, and Escape closes it alone", async () => {
    const { onclose } = open();
    const button = screen.getByRole("button", { name: "New palette" });
    await fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const entries = screen.getAllByRole("menuitem");
    expect(entries[0]).toHaveFocus();
    await fireEvent.keyDown(entries[0], { key: "ArrowUp" });
    expect(entries.at(-1)).toHaveFocus();
    await fireEvent.keyDown(entries.at(-1)!, { key: "ArrowDown" });
    expect(entries[0]).toHaveFocus();
    await escape();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(button).toHaveFocus();
    expect(onclose).not.toHaveBeenCalled();
    await fireEvent.click(button);
    await fireEvent.click(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("personnaliser-les-palettes CA-11: Tab stays in the dialog", async () => {
    open({ chosen: { dark: "custom-1", light: "neon" } });
    await fireEvent.click(screen.getByRole("button", { name: "Delete palette" }));
    const dialog = screen.getByRole("dialog");
    const buttons = within(dialog).getAllByRole("button");
    await fireEvent.keyDown(buttons[0], { key: "Tab" });
    expect(buttons[1]).toHaveFocus();
    await fireEvent.keyDown(buttons[1], { key: "Tab" });
    expect(buttons[0]).toHaveFocus();
  });
});
