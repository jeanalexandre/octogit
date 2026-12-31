import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Réponses arrivées en retard (lectures hors du fil principal, issue #19) : la dernière demande l'emporte.

const commit = (id: string, summary: string, timestamp: number) => ({
  id,
  summary,
  author: "Alice Martin",
  authorEmail: "alice@example.com",
  merge: false,
  timestamp,
  lane: 0,
  color: 0,
  edges: [],
});

const view = (name: string) => ({
  name,
  path: `/work/${name}`,
  refs: [
    {
      name: "main",
      kind: "branch",
      target: "a".repeat(40),
      current: true,
      upstream: null,
      ahead: 0,
      behind: 0,
    },
  ],
  commits: [
    commit("a".repeat(40), "First change", 1705310400),
    commit("b".repeat(40), "Second change", 1705210400),
  ],
  profile: null,
  worktrees: [],
  mismatch: null,
});

const detail = (id: string, message: string) => ({
  status: "ok",
  data: {
    id,
    message,
    author: "Alice Martin",
    email: "alice@example.com",
    timestamp: 1705310400,
    signed: false,
    parents: [],
    files: [],
  },
});

const commandMock = vi.hoisted(() => {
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
  for (const key of Object.keys(commandMock.fns)) delete commandMock.fns[key];
  for (const key of Object.keys(commandMock.defaults)) delete commandMock.defaults[key];
  Object.assign(commandMock.defaults, {
    getTheme: "dark",
    getPalettes: { dark: "neon", light: "neon" },
    listCustomPalettes: [],
    getHalo: "off",
    listRecentRepositories: [
      { name: "slow", path: "/work/slow", lastOpened: 200, profile: null },
      { name: "fast", path: "/work/fast", lastOpened: 100, profile: null },
    ],
    getHiddenColumns: [],
    getColumnWidths: [],
    getSectionLayout: { collapsed: [], heights: {} },
    getCollapsedFolders: [],
    getPanelCollapsed: false,
    getSyncAction: "fetch",
    listProfiles: [],
    getLaunchState: { screen: "history", repository: view("my-repo") },
    getWorkingTree: { status: "ok", data: { unstaged: [], staged: [] } },
    listPushRemotes: [],
  });
});

describe("App, réponses en retard", () => {
  it("cliquer vite sur deux commits affiche le second, même si le détail du premier arrive après", async () => {
    const answers: Record<string, (value: unknown) => void> = {};
    commandMock.fns.getCommitDetail = vi.fn(
      (_path: string, id: string) => new Promise((resolve) => (answers[id] = resolve)),
    );
    render(App);
    await fireEvent.click(await screen.findByText("First change"));
    await fireEvent.click(screen.getByText("Second change"));
    await waitFor(() => expect(answers["b".repeat(40)]).toBeDefined());
    answers["b".repeat(40)](detail("b".repeat(40), "Second change\n\nSecond body"));
    await screen.findByText("Second body");
    answers["a".repeat(40)](detail("a".repeat(40), "First change\n\nFirst body"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText("First body")).toBeNull();
    expect(screen.getByText("Second body")).toBeInTheDocument();
  });

  it("changer de dépôt pendant l'ouverture d'un autre n'affiche pas le premier quand il arrive en retard", async () => {
    commandMock.fns.getCommitDetail = vi.fn(() => new Promise(() => undefined));
    let answerSlow: (value: unknown) => void = () => undefined;
    commandMock.fns.openRepository = vi.fn((path: string) =>
      path === "/work/slow"
        ? new Promise((resolve) => (answerSlow = resolve))
        : Promise.resolve({ status: "ok", data: view("fast") }),
    );
    render(App);
    await fireEvent.click(await screen.findByRole("button", { name: "my-repo" }));
    await fireEvent.click(screen.getByRole("menuitem", { name: /slow/ }));
    await fireEvent.click(screen.getByRole("button", { name: "my-repo" }));
    await fireEvent.click(screen.getByRole("menuitem", { name: /fast/ }));
    await screen.findByRole("button", { name: "fast" });
    answerSlow({ status: "ok", data: view("slow") });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByRole("button", { name: "fast" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "slow" })).toBeNull();
  });

  it("deux retours dans la fenêtre : la relecture du dépôt arrivée en retard n'écrase pas la plus récente", async () => {
    commandMock.fns.getCommitDetail = vi.fn(() => new Promise(() => undefined));
    const answers: ((value: unknown) => void)[] = [];
    commandMock.fns.openRepository = vi.fn(() => new Promise((resolve) => answers.push(resolve)));
    render(App);
    await screen.findByText("First change");
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("focus"));
    await waitFor(() => expect(answers).toHaveLength(2));
    const newer = view("my-repo");
    newer.commits = [commit("c".repeat(40), "Newest change", 1705410400), ...newer.commits];
    answers[1]({ status: "ok", data: newer });
    await screen.findByText("Newest change");
    answers[0]({ status: "ok", data: view("my-repo") });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByText("Newest change")).toBeInTheDocument();
  });
});
