import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import type { ChangeStatusView } from "../bindings";
import RefContextMenu from "./RefContextMenu.svelte";

const cases: { group: "unstaged" | "staged"; status: ChangeStatusView; file: string }[] = [
  { group: "unstaged", status: "modified", file: "git/command.rs" },
  { group: "unstaged", status: "untracked", file: "lib/ProfileBadge.svelte" },
  { group: "staged", status: "modified", file: "git/command.rs" },
  { group: "staged", status: "added", file: "lib/Toast.svelte" },
  { group: "staged", status: "renamed", file: "src/b.ts" },
];

describe("RefContextMenu, file", () => {
  it("preparer-un-commit CA-25, CA-26, CA-39: the menu of any file offers only Discard this file", async () => {
    for (const { group, status, file } of cases) {
      const ondiscard = vi.fn();
      const onclose = vi.fn();
      const { unmount } = render(RefContextMenu, {
        menu: { name: file, kind: "file", group, status, x: 10, y: 10 },
        confirm: null,
        oncheckout: vi.fn(),
        ondiscard,
        onclose,
        onreset: vi.fn(),
        onasis: vi.fn(),
        oncancel: vi.fn(),
      });
      const items = screen.getAllByRole("menuitem");
      expect(items.map((i) => i.textContent?.trim())).toEqual(["Discard this file"]);
      await fireEvent.click(items[0]);
      expect(ondiscard).toHaveBeenCalledWith(file, group, status);
      expect(onclose).toHaveBeenCalledTimes(1);
      unmount();
    }
  });
});
