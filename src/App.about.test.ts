import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => {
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
  };
  const fns: Record<string, ReturnType<typeof vi.fn>> = {};
  const commands = new Proxy(fns, {
    get(target, name: string) {
      target[name] ??= vi.fn(async () => defaults[name] ?? null);
      return target[name];
    },
  });
  const aboutHandlers: Array<() => void> = [];
  return { commands, defaults, aboutHandlers };
});

vi.mock("@tauri-apps/api/app", () => ({ getVersion: async () => "1.2.0" }));
vi.mock("./lib/bindings", () => ({
  commands: mock.commands,
  events: new Proxy(
    {},
    {
      get: (_target, name: string) => ({
        listen: async (handler: () => void) => {
          if (name !== "aboutRequested") return () => undefined;
          mock.aboutHandlers.push(handler);
          return () => {
            mock.aboutHandlers.splice(mock.aboutHandlers.indexOf(handler), 1);
          };
        },
        emit: async () => undefined,
      }),
    },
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
  mock.aboutHandlers.length = 0;
});

async function requestAbout() {
  await waitFor(() => expect(mock.aboutHandlers.length).toBeGreaterThan(0));
  for (const handler of [...mock.aboutHandlers]) handler();
}

describe("App, About Octogit", () => {
  it("distribuer-et-mettre-a-jour CA-14: the event opens AboutDialog from Welcome, once, and Escape closes it", async () => {
    render(App);
    await screen.findByRole("heading", { name: "Welcome to Octogit" });
    await requestAbout();
    await requestAbout();
    expect(await screen.findAllByRole("dialog")).toHaveLength(1);
    expect(await screen.findByText("1.2.0")).toBeInTheDocument();
    await fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("distribuer-et-mettre-a-jour CA-14: the event opens AboutDialog from History", async () => {
    const id = "a".repeat(40);
    mock.defaults.getLaunchState = {
      screen: "history",
      repository: {
        name: "my-repo",
        path: "/work/my-repo",
        refs: [
          {
            name: "main",
            kind: "branch",
            target: id,
            current: true,
            upstream: null,
            ahead: 0,
            behind: 0,
          },
        ],
        commits: [
          {
            id,
            summary: "Work",
            author: "Alice Martin",
            authorEmail: "alice@example.com",
            merge: false,
            timestamp: 1705310400,
            lane: 0,
            color: 0,
            edges: [],
          },
        ],
        profile: null,
        worktrees: [],
        mismatch: null,
      },
    };
    mock.defaults.getSectionLayout = { collapsed: [], heights: {} };
    mock.defaults.getCollapsedFolders = [];
    mock.defaults.getWorkingTree = { status: "ok", data: { unstaged: [], staged: [] } };
    mock.defaults.listPushRemotes = [];
    render(App);
    await screen.findByRole("heading", { name: "my-repo" });
    await requestAbout();
    expect(await screen.findAllByRole("dialog")).toHaveLength(1);
    expect(await screen.findByText("1.2.0")).toBeInTheDocument();
    mock.defaults.getLaunchState = { screen: "welcome" };
  });
});
