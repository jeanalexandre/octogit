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
    getSystemDescription: "macOS 15.2",
    openBugReport: { status: "ok", data: null },
    copyBugReportAddress: { status: "ok", data: null },
  };
  const fns: Record<string, ReturnType<typeof vi.fn>> = {};
  const commands = new Proxy(fns, {
    get(target, name: string) {
      target[name] ??= vi.fn(async () => defaults[name] ?? null);
      return target[name];
    },
  });
  const handlers: Array<() => void> = [];
  return { commands, defaults, fns, handlers };
});

vi.mock("@tauri-apps/api/app", () => ({ getVersion: async () => "1.2.0" }));
vi.mock("./lib/bindings", () => ({
  commands: mock.commands,
  events: new Proxy(
    {},
    {
      get: (_target, name: string) => ({
        listen: async (handler: () => void) => {
          if (name !== "reportBugRequested") return () => undefined;
          mock.handlers.push(handler);
          return () => {
            mock.handlers.splice(mock.handlers.indexOf(handler), 1);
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
  mock.handlers.length = 0;
  for (const fn of Object.values(mock.fns)) fn.mockClear();
  mock.defaults.openBugReport = { status: "ok", data: null };
});

async function requestReport() {
  await waitFor(() => expect(mock.handlers.length).toBeGreaterThan(0));
  for (const handler of [...mock.handlers]) handler();
}

async function fill() {
  const values: Record<string, string> = {
    Title: "Graph is empty",
    "Steps to reproduce": "Open /Users/alice/client-x",
    "What happened": "Nothing & #3",
    "What was expected": "Commits",
  };
  for (const [label, value] of Object.entries(values))
    await fireEvent.input(screen.getByLabelText(label), { target: { value } });
}

const continueButton = () => screen.getByRole("button", { name: /Continue on GitHub/ });

/** Tous les arguments reçus par les commandes, sauf l'ouverture et la copie de l'adresse. */
function otherArguments(): string {
  return JSON.stringify(
    Object.entries(mock.fns)
      .filter(([name]) => name !== "openBugReport" && name !== "copyBugReportAddress")
      .map(([, fn]) => fn.mock.calls),
  );
}

describe("App, Report a bug", () => {
  it("signaler-un-bug CA-1 / CA-2: the menu event opens ReportBugDialog from Welcome, once, with the version and the system", async () => {
    render(App);
    await screen.findByRole("heading", { name: "Welcome to Octogit" });
    await requestReport();
    await requestReport();
    expect(await screen.findAllByRole("dialog")).toHaveLength(1);
    await waitFor(() => expect(screen.getByLabelText("Version")).toHaveValue("1.2.0"));
    await waitFor(() => expect(screen.getByLabelText("System")).toHaveValue("macOS 15.2"));
  });

  it("signaler-un-bug CA-1: the Report a bug icon of the History Toolbar opens ReportBugDialog", async () => {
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
    try {
      render(App);
      await screen.findByRole("heading", { name: "my-repo" });
      await fireEvent.click(screen.getByRole("button", { name: "Report a bug" }));
      expect(await screen.findAllByRole("dialog")).toHaveLength(1);
      expect(screen.getByLabelText("Title")).toHaveFocus();
    } finally {
      mock.defaults.getLaunchState = { screen: "welcome" };
    }
  });

  it("signaler-un-bug CA-5 / CA-8: Continue on GitHub opens the address, then the dialog closes and its fields are emptied", async () => {
    render(App);
    await screen.findByRole("heading", { name: "Welcome to Octogit" });
    await requestReport();
    await screen.findByRole("dialog");
    await waitFor(() => expect(screen.getByLabelText("System")).toHaveValue("macOS 15.2"));
    await fill();
    await fireEvent.click(continueButton());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mock.fns.openBugReport).toHaveBeenCalledTimes(1);
    const address = new URL(mock.fns.openBugReport.mock.calls[0][0] as string);
    expect(address.searchParams.get("actual")).toBe("Nothing & #3");
    expect(address.searchParams.get("version")).toBe("1.2.0");
    expect(address.searchParams.get("system")).toBe("macOS 15.2");

    await requestReport();
    await screen.findByRole("dialog");
    expect(screen.getByLabelText("Title")).toHaveValue("");
    expect(screen.getByLabelText("What happened")).toHaveValue("");
  });

  it("signaler-un-bug CA-8: opening failed, the dialog stays with the texts, the raw message, and Copy copies the address", async () => {
    mock.defaults.openBugReport = { status: "error", error: "No default browser (os error 2)" };
    render(App);
    await screen.findByRole("heading", { name: "Welcome to Octogit" });
    await requestReport();
    await screen.findByRole("dialog");
    await waitFor(() => expect(screen.getByLabelText("System")).toHaveValue("macOS 15.2"));
    await fill();
    await fireEvent.click(continueButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("No default browser (os error 2)");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Graph is empty");
    await fireEvent.click(screen.getByRole("button", { name: /^Copy/ }));
    await waitFor(() => expect(mock.fns.copyBugReportAddress).toHaveBeenCalledTimes(1));
    expect(mock.fns.copyBugReportAddress.mock.calls[0][0]).toBe(
      mock.fns.openBugReport.mock.calls[0][0],
    );
  });

  it("signaler-un-bug CA-9: Escape closes without opening, the texts come back at reopening and are never handed to Rust", async () => {
    render(App);
    await screen.findByRole("heading", { name: "Welcome to Octogit" });
    await requestReport();
    await screen.findByRole("dialog");
    await fill();
    await fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mock.fns.openBugReport).not.toHaveBeenCalled();

    await requestReport();
    await screen.findByRole("dialog");
    expect(screen.getByLabelText("Title")).toHaveValue("Graph is empty");
    expect(screen.getByLabelText("Steps to reproduce")).toHaveValue("Open /Users/alice/client-x");
    await fireEvent.click(screen.getByRole("button", { name: /Cancel/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mock.fns.openBugReport).not.toHaveBeenCalled();
    // Aucune commande (donc aucune écriture sur le disque) ne reçoit les textes saisis.
    expect(otherArguments()).not.toContain("Graph is empty");
    expect(otherArguments()).not.toContain("client-x");
  });
});
