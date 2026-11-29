import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import type { PushCommitView_Serialize } from "../bindings";
import PushButton from "./PushButton.svelte";

describe("PushButton", () => {
  it("synchroniser CA-11: shows Push, without counter, for a branch 2 ahead of its upstream, and a click runs the push", async () => {
    const onrun = vi.fn();
    render(PushButton, { ahead: 2, published: true, onrun });
    const button = screen.getByRole("button", { name: "Push" });
    expect(button.textContent).not.toMatch(/\d/);
    expect(button).toHaveAttribute("aria-disabled", "false");
    await fireEvent.click(button);
    expect(onrun).toHaveBeenCalledTimes(1);
  });

  it("synchroniser CA-12: with nothing ahead, the button is disabled, has no counter and states why in a tooltip on hover and focus", async () => {
    const onrun = vi.fn();
    render(PushButton, { ahead: 0, published: true, onrun });
    const button = screen.getByRole("button", { name: /^Push/ });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button.textContent?.trim()).toBe("Push");
    expect(button.textContent).not.toMatch(/\d/);
    // Aucune ligne de message ; la raison est une infobulle au survol et au focus.
    expect(screen.queryByText("Nothing to push.")).toBeNull();
    await fireEvent.focus(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Nothing to push.");
    expect(button).toHaveAccessibleDescription("Nothing to push.");
    await fireEvent.blur(button);
    expect(screen.queryByRole("tooltip")).toBeNull();
    await fireEvent.mouseEnter(button.parentElement as HTMLElement);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Nothing to push.");
    expect(button.querySelector("svg")).toHaveAttribute("width", "24");
    await fireEvent.click(button);
    expect(onrun).not.toHaveBeenCalled();
  });

  it("synchroniser CA-13: a branch without upstream gives an active button, without counter", async () => {
    const onrun = vi.fn();
    render(PushButton, { ahead: 0, published: false, onrun });
    const button = screen.getByRole("button", { name: "Push" });
    expect(button).toHaveAttribute("aria-disabled", "false");
    expect(screen.queryByText("Nothing to push.")).toBeNull();
    await fireEvent.click(button);
    expect(onrun).toHaveBeenCalledTimes(1);
  });

  it("synchroniser CA-19: while the push runs, a spinner replaces the icon, the label stays Push, and a second click starts nothing", async () => {
    const onrun = vi.fn();
    render(PushButton, { ahead: 2, published: true, busy: true, onrun });
    const button = screen.getByRole("button", { name: "Push" });
    expect(button).toHaveTextContent(/^Push$/);
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button.querySelector(".lucide-loader-circle")).not.toBeNull();
    expect(button.querySelector(".lucide-arrow-up-from-line")).toBeNull();
    await fireEvent.click(button);
    await fireEvent.click(button);
    expect(onrun).not.toHaveBeenCalled();
  });

  it("synchroniser CA-20: the button shows no message line of its own (results are Toasts)", () => {
    render(PushButton, { ahead: 2, published: true, onrun: vi.fn() });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "Details" })).toBeNull();
  });

  it("synchroniser CA-27: blocked by the identity, the button is disabled, keeps the label Push and wears a decorative danger dot", async () => {
    const onrun = vi.fn();
    const onforce = vi.fn();
    render(PushButton, {
      ahead: 2,
      published: true,
      rewrite: true,
      blocked: { profileName: "Work", rows: [] },
      onrun,
      onforce,
    });
    const button = screen.getByRole("button", { name: "Push" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    const dot = button.querySelector("[data-danger-dot]");
    expect(dot).not.toBeNull();
    expect(dot).toHaveAttribute("aria-hidden", "true");
    await fireEvent.click(button);
    expect(onrun).not.toHaveBeenCalled();
    expect(onforce).not.toHaveBeenCalled();
  });

  it("synchroniser CA-27: no profile blocks with the dot too; an active button has none", () => {
    const { unmount } = render(PushButton, {
      ahead: 2,
      published: true,
      noProfile: true,
      onrun: vi.fn(),
    });
    expect(document.querySelector("[data-danger-dot]")).not.toBeNull();
    unmount();
    render(PushButton, { ahead: 2, published: true, onrun: vi.fn() });
    expect(document.querySelector("[data-danger-dot]")).toBeNull();
  });

  it("synchroniser CA-21: during an operation, a tooltip gives « Operation in progress. » on focus", async () => {
    render(PushButton, { ahead: 2, published: true, operationBlocked: true, onrun: vi.fn() });
    const button = screen.getByRole("button", { name: "Push" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    await fireEvent.focus(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Operation in progress.");
  });

  it("proteger-l-identite CA-19: an identity mismatch blocks the button with the same reason as Commit, no counter, no Force push", async () => {
    const onrun = vi.fn();
    render(PushButton, {
      ahead: 2,
      published: true,
      blocked: { profileName: "Work", rows: [] },
      onrun,
    });
    const button = screen.getByRole("button", { name: /^Push/ });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button.textContent?.trim()).toBe("Push");
    expect(button.textContent).not.toMatch(/\d/);
    await fireEvent.focus(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Identity does not match profile Work.");
    expect(button).toHaveAccessibleDescription("Identity does not match profile Work.");
    expect(screen.queryByText(/force push/i)).toBeNull();
    await fireEvent.click(button);
    expect(onrun).not.toHaveBeenCalled();
  });

  it("proteger-l-identite CA-13, CA-19: no profile blocks the button, even for an unpublished branch", async () => {
    const onrun = vi.fn();
    render(PushButton, { ahead: 0, published: false, noProfile: true, onrun });
    const button = screen.getByRole("button", { name: /^Push/ });
    expect(button).toHaveAttribute("aria-disabled", "true");
    await fireEvent.focus(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent("No profile.");
    expect(button).toHaveAccessibleDescription("No profile.");
    expect(screen.queryByText(/force push/i)).toBeNull();
    await fireEvent.click(button);
    expect(onrun).not.toHaveBeenCalled();
  });

  const authorCheck: { reason: string; commits: PushCommitView_Serialize[] } = {
    reason: "1 of 2 commits authored as jag@perso.fr. Profile Work expects jag@work.fr.",
    commits: [
      { id: "a3f9c21aaaa", shortId: "a3f9c21", summary: "feat(profiles): inject", fault: "author" },
      { id: "b72e110bbbb", shortId: "b72e110", summary: "wip ssh", fault: null },
    ],
  };

  it("proteger-l-identite CA-20: a faulty author blocks « Push 2 » with the reason and the list ✕ author / ✓", async () => {
    const onrun = vi.fn();
    render(PushButton, { ahead: 2, published: true, check: authorCheck, onrun });
    const button = screen.getByRole("button", { name: "Push" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText(authorCheck.reason)).toBeVisible();
    await fireEvent.focus(button);
    expect(button).toHaveAccessibleDescription(authorCheck.reason);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("a3f9c21");
    expect(items[0]).toHaveTextContent("feat(profiles): inject");
    expect(items[0]).toHaveTextContent("✕ author");
    expect(items[1]).toHaveTextContent("b72e110");
    expect(items[1]).toHaveTextContent("✓");
    expect(items[1]).not.toHaveTextContent("✕");
    expect(screen.queryByText(/force push/i)).toBeNull();
    await fireEvent.click(button);
    expect(onrun).not.toHaveBeenCalled();
  });

  it("proteger-l-identite CA-20: a faulty committer shows its own message and « ✕ committer »", () => {
    const reason =
      "1 of 2 commits committed as Jag Perso <jag@perso.fr>. Profile Work expects Jag Work <jag@work.fr>.";
    render(PushButton, {
      ahead: 2,
      published: true,
      check: {
        reason,
        commits: [
          { id: "c1", shortId: "c1c1c1c", summary: "Elsewhere", fault: "committer" },
          { id: "d2", shortId: "d2d2d2d", summary: "Fine", fault: null },
        ],
      },
      onrun: vi.fn(),
    });
    expect(screen.getByRole("button", { name: "Push" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText(reason)).toBeVisible();
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("✕ committer");
  });

  it("proteger-l-identite CA-20, CA-22: commits without fault leave Push available and show no list", async () => {
    const onrun = vi.fn();
    render(PushButton, {
      ahead: 2,
      published: true,
      check: {
        reason: null,
        commits: [{ id: "e3", shortId: "e3e3e3e", summary: "Colleague", fault: null }],
      },
      onrun,
    });
    const button = screen.getByRole("button", { name: "Push" });
    expect(button).toHaveAttribute("aria-disabled", "false");
    expect(screen.queryByRole("listitem")).toBeNull();
    await fireEvent.click(button);
    expect(onrun).toHaveBeenCalledTimes(1);
  });

  it("proteger-l-identite CA-20: the identity mismatch of the repository keeps priority over the faulty commits", async () => {
    render(PushButton, {
      ahead: 2,
      published: true,
      blocked: { profileName: "Work", rows: [] },
      check: authorCheck,
      onrun: vi.fn(),
    });
    await fireEvent.focus(screen.getByRole("button", { name: "Push" }));
    expect(screen.getByRole("tooltip")).toHaveTextContent("Identity does not match profile Work.");
    expect(screen.queryByText(authorCheck.reason)).toBeNull();
  });

  it("proteger-l-identite CA-24: « Fix commit identity » is offered in the faulty-commits state, and a click calls it once", async () => {
    const onfix = vi.fn();
    const onrun = vi.fn();
    render(PushButton, { ahead: 2, published: true, check: authorCheck, onrun, onfix });
    const fix = screen.getByRole("button", { name: "Fix commit identity" });
    expect(fix).toHaveAttribute("aria-disabled", "false");
    await fireEvent.click(fix);
    expect(onfix).toHaveBeenCalledTimes(1);
    expect(onrun).not.toHaveBeenCalled();
    expect(screen.queryByText(/force push/i)).toBeNull();
  });

  it("proteger-l-identite CA-24: « Fix commit identity » is absent when the repository identity blocks, with no profile, and when nothing is faulty", () => {
    const states = [
      { ahead: 2, published: true, blocked: { profileName: "Work", rows: [] }, check: authorCheck },
      { ahead: 2, published: true, noProfile: true, check: authorCheck },
      { ahead: 2, published: true, check: { reason: null, commits: authorCheck.commits } },
      { ahead: 2, published: true },
    ];
    for (const props of states) {
      const { unmount } = render(PushButton, { ...props, onrun: vi.fn(), onfix: vi.fn() });
      expect(screen.queryByRole("button", { name: /Fix commit identity/ })).toBeNull();
      unmount();
    }
  });

  it("proteger-l-identite CA-24: while the fix runs it cannot be started again", async () => {
    const onfix = vi.fn();
    render(PushButton, {
      ahead: 2,
      published: true,
      check: authorCheck,
      fixing: true,
      onrun: vi.fn(),
      onfix,
    });
    const fix = screen.getByRole("button", { name: /Fixing/ });
    expect(fix).toHaveAttribute("aria-disabled", "true");
    await fireEvent.click(fix);
    expect(onfix).not.toHaveBeenCalled();
  });

  it("proteger-l-identite CA-25: the panel of faulty commits has no message line (a refused fix is a Toast) and keeps the list and the state", () => {
    render(PushButton, {
      ahead: 2,
      published: true,
      check: authorCheck,
      onrun: vi.fn(),
      onfix: vi.fn(),
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText(authorCheck.reason)).toBeVisible();
    expect(screen.getByRole("button", { name: "Push" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Fix commit identity" })).toHaveAttribute(
      "aria-disabled",
      "false",
    );
  });

  it("proteger-l-identite CA-25: once fixed, no fault is left and « Push 2 » is available without Fix commit identity", async () => {
    const onrun = vi.fn();
    render(PushButton, {
      ahead: 2,
      published: true,
      check: { reason: null, commits: authorCheck.commits.map((c) => ({ ...c, fault: null })) },
      onrun,
      onfix: vi.fn(),
    });
    const push = screen.getByRole("button", { name: "Push" });
    expect(push).toHaveAttribute("aria-disabled", "false");
    expect(screen.queryByRole("button", { name: /Fix commit identity/ })).toBeNull();
    await fireEvent.click(push);
    expect(onrun).toHaveBeenCalledTimes(1);
  });

  it("synchroniser CA-16: after a rewrite of pushed commits the button keeps « Push » and the same look, and a click opens the dialog without pushing", async () => {
    const onrun = vi.fn();
    const onforce = vi.fn();
    const plain = render(PushButton, { ahead: 1, published: true, onrun, onforce });
    const plainClass = screen.getByRole("button", { name: "Push" }).className;
    plain.unmount();
    render(PushButton, { ahead: 1, published: true, rewrite: true, onrun, onforce });
    const button = screen.getByRole("button", { name: "Push" });
    expect(button).toHaveAttribute("aria-disabled", "false");
    expect(button).not.toHaveAttribute("data-force");
    // Repère d'état pour les e2e : le bouton sait que des commits poussés ont été réécrits.
    expect(button.closest("[data-rewrite]")).not.toBeNull();
    expect(button.className).toBe(plainClass);
    expect(screen.queryByText(/force push/i)).toBeNull();
    await fireEvent.click(button);
    expect(onforce).toHaveBeenCalledTimes(1);
    expect(onrun).not.toHaveBeenCalled();
  });

  it("synchroniser CA-16: without rewrite the button stays « Push n »", () => {
    render(PushButton, { ahead: 2, published: true, rewrite: false, onrun: vi.fn() });
    expect(screen.getByRole("button", { name: "Push" })).toBeVisible();
    expect(screen.queryByText(/force push/i)).toBeNull();
  });

  it("proteger-l-identite CA-24: an identity block keeps priority, no Force push", () => {
    render(PushButton, {
      ahead: 1,
      published: true,
      rewrite: true,
      noProfile: true,
      onrun: vi.fn(),
    });
    expect(screen.queryByText(/force push/i)).toBeNull();
  });

  it("synchroniser CA-15: no state of the button ever says Force push", () => {
    for (const props of [
      { ahead: 2, published: true, blocked: { profileName: "Work", rows: [] } },
      { ahead: 0, published: false, noProfile: true },
      { ahead: 2, published: true },
      { ahead: 0, published: true },
      { ahead: 0, published: false },
      { ahead: 2, published: true, busy: true },
    ]) {
      const { unmount } = render(PushButton, { ...props, onrun: vi.fn() });
      expect(screen.queryByText(/force push/i)).toBeNull();
      unmount();
    }
  });

  it("synchroniser CA-14 (S-55): with remotes to choose from, the list shows and choosing one runs the push to it", async () => {
    const onchooseremote = vi.fn();
    const oncancelremote = vi.fn();
    const onrun = vi.fn();
    render(PushButton, {
      ahead: 0,
      published: false,
      remotes: ["backup", "mirror"],
      onrun,
      onchooseremote,
      oncancelremote,
    });
    const menu = screen.getByRole("menu", { name: "Publish to a remote" });
    const items = screen.getAllByRole("menuitem");
    expect(items.map((i) => i.textContent?.trim())).toEqual(["backup", "mirror"]);
    expect(menu).toContainElement(items[0]);
    // Le focus est dans la liste dès son ouverture (au clavier).
    expect(items[0]).toHaveFocus();
    await fireEvent.click(items[1]);
    expect(onchooseremote).toHaveBeenCalledWith("mirror");
    expect(onrun).not.toHaveBeenCalled();
    expect(oncancelremote).not.toHaveBeenCalled();
  });

  it("synchroniser CA-14 (S-55): Escape and Cancel close the list without pushing anything", async () => {
    const onchooseremote = vi.fn();
    const oncancelremote = vi.fn();
    const onrun = vi.fn();
    render(PushButton, {
      ahead: 0,
      published: false,
      remotes: ["backup"],
      onrun,
      onchooseremote,
      oncancelremote,
    });
    await fireEvent.keyDown(window, { key: "Escape" });
    expect(oncancelremote).toHaveBeenCalledTimes(1);
    await fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(oncancelremote).toHaveBeenCalledTimes(2);
    expect(onchooseremote).not.toHaveBeenCalled();
    expect(onrun).not.toHaveBeenCalled();
  });

  it("synchroniser CA-14 (S-55): without a list to choose from, nothing is shown", () => {
    render(PushButton, { ahead: 0, published: false, remotes: null, onrun: vi.fn() });
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
