import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/app", () => ({ getVersion: async () => "1.2.0" }));

import AboutDialog from "./AboutDialog.svelte";

describe("AboutDialog", () => {
  it("distribuer-et-mettre-a-jour CA-14: shows the icon, the name and the installed version", async () => {
    render(AboutDialog, { onclose: vi.fn() });
    const dialog = screen.getByRole("dialog");
    expect(await screen.findByText("1.2.0")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Octogit");
    expect(dialog.querySelector("img")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
  });

  it("distribuer-et-mettre-a-jour CA-14: Close and Escape close the dialog", async () => {
    const onclose = vi.fn();
    render(AboutDialog, { onclose });
    await fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onclose).toHaveBeenCalledTimes(2);
  });
});
