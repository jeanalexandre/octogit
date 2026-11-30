import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import StashButtons from "./StashButtons.svelte";

function props(overrides = {}) {
  return {
    stashReason: null,
    popReason: null,
    onstash: vi.fn(async () => {}),
    onpop: vi.fn(async () => {}),
    ...overrides,
  };
}

const stash = () => screen.getByRole("button", { name: "Stash" });
const pop = () => screen.getByRole("button", { name: "Pop" });
const message = () => screen.getByRole("textbox", { name: "Stash message" });

describe("StashButtons", () => {
  /** Désactivé, focalisable, sans `title` : la raison est une infobulle au survol et au focus clavier. */
  async function expectReason(button: HTMLElement, reason: string) {
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(button).not.toHaveAttribute("title");
    expect(button.textContent).not.toContain(reason);
    expect(screen.queryByRole("tooltip")).toBeNull();
    await fireEvent.focus(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent(reason);
    expect(button).toHaveAccessibleDescription(reason);
    await fireEvent.blur(button);
    expect(screen.queryByRole("tooltip")).toBeNull();
    await fireEvent.mouseEnter(button.parentElement as HTMLElement);
    expect(screen.getByRole("tooltip")).toHaveTextContent(reason);
    await fireEvent.mouseLeave(button.parentElement as HTMLElement);
  }

  it("preparer-un-commit CA-32: Stash and Pop have a 16 px icon before their label", () => {
    render(StashButtons, props());
    for (const button of [stash(), pop()]) {
      const label = button.querySelector(".label") as HTMLElement;
      expect(label).toBeVisible();
      const icon = button.querySelector("svg") as SVGElement;
      expect(icon.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(button.querySelector("svg")).toHaveAttribute("width", "16");
      expect(button.querySelector("svg")).toHaveAttribute("stroke-width", "1.8");
    }
  });

  it("preparer-un-commit CA-34: Pop without any stash says « No stash to pop. » in a tooltip and runs nothing", async () => {
    const p = props({ popReason: "No stash to pop." });
    render(StashButtons, p);
    await expectReason(pop(), "No stash to pop.");
    await fireEvent.click(pop());
    expect(p.onpop).not.toHaveBeenCalled();
    expect(stash()).toHaveAttribute("aria-disabled", "false");
  });

  it("preparer-un-commit CA-34: an operation in progress disables Stash and Pop with « Operation in progress. », no click runs anything", async () => {
    const p = props({ operationBlocked: true });
    render(StashButtons, p);
    await expectReason(stash(), "Operation in progress.");
    await expectReason(pop(), "Operation in progress.");
    await fireEvent.click(stash());
    await fireEvent.click(pop());
    expect(p.onstash).not.toHaveBeenCalled();
    expect(p.onpop).not.toHaveBeenCalled();
    expect(screen.queryByRole("textbox", { name: "Stash message" })).toBeNull();
  });

  it("preparer-un-commit CA-18: Pop asks for the stash it is told to take, or the last one without a name", async () => {
    const p = props({ popName: "stash@{2}" });
    const { rerender } = render(StashButtons, p);
    await fireEvent.click(pop());
    expect(p.onpop).toHaveBeenLastCalledWith("stash@{2}");
    await rerender({ popName: null });
    await fireEvent.click(pop());
    expect(p.onpop).toHaveBeenLastCalledWith(null);
  });

  it("preparer-un-commit CA-18: an active Pop tells in a tooltip which stash it takes", async () => {
    const { rerender } = render(StashButtons, props({ popName: "stash@{2}" }));
    await fireEvent.focus(pop());
    expect(screen.getByRole("tooltip")).toHaveTextContent("Pop stash@{2}");
    await fireEvent.blur(pop());
    await rerender({ popName: null });
    await fireEvent.mouseEnter(pop().parentElement as HTMLElement);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Pop the last stash");
    expect(pop()).toHaveAttribute("aria-disabled", "false");
  });

  it("preparer-un-commit CA-34: Stash on a clean tree says « Nothing to stash. » in a tooltip and opens nothing", async () => {
    const p = props({ stashReason: "Nothing to stash." });
    render(StashButtons, p);
    await expectReason(stash(), "Nothing to stash.");
    await fireEvent.click(stash());
    expect(screen.queryByRole("textbox", { name: "Stash message" })).toBeNull();
    expect(p.onstash).not.toHaveBeenCalled();
    expect(pop()).toHaveAttribute("aria-disabled", "false");
  });

  it("preparer-un-commit CA-17: Stash opens an optional message field; Enter stashes with the message, trimmed", async () => {
    const p = props();
    render(StashButtons, p);
    expect(screen.queryByRole("textbox", { name: "Stash message" })).toBeNull();
    await fireEvent.click(stash());
    expect(message()).toHaveFocus();
    await fireEvent.input(message(), { target: { value: "  try the parser  " } });
    await fireEvent.keyDown(message(), { key: "Enter" });
    expect(p.onstash).toHaveBeenCalledTimes(1);
    expect(p.onstash).toHaveBeenCalledWith("try the parser");
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: "Stash message" })).toBeNull(),
    );
  });

  it("preparer-un-commit CA-17: Enter on an empty field stashes without a message", async () => {
    const p = props();
    render(StashButtons, p);
    await fireEvent.click(stash());
    await fireEvent.keyDown(message(), { key: "Enter" });
    expect(p.onstash).toHaveBeenCalledWith(null);
  });

  it("preparer-un-commit CA-17: Escape and Cancel close the field without stashing", async () => {
    const p = props();
    render(StashButtons, p);
    await fireEvent.click(stash());
    await fireEvent.keyDown(message(), { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "Stash message" })).toBeNull();
    await fireEvent.click(stash());
    await fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("textbox", { name: "Stash message" })).toBeNull();
    expect(p.onstash).not.toHaveBeenCalled();
  });

  it("preparer-un-commit CA-33: a refused Stash shows no line here (the Toast comes from the parent), and the field stays for another try", async () => {
    const p = props({
      onstash: vi.fn(async () => {
        throw "You do not have the initial commit yet\nmore";
      }),
    });
    render(StashButtons, p);
    await fireEvent.click(stash());
    await fireEvent.keyDown(message(), { key: "Enter" });
    await waitFor(() => expect(p.onstash).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(/initial commit/)).toBeNull();
    expect(message()).toBeInTheDocument();
  });

  it("preparer-un-commit CA-33: a refused Pop shows no line here", async () => {
    const p = props({
      onpop: vi.fn(async () => {
        throw "error: Your local changes would be overwritten";
      }),
    });
    render(StashButtons, p);
    await fireEvent.click(pop());
    await waitFor(() => expect(p.onpop).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(/Your local changes/)).toBeNull();
    expect(pop()).toHaveAttribute("aria-disabled", "false");
  });

  it("preparer-un-commit CA-17: both buttons are busy while a Stash runs", async () => {
    let finish: () => void = () => {};
    const p = props({ onstash: vi.fn(() => new Promise<void>((resolve) => (finish = resolve))) });
    render(StashButtons, p);
    await fireEvent.click(stash());
    await fireEvent.keyDown(message(), { key: "Enter" });
    expect(stash()).toHaveAttribute("aria-disabled", "true");
    expect(pop()).toHaveAttribute("aria-disabled", "true");
    finish();
    await waitFor(() => expect(pop()).toHaveAttribute("aria-disabled", "false"));
  });
});
