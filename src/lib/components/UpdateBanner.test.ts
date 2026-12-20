import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import UpdateBanner from "./UpdateBanner.svelte";

function open(props: Record<string, unknown> = {}) {
  const onopen = vi.fn();
  const onclose = vi.fn();
  const onwhatsnew = vi.fn();
  render(UpdateBanner, { version: "1.3.0", onopen, onclose, onwhatsnew, ...props });
  return { onopen, onclose, onwhatsnew };
}

describe("UpdateBanner", () => {
  it("distribuer-et-mettre-a-jour CA-4 : announces the available version", () => {
    open();
    expect(screen.getByRole("region", { name: "Update available" })).toHaveTextContent(
      "Octogit 1.3.0 is available.",
    );
  });

  it("distribuer-et-mettre-a-jour CA-11 : Open release page and the close button call back", async () => {
    const { onopen, onclose } = open();
    await fireEvent.click(screen.getByRole("button", { name: "Open release page" }));
    expect(onopen).toHaveBeenCalledOnce();
    expect(onclose).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onclose).toHaveBeenCalledOnce();
  });

  it("distribuer-et-mettre-a-jour CA-5, CA-7 : only Open release page and Dismiss, nothing to install or set", () => {
    open();
    const names = screen.getAllByRole("button").map((button) => button.textContent?.trim());
    expect(names).toEqual(["What's new", "Open release page", ""]);
    expect(
      screen.queryByRole("button", { name: /install|update now|download|downgrade/i }),
    ).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("distribuer-et-mettre-a-jour CA-4, CA-12 : What's new calls onwhatsnew, between the text and Open release page", async () => {
    const { onwhatsnew, onopen, onclose } = open();
    await fireEvent.click(screen.getByRole("button", { name: "What's new" }));
    expect(onwhatsnew).toHaveBeenCalledOnce();
    expect(onopen).not.toHaveBeenCalled();
    expect(onclose).not.toHaveBeenCalled();
  });
});
