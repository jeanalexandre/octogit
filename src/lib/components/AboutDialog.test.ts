import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/app", () => ({ getVersion: async () => "1.2.0" }));

import AboutDialog from "./AboutDialog.svelte";

type Outcome = "available" | "upToDate" | "failed";

/** Props du dialogue ; `oncheck` attend que le test réponde par `answer`. */
function setup(props: Record<string, unknown> = {}) {
  let answer: (outcome: Outcome) => void = () => undefined;
  const oncheck = vi.fn(() => new Promise<Outcome>((resolve) => (answer = resolve)));
  const handlers = { onclose: vi.fn(), onwhatsnew: vi.fn(), onopen: vi.fn() };
  const view = render(AboutDialog, { available: null, oncheck, ...handlers, ...props });
  return { ...view, ...handlers, oncheck, answer: (outcome: Outcome) => answer(outcome) };
}

const button = (name: string) => screen.getByRole("button", { name });
const names = () => screen.getAllByRole("button").map((b) => b.textContent?.trim());

describe("AboutDialog", () => {
  it("distribuer-et-mettre-a-jour CA-14: shows the icon, the name and the installed version", async () => {
    setup();
    const dialog = screen.getByRole("dialog");
    expect(await screen.findByText("1.2.0")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Octogit");
    expect(dialog.querySelector("img")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
  });

  it("distribuer-et-mettre-a-jour CA-14: Close and Escape close the dialog", async () => {
    const { onclose } = setup();
    await fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onclose).toHaveBeenCalledTimes(2);
  });

  it("distribuer-et-mettre-a-jour CA-23: opens at rest, without a check nor a result, even when a release is known", () => {
    const { oncheck } = setup({ available: "1.3.0" });
    expect(names()).toEqual(["Check for updates", "Close"]);
    expect(oncheck).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent(/^$/);
  });

  it("distribuer-et-mettre-a-jour CA-24, CA-32: checking keeps the focus and ignores clicks, then the result replaces the previous one", async () => {
    const { oncheck, answer } = setup();
    button("Check for updates").focus();
    await fireEvent.click(button("Check for updates"));
    const checking = button("Checking…");
    expect(checking).toHaveFocus();
    expect(checking).toHaveAttribute("aria-disabled", "true");
    await fireEvent.click(checking);
    expect(oncheck).toHaveBeenCalledOnce();

    answer("failed");
    // Le résultat est annoncé : la zone `status` existe avant lui.
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Could not check for updates."),
    );
    expect(button("Check for updates")).toHaveFocus();

    await fireEvent.click(button("Check for updates"));
    expect(oncheck).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("status")).toHaveTextContent(/^$/);
    answer("upToDate");
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(/^Octogit is up to date\.$/),
    );
    expect(names()).toEqual(["Check for updates", "Close"]);
  });

  it("distribuer-et-mettre-a-jour CA-25: an available version shows What's new and Open release page", async () => {
    const { answer, onwhatsnew, onopen } = setup({ available: "1.3.0" });
    await fireEvent.click(button("Check for updates"));
    answer("available");
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Octogit 1.3.0 is available."),
    );
    expect(names()).toEqual(["What's new", "Open release page", "Check for updates", "Close"]);
    await fireEvent.click(button("What's new"));
    expect(onwhatsnew).toHaveBeenCalledOnce();
    await fireEvent.click(button("Open release page"));
    expect(onopen).toHaveBeenCalledOnce();
  });

  it("distribuer-et-mettre-a-jour CA-32: Tab and Shift+Tab go through the buttons without leaving the dialog", async () => {
    const { answer } = setup({ available: "1.3.0" });
    await fireEvent.click(button("Check for updates"));
    answer("available");
    await screen.findByRole("button", { name: "What's new" });
    expect(button("Close")).toHaveFocus();
    for (const name of ["What's new", "Open release page", "Check for updates", "Close"]) {
      await fireEvent.keyDown(window, { key: "Tab" });
      expect(button(name)).toHaveFocus();
    }
    await fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(button("Check for updates")).toHaveFocus();
  });

  it("distribuer-et-mettre-a-jour CA-26: covered by ChangelogDialog, it ignores the keyboard, then takes the focus back on What's new", async () => {
    const { answer, onclose, rerender } = setup({ available: "1.3.0" });
    await fireEvent.click(button("Check for updates"));
    answer("available");
    await screen.findByRole("button", { name: "What's new" });
    await rerender({ covered: true });
    await fireEvent.keyDown(window, { key: "Escape" });
    expect(onclose).not.toHaveBeenCalled();
    await rerender({ covered: false });
    expect(button("What's new")).toHaveFocus();
    await fireEvent.keyDown(window, { key: "Escape" });
    expect(onclose).toHaveBeenCalledOnce();
  });
});
