import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setOsForTests } from "../modifier";
import { resetToasts, toastState } from "../toasts.svelte";

afterEach(() => setOsForTests(null));
import CommitDetail from "./CommitDetail.svelte";
import type { CommitDetailView, RefView } from "../bindings";

const detail: CommitDetailView = {
  id: "a3f9c21".padEnd(40, "0"),
  message: "Rework files\n\nSplit the parser in two modules.\n",
  author: "Alice Martin",
  email: "alice@example.com",
  timestamp: 1705482000,
  signed: false,
  parents: ["b".repeat(40)],
  files: [
    { path: "src/file.txt", status: "modified" },
    { path: "new.txt", status: "added" },
    { path: "main.txt", status: "deleted" },
  ],
};

describe("CommitDetail pendant une opération ou avec une identité bloquée", () => {
  const branchRef: RefView = {
    name: "main",
    kind: "branch",
    target: detail.id,
    current: false,
    upstream: null,
    ahead: 0,
    behind: 0,
  };

  /** Bouton atténué (`aria-disabled`, jamais `disabled`), sans texte ni `title`, raison en infobulle au survol et au focus. */
  async function expectTip(name: string, reason: string) {
    const button = screen.getByRole("button", { name });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(button).not.toHaveAttribute("title");
    expect(button).not.toHaveTextContent(reason);
    await fireEvent.click(button);
    expect(screen.queryByRole("tooltip")).toBeNull();
    await fireEvent.mouseEnter(button.parentElement as HTMLElement);
    expect(screen.getByRole("tooltip")).toHaveTextContent(reason);
    expect(button).toHaveAttribute("aria-describedby", screen.getByRole("tooltip").id);
    await fireEvent.mouseLeave(button.parentElement as HTMLElement);
    expect(screen.queryByRole("tooltip")).toBeNull();
    await fireEvent.focus(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent(reason);
    await fireEvent.blur(button);
  }

  it("resoudre-les-conflits CA-16: Checkout and Create branch here are disabled with the reason, Cherry-pick and Revert without one, nothing runs", async () => {
    const p = {
      detail,
      refs: [branchRef],
      operationBlocked: true,
      oncheckout: vi.fn(),
      oncreatebranch: vi.fn(),
      oncherrypick: vi.fn(),
      onrevert: vi.fn(),
    };
    render(CommitDetail, p);
    for (const name of ["Checkout", "Create branch here"]) {
      const button = screen.getByRole("button", { name });
      expect(button).toHaveAttribute("aria-disabled", "true");
      expect(button).not.toBeDisabled();
      expect(button).not.toHaveAttribute("title");
      expect(button).not.toHaveTextContent("Operation in progress.");
      await fireEvent.click(button);
      expect(screen.queryByRole("tooltip")).toBeNull();
      await fireEvent.mouseEnter(button.parentElement as HTMLElement);
      expect(screen.getByRole("tooltip")).toHaveTextContent("Operation in progress.");
      expect(button).toHaveAttribute("aria-describedby", screen.getByRole("tooltip").id);
      await fireEvent.mouseLeave(button.parentElement as HTMLElement);
      expect(screen.queryByRole("tooltip")).toBeNull();
      await fireEvent.focus(button);
      expect(screen.getByRole("tooltip")).toHaveTextContent("Operation in progress.");
      await fireEvent.blur(button);
    }
    for (const name of ["Cherry-pick", "Revert"]) {
      const button = screen.getByRole("button", { name });
      expect(button).toBeDisabled();
      expect(button).not.toHaveAttribute("title");
      await fireEvent.click(button);
    }
    expect(p.oncheckout).not.toHaveBeenCalled();
    expect(p.oncreatebranch).not.toHaveBeenCalled();
    expect(p.oncherrypick).not.toHaveBeenCalled();
    expect(p.onrevert).not.toHaveBeenCalled();
  });

  it("revenir-en-arriere CA-9: without a current branch Cherry-pick and Revert are disabled with « No current branch. », Checkout stays", async () => {
    const p = {
      detail,
      refs: [branchRef],
      noBranch: true,
      oncheckout: vi.fn(),
      oncherrypick: vi.fn(),
      onrevert: vi.fn(),
    };
    render(CommitDetail, p);
    for (const name of ["Cherry-pick", "Revert"]) {
      await expectTip(name, "No current branch.");
    }
    expect(screen.getByRole("button", { name: "Checkout" })).toBeEnabled();
    expect(p.oncherrypick).not.toHaveBeenCalled();
    expect(p.onrevert).not.toHaveBeenCalled();
  });

  it("revenir-en-arriere CA-20: a merge commit disables Cherry-pick and Revert with the merge reason, the other buttons stay", async () => {
    const p = {
      detail: { ...detail, parents: ["b".repeat(40), "c".repeat(40)] },
      refs: [branchRef],
      oncreatebranch: vi.fn(),
      oncherrypick: vi.fn(),
      onrevert: vi.fn(),
    };
    render(CommitDetail, p);
    for (const name of ["Cherry-pick", "Revert"]) {
      await expectTip(name, "Merge commits cannot be cherry-picked or reverted.");
    }
    expect(screen.getByRole("button", { name: "Create branch here" })).toBeEnabled();
    expect(p.oncherrypick).not.toHaveBeenCalled();
    expect(p.onrevert).not.toHaveBeenCalled();
  });

  it("proteger-l-identite CA-16: Cherry-pick and Revert stay enabled, no title nor tooltip, a click reaches the parent which refuses", async () => {
    for (let round = 0; round < 2; round += 1) {
      const p = {
        detail,
        refs: [branchRef],
        oncheckout: vi.fn(),
        oncreatebranch: vi.fn(),
        oncherrypick: vi.fn(),
        onrevert: vi.fn(),
      };
      const { unmount } = render(CommitDetail, p);
      for (const name of ["Cherry-pick", "Revert"]) {
        const button = screen.getByRole("button", { name });
        expect(button).toBeEnabled();
        expect(button).not.toHaveAttribute("title");
        expect(button).not.toHaveAttribute("aria-disabled");
        await fireEvent.click(button);
      }
      expect(p.oncherrypick).toHaveBeenCalledWith(detail.id);
      expect(p.onrevert).toHaveBeenCalledWith(detail.id);
      await fireEvent.click(screen.getByRole("button", { name: "Checkout" }));
      await fireEvent.click(screen.getByRole("button", { name: "Create branch here" }));
      expect(p.oncheckout).toHaveBeenCalledWith("main");
      expect(p.oncreatebranch).toHaveBeenCalledWith(detail.id);
      unmount();
    }
  });

  it("resoudre-les-conflits CA-16: without an operation nor identity block all four run", async () => {
    const p = {
      detail,
      refs: [branchRef],
      oncheckout: vi.fn(),
      oncherrypick: vi.fn(),
      onrevert: vi.fn(),
    };
    render(CommitDetail, p);
    await fireEvent.click(screen.getByRole("button", { name: "Cherry-pick" }));
    await fireEvent.click(screen.getByRole("button", { name: "Revert" }));
    expect(p.oncherrypick).toHaveBeenCalledWith(detail.id);
    expect(p.onrevert).toHaveBeenCalledWith(detail.id);
  });
});

describe("CommitDetail", () => {
  it("explorer-l-historique CA-24: shows message, author, date, full SHA, signature and files with a status icon", () => {
    render(CommitDetail, { detail });
    const panel = screen.getByRole("region", { name: "Commit detail" });
    expect(panel).toHaveAttribute("data-variant", "commit");
    expect(within(panel).getByRole("heading", { name: "Rework files" })).toBeInTheDocument();
    expect(panel).toHaveTextContent("Split the parser in two modules.");
    expect(panel).toHaveTextContent("Alice Martin");
    expect(panel).toHaveTextContent("alice@example.com");
    expect(panel).toHaveTextContent(detail.id);
    expect(panel).toHaveTextContent("Not signed");
    expect(panel.querySelector("time")).not.toBeNull();
    const files = within(panel).getAllByRole("listitem");
    expect(files.map((f) => f.textContent?.replace(/\s+/g, " ").trim())).toEqual([
      "src/file.txt",
      "new.txt",
      "main.txt",
    ]);
  });

  it("explorer-l-historique CA-24: each file has a 16 px status icon with a tooltip naming it, and no letter M, A, D or R", () => {
    const renamed = {
      ...detail,
      files: [...detail.files, { path: "moved.txt", status: "renamed" }],
    };
    render(CommitDetail, { detail: renamed as unknown as typeof detail });
    const panel = screen.getByRole("region", { name: "Commit detail" });
    const icons = within(panel).getAllByRole("img");
    expect(icons.map((i) => i.getAttribute("title"))).toEqual([
      "Modified",
      "Added",
      "Deleted",
      "Renamed",
    ]);
    for (const icon of icons) {
      expect(icon.textContent?.trim()).toBe("");
      expect(icon.querySelector("svg")?.getAttribute("width")).toBe("16");
    }
  });

  it("explorer-l-historique CA-24: a renamed file is listed once, under its new path only, with the Renamed icon", () => {
    const moved = {
      ...detail,
      files: [{ path: "docs/notes.txt", oldPath: "notes.txt", status: "renamed" as const }],
    };
    render(CommitDetail, { detail: moved });
    const panel = screen.getByRole("region", { name: "Commit detail" });
    const files = within(panel).getAllByRole("listitem");
    expect(files.map((f) => f.textContent?.replace(/\s+/g, " ").trim())).toEqual([
      "docs/notes.txt",
    ]);
    expect(within(panel).getByRole("img", { name: "Renamed" })).toHaveAttribute("title", "Renamed");
    expect(panel).not.toHaveTextContent("notes.txt →");
  });

  it("explorer-l-historique CA-26: a click on a file asks to open its diff by its rank in the list", async () => {
    const onopenfile = vi.fn();
    render(CommitDetail, { detail, onopenfile });
    await fireEvent.click(screen.getByRole("button", { name: /new\.txt/ }));
    expect(onopenfile).toHaveBeenCalledWith(1);
  });

  it("explorer-l-historique CA-24: a commit with a signature reads Signed", () => {
    render(CommitDetail, { detail: { ...detail, signed: true } });
    expect(screen.getByText("Signed")).toBeInTheDocument();
    expect(screen.queryByText("Not signed")).toBeNull();
  });

  it("explorer-l-historique CA-25: a commit with two parents gets the merge variant", () => {
    render(CommitDetail, {
      detail: {
        ...detail,
        message: "Merge feature/profiles\n",
        parents: ["b".repeat(40), "c".repeat(40)],
      },
    });
    const panel = screen.getByRole("region", { name: "Commit detail" });
    expect(panel).toHaveAttribute("data-variant", "merge");
    expect(panel).toHaveTextContent("Merge commit");
    expect(panel).toHaveTextContent("against first parent bbbbbbb");
    expect(panel).toHaveTextContent("ccccccc");
  });

  it("explorer-l-historique CA-25: an ordinary commit does not get the merge variant", () => {
    render(CommitDetail, { detail });
    expect(screen.queryByText("Merge commit")).toBeNull();
  });
});

const ref = (name: string, kind: RefView["kind"], target = detail.id): RefView => ({
  name,
  kind,
  target,
  current: false,
  upstream: null,
  ahead: 0,
  behind: 0,
});

describe("CommitDetail Checkout and Create branch here", () => {
  it("gerer-les-branches CA-7: a commit with one local branch gets a Checkout that checks it out at once", async () => {
    const oncheckout = vi.fn();
    render(CommitDetail, {
      detail,
      refs: [ref("feature/profiles", "branch"), ref("v1.0.0", "tag")],
      oncheckout,
    });
    await fireEvent.click(screen.getByRole("button", { name: "Checkout" }));
    expect(oncheckout).toHaveBeenCalledTimes(1);
    expect(oncheckout).toHaveBeenCalledWith("feature/profiles");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("gerer-les-branches CA-7: with two local branches, Checkout opens a menu listing them and checks out only after the choice", async () => {
    const oncheckout = vi.fn();
    render(CommitDetail, {
      detail,
      refs: [ref("feature/profiles", "branch"), ref("fix/graph", "branch")],
      oncheckout,
    });
    await fireEvent.click(screen.getByRole("button", { name: "Checkout" }));
    expect(oncheckout).not.toHaveBeenCalled();
    const menu = screen.getByRole("menu", { name: "Checkout" });
    const items = within(menu).getAllByRole("menuitem");
    expect(items.map((i) => i.textContent?.trim())).toEqual(["feature/profiles", "fix/graph"]);
    await fireEvent.click(items[1]);
    expect(oncheckout).toHaveBeenCalledTimes(1);
    expect(oncheckout).toHaveBeenCalledWith("fix/graph");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("gerer-les-branches CA-20: an open Checkout menu closes when an operation starts, and no checkout runs", async () => {
    const oncheckout = vi.fn();
    const { rerender } = render(CommitDetail, {
      detail,
      refs: [ref("feature/profiles", "branch"), ref("fix/graph", "branch")],
      oncheckout,
    });
    await fireEvent.click(screen.getByRole("button", { name: "Checkout" }));
    expect(screen.getByRole("menu", { name: "Checkout" })).toBeInTheDocument();
    await rerender({ operationBlocked: true });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: "Checkout" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(oncheckout).not.toHaveBeenCalled();
  });

  it("gerer-les-branches CA-7: the menu of choice works with the keyboard (arrows, Enter) and Escape closes it without checkout", async () => {
    const oncheckout = vi.fn();
    render(CommitDetail, {
      detail,
      refs: [ref("feature/profiles", "branch"), ref("fix/graph", "branch")],
      oncheckout,
    });
    const button = screen.getByRole("button", { name: "Checkout" });
    await fireEvent.click(button);
    const items = screen.getAllByRole("menuitem");
    expect(items[0]).toHaveFocus();
    await fireEvent.keyDown(items[0], { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(button).toHaveFocus();
    expect(oncheckout).not.toHaveBeenCalled();
    await fireEvent.click(button);
    await fireEvent.keyDown(screen.getAllByRole("menuitem")[0], { key: "ArrowDown" });
    expect(screen.getAllByRole("menuitem")[1]).toHaveFocus();
    await fireEvent.click(document.activeElement as HTMLElement);
    expect(oncheckout).toHaveBeenCalledWith("fix/graph");
  });

  it("gerer-les-branches CA-7: a commit that only carries an origin/… checks out that origin/… branch", async () => {
    const oncheckout = vi.fn();
    render(CommitDetail, { detail, refs: [ref("origin/spike/gix", "remote")], oncheckout });
    await fireEvent.click(screen.getByRole("button", { name: "Checkout" }));
    expect(oncheckout).toHaveBeenCalledWith("origin/spike/gix");
  });

  it("gerer-les-branches CA-7: a commit without branch has no Checkout (tags and stashes do not count) but offers Create branch here", async () => {
    const oncreatebranch = vi.fn();
    render(CommitDetail, {
      detail,
      refs: [ref("v1.0.0", "tag"), ref("stash@{0}", "stash")],
      oncreatebranch,
    });
    expect(screen.queryByRole("button", { name: "Checkout" })).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: "Create branch here" }));
    expect(oncreatebranch).toHaveBeenCalledWith(detail.id);
  });

  it("gerer-les-branches CA-9: Create branch here is offered next to Checkout and asks for the branch on this commit", async () => {
    const oncreatebranch = vi.fn();
    render(CommitDetail, { detail, refs: [ref("main", "branch")], oncreatebranch });
    expect(screen.getByRole("button", { name: "Checkout" })).toBeInTheDocument();
    await fireEvent.click(screen.getByRole("button", { name: "Create branch here" }));
    expect(oncreatebranch).toHaveBeenCalledTimes(1);
    expect(oncreatebranch).toHaveBeenCalledWith(detail.id);
  });
});

describe("CommitDetail Cherry-pick and Revert", () => {
  it("revenir-en-arriere CA-1: the detail offers Cherry-pick and Revert, with or without a branch on the commit", () => {
    for (const refs of [[], [ref("main", "branch")]]) {
      const { unmount } = render(CommitDetail, { detail, refs });
      expect(screen.getByRole("button", { name: "Cherry-pick" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Revert" })).toBeEnabled();
      unmount();
    }
  });

  it("revenir-en-arriere CA-2 and CA-3: each button calls its callback once with the full SHA, at once", async () => {
    const oncherrypick = vi.fn();
    const onrevert = vi.fn();
    render(CommitDetail, { detail, oncherrypick, onrevert });
    await fireEvent.click(screen.getByRole("button", { name: "Cherry-pick" }));
    expect(oncherrypick).toHaveBeenCalledTimes(1);
    expect(oncherrypick).toHaveBeenCalledWith(detail.id);
    expect(onrevert).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole("button", { name: "Revert" }));
    expect(onrevert).toHaveBeenCalledTimes(1);
    expect(onrevert).toHaveBeenCalledWith(detail.id);
    expect(oncherrypick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("CommitDetail amend of the last commit message", () => {
  const form = (props: Record<string, unknown> = {}) =>
    render(CommitDetail, { detail, editable: true, onamend: vi.fn(async () => {}), ...props });
  const amendButton = () => screen.getByRole("button", { name: /^Amend a3f9c21/ });

  it("preparer-un-commit CA-27: Summary and Description are pre-filled and Amend is disabled, with no Commit button", () => {
    form();
    expect((screen.getByLabelText("Summary") as HTMLInputElement).value).toBe("Rework files");
    expect((screen.getByLabelText("Description") as HTMLTextAreaElement).value).toBe(
      "Split the parser in two modules.",
    );
    expect(amendButton()).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByRole("button", { name: /^Commit/ })).toBeNull();
  });

  it("preparer-un-commit CA-27: a changed message enables Amend, the original message disables it again", async () => {
    form();
    const summary = screen.getByLabelText("Summary");
    await fireEvent.input(summary, { target: { value: "Rework the files" } });
    expect(amendButton()).toHaveAttribute("aria-disabled", "false");
    await fireEvent.input(summary, { target: { value: "Rework files" } });
    expect(amendButton()).toHaveAttribute("aria-disabled", "true");
    await fireEvent.input(screen.getByLabelText("Description"), { target: { value: "More." } });
    expect(amendButton()).toHaveAttribute("aria-disabled", "false");
  });

  it("preparer-un-commit CA-27: an empty Summary disables Amend with the tooltip Summary required and no line", async () => {
    const onamend = vi.fn(async () => {});
    form({ onamend });
    await fireEvent.input(screen.getByLabelText("Summary"), { target: { value: "  " } });
    expect(amendButton()).toHaveAttribute("aria-disabled", "true");
    expect(amendButton()).not.toBeDisabled();
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(screen.queryByText("Summary required")).toBeNull();
    await fireEvent.focus(amendButton());
    expect(screen.getByRole("tooltip")).toHaveTextContent("Summary required");
    expect(amendButton()).toHaveAccessibleDescription("Summary required");
    await fireEvent.blur(amendButton());
    expect(screen.queryByRole("tooltip")).toBeNull();
    await fireEvent.mouseEnter(amendButton().parentElement as HTMLElement);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Summary required");
    expect(document.querySelector(".reason")).toBeNull();
    await fireEvent.click(amendButton());
    expect(onamend).not.toHaveBeenCalled();
  });

  it("preparer-un-commit CA-27: an unchanged message disables Amend without any tooltip", async () => {
    form();
    expect(amendButton()).toHaveAttribute("aria-disabled", "true");
    await fireEvent.focus(amendButton());
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("preparer-un-commit CA-33: a refused amend shows no line and keeps the typed message", async () => {
    const onamend = vi.fn(async () => {
      throw "hook failed\nraw";
    });
    form({ onamend });
    await fireEvent.input(screen.getByLabelText("Summary"), { target: { value: "Reworded" } });
    await fireEvent.click(amendButton());
    expect(onamend).toHaveBeenCalledTimes(1);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(/hook failed/)).toBeNull();
    expect((screen.getByLabelText("Summary") as HTMLInputElement).value).toBe("Reworded");
  });

  it("preparer-un-commit CA-27: without the editable variant there is no field and no Amend button", () => {
    render(CommitDetail, { detail });
    expect(screen.queryByLabelText("Summary")).toBeNull();
    expect(screen.queryByLabelText("Description")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Amend/ })).toBeNull();
  });

  it("preparer-un-commit CA-28: a click and Cmd+Enter in Summary or Description amend with the typed message", async () => {
    const onamend = vi.fn(async () => {});
    form({ onamend });
    const summary = screen.getByLabelText("Summary");
    await fireEvent.input(summary, { target: { value: "Reworded" } });
    await fireEvent.click(amendButton());
    expect(onamend).toHaveBeenLastCalledWith("Reworded", "Split the parser in two modules.");
    await fireEvent.keyDown(summary, { key: "Enter", metaKey: true });
    await fireEvent.keyDown(screen.getByLabelText("Description"), { key: "Enter", metaKey: true });
    expect(onamend).toHaveBeenCalledTimes(3);
  });

  it.each(["windows", "linux"] as const)(
    "distribuer-et-mettre-a-jour CA-3: on %s Ctrl+Enter amends from Summary and Description, Cmd+Enter does nothing, the kbd reads Ctrl+↵",
    async (os) => {
      setOsForTests(os);
      const onamend = vi.fn(async () => {});
      form({ onamend });
      expect(amendButton().querySelector("kbd")).toHaveTextContent("Ctrl+↵");
      expect(document.body.textContent).not.toContain("⌘");
      const summary = screen.getByLabelText("Summary");
      await fireEvent.input(summary, { target: { value: "Reworded" } });
      await fireEvent.keyDown(summary, { key: "Enter", metaKey: true });
      expect(onamend).not.toHaveBeenCalled();
      await fireEvent.keyDown(summary, { key: "Enter", ctrlKey: true });
      await fireEvent.keyDown(screen.getByLabelText("Description"), {
        key: "Enter",
        ctrlKey: true,
      });
      expect(onamend).toHaveBeenCalledTimes(2);
    },
  );

  it("distribuer-et-mettre-a-jour CA-3: on macOS Ctrl+Enter alone does not amend", async () => {
    setOsForTests("macos");
    const onamend = vi.fn(async () => {});
    form({ onamend });
    await fireEvent.input(screen.getByLabelText("Summary"), { target: { value: "Reworded" } });
    await fireEvent.keyDown(screen.getByLabelText("Summary"), { key: "Enter", ctrlKey: true });
    expect(onamend).not.toHaveBeenCalled();
  });

  it("preparer-un-commit CA-28: Cmd+Enter does nothing while Amend is disabled", async () => {
    const onamend = vi.fn(async () => {});
    form({ onamend });
    await fireEvent.keyDown(screen.getByLabelText("Summary"), { key: "Enter", metaKey: true });
    expect(onamend).not.toHaveBeenCalled();
  });

  it("preparer-un-commit CA-29: a conform identity is shown under Amend", () => {
    form({ identity: { profile: "Work", email: "alice@work.example" } });
    expect(screen.getByText("✓ Identity matches profile Work · alice@work.example")).toBeTruthy();
  });

  it("preparer-un-commit CA-29: a mismatch disables Amend even with a changed message, with a reason and the fix link but no Expected / Found", async () => {
    const onamend = vi.fn(async () => {});
    const onfix = vi.fn(async () => {});
    form({
      onamend,
      onfix,
      blocked: {
        profileName: "Work",
        rows: [{ setting: "user.email", profile: "a@work", local: "b@perso", differs: true }],
      },
    });
    const summary = screen.getByLabelText("Summary");
    await fireEvent.input(summary, { target: { value: "Reworded" } });
    expect(amendButton()).toHaveAttribute("aria-disabled", "true");
    await fireEvent.keyDown(summary, { key: "Enter", metaKey: true });
    expect(onamend).not.toHaveBeenCalled();
    expect(screen.getByText("Identity does not match profile Work.")).toBeTruthy();
    expect(screen.queryByText(/Expected/)).toBeNull();
    expect(screen.queryByText(/Found in/)).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: "Fix repository identity" }));
    expect(onfix).toHaveBeenCalledTimes(1);
  });

  it("preparer-un-commit CA-29: without profile Amend is disabled with No profile and no fix link", async () => {
    form({ noProfile: true });
    await fireEvent.input(screen.getByLabelText("Summary"), { target: { value: "Reworded" } });
    expect(amendButton()).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("No profile")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Fix repository identity" })).toBeNull();
  });

  it("preparer-un-commit CA-29: Amend has the identity tooltip on focus and hover, and Cmd+Enter in Summary and Description emits an error Toast without Details and keeps the message", async () => {
    resetToasts();
    const onamend = vi.fn(async () => {});
    form({ onamend, blocked: { profileName: "Work", rows: [] } });
    const summary = screen.getByLabelText("Summary") as HTMLInputElement;
    await fireEvent.input(summary, { target: { value: "Reworded" } });
    const button = amendButton();
    await fireEvent.focus(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Identity does not match profile Work.");
    expect(button).toHaveAccessibleDescription("Identity does not match profile Work.");
    await fireEvent.blur(button);
    await fireEvent.mouseEnter(button.parentElement as HTMLElement);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Identity does not match profile Work.");
    await fireEvent.mouseLeave(button.parentElement as HTMLElement);
    expect(toastState.items).toEqual([]);
    await fireEvent.click(button);
    expect(toastState.items).toEqual([]);

    await fireEvent.keyDown(summary, { key: "Enter", metaKey: true });
    expect(toastState.items).toEqual([
      expect.objectContaining({
        variant: "error",
        text: "Identity does not match profile Work.",
        details: undefined,
      }),
    ]);
    await fireEvent.keyDown(screen.getByLabelText("Description"), { key: "Enter", metaKey: true });
    expect(toastState.items).toHaveLength(1);
    expect(toastState.items[0].count).toBe(2);
    expect(onamend).not.toHaveBeenCalled();
    expect(summary.value).toBe("Reworded");
    resetToasts();
  });

  it("preparer-un-commit CA-29: without profile Amend has the tooltip No profile and Cmd+Enter emits an error Toast", async () => {
    resetToasts();
    form({ noProfile: true });
    const summary = screen.getByLabelText("Summary");
    await fireEvent.input(summary, { target: { value: "Reworded" } });
    await fireEvent.focus(amendButton());
    expect(screen.getByRole("tooltip")).toHaveTextContent("No profile");
    await fireEvent.keyDown(summary, { key: "Enter", metaKey: true });
    expect(toastState.items).toEqual([
      expect.objectContaining({ variant: "error", text: "No profile", details: undefined }),
    ]);
    resetToasts();
  });

  it("preparer-un-commit CA-29: Cmd+Enter refused for another reason than the identity emits no Toast", async () => {
    resetToasts();
    form({ identity: { profile: "Work", email: "alice@work.example" } });
    await fireEvent.keyDown(screen.getByLabelText("Summary"), { key: "Enter", metaKey: true });
    expect(toastState.items).toEqual([]);
  });

  it("proteger-l-identite CA-30: a failed Fix repository identity is an error Toast, no line, Details only for Git", async () => {
    resetToasts();
    const onfix = vi
      .fn()
      .mockRejectedValueOnce("No key.")
      .mockRejectedValueOnce("Git failed.\nfatal: lock");
    form({ onfix, blocked: { profileName: "Work", rows: [] } });
    await fireEvent.click(screen.getByRole("button", { name: "Fix repository identity" }));
    await vi.waitFor(() => expect(toastState.items).toHaveLength(1));
    expect(toastState.items[0]).toEqual(
      expect.objectContaining({ variant: "error", text: "No key.", details: undefined }),
    );
    await fireEvent.click(screen.getByRole("button", { name: "Fix repository identity" }));
    await vi.waitFor(() => expect(toastState.items).toHaveLength(2));
    expect(toastState.items[1]).toEqual(
      expect.objectContaining({ text: "Git failed.", details: "fatal: lock" }),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    resetToasts();
  });
});

describe("CommitDetail description bornée à 8 lignes (S-98)", () => {
  const twenty = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join("\n");
  const long: CommitDetailView = { ...detail, message: `Long\n\n${twenty}\n` };

  it("explorer-l-historique CA-52: the read description is capped at 160 px and scrolls inside", () => {
    render(CommitDetail, { detail: long });
    const body = document.querySelector(".body") as HTMLElement;
    expect(body.textContent).toBe(twenty);
    expect(body.style.maxHeight).toBe("160px");
    expect(body.style.overflowY).toBe("auto");
  });

  it("preparer-un-commit CA-35: the editable Description is fitted to its content, capped at 160 px, value kept", async () => {
    const spy = vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get");
    try {
      spy.mockReturnValue(1000);
      render(CommitDetail, { detail: long, editable: true, onamend: vi.fn(async () => {}) });
      const field = screen.getByLabelText("Description") as HTMLTextAreaElement;
      expect(field.value).toBe(twenty);
      expect(field.style.height).toBe("160px");
      spy.mockReturnValue(60);
      await fireEvent.input(field, { target: { value: "a\nb\nc" } });
      expect(field.style.height).toBe("60px");
      spy.mockReturnValue(1000);
      await fireEvent.input(field, { target: { value: twenty } });
      expect(field.style.height).toBe("160px");
      expect(field.value).toBe(twenty);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("CommitDetail gitmoji", () => {
  const coded = { ...detail, message: ":bug: fix the token check\n\nSee :memo: and `:bug:`.\n" };

  it("explorer-l-historique CA-70: the summary and the description read with emoji", () => {
    const { container } = render(CommitDetail, { detail: coded });
    expect(screen.getByRole("heading", { name: "🐛 fix the token check" })).toBeInTheDocument();
    expect(container.querySelector(".body")).toHaveTextContent("See 📝 and `:bug:`.");
  });

  it("preparer-un-commit CA-53: the Amend fields show and send the raw text", async () => {
    const onamend = vi.fn(async () => {});
    render(CommitDetail, { detail: coded, editable: true, onamend });
    expect(screen.getByLabelText("Summary")).toHaveValue(":bug: fix the token check");
    expect(screen.getByLabelText("Description")).toHaveValue("See :memo: and `:bug:`.");
    await fireEvent.input(screen.getByLabelText("Description"), { target: { value: "Shorter." } });
    await fireEvent.click(screen.getByRole("button", { name: /^Amend a3f9c21/ }));
    expect(onamend).toHaveBeenCalledWith(":bug: fix the token check", "Shorter.");
  });
});
