import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CustomPaletteView } from "./lib/bindings";
import { BUILT_IN } from "./lib/palette";
import { exportText } from "./lib/paletteFile";
import { resetToasts, toastState } from "./lib/toasts.svelte";

const [neonDark, neonLight] = BUILT_IN;
const night = { id: "custom-1", name: "Night", colors: { ...neonDark.colors, ink: "#fafafa" } };
const day = { id: "custom-2", name: "Day", colors: neonLight.colors };

const A = "a".repeat(40);
const B = "b".repeat(40);
const commit = (id: string, summary: string) => ({
  id,
  summary,
  author: "Alice Martin",
  authorEmail: "alice@example.com",
  merge: false,
  timestamp: 1705310400,
  lane: 0,
  color: 0,
  edges: [],
});

const mocks = vi.hoisted(() => {
  const fns: Record<string, ReturnType<typeof vi.fn>> = {};
  const defaults: Record<string, unknown> = {};
  const commands = new Proxy(fns, {
    get(target, name: string) {
      target[name] ??= vi.fn(async () => defaults[name] ?? null);
      return target[name];
    },
  });
  return { fns, commands, defaults };
});

vi.mock("./lib/bindings", () => ({
  commands: mocks.commands,
  events: new Proxy(
    {},
    { get: () => ({ listen: async () => () => undefined, emit: async () => undefined }) },
  ),
}));
vi.mock("./lib/theme", async (original) => ({
  ...(await original<typeof import("./lib/theme")>()),
  applyWindowTheme: async () => undefined,
  systemIsDark: async () => true,
  watchSystem: async () => () => undefined,
}));

import App from "./App.svelte";

const root = document.documentElement;
const ink = () => root.style.getPropertyValue("--ink");

beforeEach(() => {
  resetToasts();
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  for (const key of Object.keys(mocks.fns)) delete mocks.fns[key];
  for (const key of Object.keys(mocks.defaults)) delete mocks.defaults[key];
  const repository = {
    name: "my-repo",
    path: "/work/my-repo",
    refs: [
      {
        name: "main",
        kind: "branch",
        target: A,
        current: true,
        upstream: null,
        ahead: 0,
        behind: 0,
      },
    ],
    commits: [commit(A, "First change"), commit(B, "Second change")],
    worktrees: [],
    profile: { id: "p1", name: "Work", color: 0, conform: true },
    mismatch: null,
  };
  Object.assign(mocks.defaults, {
    getTheme: "dark",
    getPalettes: { dark: "custom-1", light: "custom-2" },
    listCustomPalettes: [night, day],
    setPalettes: { status: "ok", data: null },
    getHalo: true,
    getDiffLayout: "unified",
    listRecentRepositories: [],
    getHiddenColumns: [],
    getColumnWidths: [],
    getSectionLayout: { heights: {}, collapsed: [] },
    getPanelCollapsed: false,
    getSyncAction: "fetchAll",
    listProfiles: [],
    getLaunchState: { screen: "history", repository },
    openRepository: { status: "ok", data: repository },
    getWorkingTree: { status: "ok", data: { unstaged: [], staged: [] } },
    fetchRepository: { status: "ok", data: null },
    readOperation: { status: "ok", data: null },
    getCollapsedFolders: [],
    checkUpdate: { status: "ok", data: null },
    getGraph: { status: "error", error: "none" },
    getCommitDetail: {
      status: "ok",
      data: {
        id: B,
        message: "Second change",
        author: "Alice Martin",
        email: "alice@example.com",
        timestamp: 1705310400,
        signed: false,
        parents: [],
        files: [],
      },
    },
  });
});
afterEach(resetToasts);

async function launch() {
  render(App);
  await screen.findByRole("button", { name: "Appearance" });
}

async function openEditor() {
  await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
  await fireEvent.click(screen.getByRole("menuitem", { name: "Edit palettes…" }));
}

const entry = (name: string) =>
  within(screen.getByRole("list", { name: "Palettes" })).getByRole("button", { name });
const type = (label: string, value: string) =>
  fireEvent.input(screen.getByRole("textbox", { name: label }), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));

describe("App, personal palettes", () => {
  it("personnaliser-les-palettes CA-10: the chosen palettes are found again at launch, each for its theme", async () => {
    await launch();
    expect(root.dataset.palette).toBe("custom-1");
    expect(ink()).toBe("#fafafa");
    await fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(ink()).toBe(day.colors.ink);
    expect(mocks.fns.setPalettes).toBeUndefined();
  });

  it("personnaliser-les-palettes CA-10: a chosen palette that is missing or unreadable opens with Neon", async () => {
    mocks.defaults.listCustomPalettes = [{ ...night, colors: { ink: "#fafafa" } }];
    await launch();
    expect(root.dataset.palette).toBe("neon");
    expect(ink()).toBe("");
    await fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(root.dataset.palette).toBe("neon");
  });

  it("personnaliser-les-palettes CA-4, CA-8: the application takes the colors of a used palette at Save, not before", async () => {
    mocks.commands.saveCustomPalette.mockImplementation(async (data: CustomPaletteView) => ({
      status: "ok",
      data,
    }));
    await launch();
    await openEditor();
    await type("ink", "#ffffff");
    expect(ink()).toBe("#fafafa");
    await save();
    await waitFor(() => expect(ink()).toBe("#ffffff"));
    expect(mocks.fns.setPalettes).toBeUndefined();
  });

  it("personnaliser-les-palettes CA-8: a used palette that changes side leaves its theme to Neon, once and for all", async () => {
    mocks.commands.saveCustomPalette.mockImplementation(async (data: CustomPaletteView) => ({
      status: "ok",
      data,
    }));
    await launch();
    await openEditor();
    const copy = () => screen.getAllByRole("button", { name: "Copy from…" });
    await fireEvent.click(copy()[0]);
    await fireEvent.click(screen.getByRole("menuitem", { name: "Day" }));
    await fireEvent.click(copy()[1]);
    await fireEvent.click(screen.getByRole("menuitem", { name: "Day" }));
    await save();
    await waitFor(() => expect(root.dataset.palette).toBe("neon"));
    expect(ink()).toBe("");
    expect(mocks.fns.setPalettes).toHaveBeenCalledExactlyOnceWith({
      dark: "neon",
      light: "custom-2",
    });
    await fireEvent.keyDown(window, { key: "Escape" });
    await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    const light = screen.getByRole("group", { name: "Light palette" });
    expect(within(light).getByRole("menuitemradio", { name: "Night" })).toBeInTheDocument();
  });

  it("personnaliser-les-palettes CA-9: the theme of a deleted palette goes back to Neon", async () => {
    mocks.defaults.deleteCustomPalette = { status: "ok", data: null };
    await launch();
    await openEditor();
    await fireEvent.click(screen.getByRole("button", { name: "Delete palette" }));
    await fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Delete palette" }),
    );
    await waitFor(() => expect(root.dataset.palette).toBe("neon"));
    expect(mocks.fns.deleteCustomPalette).toHaveBeenCalledExactlyOnceWith("custom-1");
    expect(mocks.fns.setPalettes).toHaveBeenCalledExactlyOnceWith({
      dark: "neon",
      light: "custom-2",
    });
  });

  it("personnaliser-les-palettes CA-12: a palette is exported through the system's file picker, a failure shows an error Toast", async () => {
    mocks.defaults.exportPalette = { status: "ok", data: null };
    await launch();
    await openEditor();
    const button = screen.getByRole("button", { name: "Export…" });
    await fireEvent.click(button);
    expect(mocks.fns.exportPalette).toHaveBeenCalledExactlyOnceWith(
      "Night.json",
      exportText(night),
    );
    await waitFor(() => expect(button).toHaveFocus());
    expect(toastState.items).toEqual([]);
    mocks.defaults.exportPalette = {
      status: "error",
      error: "The palette could not be exported: disk full",
    };
    await fireEvent.click(button);
    await waitFor(() =>
      expect(toastState.items.map((t) => [t.variant, t.text])).toEqual([
        ["error", "The palette could not be exported: disk full"],
      ]),
    );
  });

  it("personnaliser-les-palettes CA-14: an imported palette is offered under the theme of its surface, and no theme changes palette", async () => {
    mocks.commands.saveCustomPalette.mockImplementation(async (data: CustomPaletteView) => ({
      status: "ok",
      data: { ...data, id: "custom-3" },
    }));
    mocks.defaults.importPalette = {
      status: "ok",
      data: exportText({ id: "", name: "Sand", colors: neonLight.colors }),
    };
    await launch();
    await openEditor();
    await fireEvent.click(screen.getByRole("button", { name: "Import…" }));
    await waitFor(() => expect(entry("Sand")).toHaveAttribute("aria-current", "true"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Import…" })).toHaveFocus());
    expect(ink()).toBe("#fafafa");
    expect(mocks.fns.setPalettes).toBeUndefined();
    await fireEvent.keyDown(window, { key: "Escape" });
    await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    const light = screen.getByRole("group", { name: "Light palette" });
    expect(within(light).getByRole("menuitemradio", { name: "Sand" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(within(light).getByRole("menuitemradio", { name: "Day" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("personnaliser-les-palettes CA-10: a refused write of the choice shows an error Toast", async () => {
    mocks.defaults.setPalettes = {
      status: "error",
      error: "The palette choice could not be saved",
    };
    await launch();
    await fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    const dark = screen.getByRole("group", { name: "Dark palette" });
    await fireEvent.click(within(dark).getByRole("menuitemradio", { name: "Kraken" }));
    await waitFor(() =>
      expect(toastState.items.map((t) => [t.variant, t.text])).toEqual([
        ["error", "The palette choice could not be saved"],
      ]),
    );
  });

  it("personnaliser-les-palettes CA-1, CA-9: History stays mounted and still under the editor, and no shortcut leaves the draft", async () => {
    await launch();
    const row = screen.getByRole("button", { name: "Second change" });
    await fireEvent.click(row);
    await screen.findByRole("region", { name: "Commit detail" });
    expect(row).toHaveAttribute("aria-current", "true");
    await openEditor();
    expect(entry("Night")).toHaveFocus();
    await fireEvent.keyDown(document.body, { key: "ArrowUp" });
    for (const key of [",", "o"]) {
      await fireEvent.keyDown(document.body, { key, metaKey: true });
      await fireEvent.keyDown(document.body, { key, ctrlKey: true });
    }
    expect(mocks.fns.chooseFolder).toBeUndefined();
    expect(entry("Night")).toBeInTheDocument();
    await fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("list", { name: "Palettes" })).toBeNull();
    expect(row).toBeInTheDocument();
    expect(row).toHaveAttribute("aria-current", "true");
  });
});
