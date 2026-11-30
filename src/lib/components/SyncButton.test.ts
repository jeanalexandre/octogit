import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import SyncButton from "./SyncButton.svelte";

describe("SyncButton", () => {
  it("synchroniser CA-1: shows the label Fetch with a chevron, a click outside the chevron runs the default, the chevron runs nothing", async () => {
    const onrun = vi.fn();
    render(SyncButton, { action: "fetchAll", onrun });
    const main = screen.getByRole("button", { name: "Fetch" });
    expect(main).toHaveTextContent("Fetch");
    expect(main).not.toHaveTextContent("Fetch All");
    const chevron = screen.getByRole("button", { name: "Choose the default action" });
    expect(chevron).toBeVisible();
    // Cible à part : le chevron n'est pas dans le bouton, il ne lance rien.
    expect(main.contains(chevron)).toBe(false);
    // À droite du libellé : le chevron suit le libellé dans le DOM.
    const label = main.querySelector(".label") as HTMLElement;
    expect(label.compareDocumentPosition(chevron) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(chevron.querySelector("svg")).toHaveAttribute("width", "16");
    await fireEvent.click(chevron);
    expect(onrun).not.toHaveBeenCalled();
    await fireEvent.click(main);
    expect(onrun).toHaveBeenCalledTimes(1);
  });

  it("synchroniser CA-26: the main button has a 16 px icon before its label", () => {
    render(SyncButton, { action: "fetchAll", onrun: vi.fn() });
    const main = screen.getByRole("button", { name: "Fetch" });
    expect(main.querySelector(".label")).toHaveTextContent("Fetch");
    const icon = main.querySelector("svg") as SVGElement;
    expect(icon).toHaveAttribute("width", "16");
    expect(
      icon.compareDocumentPosition(main.querySelector(".label") as HTMLElement) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(icon).toHaveAttribute("stroke-width", "1.8");
  });

  it("synchroniser CA-2: the arrow opens a menu with the three actions, the default one checked", async () => {
    render(SyncButton, { action: "pullRebase", onrun: vi.fn() });
    await fireEvent.click(screen.getByRole("button", { name: "Choose the default action" }));
    const items = screen.getAllByRole("menuitemradio");
    expect(items.map((i) => i.textContent?.replace("✓", "").trim())).toEqual([
      "Fetch All",
      "Pull (fast-forward only)",
      "Pull (rebase)",
    ]);
    expect(items.map((i) => i.getAttribute("aria-checked"))).toEqual(["false", "false", "true"]);
    // Pas seulement la couleur : l'entrée par défaut porte une coche.
    expect(items[2]).toHaveTextContent("✓");
    expect(items[0]).not.toHaveTextContent("✓");
  });

  it("synchroniser CA-2: checking an entry chooses it as the default and runs nothing", async () => {
    const onrun = vi.fn();
    const onchoose = vi.fn();
    render(SyncButton, { action: "fetchAll", onrun, onchoose });
    await fireEvent.click(screen.getByRole("button", { name: "Choose the default action" }));
    await fireEvent.click(screen.getByRole("menuitemradio", { name: /Pull \(rebase\)/ }));
    expect(onchoose).toHaveBeenCalledWith("pullRebase");
    expect(onrun).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("synchroniser CA-2: the label is Pull for either Pull, Fetch for Fetch All", () => {
    const { unmount } = render(SyncButton, { action: "pullFfOnly", onrun: vi.fn() });
    expect(screen.getByRole("button", { name: "Pull" })).toBeVisible();
    unmount();
    const second = render(SyncButton, { action: "pullRebase", onrun: vi.fn() });
    expect(screen.getByRole("button", { name: "Pull" })).toBeVisible();
    second.unmount();
    render(SyncButton, { action: "fetchAll", onrun: vi.fn() });
    expect(screen.getByRole("button", { name: "Fetch" })).toBeVisible();
  });

  it("synchroniser CA-2: Escape and a click elsewhere close the menu", async () => {
    render(SyncButton, { action: "fetchAll", onrun: vi.fn() });
    const arrow = screen.getByRole("button", { name: "Choose the default action" });
    await fireEvent.click(arrow);
    expect(screen.getByRole("menu")).toBeVisible();
    await fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    await fireEvent.click(arrow);
    await fireEvent.click(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("synchroniser CA-1: while a Fetch All runs, the button shows the progress and cannot be started again", async () => {
    const onrun = vi.fn();
    render(SyncButton, { action: "fetchAll", busy: true, onrun });
    const main = screen.getByRole("button", { name: "Fetch" });
    expect(main).toHaveTextContent(/^Fetch$/);
    expect(main.querySelector(".lucide-loader-circle")).not.toBeNull();
    expect(main.querySelector(".lucide-refresh-cw")).toBeNull();
    expect(main).toHaveAttribute("aria-busy", "true");
    expect(main).toHaveAttribute("aria-disabled", "true");
    await fireEvent.click(main);
    expect(onrun).not.toHaveBeenCalled();
  });

  it("synchroniser CA-4: a click runs a Pull default on a published branch", async () => {
    const onrun = vi.fn();
    render(SyncButton, { action: "pullFfOnly", onrun });
    const main = screen.getByRole("button", { name: "Pull" });
    expect(main).toHaveAttribute("aria-disabled", "false");
    await fireEvent.click(main);
    expect(onrun).toHaveBeenCalledTimes(1);
  });

  it("synchroniser CA-4: while a Pull runs, the button shows the progress and cannot be started again", async () => {
    const onrun = vi.fn();
    render(SyncButton, { action: "pullRebase", busy: true, onrun });
    const main = screen.getByRole("button", { name: "Pull" });
    expect(main).toHaveTextContent(/^Pull$/);
    expect(main.querySelector(".lucide-loader-circle")).not.toBeNull();
    expect(main.querySelector(".lucide-git-pull-request-arrow")).toBeNull();
    expect(main).toHaveAttribute("aria-busy", "true");
    await fireEvent.click(main);
    expect(onrun).not.toHaveBeenCalled();
  });

  it("synchroniser CA-20: the button has no message line of its own (failures are Toasts)", () => {
    render(SyncButton, { action: "fetchAll", onrun: vi.fn() });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "Details" })).toBeNull();
  });

  it("synchroniser CA-21: during an operation, a tooltip gives « Operation in progress. » on focus", async () => {
    render(SyncButton, { action: "fetchAll", operationBlocked: true, onrun: vi.fn() });
    const main = screen.getByRole("button", { name: "Fetch" });
    expect(main).toHaveAttribute("aria-disabled", "true");
    await fireEvent.focus(main);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Operation in progress.");
  });

  it("synchroniser CA-5: no message is shown without a refusal", () => {
    render(SyncButton, { action: "pullFfOnly", onrun: vi.fn() });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  for (const action of ["pullFfOnly", "pullRebase"] as const) {
    it(`synchroniser CA-10: ${action} on an unpublished branch is disabled with its reason in a tooltip`, async () => {
      const onrun = vi.fn();
      render(SyncButton, { action, published: false, onrun });
      const main = screen.getByRole("button", { name: "Pull" });
      expect(main).toHaveAttribute("aria-disabled", "true");
      expect(main).not.toHaveAttribute("title");
      expect(screen.queryByRole("tooltip")).toBeNull();
      await fireEvent.focus(main);
      expect(screen.getByRole("tooltip")).toHaveTextContent("Branch not published.");
      // Raison lisible au lecteur d'écran, pas seulement en infobulle.
      expect(main).toHaveAccessibleDescription("Branch not published.");
      await fireEvent.blur(main);
      expect(screen.queryByRole("tooltip")).toBeNull();
      await fireEvent.mouseEnter(main.parentElement as HTMLElement);
      expect(screen.getByRole("tooltip")).toHaveTextContent("Branch not published.");
      await fireEvent.click(main);
      expect(onrun).not.toHaveBeenCalled();
    });
  }

  it("synchroniser CA-10: Fetch All stays active on an unpublished branch, and the Pull entries stay checkable", async () => {
    const onrun = vi.fn();
    const onchoose = vi.fn();
    render(SyncButton, { action: "fetchAll", published: false, onrun, onchoose });
    const main = screen.getByRole("button", { name: "Fetch" });
    expect(main).toHaveAttribute("aria-disabled", "false");
    await fireEvent.focus(main);
    expect(screen.queryByRole("tooltip")).toBeNull();
    await fireEvent.click(main);
    expect(onrun).toHaveBeenCalledTimes(1);
    await fireEvent.click(screen.getByRole("button", { name: "Choose the default action" }));
    await fireEvent.click(screen.getByRole("menuitemradio", { name: /Pull \(rebase\)/ }));
    expect(onchoose).toHaveBeenCalledWith("pullRebase");
  });
});
