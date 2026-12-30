import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RebaseCommit, RebaseEnd } from "../rebasePlan";
import InteractiveRebase from "./InteractiveRebase.svelte";

const commit = (n: number, summary: string, body = ""): RebaseCommit => ({
  id: `${n}`.repeat(40),
  shortId: `${n}`.repeat(7),
  summary,
  message: body === "" ? `${summary}\n` : `${summary}\n\n${body}\n`,
  initials: "VO",
});

const commits = [
  commit(1, "Profile model", "Stores profiles."),
  commit(2, "wip ssh"),
  commit(3, "fix typo"),
  commit(4, "debug print"),
  commit(5, "signature"),
];

function open(extra = {}) {
  const props = {
    branch: "feature/profiles",
    base: "e92a6b3".padEnd(40, "0"),
    baseShort: "e92a6b3",
    commits,
    pushed: null,
    onstart: vi.fn(async (): Promise<RebaseEnd> => ({ conflict: false, produced: 5 })),
    onback: vi.fn(),
    ...extra,
  };
  return { ...render(InteractiveRebase, props), props };
}

const rows = () =>
  within(screen.getByRole("list", { name: "Commits to rebase" })).getAllByRole("listitem");
const rowOf = (summary: string) => rows().find((r) => r.textContent?.includes(summary))!;
const select = (summary: string) =>
  within(rowOf(summary)).getByRole("combobox") as HTMLSelectElement;
const pickButton = (summary: string) =>
  rowOf(summary).querySelector<HTMLButtonElement>("button.pick")!;
const order = () => rows().map((r) => r.querySelector("[data-summary]")?.textContent);
const actions = () =>
  rows().map((r) => (within(r).getByRole("combobox") as HTMLSelectElement).value);
const previewItems = (title: RegExp) =>
  within(screen.getByRole("region", { name: title }))
    .getAllByRole("listitem")
    .map((i) => i.textContent?.replace(/\s+/g, " ").trim());

async function press(summary: string, key: string, init: KeyboardEventInit = {}) {
  const target = pickButton(summary);
  target.focus();
  await fireEvent.keyDown(target, { key, ...init });
}

describe("InteractiveRebase identité", () => {
  it("proteger-l-identite CA-16: Start rebase stays enabled without identity tooltip; a refusal of the parent keeps the screen as it was", async () => {
    const { props } = open({
      onstart: vi.fn(async (): Promise<RebaseEnd> => ({ refused: true })),
    });
    const start = screen.getByRole("button", { name: "Start rebase" });
    expect(start).not.toHaveAttribute("aria-disabled");
    start.focus();
    expect(screen.queryByRole("tooltip")).toBeNull();
    await fireEvent.click(start);
    expect(props.onstart).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Rebase complete/)).toBeNull();
    expect(screen.getByRole("button", { name: "Start rebase" })).not.toHaveAttribute(
      "aria-disabled",
    );
  });

  it("proteger-l-identite CA-16: without an identity block Start rebase runs", async () => {
    const { props } = open();
    await fireEvent.click(screen.getByRole("button", { name: "Start rebase" }));
    expect(props.onstart).toHaveBeenCalledTimes(1);
  });
});

describe("InteractiveRebase", () => {
  it("nettoyer-une-branche CA-1: the title names the branch and the base, every commit is a pick, oldest first", () => {
    open();
    const title = screen.getByRole("heading", { level: 1 }).textContent ?? "";
    expect(title).toContain("feature/profiles");
    expect(title).toContain("e92a6b3");
    expect(order()).toEqual(commits.map((c) => c.summary));
    expect(actions()).toEqual(["pick", "pick", "pick", "pick", "pick"]);
    const first = rows()[0];
    expect(first.textContent).toContain("VO");
    expect(first.textContent).toContain("1111111");
  });

  it("nettoyer-une-branche CA-4: p r s f d on the selected row set its action, shown as text", async () => {
    open();
    for (const [key, action] of [
      ["r", "reword"],
      ["s", "squash"],
      ["f", "fixup"],
      ["d", "drop"],
      ["p", "pick"],
    ] as const) {
      await press("wip ssh", key);
      expect(select("wip ssh").value).toBe(action);
      // Lisible sans la couleur : le libellé de l'action est du texte affiché sur la ligne.
      expect(select("wip ssh").selectedOptions[0].textContent).toBe(action);
    }
    expect(actions()).toEqual(["pick", "pick", "pick", "pick", "pick"]);
  });

  it("nettoyer-une-branche CA-4: the action menu of a row changes its action", async () => {
    open();
    await fireEvent.change(select("fix typo"), { target: { value: "fixup" } });
    expect(actions()).toEqual(["pick", "pick", "fixup", "pick", "pick"]);
  });

  it("nettoyer-une-branche CA-4: a drop row has a struck-through summary, squash and fixup rows are indented", async () => {
    open();
    await press("debug print", "d");
    expect(rowOf("debug print").querySelector("s")?.textContent).toContain("debug print");
    expect(rowOf("wip ssh").querySelector("s")).toBeNull();
    await press("wip ssh", "s");
    await press("fix typo", "f");
    expect(rowOf("wip ssh").hasAttribute("data-indented")).toBe(true);
    expect(rowOf("fix typo").hasAttribute("data-indented")).toBe(true);
    expect(rowOf("Profile model").hasAttribute("data-indented")).toBe(false);
  });

  it("nettoyer-une-branche CA-4: the letter keys do nothing while a message field has the focus", async () => {
    open();
    await press("wip ssh", "r");
    const field = within(rowOf("wip ssh")).getByRole("textbox", { name: "New message" });
    field.focus();
    await fireEvent.keyDown(field, { key: "d" });
    expect(select("wip ssh").value).toBe("reword");
  });

  it("nettoyer-une-branche CA-5: a reword row shows « New message » filled with the original message, editable", async () => {
    open();
    expect(screen.queryByRole("textbox", { name: "New message" })).toBeNull();
    await press("Profile model", "r");
    const field = within(rowOf("Profile model")).getByRole("textbox", {
      name: "New message",
    }) as HTMLTextAreaElement;
    expect(field.value).toBe("Profile model\n\nStores profiles.");
    await fireEvent.input(field, { target: { value: "Profile model v2" } });
    expect(field.value).toBe("Profile model v2");
    expect(previewItems(/^After/)[0]).toContain("Profile model v2");
  });

  it("nettoyer-une-branche CA-5: with a squash, the combined messages follow the list order and stay editable", async () => {
    open();
    expect(screen.queryByRole("textbox", { name: "Combined message" })).toBeNull();
    await press("wip ssh", "s");
    await press("signature", "s");
    const fields = screen.getAllByRole("textbox", {
      name: "Combined message",
    }) as HTMLTextAreaElement[];
    expect(fields.map((f) => f.value)).toEqual([
      "Profile model\n\nStores profiles.\n\nwip ssh",
      "debug print\n\nsignature",
    ]);
    await fireEvent.input(fields[0], { target: { value: "One commit" } });
    expect(previewItems(/^After/)[0]).toContain("One commit");
  });

  const beforeItem = (summary: string) =>
    within(screen.getByRole("region", { name: /^Before/ }))
      .getAllByRole("listitem")
      .find((i) => i.textContent?.includes(summary))!;
  const afterItems = () =>
    within(screen.getByRole("region", { name: /^After/ })).getAllByRole("listitem");

  it("nettoyer-une-branche CA-20: every row exposes its action, and its Before commit carries the same one", async () => {
    open();
    expect(rowOf("wip ssh").getAttribute("data-action")).toBe("pick");
    expect(select("wip ssh").getAttribute("data-action")).toBe("pick");
    for (const [key, action] of [
      ["r", "reword"],
      ["s", "squash"],
      ["f", "fixup"],
      ["d", "drop"],
      ["p", "pick"],
    ] as const) {
      await press("wip ssh", key);
      expect(rowOf("wip ssh").getAttribute("data-action")).toBe(action);
      expect(select("wip ssh").getAttribute("data-action")).toBe(action);
      expect(beforeItem("wip ssh").getAttribute("data-action")).toBe(action);
    }
    await fireEvent.change(select("fix typo"), { target: { value: "fixup" } });
    expect(rowOf("fix typo").getAttribute("data-action")).toBe("fixup");
    expect(beforeItem("fix typo").getAttribute("data-action")).toBe("fixup");
    for (const item of afterItems()) expect(item.hasAttribute("data-action")).toBe(false);
  });

  it("nettoyer-une-branche CA-20: after a move and a Reset, Before keeps the bar of each row action", async () => {
    open();
    await press("wip ssh", "s");
    await press("fix typo", "d");
    await press("signature", "ArrowUp", { altKey: true });
    expect(beforeItem("wip ssh").getAttribute("data-action")).toBe("squash");
    expect(beforeItem("fix typo").getAttribute("data-action")).toBe("drop");
    expect(beforeItem("signature").getAttribute("data-action")).toBe("pick");
    await fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    for (const c of commits) expect(beforeItem(c.summary).getAttribute("data-action")).toBe("pick");
  });

  it("nettoyer-une-branche CA-20: the action stays readable without its color", async () => {
    open();
    await press("wip ssh", "s");
    await press("fix typo", "f");
    await press("debug print", "d");
    expect(select("wip ssh").selectedOptions[0].textContent).toBe("squash");
    expect(select("fix typo").selectedOptions[0].textContent).toBe("fixup");
    expect(rowOf("wip ssh").hasAttribute("data-indented")).toBe(true);
    expect(rowOf("fix typo").hasAttribute("data-indented")).toBe(true);
    expect(rowOf("debug print").querySelector("s")).not.toBeNull();
  });

  it("nettoyer-une-branche CA-6: Alt+ArrowUp and Alt+ArrowDown swap the row and keep it selected", async () => {
    open();
    await press("wip ssh", "ArrowUp", { altKey: true });
    expect(order().slice(0, 3)).toEqual(["wip ssh", "Profile model", "fix typo"]);
    expect(pickButton("wip ssh").getAttribute("aria-current")).toBe("true");
    await press("wip ssh", "ArrowDown", { altKey: true });
    expect(order()).toEqual(commits.map((c) => c.summary));
    expect(pickButton("wip ssh").getAttribute("aria-current")).toBe("true");
  });

  it("nettoyer-une-branche CA-6: the row buttons move it up and down and keep it selected", async () => {
    open();
    await fireEvent.click(pickButton("fix typo"));
    await fireEvent.click(within(rowOf("fix typo")).getByRole("button", { name: /Move .* up/ }));
    expect(order().slice(0, 3)).toEqual(["Profile model", "fix typo", "wip ssh"]);
    await fireEvent.click(within(rowOf("fix typo")).getByRole("button", { name: /Move .* down/ }));
    await fireEvent.click(within(rowOf("fix typo")).getByRole("button", { name: /Move .* down/ }));
    expect(order()).toEqual(["Profile model", "wip ssh", "debug print", "fix typo", "signature"]);
    expect(pickButton("fix typo").getAttribute("aria-current")).toBe("true");
  });

  it("nettoyer-une-branche CA-6: ArrowUp and ArrowDown alone move the selection, not the rows", async () => {
    open();
    await press("Profile model", "ArrowDown");
    expect(pickButton("wip ssh").getAttribute("aria-current")).toBe("true");
    expect(pickButton("Profile model").getAttribute("aria-current")).toBeNull();
    await press("wip ssh", "ArrowUp");
    expect(pickButton("Profile model").getAttribute("aria-current")).toBe("true");
    expect(order()).toEqual(commits.map((c) => c.summary));
  });

  it("nettoyer-une-branche CA-8: the preview follows every change, the base comes last", async () => {
    open();
    expect(screen.getByRole("heading", { name: "Before · 5 commits" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "After · 5 commits" })).toBeTruthy();
    await press("wip ssh", "s");
    await press("fix typo", "f");
    await press("debug print", "d");
    expect(screen.getByRole("heading", { name: "After · 2 commits" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Before · 5 commits" })).toBeTruthy();
    const before = previewItems(/^Before/);
    expect(before).toHaveLength(6);
    expect(before[5]).toContain("e92a6b3");
    const after = previewItems(/^After/);
    expect(after).toHaveLength(3);
    expect(after[0]).toContain("Profile model");
    expect(after[1]).toContain("signature");
    expect(after[2]).toContain("e92a6b3");
    await press("wip ssh", "ArrowDown", { altKey: true });
    expect(previewItems(/^After/)[0]).toContain("Profile model");
  });

  it("nettoyer-une-branche CA-10: Reset brings back the actions, the order and the messages of the opening", async () => {
    open();
    await press("Profile model", "r");
    await fireEvent.input(screen.getByRole("textbox", { name: "New message" }), {
      target: { value: "Changed" },
    });
    await press("wip ssh", "s");
    await press("signature", "ArrowUp", { altKey: true });
    await fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(order()).toEqual(commits.map((c) => c.summary));
    expect(actions()).toEqual(["pick", "pick", "pick", "pick", "pick"]);
    await press("Profile model", "r");
    expect(
      (screen.getByRole("textbox", { name: "New message" }) as HTMLTextAreaElement).value,
    ).toBe("Profile model\n\nStores profiles.");
  });

  it("nettoyer-une-branche CA-10: Cancel, Escape and Back to graph go back to History", async () => {
    const { props } = open();
    await fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(props.onback).toHaveBeenCalledTimes(1);
    await fireEvent.keyDown(window, { key: "Escape" });
    expect(props.onback).toHaveBeenCalledTimes(2);
    await fireEvent.click(screen.getByRole("button", { name: /Back to graph/ }));
    expect(props.onback).toHaveBeenCalledTimes(3);
  });

  const startButton = () =>
    screen.getByRole("button", { name: /Start rebase/ }) as HTMLButtonElement;

  const off = () => startButton().getAttribute("aria-disabled") === "true";
  const footerText = () => document.querySelector("footer")?.textContent ?? "";

  it("nettoyer-une-branche CA-7: Start rebase is dimmed with its reason as a tooltip when a squash is the first line, and active again once fixed", async () => {
    const { props } = open();
    expect(off()).toBe(false);
    await press("Profile model", "s");
    expect(off()).toBe(true);
    expect(startButton().disabled).toBe(false);
    expect(footerText()).not.toContain("squash or fixup");
    await fireEvent.mouseEnter(startButton().parentElement!);
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "A squash or fixup cannot be the first line.",
    );
    await fireEvent.mouseLeave(startButton().parentElement!);
    startButton().focus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "A squash or fixup cannot be the first line.",
    );
    expect(startButton()).toHaveAccessibleDescription(
      "A squash or fixup cannot be the first line.",
    );
    await fireEvent.click(startButton());
    expect(props.onstart).not.toHaveBeenCalled();
    await press("Profile model", "f");
    expect(off()).toBe(true);
    await press("Profile model", "p");
    startButton().focus();
    expect(off()).toBe(false);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("nettoyer-une-branche CA-7: an empty reword or squash message dims Start rebase with « A message is empty. » as a tooltip", async () => {
    const { props } = open();
    await press("wip ssh", "r");
    const field = within(rowOf("wip ssh")).getByRole("textbox", { name: "New message" });
    await fireEvent.input(field, { target: { value: "   " } });
    expect(off()).toBe(true);
    startButton().focus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("A message is empty.");
    expect(screen.getAllByText("A message is empty.")).toHaveLength(1);
    await fireEvent.click(startButton());
    expect(props.onstart).not.toHaveBeenCalled();
    await fireEvent.input(field, { target: { value: "wip ssh 2" } });
    expect(off()).toBe(false);
    expect(screen.queryByRole("tooltip")).toBeNull();

    await press("fix typo", "s");
    const combined = screen.getByRole("textbox", { name: "Combined message" });
    await fireEvent.input(combined, { target: { value: "" } });
    expect(off()).toBe(true);
    startButton().focus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("A message is empty.");
    await fireEvent.click(startButton());
    expect(props.onstart).not.toHaveBeenCalled();
    await fireEvent.input(combined, { target: { value: "One" } });
    expect(off()).toBe(false);
  });

  it("nettoyer-une-branche CA-9: the alert gives the exact count, the remote and the branch, and is absent without pushed commits", () => {
    const { unmount } = open({
      pushed: { count: 2, remote: "origin", branch: "feature/profiles" },
    });
    expect(
      screen.getByText(
        "2 commits already pushed to origin/feature/profiles: a force push will be needed.",
      ),
    ).toBeTruthy();
    unmount();
    open({ pushed: { count: 1, remote: "origin", branch: "feature/profiles" } });
    expect(
      screen.getByText(
        "1 commit already pushed to origin/feature/profiles: a force push will be needed.",
      ),
    ).toBeTruthy();
    cleanup();
    open({ pushed: null });
    expect(screen.queryByText(/already pushed/)).toBeNull();
  });

  it("nettoyer-une-branche CA-12: Start rebase sends the composition once, and the screen is locked while it runs", async () => {
    let finish: (value: RebaseEnd) => void = () => {};
    const onstart = vi.fn(() => new Promise<RebaseEnd>((r) => (finish = r)));
    open({ onstart });
    await press("wip ssh", "s");
    await fireEvent.click(startButton());
    expect(onstart).toHaveBeenCalledTimes(1);
    const sent = (onstart.mock.calls[0] as unknown as [{ id: string; action: string }[]])[0];
    expect(sent.map((e) => e.action)).toEqual(["pick", "squash", "pick", "pick", "pick"]);
    expect(screen.getByText("Rebase in progress…")).toBeTruthy();
    expect(startButton().disabled).toBe(true);
    await fireEvent.click(startButton());
    expect(onstart).toHaveBeenCalledTimes(1);
    finish({ conflict: true });
  });

  it("nettoyer-une-branche CA-13: a finished rebase shows « ✓ Rebase complete · n → m commits. », m being the count read back, not the preview", async () => {
    // L'aperçu « After » compte 2 commits ; la branche relue en a 3 : l'écran affiche le relu.
    const onstart = vi.fn(async (): Promise<RebaseEnd> => ({ conflict: false, produced: 3 }));
    const { props } = open({ onstart });
    await press("wip ssh", "s");
    await press("fix typo", "f");
    await press("debug print", "d");
    expect(screen.getByRole("heading", { name: "After · 2 commits" })).toBeTruthy();
    await fireEvent.click(startButton());
    expect(await screen.findByText(/✓ Rebase complete · 5 → 3 commits\./)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Start rebase/ })).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: /Back to graph/ }));
    expect(props.onback).toHaveBeenCalledTimes(1);
  });

  it("nettoyer-une-branche CA-13: once finished, the editable list and the pushed alert are gone", async () => {
    open({ pushed: { count: 2, remote: "origin", branch: "feature/profiles" } });
    expect(screen.getByRole("list", { name: "Commits to rebase" })).toBeTruthy();
    await fireEvent.click(startButton());
    expect(await screen.findByText(/✓ Rebase complete/)).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Commits to rebase" })).toBeNull();
    expect(screen.queryByText(/already pushed/)).toBeNull();
  });

  it("nettoyer-une-branche CA-17: a refused rebase leaves no line in the screen (the Toast is the parent's), nothing is finished and Start rebase is usable again", async () => {
    const onstart = vi.fn(async (): Promise<RebaseEnd> => ({ refused: true }));
    open({ onstart });
    await fireEvent.click(startButton());
    expect(onstart).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(screen.queryByText("Rebase in progress…")).toBeNull());
    expect(document.querySelector("footer [role='alert'], footer .failure")).toBeNull();
    expect(screen.queryByText(/Rebase complete/)).toBeNull();
    expect(startButton().disabled).toBe(false);
    expect(off()).toBe(false);
    await fireEvent.click(startButton());
    expect(onstart).toHaveBeenCalledTimes(2);
  });

  it("nettoyer-une-branche CA-18: a finished rebase keeps its line « ✓ Rebase complete » in the footer (a status, not a Toast)", async () => {
    open();
    await fireEvent.click(startButton());
    const line = await screen.findByText(/✓ Rebase complete · 5 → 5 commits\./);
    expect(line.closest("footer")).not.toBeNull();
    expect(line).toHaveAttribute("role", "status");
  });
});

describe("InteractiveRebase, glisser une ligne", () => {
  /** jsdom ne met rien en page : lignes de 40 px empilées dans l'ordre du DOM, liste de 0 à 200 px, large de 600 px. */
  const ROW = 40;
  const rect = (top: number, height: number) => new DOMRect(0, top, 600, height);

  beforeEach(() => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element,
    ) {
      if (this.classList.contains("todo")) return rect(0, this.children.length * ROW);
      const row = this.closest("[data-id]");
      if (row === null) return rect(0, 0);
      return rect([...row.parentElement!.children].indexOf(row) * ROW, ROW);
    });
  });
  afterEach(() => vi.restoreAllMocks());

  const middle = (summary: string) => rows().indexOf(rowOf(summary)) * ROW + ROW / 2;
  const point = (el: Element, type: string, clientY: number, clientX = 200) =>
    fireEvent(
      el,
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerType: "mouse",
        button: 0,
        buttons: type === "pointerup" ? 0 : 1,
        clientX,
        clientY,
      }),
    );
  const take = (summary: string, target: Element = pickButton(summary)) =>
    point(target, "pointerdown", middle(summary));
  const list = () => screen.getByRole("list", { name: "Commits to rebase" });
  /** Prend la ligne, la glisse jusqu'à `y` et la lâche. */
  async function drag(summary: string, y: number, target?: Element) {
    await take(summary, target);
    await point(list(), "pointermove", y);
    await point(list(), "pointerup", y);
  }
  /** Où est le trait : avant une ligne (son résumé), après la dernière (« end »), ou nulle part (`null`). */
  const insertion = () => {
    const row = rows().find((r) => r.dataset.insert !== undefined);
    if (row === undefined) return null;
    return row.dataset.insert === "after"
      ? "end"
      : row.querySelector("[data-summary]")!.textContent;
  };
  const selected = () =>
    rows()
      .filter((r) => r.querySelector(".pick")?.getAttribute("aria-current") === "true")
      .map((r) => r.querySelector("[data-summary]")?.textContent);
  const opening = commits.map((c) => c.summary);

  it("nettoyer-une-branche CA-21: a row dropped anywhere in the list takes that place and is selected, without HTML5 drag-and-drop", async () => {
    const { container } = open();
    await drag("wip ssh", 130);
    expect(order()).toEqual(["Profile model", "fix typo", "wip ssh", "debug print", "signature"]);
    expect(selected()).toEqual(["wip ssh"]);
    await drag("signature", 5);
    expect(order()).toEqual(["signature", "Profile model", "fix typo", "wip ssh", "debug print"]);
    expect(selected()).toEqual(["signature"]);
    await drag("Profile model", 195);
    expect(order()).toEqual(["signature", "fix typo", "wip ssh", "debug print", "Profile model"]);
    expect(selected()).toEqual(["Profile model"]);
    // Le glisser-déposer HTML5 ne fonctionne pas dans Tauri sous Windows.
    expect(container.querySelector("[draggable]")).toBeNull();
  });

  it("nettoyer-une-branche CA-22: a row is taken by its whole surface, except its buttons, its action menu and its message fields", async () => {
    open();
    await press("wip ssh", "r");
    const row = rowOf("wip ssh");
    const field = within(row).getByRole("textbox", { name: "New message" });
    for (const control of [...row.querySelectorAll(".move"), select("wip ssh"), field]) {
      await drag("wip ssh", 195, control);
      expect(order()).toEqual(opening);
    }
    await drag("wip ssh", 195, row);
    expect(order().at(-1)).toBe("wip ssh");
    await drag("wip ssh", 5, row.querySelector(".sha")!);
    expect(order()[0]).toBe("wip ssh");
  });

  it("nettoyer-une-branche CA-22: a press without a move selects the row and keeps the order", async () => {
    open();
    await take("fix typo", rowOf("fix typo"));
    await point(list(), "pointermove", middle("fix typo") + 2);
    expect(rowOf("fix typo")).not.toHaveClass("dragging");
    await point(list(), "pointerup", middle("fix typo") + 2);
    expect(selected()).toEqual(["fix typo"]);
    expect(order()).toEqual(opening);
    // Bouton relâché hors de la fenêtre sans que l'écran le sache : revenir sur la liste ne prend pas la ligne.
    await take("fix typo");
    await fireEvent(list(), new PointerEvent("pointermove", { bubbles: true, clientY: 195 }));
    expect(rowOf("fix typo")).not.toHaveClass("dragging");
  });

  it("nettoyer-une-branche CA-23: while dragging, the row is dimmed and a line shows its place; the list and the preview wait for the drop", async () => {
    open();
    const before = previewItems(/^After/);
    await take("wip ssh");
    await point(list(), "pointermove", 130);
    expect(rowOf("wip ssh")).toHaveClass("dragging");
    expect(insertion()).toBe("debug print");
    await point(list(), "pointermove", 195);
    expect(insertion()).toBe("end");
    await point(list(), "pointermove", 5);
    expect(insertion()).toBe("Profile model");
    // À sa place d'origine ou hors de la liste, lâcher ne ferait rien : pas de trait.
    await point(list(), "pointermove", 65);
    expect(insertion()).toBeNull();
    await point(list(), "pointermove", 130, 900);
    expect(insertion()).toBeNull();
    // Les touches de l'écran attendent la fin du geste.
    await fireEvent.keyDown(pickButton("wip ssh"), { key: "d" });
    await fireEvent.keyDown(pickButton("wip ssh"), { key: "ArrowDown", altKey: true });
    expect(order()).toEqual(opening);
    expect(actions()).toEqual(["pick", "pick", "pick", "pick", "pick"]);
    expect(previewItems(/^After/)).toEqual(before);
    const selection = new Event("selectstart", { bubbles: true, cancelable: true });
    await fireEvent(list(), selection);
    expect(selection.defaultPrevented).toBe(true);
    await point(list(), "pointermove", 130);
    await point(list(), "pointerup", 130);
    expect(rowOf("wip ssh")).not.toHaveClass("dragging");
    expect(insertion()).toBeNull();
    expect(previewItems(/^After/)[2]).toContain("wip ssh");
  });

  it("nettoyer-une-branche CA-24: the action and the message follow the row; a squash dropped first dims Start rebase; Reset brings the opening back", async () => {
    open();
    await press("wip ssh", "r");
    await fireEvent.input(screen.getByRole("textbox", { name: "New message" }), {
      target: { value: "Add ssh" },
    });
    await drag("wip ssh", 195);
    expect(actions()).toEqual(["pick", "pick", "pick", "pick", "reword"]);
    expect(screen.getByRole("textbox", { name: "New message" })).toHaveValue("Add ssh");
    expect(previewItems(/^After/)[4]).toContain("Add ssh");

    await press("signature", "s");
    const start = screen.getByRole("button", { name: "Start rebase" });
    expect(start).not.toHaveAttribute("aria-disabled");
    await drag("signature", 5);
    expect(start).toHaveAttribute("aria-disabled", "true");
    start.focus();
    expect((await screen.findByRole("tooltip")).textContent).toContain(
      "A squash or fixup cannot be the first line.",
    );
    const bars = within(screen.getByRole("region", { name: /^Before/ }))
      .getAllByRole("listitem")
      .map((i) => i.dataset.action);
    expect(bars.slice(0, 5)).toEqual(["pick", "reword", "pick", "pick", "squash"]);

    await fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(order()).toEqual(opening);
    expect(actions()).toEqual(["pick", "pick", "pick", "pick", "pick"]);
  });

  it("nettoyer-une-branche CA-25: the row leaves alone, its fixup stays and joins the commit now above it", async () => {
    open();
    await press("fix typo", "f");
    await drag("wip ssh", 195);
    expect(order()).toEqual(["Profile model", "fix typo", "debug print", "signature", "wip ssh"]);
    expect(actions()).toEqual(["pick", "fixup", "pick", "pick", "pick"]);
    expect(rowOf("fix typo").dataset.indented).toBe("");
    expect(previewItems(/^After/).slice(0, 4)).toEqual([
      expect.stringContaining("Profile model"),
      expect.stringContaining("debug print"),
      expect.stringContaining("signature"),
      expect.stringContaining("wip ssh"),
    ]);
  });

  it("nettoyer-une-branche CA-26: Escape cancels the drag only, even held down; a later Escape leaves the screen", async () => {
    const { props } = open();
    await take("wip ssh");
    await point(list(), "pointermove", 195);
    await fireEvent.keyDown(pickButton("wip ssh"), { key: "Escape" });
    expect(rowOf("wip ssh")).not.toHaveClass("dragging");
    expect(insertion()).toBeNull();
    await fireEvent.keyDown(pickButton("wip ssh"), { key: "Escape", repeat: true });
    expect(props.onback).not.toHaveBeenCalled();
    await point(list(), "pointermove", 190);
    await point(list(), "pointerup", 190);
    expect(order()).toEqual(opening);
    await fireEvent.keyDown(pickButton("wip ssh"), { key: "Escape" });
    expect(props.onback).toHaveBeenCalledTimes(1);
  });

  it("nettoyer-une-branche CA-26: a drop outside the list, at the original place or an interrupted drag changes nothing", async () => {
    open();
    await press("wip ssh", "r");
    await take("wip ssh");
    await point(list(), "pointermove", 130);
    await point(list(), "pointerup", 130, 900);
    expect(order()).toEqual(opening);
    await take("wip ssh");
    await point(list(), "pointermove", 130);
    await point(list(), "pointerup", 260);
    expect(order()).toEqual(opening);
    await take("wip ssh");
    await point(list(), "pointermove", 130);
    await point(list(), "pointerup", 75);
    expect(order()).toEqual(opening);
    await take("wip ssh");
    await point(list(), "pointermove", 130);
    await point(list(), "pointercancel", 130);
    await point(list(), "pointerup", 130);
    expect(order()).toEqual(opening);
    expect(actions()).toEqual(["pick", "reword", "pick", "pick", "pick"]);
    expect(screen.getByRole("textbox", { name: "New message" })).toHaveValue("wip ssh");
  });
});

describe("InteractiveRebase gitmoji", () => {
  const coded = [
    commit(1, ":bug: fix the token check", "See :memo: too."),
    commit(2, ":art: tidy"),
    commit(3, ":fire: drop the cache"),
  ];

  it("nettoyer-une-branche CA-28: the list, its accessible names and the preview read with emoji", async () => {
    open({ commits: coded });
    expect(order()).toEqual(["🐛 fix the token check", "🎨 tidy", "🔥 drop the cache"]);
    expect(screen.getByRole("button", { name: "Move 🎨 tidy up" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Move 🎨 tidy down" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Action for 🎨 tidy" })).toBeInTheDocument();
    await fireEvent.change(select("drop the cache"), { target: { value: "drop" } });
    expect(rowOf("drop the cache").querySelector("s")).toHaveTextContent("🔥 drop the cache");
    expect(previewItems(/^Before/)[0]).toContain("🐛 fix the token check");
    expect(previewItems(/^After/)[0]).toContain("🐛 fix the token check");
  });

  it("nettoyer-une-branche CA-28: the message fields stay raw, and Git receives the raw text", async () => {
    const { props } = open({ commits: coded });
    await fireEvent.change(select("fix the token check"), { target: { value: "reword" } });
    expect(screen.getByRole("textbox", { name: "New message" })).toHaveValue(
      ":bug: fix the token check\n\nSee :memo: too.",
    );
    await fireEvent.change(select("drop the cache"), { target: { value: "squash" } });
    expect(screen.getByRole("textbox", { name: "Combined message" })).toHaveValue(
      ":art: tidy\n\n:fire: drop the cache",
    );
    await fireEvent.click(screen.getByRole("button", { name: "Start rebase" }));
    expect(props.onstart).toHaveBeenCalledWith([
      expect.objectContaining({ message: ":bug: fix the token check\n\nSee :memo: too." }),
      expect.objectContaining({ message: ":art: tidy\n\n:fire: drop the cache" }),
      expect.objectContaining({ action: "squash", message: null }),
    ]);
  });
});
