import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ToastLayer from "./ToastLayer.svelte";
import { TOAST_DURATION_MS, dismissAll, emit, resetToasts, toastState } from "../toasts.svelte";

const RAW =
  "To github.com:org/app.git\n ! [rejected] main -> main\nerror: failed to push some refs";

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  resetToasts();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  resetToasts();
});

async function show(...toasts: Parameters<typeof emit>[0][]) {
  for (const toast of toasts) emit(toast);
  await tick();
}

async function elapse(ms: number) {
  vi.advanceTimersByTime(ms);
  await tick();
}

const items = () =>
  screen.queryAllByRole("listitem").filter((li) => li.hasAttribute("data-toast-id"));
const texts = () => items().map((li) => li.querySelector(".message")?.textContent?.trim());

describe("Toast", () => {
  it("suivre-les-resultats CA-3: a simple Toast has a close button and disappears by itself between 8 and 12 s", async () => {
    render(ToastLayer);
    await show({ variant: "success", text: "Fetched all remotes." });
    expect(within(items()[0]).getByRole("button", { name: "Close notification" })).toBeTruthy();

    await elapse(7_999);
    expect(items()).toHaveLength(1);
    await elapse(4_001);
    expect(items()).toHaveLength(0);
    expect(TOAST_DURATION_MS).toBeGreaterThanOrEqual(8_000);
    expect(TOAST_DURATION_MS).toBeLessThanOrEqual(12_000);
  });

  it("suivre-les-resultats CA-3: hover and focus suspend the duration, which restarts in full on leaving", async () => {
    render(ToastLayer);
    await show({ variant: "success", text: "Fetched all remotes." });
    const toast = items()[0];

    await fireEvent.mouseEnter(toast);
    await elapse(60_000);
    expect(items()).toHaveLength(1);
    await elapse(0);
    await fireEvent.mouseLeave(toast);
    await elapse(TOAST_DURATION_MS - 1_000);
    expect(items()).toHaveLength(1);
    await elapse(1_000);
    expect(items()).toHaveLength(0);

    await show({ variant: "success", text: "Second." });
    const second = items()[0];
    await fireEvent.focusIn(second);
    await elapse(60_000);
    expect(items()).toHaveLength(1);
    await fireEvent.focusOut(second);
    await elapse(TOAST_DURATION_MS - 1_000);
    expect(items()).toHaveLength(1);
    await elapse(1_000);
    expect(items()).toHaveLength(0);
  });

  it("suivre-les-resultats CA-3: while the window is inactive the duration does not run, and starts on return", async () => {
    render(ToastLayer);
    await fireEvent.blur(window);
    await show({ variant: "success", text: "Fetched all remotes." });
    await elapse(60_000);
    expect(items()).toHaveLength(1);

    await fireEvent.focus(window);
    await elapse(TOAST_DURATION_MS - 1_000);
    expect(items()).toHaveLength(1);
    await elapse(1_000);
    expect(items()).toHaveLength(0);
  });

  it("suivre-les-resultats CA-4: an error Toast has a close button and is still there after 12 s, and long after", async () => {
    render(ToastLayer);
    await show({ variant: "error", text: "Fetch failed." });
    expect(within(items()[0]).getByRole("button", { name: "Close notification" })).toBeTruthy();
    await elapse(12_000);
    expect(items()).toHaveLength(1);
    await elapse(600_000);
    expect(items()).toHaveLength(1);
  });

  it("suivre-les-resultats CA-5, CA-7: closing one Toast removes only it; the most recent is last (bottom)", async () => {
    render(ToastLayer);
    await show(
      { variant: "error", text: "First." },
      { variant: "success", text: "Second." },
      { variant: "error", text: "Third." },
    );
    expect(texts()).toEqual(["First.", "Second.", "Third."]);

    await fireEvent.click(within(items()[1]).getByRole("button", { name: "Close notification" }));
    await tick();
    expect(texts()).toEqual(["First.", "Third."]);
  });

  it("suivre-les-resultats CA-6, CA-17: Details opens the whole raw output in the Toast; none on a simple Toast or without Git; no Undo", async () => {
    render(ToastLayer);
    await show(
      { variant: "error", text: "Push failed.", details: RAW },
      { variant: "error", text: "Identity does not match profile Work." },
      { variant: "success", text: "Fetched all remotes." },
    );
    expect(screen.getAllByRole("button", { name: "Details" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /undo/i })).toBeNull();

    const details = screen.getByRole("button", { name: "Details" });
    expect(details.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(/failed to push some refs/)).toBeNull();
    await fireEvent.click(details);
    const output = document.querySelector("pre.output");
    expect(output?.textContent).toBe(RAW);
    expect(details.getAttribute("aria-controls")).toBe(output?.id);
    expect(screen.queryByRole("dialog")).toBeNull();
    const source = readFileSync(join(process.cwd(), "src/lib/components/Toast.svelte"), "utf8");
    expect(source).toMatch(/max-height: 240px;\s*overflow: auto/);
  });

  it("suivre-les-resultats CA-8: a 6th Toast removes the oldest simple one; 6 errors all stay", async () => {
    render(ToastLayer);
    await show(
      { variant: "error", text: "E1." },
      { variant: "success", text: "S1." },
      { variant: "success", text: "S2." },
      { variant: "error", text: "E2." },
      { variant: "success", text: "S3." },
    );
    await show({ variant: "error", text: "E3." });
    expect(texts()).toEqual(["E1.", "S2.", "E2.", "S3.", "E3."]);

    resetToasts();
    await show(...[1, 2, 3, 4, 5, 6].map((n) => ({ variant: "error" as const, text: `E${n}.` })));
    expect(items()).toHaveLength(6);
  });

  it("suivre-les-resultats CA-9: Dismiss all is absent with 2 errors, present with 3, and closes everything, simple ones included", async () => {
    render(ToastLayer);
    await show(
      { variant: "success", text: "S1." },
      { variant: "success", text: "S2." },
      { variant: "error", text: "E1." },
      { variant: "error", text: "E2." },
    );
    expect(screen.queryByRole("button", { name: "Dismiss all" })).toBeNull();

    await show({ variant: "error", text: "E3." });
    await fireEvent.click(screen.getByRole("button", { name: "Dismiss all" }));
    await tick();
    expect(items()).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Dismiss all" })).toBeNull();
  });

  it("suivre-les-resultats CA-10, CA-11: an identical result is merged with ×2, ×3; a simple one restarts its duration; a closed Toast does not come back", async () => {
    render(ToastLayer);
    await show({ variant: "success", text: "Fetched all remotes." });
    await elapse(6_000);
    await show({ variant: "success", text: "Fetched all remotes." });
    expect(items()).toHaveLength(1);
    expect(items()[0].textContent).toContain("×2");
    await elapse(6_000);
    expect(items()).toHaveLength(1);
    await show({ variant: "success", text: "Fetched all remotes." });
    expect(items()[0].textContent).toContain("×3");
    // Même texte, autre variante : un autre Toast.
    await show({ variant: "error", text: "Fetched all remotes." });
    expect(items()).toHaveLength(2);

    await fireEvent.click(within(items()[0]).getByRole("button", { name: "Close notification" }));
    await tick();
    await elapse(60_000);
    expect(texts()).toEqual(["Fetched all remotes."]);
    expect(toastState.items.map((t) => t.variant)).toEqual(["error"]);
  });

  it("suivre-les-resultats CA-12: the aria-live zones exist before the first message; an error is assertive, a simple one polite, announced once", async () => {
    const { container } = render(ToastLayer);
    const polite = container.querySelector('[aria-live="polite"]');
    const assertive = container.querySelector('[aria-live="assertive"]');
    expect(polite).not.toBeNull();
    expect(assertive).not.toBeNull();
    expect(polite?.textContent).toBe("");

    await show({ variant: "success", text: "Fetched all remotes." });
    await show({ variant: "error", text: "Fetch failed." });
    expect(polite?.textContent).toBe("Fetched all remotes.");
    expect(assertive?.textContent).toBe("Fetch failed.");
    // La fusion ne ré-annonce rien.
    await show({ variant: "success", text: "Fetched all remotes." });
    expect(polite?.querySelectorAll("p")).toHaveLength(1);
  });

  it("suivre-les-resultats CA-13, CA-14: keyboard: Tab reaches the buttons, Escape closes only the focused Toast, focus goes back", async () => {
    render(ToastLayer);
    const input = document.createElement("input");
    document.body.prepend(input);
    input.focus();

    await show(
      { variant: "error", text: "E1.", details: RAW },
      { variant: "error", text: "E2." },
      { variant: "error", text: "E3." },
    );
    // Le focus ne bouge pas à l'apparition.
    expect(document.activeElement).toBe(input);

    // Escape avec le focus ailleurs : aucun Toast ne se ferme.
    await fireEvent.keyDown(input, { key: "Escape" });
    expect(items()).toHaveLength(3);

    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual([
      "Dismiss all",
      "Details",
      "Close notification",
      "Close notification",
      "Close notification",
    ]);
    for (const button of buttons) expect(button.tagName).toBe("BUTTON");

    const second = within(items()[1]).getByRole("button", { name: "Close notification" });
    second.focus();
    // `focus()` ne porte pas `relatedTarget` en jsdom : le déclencheur est donné par le même événement qu'au clavier.
    await fireEvent.focusIn(second, { relatedTarget: input });
    await fireEvent.keyDown(second, { key: "Escape" });
    await tick();
    expect(texts()).toEqual(["E1. Details", "E3."]);
    expect(document.activeElement).toBe(input);
    input.remove();
  });

  it("suivre-les-resultats CA-3: a simple Toast emitted while the window is inactive at mount starts its duration only when the window returns", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(false);
    render(ToastLayer);
    await show({ variant: "success", text: "Late." });
    await elapse(TOAST_DURATION_MS * 3);
    expect(texts()).toEqual(["Late."]);

    await fireEvent.focus(window);
    await tick();
    await elapse(TOAST_DURATION_MS - 1);
    expect(texts()).toEqual(["Late."]);
    await elapse(1);
    expect(texts()).toEqual([]);
  });

  const ALL = [
    { variant: "success", text: "S.", icon: "circle-check", token: "success", bar: true },
    { variant: "neutral", text: "N.", icon: "info", token: "muted", bar: false },
    { variant: "error", text: "E.", icon: "circle-x", token: "danger", bar: true },
    { variant: "offline", text: "O.", icon: "wifi-off", token: "warning", bar: true },
  ] as const;
  const toastSource = () =>
    readFileSync(join(process.cwd(), "src/lib/components/Toast.svelte"), "utf8");
  const iconOf = (li: HTMLElement) => li.querySelector<SVGElement>(".icon svg");

  it("suivre-les-resultats CA-4: an offline Toast has a close button, is still there after 12 s and long after, and goes only by button, Escape or Dismiss all", async () => {
    render(ToastLayer);
    await show({ variant: "offline", text: "Offline." });
    expect(within(items()[0]).getByRole("button", { name: "Close notification" })).toBeTruthy();
    await elapse(12_000);
    expect(items()).toHaveLength(1);
    await elapse(600_000);
    expect(items()).toHaveLength(1);

    const close = within(items()[0]).getByRole("button", { name: "Close notification" });
    await fireEvent.keyDown(close, { key: "Escape" });
    await tick();
    expect(items()).toHaveLength(0);

    await show({ variant: "offline", text: "Offline." });
    await fireEvent.click(within(items()[0]).getByRole("button", { name: "Close notification" }));
    await tick();
    expect(items()).toHaveLength(0);

    await show(
      { variant: "offline", text: "O1." },
      { variant: "error", text: "E1." },
      { variant: "offline", text: "O2." },
    );
    await fireEvent.click(screen.getByRole("button", { name: "Dismiss all" }));
    await tick();
    expect(items()).toHaveLength(0);
  });

  it("suivre-les-resultats CA-4: an offline Toast counts as an error: never removed by the limit, assertive, merged only with same type", async () => {
    const { container } = render(ToastLayer);
    await show(
      { variant: "offline", text: "O1." },
      ...[1, 2, 3, 4].map((n) => ({ variant: "success" as const, text: `S${n}.` })),
    );
    await show({ variant: "neutral", text: "N." });
    expect(texts()).toEqual(["O1.", "S2.", "S3.", "S4.", "N."]);
    expect(container.querySelector('[aria-live="assertive"]')?.textContent).toBe("O1.");

    resetToasts();
    await show(...[1, 2, 3, 4, 5, 6].map((n) => ({ variant: "offline" as const, text: `O${n}.` })));
    expect(items()).toHaveLength(6);
    await show({ variant: "offline", text: "O1." }, { variant: "error", text: "O1." });
    expect(items()).toHaveLength(7);
    expect(items()[0].textContent).toContain("×2");
  });

  it("suivre-les-resultats CA-18: bar of 4 px and icon of the same token per type; no bar for neutral; surface-raised background", async () => {
    render(ToastLayer);
    await show(...ALL.map(({ variant, text }) => ({ variant, text })));
    const source = toastSource();
    expect(source).toMatch(/background: var\(--surface-raised\)/);
    expect(source).toMatch(/\.bar\s*{[^}]*width: 4px[^}]*background: var\(--tone\)/);
    expect(source).toMatch(/\.icon\s*{[^}]*color: var\(--tone\)/);
    ALL.forEach((spec, at) => {
      const li = items()[at];
      expect(li.dataset.type).toBe(spec.variant);
      expect(li.querySelector(".bar") !== null).toBe(spec.bar);
      expect(source).toMatch(
        new RegExp(`\\[data-type="${spec.variant}"\\]\\s*{\\s*--tone: var\\(--${spec.token}\\)`),
      );
    });
  });

  it("suivre-les-resultats CA-19: four icons told apart by shape; refusal and error share one", async () => {
    render(ToastLayer);
    await show(...ALL.map(({ variant, text }) => ({ variant, text })));
    const shapes = ALL.map((_, at) => iconOf(items()[at])?.getAttribute("class") ?? "");
    ALL.forEach((spec, at) => expect(shapes[at]).toContain(`lucide-${spec.icon}`));
    expect(new Set(shapes).size).toBe(4);
    // Refus et erreur : un seul type, donc une seule icône.
    expect(ALL.filter((s) => s.icon === "circle-x").map((s) => s.variant)).toEqual(["error"]);
  });

  it("choisir-l-apparence CA-20: each Toast icon is 16 px, 1.8 px stroke, no fill", async () => {
    render(ToastLayer);
    await show(...ALL.map(({ variant, text }) => ({ variant, text })));
    for (let at = 0; at < ALL.length; at++) {
      const svg = iconOf(items()[at]);
      expect(svg?.getAttribute("width")).toBe("16");
      expect(svg?.getAttribute("height")).toBe("16");
      expect(svg?.getAttribute("stroke-width")).toBe("1.8");
      expect(svg?.getAttribute("fill")).toBe("none");
    }
  });

  it("choisir-l-apparence CA-22: every Toast type uses 7 px radius, the dialog-like shadow and tokens only", async () => {
    render(ToastLayer);
    await show(...ALL.map(({ variant, text }) => ({ variant, text })));
    expect(items()).toHaveLength(4);

    const source = toastSource();
    expect(source).toMatch(/border-radius: 7px/);
    expect(source).toMatch(/box-shadow: 0 4px 14px/);
    expect(source).toMatch(/background: var\(--surface-raised\)/);
    expect(source).toMatch(/color: var\(--ink\)/);
    expect(source).not.toMatch(/border-left: 4px solid var\(--danger\)/);
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    const layer = readFileSync(join(process.cwd(), "src/lib/components/ToastLayer.svelte"), "utf8");
    expect(layer).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(layer).toMatch(/left: 12px;\s*bottom: 12px/);
    expect(layer).toMatch(/width: 360px/);
    expect(layer).toMatch(/pointer-events: none/);
    dismissAll();
  });
});
