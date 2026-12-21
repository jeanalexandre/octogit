import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";

const commandsMock = vi.hoisted(() => ({
  openReleasePage: vi.fn(async (...args: [string]) => ({ status: "ok", data: args.length })),
  quitApp: vi.fn(async () => undefined),
}));

vi.mock("../bindings", () => ({ commands: commandsMock }));

import DataVersionError from "./DataVersionError.svelte";

const error = {
  installedVersion: "1.3.0",
  file: "profiles.json",
  dataFormat: 9,
  knownFormat: 2,
};

beforeEach(() => {
  commandsMock.openReleasePage.mockClear();
  commandsMock.quitApp.mockClear();
});

describe("DataVersionError", () => {
  it("distribuer-et-mettre-a-jour CA-16: shows the exact text, the installed version and both data formats", () => {
    render(DataVersionError, { error });
    expect(screen.getByText("Data written by a newer version.")).toBeInTheDocument();
    expect(screen.getByText("1.3.0")).toBeInTheDocument();
    expect(screen.getByText("9")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("distribuer-et-mettre-a-jour CA-16: Open release page opens the latest release page", async () => {
    render(DataVersionError, { error });
    await fireEvent.click(screen.getByRole("button", { name: "Open release page" }));
    expect(commandsMock.openReleasePage).toHaveBeenCalledWith(
      "https://github.com/jeanalexandre/octogit/releases/latest",
    );
  });

  it("distribuer-et-mettre-a-jour CA-16: a refused opening shows its message", async () => {
    commandsMock.openReleasePage.mockResolvedValueOnce({
      status: "error",
      error: "No browser.",
    } as never);
    render(DataVersionError, { error });
    await fireEvent.click(screen.getByRole("button", { name: "Open release page" }));
    expect(await screen.findByText("No browser.")).toBeInTheDocument();
  });

  it("distribuer-et-mettre-a-jour CA-16: Quit calls the quit command", async () => {
    render(DataVersionError, { error });
    await fireEvent.click(screen.getByRole("button", { name: "Quit" }));
    expect(commandsMock.quitApp).toHaveBeenCalledTimes(1);
  });

  it("distribuer-et-mettre-a-jour CA-16: focus starts on Open release page and Tab stays on the screen", async () => {
    render(DataVersionError, { error });
    const open = screen.getByRole("button", { name: "Open release page" });
    const quit = screen.getByRole("button", { name: "Quit" });
    await waitFor(() => expect(open).toHaveFocus());
    await fireEvent.keyDown(document.body, { key: "Tab" });
    expect(quit).toHaveFocus();
    await fireEvent.keyDown(document.body, { key: "Tab" });
    expect(open).toHaveFocus();
    await fireEvent.keyDown(document.body, { key: "Tab", shiftKey: true });
    expect(quit).toHaveFocus();
  });
});
