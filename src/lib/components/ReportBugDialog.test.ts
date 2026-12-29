import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import ReportBugDialog from "./ReportBugDialog.svelte";
import { emptyBugDraft, type BugDraft } from "../bugReport";

function props(overrides: Record<string, unknown> = {}) {
  return {
    draft: emptyBugDraft(),
    version: "1.2.0",
    system: "macOS 15.2",
    error: null,
    oncontinue: vi.fn(),
    oncopy: vi.fn(),
    oncancel: vi.fn(),
    ...overrides,
  };
}

const filled = (): BugDraft => ({
  title: "Graph is empty",
  steps: "Open a repository",
  actual: "Nothing",
  expected: "Commits",
});

const continueButton = () => screen.getByRole("button", { name: /Continue on GitHub/ });
const dimmed = () => continueButton().getAttribute("aria-disabled") === "true";

describe("ReportBugDialog", () => {
  it("signaler-un-bug CA-2: four required fields, the version and the system read-only", () => {
    render(ReportBugDialog, props());
    for (const label of ["Title", "Steps to reproduce", "What happened", "What was expected"]) {
      const field = screen.getByLabelText(label);
      expect(field).toBeRequired();
      expect(field).not.toHaveAttribute("readonly");
    }
    expect(screen.getByLabelText("Title")).toHaveFocus();
    expect(screen.getByLabelText("Version")).toHaveValue("1.2.0");
    expect(screen.getByLabelText("Version")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("System")).toHaveValue("macOS 15.2");
    expect(screen.getByLabelText("System")).toHaveAttribute("readonly");
  });

  it("signaler-un-bug CA-3: announces a public issue, a GitHub account, and what to leave out", () => {
    render(ReportBugDialog, props());
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent(/public/i);
    expect(dialog).toHaveTextContent(/GitHub account/);
    expect(dialog).toHaveTextContent(/client names/);
    expect(dialog).toHaveTextContent(/email addresses/);
    expect(dialog).toHaveTextContent(/paths/);
  });

  it("signaler-un-bug CA-4: dimmed while a field is empty or blank, one reason in a tooltip, nothing opened", async () => {
    const p = props();
    render(ReportBugDialog, p);
    expect(dimmed()).toBe(true);
    await fireEvent.mouseEnter(continueButton().parentElement!);
    expect(screen.getAllByRole("tooltip")).toHaveLength(1);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Enter a title.");
    await fireEvent.click(continueButton());
    expect(p.oncontinue).not.toHaveBeenCalled();

    await fireEvent.input(screen.getByLabelText("Title"), { target: { value: "Crash" } });
    await fireEvent.input(screen.getByLabelText("What happened"), { target: { value: "x" } });
    await fireEvent.input(screen.getByLabelText("Steps to reproduce"), {
      target: { value: "   " },
    });
    expect(screen.getByRole("tooltip")).toHaveTextContent("Enter the steps to reproduce.");
    await fireEvent.input(screen.getByLabelText("Steps to reproduce"), {
      target: { value: "1. Open" },
    });
    expect(screen.getByRole("tooltip")).toHaveTextContent("Enter what was expected.");
    await fireEvent.input(screen.getByLabelText("What was expected"), {
      target: { value: "y" },
    });
    expect(dimmed()).toBe(false);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("signaler-un-bug CA-4: the reason is also read on keyboard focus", async () => {
    render(ReportBugDialog, props({ draft: { ...filled(), actual: "" } }));
    await fireEvent.focus(continueButton());
    expect(screen.getByRole("tooltip")).toHaveTextContent("Enter what happened.");
    expect(continueButton()).toHaveAttribute("aria-describedby", screen.getByRole("tooltip").id);
  });

  it("signaler-un-bug CA-5: Continue on GitHub hands the prefilled address over, as typed", async () => {
    const p = props({ draft: { ...filled(), title: "Crash & #12 à 50%" } });
    render(ReportBugDialog, p);
    await fireEvent.click(continueButton());
    expect(p.oncontinue).toHaveBeenCalledTimes(1);
    const address = new URL(p.oncontinue.mock.calls[0][0] as string);
    expect(address.searchParams.get("title")).toBe("Crash & #12 à 50%");
    expect(address.searchParams.get("version")).toBe("1.2.0");
    expect(address.searchParams.get("system")).toBe("macOS 15.2");
  });

  it("signaler-un-bug CA-7: too long, dimmed with « The report is too long. », nothing truncated", async () => {
    const p = props({ draft: { ...filled(), actual: "é".repeat(1400) } });
    render(ReportBugDialog, p);
    expect(dimmed()).toBe(true);
    await fireEvent.mouseEnter(continueButton().parentElement!);
    expect(screen.getByRole("tooltip")).toHaveTextContent("The report is too long.");
    await fireEvent.click(continueButton());
    expect(p.oncontinue).not.toHaveBeenCalled();
    expect(screen.getByLabelText("What happened")).toHaveValue("é".repeat(1400));
  });

  it("signaler-un-bug CA-8: opening failed, the texts stay, the raw message and Copy copies the address", async () => {
    const p = props({ draft: filled(), error: "No browser found (os error 2)" });
    render(ReportBugDialog, p);
    expect(screen.getByRole("alert")).toHaveTextContent("No browser found (os error 2)");
    expect(screen.getByLabelText("Title")).toHaveValue("Graph is empty");
    await fireEvent.click(screen.getByRole("button", { name: /^Copy/ }));
    expect(p.oncopy).toHaveBeenCalledTimes(1);
    const address = new URL(p.oncopy.mock.calls[0][0] as string);
    expect(address.searchParams.get("title")).toBe("Graph is empty");
  });

  it("signaler-un-bug CA-8: no failure, no Copy button", () => {
    render(ReportBugDialog, props({ draft: filled() }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Copy/ })).toBeNull();
  });

  it("signaler-un-bug CA-9: Escape and Cancel close without opening anything", async () => {
    const p = props({ draft: filled() });
    render(ReportBugDialog, p);
    await fireEvent.keyDown(window, { key: "Escape" });
    await fireEvent.click(screen.getByRole("button", { name: /Cancel/ }));
    expect(p.oncancel).toHaveBeenCalledTimes(2);
    expect(p.oncontinue).not.toHaveBeenCalled();
  });

  it("signaler-un-bug CA-9: the typed texts are written into the draft kept by the caller", async () => {
    const draft = emptyBugDraft();
    render(ReportBugDialog, props({ draft }));
    await fireEvent.input(screen.getByLabelText("What happened"), {
      target: { value: "Line 1\nLine 2" },
    });
    expect(draft.actual).toBe("Line 1\nLine 2");
  });
});
