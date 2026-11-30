import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import OperationBanner from "./OperationBanner.svelte";

function open(props: Record<string, unknown> = {}) {
  const onresolve = vi.fn();
  const oncontinue = vi.fn();
  const onabort = vi.fn();
  render(OperationBanner, {
    kind: "merge",
    other: "develop",
    receiving: "feature/profiles",
    left: 1,
    onresolve,
    oncontinue,
    onabort,
    ...props,
  });
  return { onresolve, oncontinue, onabort };
}

const continueButton = () => screen.getByRole("button", { name: "Continue merge" });

/** Désactivé mais focalisable : `aria-disabled`, jamais `disabled`. */
function expectInactive(button: HTMLElement) {
  expect(button).toHaveAttribute("aria-disabled", "true");
  expect(button).not.toBeDisabled();
}

/** La raison se lit en infobulle au focus clavier puis au survol, jamais comme ligne de texte. */
async function expectTooltip(button: HTMLElement, reason: string) {
  expect(screen.queryByRole("tooltip")).toBeNull();
  await fireEvent.focus(button);
  expect(screen.getByRole("tooltip")).toHaveTextContent(reason);
  expect(button).toHaveAccessibleDescription(reason);
  await fireEvent.blur(button);
  expect(screen.queryByRole("tooltip")).toBeNull();
  await fireEvent.mouseEnter(button.parentElement as HTMLElement);
  expect(screen.getByRole("tooltip")).toHaveTextContent(reason);
  await fireEvent.mouseLeave(button.parentElement as HTMLElement);
  expect(screen.queryByRole("tooltip")).toBeNull();
}

describe("OperationBanner : conflit de Pop ou d'Apply", () => {
  it("resoudre-les-conflits CA-17: a Pop names the stash and has Abort and Done, not Continue", () => {
    open({ kind: "pop", other: "stash@{0}", receiving: "main", left: 2 });

    expect(screen.getByText("Pop in progress · stash@{0} into main · 2 files left")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Abort pop" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Continue/ })).toBeNull();
  });

  it("resoudre-les-conflits CA-17: Done is disabled until no file is left in conflict", async () => {
    const { oncontinue } = open({ kind: "apply", other: "stash@{1}", receiving: "main", left: 1 });
    const done = screen.getByRole("button", { name: "Done" });
    expectInactive(done);
    await expectTooltip(done, "1 file still conflicted.");
    await fireEvent.click(done);
    expect(oncontinue).not.toHaveBeenCalled();
    expect(screen.getByText(/^Apply in progress/)).toBeTruthy();
  });

  it("resoudre-les-conflits CA-17: Done keeps its conflict tooltip with an identity reason, no click passes", async () => {
    const { oncontinue } = open({
      kind: "pop",
      other: "stash@{0}",
      receiving: "main",
      left: 2,
      reason: "No profile",
    });
    const done = screen.getByRole("button", { name: "Done" });
    expectInactive(done);
    await expectTooltip(done, "2 files still conflicted.");
    await fireEvent.click(done);
    expect(oncontinue).not.toHaveBeenCalled();
  });

  it("resoudre-les-conflits CA-17: Done calls the parent once everything is resolved", async () => {
    const { oncontinue } = open({ kind: "pop", other: "stash@{0}", receiving: "main", left: 0 });

    await fireEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(oncontinue).toHaveBeenCalledTimes(1);
  });
});

describe("OperationBanner", () => {
  it("resoudre-les-conflits CA-13: names the operation, both branches and the files left", () => {
    open();

    expect(
      screen.getByText("Merge in progress · develop into feature/profiles · 1 file left"),
    ).toBeTruthy();
  });

  it("resoudre-les-conflits CA-13: a rebase names both branches, the step and the files left", () => {
    open({
      kind: "rebase",
      other: "develop",
      receiving: "feature/profiles",
      step: { current: 2, total: 5 },
    });

    expect(
      screen.getByText("Rebase in progress · feature/profiles onto develop · 2 / 5 · 1 file left"),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue rebase" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Abort rebase" })).toBeTruthy();
  });

  it("resoudre-les-conflits CA-9: the step moves with the rebase", () => {
    open({
      kind: "rebase",
      other: "develop",
      receiving: "feature",
      step: { current: 3, total: 5 },
    });
    expect(screen.getByText(/ · 3 \/ 5 · /)).toBeTruthy();
  });

  it("resoudre-les-conflits CA-13: a cherry-pick and a revert name the commit and the branch", () => {
    open({ kind: "cherryPick", other: "a1b2c3d", receiving: "develop" });
    expect(
      screen.getByText("Cherry-pick in progress · a1b2c3d onto develop · 1 file left"),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue cherry-pick" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Abort cherry-pick" })).toBeTruthy();
  });

  it("resoudre-les-conflits CA-13: a revert is named as such", () => {
    open({ kind: "revert", other: "a1b2c3d", receiving: "develop" });
    expect(screen.getByText("Revert in progress · a1b2c3d on develop · 1 file left")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue revert" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Abort revert" })).toBeTruthy();
  });

  it("resoudre-les-conflits CA-15: an operation found in a terminal shows the banner with Resolve and no Back to graph", async () => {
    const { onresolve } = open({
      kind: "rebase",
      other: "develop",
      receiving: "feature",
      step: { current: 1, total: 2 },
    });
    expect(screen.getByRole("region", { name: "Operation in progress" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Back to graph/ })).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: "Resolve" }));
    expect(onresolve).toHaveBeenCalledTimes(1);
  });

  it("resoudre-les-conflits CA-13: counts files left in the plural, and says nothing before the first count", () => {
    open({ left: 2 });
    expect(screen.getByText(/2 files left/)).toBeTruthy();
  });

  it("resoudre-les-conflits CA-13: no count while the files are not read yet", () => {
    open({ left: null });
    expect(screen.getByText("Merge in progress · develop into feature/profiles")).toBeTruthy();
  });

  it("resoudre-les-conflits CA-7: Continue is inactive with 1 then 2 files left, tooltip with the count, no text added, no click passes", async () => {
    const { oncontinue } = open({ left: 1 });
    expectInactive(continueButton());
    expect(continueButton().textContent?.trim()).toBe("Continue merge");
    await expectTooltip(continueButton(), "1 file still conflicted.");
    await fireEvent.click(continueButton());
    expect(oncontinue).not.toHaveBeenCalled();
  });

  it("resoudre-les-conflits CA-7: the tooltip uses the plural", async () => {
    open({ left: 2 });
    await expectTooltip(continueButton(), "2 files still conflicted.");
  });

  it("resoudre-les-conflits CA-7: Continue is active when nothing is left and starts Continue", async () => {
    const { oncontinue } = open({ left: 0 });
    expect(screen.getByText(/0 files left/)).toBeTruthy();
    expect(continueButton()).toHaveAttribute("aria-disabled", "false");
    await fireEvent.focus(continueButton());
    expect(screen.queryByRole("tooltip")).toBeNull();

    await fireEvent.click(continueButton());

    expect(oncontinue).toHaveBeenCalledTimes(1);
  });

  it("resoudre-les-conflits CA-13: Resolve is offered outside ConflictResolver only", async () => {
    const { onresolve } = open();
    await fireEvent.click(screen.getByRole("button", { name: "Resolve" }));
    expect(onresolve).toHaveBeenCalledTimes(1);
  });

  it("resoudre-les-conflits CA-13: no Resolve inside ConflictResolver", () => {
    open({ onresolve: undefined });
    expect(screen.queryByRole("button", { name: "Resolve" })).toBeNull();
  });

  it("resoudre-les-conflits CA-14: Back to graph is in the banner inside ConflictResolver only", async () => {
    const onback = vi.fn();
    open({ onresolve: undefined, onback });
    await fireEvent.click(screen.getByRole("button", { name: /Back to graph/ }));
    expect(onback).toHaveBeenCalledTimes(1);
  });

  it("resoudre-les-conflits CA-14: no Back to graph outside ConflictResolver", () => {
    open();
    expect(screen.queryByRole("button", { name: /Back to graph/ })).toBeNull();
  });

  it("resoudre-les-conflits CA-13: an identity reason disables Continue even when all is resolved, Abort stays active", async () => {
    const { oncontinue, onabort } = open({
      left: 0,
      reason: "Identity does not match profile Work.",
    });

    expectInactive(continueButton());
    expect(continueButton().textContent?.trim()).toBe("Continue merge");
    expect(document.querySelector(".reason")).toBeNull();
    expect(screen.queryByText("Identity does not match profile Work.")).toBeNull();
    await expectTooltip(continueButton(), "Identity does not match profile Work.");
    await fireEvent.click(continueButton());
    expect(oncontinue).not.toHaveBeenCalled();
    const abort = screen.getByRole("button", { name: "Abort merge" }) as HTMLButtonElement;
    expect(abort.disabled).toBe(false);
    await fireEvent.click(abort);
    expect(onabort).toHaveBeenCalledTimes(1);
  });

  it("nettoyer-une-branche CA-12: while a rebase runs, Continue and Abort are disabled and call nothing", async () => {
    const { oncontinue, onabort } = open({
      kind: "rebase",
      other: "e92a6b3",
      receiving: "feature/profiles",
      step: { current: 2, total: 5 },
      left: 0,
      busy: true,
    });
    expect(screen.getByText(/^Rebase in progress · .* · 2 \/ 5/)).toBeTruthy();
    const proceed = screen.getByRole("button", { name: "Continue rebase" }) as HTMLButtonElement;
    const abort = screen.getByRole("button", { name: "Abort rebase" }) as HTMLButtonElement;
    expectInactive(proceed);
    expect(abort.disabled).toBe(true);
    await fireEvent.click(proceed);
    expect(oncontinue).not.toHaveBeenCalled();
    expect(onabort).not.toHaveBeenCalled();
  });

  it("nettoyer-une-branche CA-12: stopped on a conflict with nothing left, Continue and Abort are active", async () => {
    const { oncontinue, onabort } = open({
      kind: "rebase",
      other: "e92a6b3",
      receiving: "feature/profiles",
      step: { current: 2, total: 5 },
      left: 0,
      busy: false,
    });
    expect(
      (screen.getByRole("button", { name: "Continue rebase" }) as HTMLButtonElement).disabled,
    ).toBe(false);
    expect(
      (screen.getByRole("button", { name: "Abort rebase" }) as HTMLButtonElement).disabled,
    ).toBe(false);
    await fireEvent.click(screen.getByRole("button", { name: "Continue rebase" }));
    await fireEvent.click(screen.getByRole("button", { name: "Abort rebase" }));
    expect(oncontinue).toHaveBeenCalledTimes(1);
    expect(onabort).toHaveBeenCalledTimes(1);
  });

  it("resoudre-les-conflits CA-13: No profile is a reason too, as a tooltip and no line", async () => {
    open({ left: 0, reason: "No profile" });
    expect(screen.queryByText("No profile")).toBeNull();
    expectInactive(continueButton());
    await expectTooltip(continueButton(), "No profile");
  });

  it("resoudre-les-conflits CA-13: with files still conflicted the identity comes first, then the files after the fix", async () => {
    const view = render(OperationBanner, {
      kind: "merge",
      other: "develop",
      receiving: "feature/profiles",
      left: 2,
      reason: "Identity does not match profile Work.",
      onresolve: vi.fn(),
      oncontinue: vi.fn(),
      onabort: vi.fn(),
    });
    await expectTooltip(continueButton(), "Identity does not match profile Work.");
    expect(screen.queryByText(/still conflicted/)).toBeNull();
    await view.rerender({ reason: null });
    expectInactive(continueButton());
    await expectTooltip(continueButton(), "2 files still conflicted.");
  });
});
