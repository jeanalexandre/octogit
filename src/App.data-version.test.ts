import { render, screen, waitFor } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";

const commandMock = vi.hoisted(() => {
  const fns: Record<string, ReturnType<typeof vi.fn>> = {};
  const defaults: Record<string, unknown> = {
    getTheme: "dark",
    getPalettes: { dark: "neon", light: "neon" },
    listCustomPalettes: [],
    getHalo: "off",
    listRecentRepositories: [],
    getHiddenColumns: [],
    getColumnWidths: [],
    getSectionLayout: {},
    getPanelCollapsed: false,
    getSyncAction: "fetch",
    listProfiles: [],
    getLaunchState: { screen: "welcome" },
    checkDataVersion: null,
  };
  const commands = new Proxy(fns, {
    get(target, name: string) {
      target[name] ??= vi.fn(async () => defaults[name] ?? null);
      return target[name];
    },
  });
  return { fns, commands, defaults };
});

vi.mock("./lib/bindings", () => ({
  commands: commandMock.commands,
  events: new Proxy(
    {},
    { get: () => ({ listen: async () => () => undefined, emit: async () => undefined }) },
  ),
}));
vi.mock("./lib/theme", () => ({
  applyWindowTheme: async () => undefined,
  effectiveTheme: () => "dark",
  systemIsDark: async () => true,
  watchSystem: async () => () => undefined,
}));

import App from "./App.svelte";

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  for (const fn of Object.values(commandMock.fns)) fn.mockClear();
});

describe("App, données trop récentes", () => {
  it("distribuer-et-mettre-a-jour CA-16 : a newer data format shows DataVersionError alone and runs no other command", async () => {
    commandMock.defaults.checkDataVersion = {
      installedVersion: "1.3.0",
      file: "preferences.json",
      dataFormat: 9,
      knownFormat: 7,
    };
    render(App);
    expect(await screen.findByText("Data written by a newer version.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Welcome to Octogit" })).toBeNull();
    // Laisse passer les effets et les chargements qui auraient pu partir après le contrôle.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      Object.keys(commandMock.fns).filter((name) => commandMock.fns[name].mock.calls.length > 0),
    ).toEqual(["checkDataVersion"]);
  });

  it("distribuer-et-mettre-a-jour CA-16 : current data start as before, after the check", async () => {
    commandMock.defaults.checkDataVersion = null;
    render(App);
    expect(await screen.findByRole("heading", { name: "Welcome to Octogit" })).toBeInTheDocument();
    expect(screen.queryByText("Data written by a newer version.")).toBeNull();
    await waitFor(() => expect(commandMock.commands.getLaunchState).toHaveBeenCalled());
    const order = (name: string) =>
      Math.min(...commandMock.fns[name].mock.invocationCallOrder, Infinity);
    for (const name of Object.keys(commandMock.fns).filter((n) => n !== "checkDataVersion")) {
      expect(order("checkDataVersion"), name).toBeLessThan(order(name));
    }
  });
});
