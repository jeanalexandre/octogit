import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setOsForTests } from "../modifier";
import { resetToasts, toastState } from "../toasts.svelte";
import WorkingChanges from "./WorkingChanges.svelte";
import type { WorkingTreeView } from "../bindings";

const tree: WorkingTreeView = {
  unstaged: [
    { path: "profile/inject.rs", status: "modified" },
    { path: "lib/ProfileBadge.svelte", status: "added" },
    { path: "old.txt", status: "deleted" },
  ],
  staged: [{ path: "git/command.rs", status: "modified" }],
};

const clean: WorkingTreeView = { unstaged: [], staged: [] };

afterEach(() => setOsForTests(null));

function props(overrides = {}) {
  return {
    tree,
    branch: "feature/profiles",
    onstageall: vi.fn(),
    onunstageall: vi.fn(),
    ondiscardall: vi.fn(),
    oncommit: vi.fn(async () => {}),
    onloadlast: vi.fn(async () => "Add keep\n\nThe last body.\n"),
    canAmend: true,
    identity: { profile: "Work", email: "jag@work-company.fr" },
    ...overrides,
  };
}

const summary = () => screen.getByRole("textbox", { name: "Summary" }) as HTMLInputElement;
const description = () =>
  screen.getByRole("textbox", { name: "Description" }) as HTMLTextAreaElement;
const commitButton = () => screen.getByRole("button", { name: "Commit to feature/profiles" });

/** Désactivé mais focalisable : `aria-disabled`, jamais `disabled`, la raison est une infobulle. */
function expectInactive(button: HTMLElement) {
  expect(button).toHaveAttribute("aria-disabled", "true");
  expect(button).not.toBeDisabled();
}
const expectActive = (button: HTMLElement) =>
  expect(button).toHaveAttribute("aria-disabled", "false");

/** La raison se lit en infobulle au focus clavier puis au survol, jamais comme ligne de texte. */
async function expectTooltip(button: HTMLElement, reason: string) {
  expect(screen.queryByRole("tooltip")).toBeNull();
  expect(document.querySelector(".reason")).toBeNull();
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

const rows = (list: HTMLElement) =>
  within(list)
    .getAllByRole("listitem")
    .map((li) => li.textContent?.replace(/\s+/g, " ").trim());

describe("WorkingChanges Discard all", () => {
  const discardAll = () => screen.getByRole("button", { name: "Discard all changes" });

  it("preparer-un-commit CA-36: the header has a text-less danger button named Discard all changes, with a tooltip", async () => {
    const p = props();
    render(WorkingChanges, p);
    const button = discardAll();
    expect(button).toHaveTextContent("");
    expect(button.querySelector("svg")).not.toBeNull();
    expect(button).toHaveClass("discard-all");
    expect(button).not.toBe(commitButton());
    expectActive(button);
    await fireEvent.focus(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Discard all changes");
    await fireEvent.blur(button);
    await fireEvent.mouseEnter(button.parentElement as HTMLElement);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Discard all changes");
    await fireEvent.mouseLeave(button.parentElement as HTMLElement);
    await fireEvent.click(button);
    expect(p.ondiscardall).toHaveBeenCalledTimes(1);
  });

  it("preparer-un-commit CA-36: a clean tree dims it with Nothing to discard., no message line, no click effect", async () => {
    const p = props({ tree: clean });
    render(WorkingChanges, p);
    expectInactive(discardAll());
    await expectTooltip(discardAll(), "Nothing to discard.");
    await fireEvent.click(discardAll());
    expect(p.ondiscardall).not.toHaveBeenCalled();
  });

  it("preparer-un-commit CA-40: an operation in progress dims it with Operation in progress., before Nothing to discard.", async () => {
    const p = props({ operationBlocked: true });
    const { unmount } = render(WorkingChanges, p);
    expectInactive(discardAll());
    await expectTooltip(discardAll(), "Operation in progress.");
    await fireEvent.click(discardAll());
    await fireEvent.keyDown(discardAll(), { key: "Enter" });
    expect(p.ondiscardall).not.toHaveBeenCalled();
    unmount();
    render(WorkingChanges, props({ operationBlocked: true, tree: clean }));
    await expectTooltip(discardAll(), "Operation in progress.");
  });

  it("preparer-un-commit CA-41: an identity mismatch or no profile does not dim it", async () => {
    const blocked = {
      profileName: "Work",
      rows: [{ setting: "user.email", profile: "a@b.c", local: "x@y.z", differs: true }],
    };
    const p = props({ blocked });
    const { unmount } = render(WorkingChanges, p);
    expectActive(discardAll());
    await fireEvent.click(discardAll());
    expect(p.ondiscardall).toHaveBeenCalledTimes(1);
    unmount();
    render(WorkingChanges, props({ noProfile: true }));
    expectActive(discardAll());
  });
});

describe("WorkingChanges during a merge", () => {
  it("resoudre-les-conflits CA-21: Commit and Amend are disabled with the reason Merge in progress, ⌘↵ creates nothing", async () => {
    const p = props({ merging: true });
    render(WorkingChanges, p);
    await fireEvent.input(summary(), { target: { value: "feat: during merge" } });

    expectInactive(commitButton());
    await expectTooltip(commitButton(), "Merge in progress");
    expect(screen.queryByText("Merge in progress")).toBeNull();
    const amendBox = screen.getByRole("checkbox", { name: "Amend last commit" });
    expect(amendBox).toHaveAttribute("aria-disabled", "true");
    expect(amendBox).not.toBeDisabled();
    await expectTooltip(amendBox, "Merge in progress");
    await fireEvent.click(amendBox);
    expect(amendBox).not.toBeChecked();
    await fireEvent.keyDown(summary(), { key: "Enter", metaKey: true });
    await fireEvent.click(commitButton());
    expect(p.oncommit).not.toHaveBeenCalled();
  });

  it("resoudre-les-conflits CA-21: Amend keeps keyboard focus and its tooltip during a merge with no commit to amend", async () => {
    render(WorkingChanges, props({ merging: true, canAmend: false }));
    const amendBox = screen.getByRole("checkbox", { name: "Amend last commit" });
    expect(amendBox).not.toBeDisabled();
    expect(amendBox).toHaveAttribute("aria-disabled", "true");
    await expectTooltip(amendBox, "Merge in progress");
  });

  it("resoudre-les-conflits CA-21: without a merge Commit is not blocked by this reason", async () => {
    render(WorkingChanges, props());
    await fireEvent.input(summary(), { target: { value: "feat: normal" } });
    expect(screen.queryByText("Merge in progress")).toBeNull();
    expectActive(commitButton());
  });
});

describe("WorkingChanges conflicts", () => {
  const conflicted: WorkingTreeView = {
    unstaged: [
      { path: "lib/a.txt", status: "conflicted" },
      { path: "notes.txt", status: "added" },
    ],
    staged: [],
  };

  it("preparer-un-commit CA-21: a file in conflict is told by its icon, its tooltip and the word Conflict, not by colour alone", () => {
    render(WorkingChanges, props({ tree: conflicted }));
    const unstaged = screen.getByRole("list", { name: "Unstaged" });
    expect(rows(unstaged)).toEqual(["lib/a.txt Conflict", "notes.txt"]);
    const icon = within(unstaged).getAllByRole("img", { name: "Conflict" })[0];
    expect(icon).toHaveAttribute("title", "Conflict");
  });

  it("preparer-un-commit CA-21: the panel counts the files in conflict", () => {
    render(WorkingChanges, props({ tree: conflicted }));
    expect(screen.getByRole("status")).toHaveTextContent("1 file in conflict");
  });

  it("preparer-un-commit CA-21: without a conflict there is no conflict line", () => {
    render(WorkingChanges, props());
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText("Conflict")).toBeNull();
  });
});

describe("WorkingChanges", () => {
  it("preparer-un-commit CA-3: files are split in Unstaged · n and Staged · n, each with a status icon and its path", () => {
    render(WorkingChanges, props());
    const panel = screen.getByRole("region", { name: "Working changes" });
    expect(within(panel).getByRole("heading", { name: "Unstaged · 3" })).toBeInTheDocument();
    expect(within(panel).getByRole("heading", { name: "Staged · 1" })).toBeInTheDocument();
    expect(rows(within(panel).getByRole("list", { name: "Unstaged" }))).toEqual([
      "profile/inject.rs",
      "lib/ProfileBadge.svelte",
      "old.txt",
    ]);
    expect(rows(within(panel).getByRole("list", { name: "Staged" }))).toEqual(["git/command.rs"]);
  });

  it("preparer-un-commit CA-3: each status is a 16 px icon with a tooltip naming it, no letter, in Unstaged and in Staged", () => {
    const five: WorkingTreeView = {
      unstaged: [
        { path: "m.txt", status: "modified" },
        { path: "a.txt", status: "added" },
        { path: "d.txt", status: "deleted" },
        { path: "u.txt", status: "untracked" },
        { path: "c.txt", status: "conflicted" },
      ],
      staged: [{ path: "s.txt", status: "modified" }],
    };
    render(WorkingChanges, props({ tree: five }));
    const unstaged = screen.getByRole("list", { name: "Unstaged" });
    const names = ["Modified", "Added", "Deleted", "Untracked", "Conflict"];
    const icons = within(unstaged).getAllByRole("img");
    expect(icons.map((i) => i.getAttribute("title"))).toEqual(names);
    for (const icon of icons) {
      expect(icon.textContent?.trim()).toBe("");
      expect(icon.querySelector("svg")?.getAttribute("width")).toBe("16");
    }
    expect(
      within(screen.getByRole("list", { name: "Staged" })).getByRole("img", { name: "Modified" }),
    ).toHaveAttribute("title", "Modified");
  });

  it("preparer-un-commit CA-3: a staged rename shows the Renamed icon and the new path only, once", () => {
    const moved: WorkingTreeView = {
      unstaged: [],
      staged: [{ path: "docs/new.txt", oldPath: "old.txt", status: "renamed" }],
    };
    render(WorkingChanges, props({ tree: moved }));
    const staged = screen.getByRole("list", { name: "Staged" });
    expect(rows(staged)).toEqual(["docs/new.txt"]);
    expect(within(staged).getByRole("img", { name: "Renamed" })).toHaveAttribute(
      "title",
      "Renamed",
    );
    expect(screen.getByRole("heading", { name: "Staged · 1" })).toBeInTheDocument();
    expect(screen.queryByText(/old\.txt/)).toBeNull();
  });

  it("preparer-un-commit CA-5: Stage all and Unstage all report the click", async () => {
    const p = props();
    render(WorkingChanges, p);
    await fireEvent.click(screen.getByRole("button", { name: "Stage all" }));
    expect(p.onstageall).toHaveBeenCalledTimes(1);
    expect(p.onunstageall).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole("button", { name: "Unstage all" }));
    expect(p.onunstageall).toHaveBeenCalledTimes(1);
  });

  it("preparer-un-commit CA-5: each button is disabled when its side is empty", () => {
    const { unmount } = render(
      WorkingChanges,
      props({ tree: { unstaged: [], staged: tree.staged } }),
    );
    expect(screen.getByRole("button", { name: "Stage all" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Unstage all" })).toBeEnabled();
    unmount();
    render(WorkingChanges, props({ tree: { unstaged: tree.unstaged, staged: [] } }));
    expect(screen.getByRole("button", { name: "Stage all" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Unstage all" })).toBeDisabled();
  });

  it("preparer-un-commit CA-1: the title counts the changed files, a file on both sides once", () => {
    const { unmount } = render(WorkingChanges, props());
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      /^Working changes · 4 files$/,
    );
    unmount();
    const both: WorkingTreeView = {
      unstaged: [{ path: "a.txt", status: "modified" }],
      staged: [{ path: "a.txt", status: "modified" }],
    };
    render(WorkingChanges, props({ tree: both }));
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      /^Working changes · 1 file$/,
    );
  });

  it("preparer-un-commit CA-11: a clean tree titles the panel Working changes alone", () => {
    render(WorkingChanges, props({ tree: clean }));
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(/^Working changes$/);
  });

  it("preparer-un-commit CA-11: a clean tree says Working tree clean., with Commit disabled and no Stash here", () => {
    render(WorkingChanges, props({ tree: clean }));
    expect(screen.getByText("Working tree clean.")).toBeInTheDocument();
    expectInactive(screen.getByRole("button", { name: "Commit to feature/profiles" }));
    expect(screen.queryByRole("button", { name: "Stash" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Stage all" })).toBeNull();
    expect(screen.queryByText(/Unstaged/)).toBeNull();
  });

  it("preparer-un-commit CA-11: files are not listed as clean", () => {
    render(WorkingChanges, props());
    expect(screen.queryByText("Working tree clean.")).toBeNull();
  });

  it("preparer-un-commit CA-11: without a current branch, Commit is still shown disabled", () => {
    render(WorkingChanges, props({ tree: clean, branch: null }));
    expectInactive(screen.getByRole("button", { name: "Commit" }));
  });

  it("preparer-un-commit CA-12: Commit sends the summary and the description, then empties both fields", async () => {
    const p = props();
    render(WorkingChanges, p);
    await fireEvent.input(summary(), { target: { value: "feat: add badge" } });
    await fireEvent.input(description(), { target: { value: "Shows the profile." } });
    expectActive(commitButton());
    await fireEvent.click(commitButton());
    expect(p.oncommit).toHaveBeenCalledWith("feat: add badge", "Shows the profile.", false);
    await waitFor(() => expect(summary().value).toBe(""));
    expect(description().value).toBe("");
  });

  it("preparer-un-commit CA-33: a refused commit keeps the fields and shows no line in the panel (the Toast is emitted by the parent)", async () => {
    const p = props({
      oncommit: vi.fn(async () => {
        throw "hook failed\nraw output";
      }),
    });
    render(WorkingChanges, p);
    await fireEvent.input(summary(), { target: { value: "feat: x" } });
    await fireEvent.input(description(), { target: { value: "body kept" } });
    await fireEvent.click(commitButton());
    await waitFor(() => expect(p.oncommit).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expectActive(commitButton());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(/hook failed/)).toBeNull();
    expect(summary().value).toBe("feat: x");
    expect(description().value).toBe("body kept");
  });

  it("preparer-un-commit CA-13: Cmd+Enter in the summary or in the description commits like the button", async () => {
    const p = props();
    render(WorkingChanges, p);
    await fireEvent.input(summary(), { target: { value: "from summary" } });
    await fireEvent.keyDown(summary(), { key: "Enter", metaKey: true });
    expect(p.oncommit).toHaveBeenCalledTimes(1);
    expect(p.oncommit).toHaveBeenLastCalledWith("from summary", "", false);
    await waitFor(() => expect(summary().value).toBe(""));

    await fireEvent.input(summary(), { target: { value: "from description" } });
    await fireEvent.input(description(), { target: { value: "body" } });
    await fireEvent.keyDown(description(), { key: "Enter", metaKey: true });
    expect(p.oncommit).toHaveBeenCalledTimes(2);
    expect(p.oncommit).toHaveBeenLastCalledWith("from description", "body", false);
  });

  it.each(["windows", "linux"] as const)(
    "distribuer-et-mettre-a-jour CA-3: on %s Ctrl+Enter commits from Summary and Description, Cmd+Enter does nothing, the kbd reads Ctrl+↵",
    async (os) => {
      setOsForTests(os);
      const p = props();
      render(WorkingChanges, p);
      expect(commitButton().querySelector("kbd")).toHaveTextContent("Ctrl+↵");
      expect(document.body.textContent).not.toContain("⌘");
      await fireEvent.input(summary(), { target: { value: "from summary" } });
      await fireEvent.keyDown(summary(), { key: "Enter", metaKey: true });
      expect(p.oncommit).not.toHaveBeenCalled();
      await fireEvent.keyDown(summary(), { key: "Enter", ctrlKey: true });
      expect(p.oncommit).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(summary().value).toBe(""));
      await fireEvent.input(summary(), { target: { value: "again" } });
      await fireEvent.keyDown(description(), { key: "Enter", ctrlKey: true });
      expect(p.oncommit).toHaveBeenCalledTimes(2);
    },
  );

  it("distribuer-et-mettre-a-jour CA-3: on macOS Ctrl+Enter alone does not commit", async () => {
    setOsForTests("macos");
    const p = props();
    render(WorkingChanges, p);
    await fireEvent.input(summary(), { target: { value: "x" } });
    await fireEvent.keyDown(summary(), { key: "Enter", ctrlKey: true });
    expect(p.oncommit).not.toHaveBeenCalled();
  });

  it("preparer-un-commit CA-13: Enter alone does not commit, and Cmd+Enter does nothing while Commit is disabled", async () => {
    const p = props();
    render(WorkingChanges, p);
    await fireEvent.input(summary(), { target: { value: "x" } });
    await fireEvent.keyDown(summary(), { key: "Enter" });
    expect(p.oncommit).not.toHaveBeenCalled();
    await fireEvent.input(summary(), { target: { value: "" } });
    await fireEvent.keyDown(summary(), { key: "Enter", metaKey: true });
    expect(p.oncommit).not.toHaveBeenCalled();
  });

  it("preparer-un-commit CA-15: a matching identity shows « Identity matches profile Work » and the address under Commit", () => {
    render(WorkingChanges, props());
    const line = screen.getByText(/Identity matches profile Work/);
    expect(line).toHaveTextContent("Identity matches profile Work · jag@work-company.fr");
    expect(
      commitButton().compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("preparer-un-commit CA-15: without a matching identity, the line is not shown", () => {
    render(WorkingChanges, props({ identity: null }));
    expect(screen.queryByText(/Identity matches/)).toBeNull();
  });

  it("preparer-un-commit CA-22: staged files and an empty summary disable Commit with « Summary required », nothing is staged", async () => {
    const p = props();
    render(WorkingChanges, p);
    expectInactive(commitButton());
    await expectTooltip(commitButton(), "Summary required");
    expect(screen.queryByText("Summary required")).toBeNull();
    await fireEvent.click(commitButton());
    await fireEvent.keyDown(summary(), { key: "Enter", metaKey: true });
    expect(p.oncommit).not.toHaveBeenCalled();
    expect(p.onstageall).not.toHaveBeenCalled();
    await fireEvent.input(summary(), { target: { value: "   " } });
    expectInactive(commitButton());
    await expectTooltip(commitButton(), "Summary required");
  });

  it("preparer-un-commit CA-22: a summary and no staged file disable Commit with « No staged changes », nothing is staged", async () => {
    const p = props({ tree: { unstaged: tree.unstaged, staged: [] } });
    render(WorkingChanges, p);
    await fireEvent.input(summary(), { target: { value: "feat: x" } });
    expectInactive(commitButton());
    await expectTooltip(commitButton(), "No staged changes");
    expect(screen.queryByText("No staged changes")).toBeNull();
    expect(screen.queryByText("Summary required")).toBeNull();
    await fireEvent.keyDown(summary(), { key: "Enter", metaKey: true });
    expect(p.oncommit).not.toHaveBeenCalled();
    expect(p.onstageall).not.toHaveBeenCalled();
  });

  it("preparer-un-commit CA-23: checking Amend fills the fields with the last message, editable; unchecking restores the draft as typed", async () => {
    const p = props();
    render(WorkingChanges, p);
    await fireEvent.input(summary(), { target: { value: "my draft" } });
    await fireEvent.input(description(), { target: { value: "line one\n\n  line two  " } });
    await fireEvent.click(screen.getByRole("checkbox", { name: "Amend last commit" }));
    await waitFor(() => expect(summary().value).toBe("Add keep"));
    expect(description().value).toBe("The last body.");
    await fireEvent.input(summary(), { target: { value: "Add keep, edited" } });
    expect(summary().value).toBe("Add keep, edited");
    await fireEvent.click(screen.getByRole("checkbox", { name: "Amend last commit" }));
    expect(summary().value).toBe("my draft");
    expect(description().value).toBe("line one\n\n  line two  ");
  });

  it("preparer-un-commit CA-16: with Amend checked, Commit asks for an amend and unchecks the box", async () => {
    const p = props();
    render(WorkingChanges, p);
    await fireEvent.click(screen.getByRole("checkbox", { name: "Amend last commit" }));
    await waitFor(() => expect(summary().value).toBe("Add keep"));
    await fireEvent.click(commitButton());
    expect(p.oncommit).toHaveBeenCalledWith("Add keep", "The last body.", true);
    await waitFor(() => expect(summary().value).toBe(""));
    expect(screen.getByRole("checkbox", { name: "Amend last commit" })).not.toBeChecked();
  });

  it("preparer-un-commit CA-16: Amend is inactive without a commit to amend", async () => {
    render(WorkingChanges, props({ canAmend: false }));
    const box = screen.getByRole("checkbox", { name: "Amend last commit" });
    expect(box).toHaveAttribute("aria-disabled", "true");
    await fireEvent.click(box);
    expect(box).not.toBeChecked();
  });

  const row = (setting: string, profile: string, local: string | null, differs: boolean) => ({
    setting,
    profile,
    local,
    differs,
  });
  const blocked = (
    rows = [row("user.email", "jag@work-company.fr", "jag@personal.dev", true)],
  ) => ({
    profileName: "Work",
    rows: [
      ...rows,
      row("user.name", "Jag", "Jag", false),
      row("core.sshCommand", "ssh -i k", "ssh -i k", false),
    ],
  });

  it("proteger-l-identite CA-15: the blocked block comes before the Commit button", () => {
    render(WorkingChanges, props({ blocked: blocked(), onfix: vi.fn(async () => {}) }));
    const title = screen.getByText("Identity does not match profile Work.");
    const commit = screen.getByRole("button", { name: /^Commit/ });
    expect(title.compareDocumentPosition(commit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("proteger-l-identite CA-15: a differing value shows the blocked state with its Expected and Found lines, Fix repository identity, and no identity line", () => {
    render(WorkingChanges, props({ blocked: blocked(), onfix: vi.fn(async () => {}) }));
    const panel = screen.getByRole("region", { name: "Working changes" });
    expect(within(panel).getByText("Identity does not match profile Work.")).toBeInTheDocument();
    expect(
      within(panel)
        .getAllByText(/^Expected: /)
        .map((e) => e.textContent),
    ).toEqual(["Expected: jag@work-company.fr"]);
    expect(
      within(panel)
        .getAllByText(/^Found in \.git\/config: /)
        .map((e) => e.textContent),
    ).toEqual(["Found in .git/config: jag@personal.dev"]);
    expect(
      within(panel).getByRole("button", { name: "Fix repository identity" }),
    ).toBeInTheDocument();
    expect(within(panel).queryByText(/Identity matches profile/)).toBeNull();
  });

  it("proteger-l-identite CA-15: several differing values give one Expected and one Found line each; an absent local value is not set", () => {
    render(
      WorkingChanges,
      props({
        blocked: blocked([
          row("user.email", "jag@work-company.fr", "jag@personal.dev", true),
          row("signing", "on (profile SSH key)", null, true),
        ]),
        onfix: vi.fn(async () => {}),
      }),
    );
    expect(screen.getAllByText(/^Expected: /).map((e) => e.textContent)).toEqual([
      "Expected: jag@work-company.fr",
      "Expected: on (profile SSH key)",
    ]);
    expect(screen.getAllByText(/^Found in \.git\/config: /).map((e) => e.textContent)).toEqual([
      "Found in .git/config: jag@personal.dev",
      "Found in .git/config: (not set)",
    ]);
  });

  it("proteger-l-identite CA-15: Commit is disabled with the tooltip, ⌘↵ and Amend create nothing and ⌘↵ emits an error Toast without Details", async () => {
    resetToasts();
    const p = props({ blocked: blocked(), onfix: vi.fn(async () => {}) });
    render(WorkingChanges, p);
    await fireEvent.input(summary(), { target: { value: "feat: blocked" } });
    expectInactive(commitButton());
    await expectTooltip(commitButton(), "Identity does not match profile Work.");
    expect(toastState.items).toEqual([]);
    await fireEvent.keyDown(summary(), { key: "Enter", metaKey: true });
    expect(toastState.items).toEqual([
      expect.objectContaining({
        variant: "error",
        text: "Identity does not match profile Work.",
        details: undefined,
      }),
    ]);
    await fireEvent.click(screen.getByRole("checkbox", { name: "Amend last commit" }));
    await waitFor(() => expect(summary().value).toBe("Add keep"));
    await fireEvent.keyDown(summary(), { key: "Enter", metaKey: true });
    await fireEvent.click(commitButton());
    expect(p.oncommit).not.toHaveBeenCalled();
    // Un clic sur le bouton atténué n'émet rien de plus : le refus au clavier seul est un `Toast`.
    expect(toastState.items).toHaveLength(1);
    expect(toastState.items[0].count).toBe(2);
    expect(summary().value).toBe("Add keep");
    resetToasts();
  });

  it("proteger-l-identite CA-18: clicking Fix repository identity asks the fix once", async () => {
    const onfix = vi.fn(async () => {});
    render(WorkingChanges, props({ blocked: blocked(), onfix }));
    await fireEvent.click(screen.getByRole("button", { name: "Fix repository identity" }));
    expect(onfix).toHaveBeenCalledTimes(1);
  });

  it("proteger-l-identite CA-30: a refused fix is an error Toast (Details only for Git), no line in the screen, and Commit stays disabled", async () => {
    resetToasts();
    const onfix = vi
      .fn()
      .mockRejectedValueOnce("user.email could not be written: Permission denied")
      .mockRejectedValueOnce("Git failed.\nfatal: could not lock config file");
    render(WorkingChanges, props({ blocked: blocked(), onfix }));
    await fireEvent.click(screen.getByRole("button", { name: "Fix repository identity" }));
    await waitFor(() => expect(toastState.items).toHaveLength(1));
    expect(toastState.items[0]).toEqual(
      expect.objectContaining({
        variant: "error",
        text: "user.email could not be written: Permission denied",
        details: undefined,
      }),
    );
    await fireEvent.click(screen.getByRole("button", { name: "Fix repository identity" }));
    await waitFor(() => expect(toastState.items).toHaveLength(2));
    expect(toastState.items[1]).toEqual(
      expect.objectContaining({
        text: "Git failed.",
        details: "fatal: could not lock config file",
      }),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expectInactive(commitButton());
    resetToasts();
  });

  it("proteger-l-identite CA-31: a successful fix emits no Toast", async () => {
    resetToasts();
    render(WorkingChanges, props({ blocked: blocked(), onfix: vi.fn(async () => {}) }));
    await fireEvent.click(screen.getByRole("button", { name: "Fix repository identity" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Fix repository identity" })).not.toBeDisabled(),
    );
    expect(toastState.items).toEqual([]);
  });

  it("proteger-l-identite CA-13: without profile Commit is disabled with the tooltip « No profile », ⌘↵ emits an error Toast, Amend creates nothing", async () => {
    resetToasts();
    const p = props({ noProfile: true, identity: null });
    render(WorkingChanges, p);
    await fireEvent.input(summary(), { target: { value: "feat: no profile" } });
    expectInactive(commitButton());
    await fireEvent.focus(commitButton());
    expect(screen.getByRole("tooltip")).toHaveTextContent("No profile");
    await fireEvent.blur(commitButton());
    await fireEvent.keyDown(summary(), { key: "Enter", metaKey: true });
    expect(toastState.items).toEqual([
      expect.objectContaining({ variant: "error", text: "No profile", details: undefined }),
    ]);
    resetToasts();
    await fireEvent.click(screen.getByRole("checkbox", { name: "Amend last commit" }));
    await waitFor(() => expect(summary().value).toBe("Add keep"));
    await fireEvent.keyDown(summary(), { key: "Enter", metaKey: true });
    await fireEvent.click(commitButton());
    expect(p.oncommit).not.toHaveBeenCalled();
  });
});

describe("WorkingChanges Description bornée à 8 lignes (S-98)", () => {
  it("preparer-un-commit CA-35: the height follows the typed lines up to 160 px, the 20 lines are committed", async () => {
    const spy = vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get");
    try {
      spy.mockReturnValue(60);
      const p = props();
      render(WorkingChanges, p);
      const twenty = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join("\n");
      await fireEvent.input(summary(), { target: { value: "feat: long" } });
      await fireEvent.input(description(), { target: { value: "a\nb\nc" } });
      expect(description().style.height).toBe("60px");
      spy.mockReturnValue(1000);
      await fireEvent.input(description(), { target: { value: twenty } });
      expect(description().style.height).toBe("160px");
      expect(description().value).toBe(twenty);
      await fireEvent.click(commitButton());
      expect(p.oncommit).toHaveBeenCalledWith("feat: long", twenty, false);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("WorkingChanges gitmoji", () => {
  it("preparer-un-commit CA-53: Summary and Description keep the raw text, typed or loaded by Amend, and commit it", async () => {
    const p = props({ onloadlast: vi.fn(async () => ":bug: fix it\n\nSee :memo: too.\n") });
    render(WorkingChanges, p);
    await fireEvent.input(summary(), { target: { value: ":art: tidy" } });
    expect(summary()).toHaveValue(":art: tidy");
    await fireEvent.click(screen.getByRole("checkbox", { name: "Amend last commit" }));
    await waitFor(() => expect(summary()).toHaveValue(":bug: fix it"));
    expect(description()).toHaveValue("See :memo: too.");
    await fireEvent.keyDown(summary(), { key: "Enter", metaKey: true });
    await waitFor(() =>
      expect(p.oncommit).toHaveBeenCalledWith(":bug: fix it", "See :memo: too.", true),
    );
  });
});
