import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { resetToasts, toastState } from "../toasts.svelte";
import IdentityMismatch from "./IdentityMismatch.svelte";

describe("IdentityMismatch", () => {
  it("proteger-l-identite CA-7 (report de S-11): the dialog says Commit and Push stay blocked until a choice is made", () => {
    render(IdentityMismatch, {
      mismatch: {
        profileName: "Work",
        path: "/Users/me/Dev/work/app",
        origin: { kind: "rule", pattern: "~/Dev/work/**" },
        rows: [
          {
            setting: "user.email",
            profile: "work@example.org",
            local: "me@perso.example",
            differs: true,
          },
        ],
      },
      onoverwrite: vi.fn(async () => {}),
      onimport: vi.fn(async () => {}),
      oncancel: vi.fn(),
    });
    expect(screen.getByText("Until a choice is made, Commit and Push stay blocked.")).toBeVisible();
  });

  it("proteger-l-identite CA-29: an absent local value that causes the mismatch reads « not set » and carries the ≠ differs mark", () => {
    render(IdentityMismatch, {
      mismatch: {
        profileName: "Work",
        path: "/Users/me/Dev/work/app",
        origin: { kind: "rule", pattern: "~/Dev/work/**" },
        rows: [
          {
            setting: "user.email",
            profile: "work@example.org",
            local: "work@example.org",
            differs: false,
          },
          { setting: "core.sshCommand", profile: "ssh -i k", local: null, differs: true },
        ],
      },
      onoverwrite: vi.fn(async () => {}),
      onimport: vi.fn(async () => {}),
      oncancel: vi.fn(),
    });
    const absent = screen.getByRole("row", { name: /core.sshCommand/ });
    expect(absent).toHaveTextContent("not set");
    expect(absent).toHaveTextContent("≠ differs");
    expect(screen.getByRole("row", { name: /user.email/ })).not.toHaveTextContent("differs");
  });

  const mismatch = {
    profileName: "Work",
    path: "/Users/me/Dev/work/app",
    origin: { kind: "rule" as const, pattern: "~/Dev/work/**" },
    rows: [
      { setting: "user.email", profile: "work@example.org", local: "me@perso", differs: true },
    ],
  };

  it("proteger-l-identite CA-30: a failed overwrite is an error Toast (Details only for Git) and the dialog shows no message line", async () => {
    resetToasts();
    const onoverwrite = vi
      .fn()
      .mockRejectedValueOnce("user.email could not be written: Permission denied")
      .mockRejectedValueOnce("Git failed.\nfatal: could not lock config file");
    render(IdentityMismatch, { mismatch, onoverwrite, onimport: vi.fn(), oncancel: vi.fn() });
    const overwrite = screen.getByRole("button", { name: /Overwrite with profile/ });
    await fireEvent.click(overwrite);
    await vi.waitFor(() => expect(toastState.items).toHaveLength(1));
    expect(toastState.items[0]).toEqual(
      expect.objectContaining({
        variant: "error",
        text: "user.email could not be written: Permission denied",
        details: undefined,
      }),
    );
    await fireEvent.click(overwrite);
    await vi.waitFor(() => expect(toastState.items).toHaveLength(2));
    expect(toastState.items[1]).toEqual(
      expect.objectContaining({
        text: "Git failed.",
        details: "fatal: could not lock config file",
      }),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    resetToasts();
  });

  it("proteger-l-identite CA-31: Overwrite, Import and Cancel emit no Toast", async () => {
    resetToasts();
    const props = {
      mismatch,
      onoverwrite: vi.fn(async () => {}),
      onimport: vi.fn(async () => {}),
      oncancel: vi.fn(),
    };
    render(IdentityMismatch, props);
    await fireEvent.click(screen.getByRole("button", { name: /Overwrite with profile/ }));
    await fireEvent.click(screen.getByRole("button", { name: /Import local config/ }));
    await fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await fireEvent.keyDown(window, { key: "Escape" });
    await vi.waitFor(() => expect(props.onimport).toHaveBeenCalled());
    expect(props.onoverwrite).toHaveBeenCalledTimes(1);
    expect(props.oncancel).toHaveBeenCalledTimes(2);
    expect(toastState.items).toEqual([]);
  });
});
