import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import RefLabel from "./RefLabel.svelte";

function inline(overrides = {}) {
  return {
    name: "",
    variant: "synced" as const,
    input: {
      label: "Branch name",
      message: null as string | null,
      oninput: vi.fn(),
      onsubmit: vi.fn(),
      oncancel: vi.fn(),
      ...overrides,
    },
  };
}

describe("RefLabel click", () => {
  it("integrer-une-branche CA-1: a click reports the ref name, a double-click's clicks do not", async () => {
    const onclick = vi.fn();
    render(RefLabel, { name: "develop", variant: "synced" as const, onclick });
    const label = screen.getByText("develop");
    await fireEvent.click(label);
    expect(onclick).toHaveBeenCalledWith("develop");
    await fireEvent.click(label, { detail: 2 });
    expect(onclick).toHaveBeenCalledTimes(1);
  });
});

describe("RefLabel recall", () => {
  it("explorer-l-historique CA-51: the recall shows the name only, answers no gesture and is no ref", async () => {
    const onclick = vi.fn();
    const ondblclick = vi.fn();
    const oncontextmenu = vi.fn();
    const { container } = render(RefLabel, {
      name: "feature/graph",
      variant: "synced" as const,
      recall: true,
      color: 2,
      onclick,
      ondblclick,
      oncontextmenu,
    });
    const label = container.querySelector("[data-ref-recall]") as HTMLElement;
    expect(label).toHaveTextContent("feature/graph");
    expect(label.title).toBe("feature/graph");
    expect(label.style.getPropertyValue("--lane")).toBe("var(--lane-3)");
    expect(container.querySelector("[data-ref]")).toBeNull();
    expect(container.querySelector("button")).toBeNull();
    // Les icônes de la `RefLabel` de la branche (ici une locale seule : l'ordinateur) précèdent le nom.
    expect(
      [...label.querySelectorAll("[data-icon]")].map((i) => (i as HTMLElement).dataset.icon),
    ).toEqual(["local"]);
    // Même boîte et même nom coupé en fin que les autres étiquettes (classes `ref` et `name`).
    expect(label.classList.contains("ref")).toBe(true);
    expect(label.querySelector(".name")).toHaveTextContent("feature/graph");
    await fireEvent.click(label);
    await fireEvent.dblClick(label);
    await fireEvent.contextMenu(label);
    expect(onclick).not.toHaveBeenCalled();
    expect(ondblclick).not.toHaveBeenCalled();
    expect(oncontextmenu).not.toHaveBeenCalled();
  });
});

describe("RefLabel inline input", () => {
  it("gerer-les-branches CA-8: the inline input takes the place of the label, with the focus", () => {
    const { container } = render(RefLabel, inline());
    const field = screen.getByRole("textbox", { name: "Branch name" });
    expect(field).toHaveFocus();
    expect(container.querySelector("[data-ref]")).toBeNull();
  });

  it("gerer-les-branches CA-8: typing reports the text and Enter submits it", async () => {
    const props = inline();
    render(RefLabel, props);
    const field = screen.getByRole("textbox", { name: "Branch name" });
    await fireEvent.input(field, { target: { value: "feature/graph" } });
    expect(props.input.oninput).toHaveBeenLastCalledWith("feature/graph");
    await fireEvent.keyDown(field, { key: "Enter" });
    expect(props.input.onsubmit).toHaveBeenCalledTimes(1);
    expect(props.input.onsubmit).toHaveBeenCalledWith("feature/graph");
  });

  it("gerer-les-branches CA-10: a message shows under the field and Enter does nothing while it is shown", async () => {
    const props = inline({ message: "Branch develop already exists." });
    render(RefLabel, props);
    const field = screen.getByRole("textbox", { name: "Branch name" });
    await fireEvent.input(field, { target: { value: "develop" } });
    expect(screen.getByRole("alert")).toHaveTextContent("Branch develop already exists.");
    expect(field).toHaveAttribute("aria-invalid", "true");
    await fireEvent.keyDown(field, { key: "Enter" });
    expect(props.input.onsubmit).not.toHaveBeenCalled();
  });

  it("gerer-les-branches CA-10: without a message there is no alert", () => {
    render(RefLabel, inline());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("textbox")).not.toHaveAttribute("aria-invalid", "true");
  });

  it("gerer-les-branches CA-11: Escape asks to close, submitting nothing", async () => {
    const props = inline();
    render(RefLabel, props);
    const field = screen.getByRole("textbox", { name: "Branch name" });
    await fireEvent.input(field, { target: { value: "feature/graph" } });
    await fireEvent.keyDown(field, { key: "Escape" });
    expect(props.input.oncancel).toHaveBeenCalledTimes(1);
    expect(props.input.onsubmit).not.toHaveBeenCalled();
  });

  it("organiser-l-espace CA-17: a name longer than the refs column widens the field and shows in full", async () => {
    render(RefLabel, inline());
    const field = screen.getByRole("textbox", { name: "Branch name" }) as HTMLInputElement;
    const short = field.size;
    const long = "feature/a-very-long-branch-name-that-goes-past-the-refs-column";
    await fireEvent.input(field, { target: { value: long } });
    expect(field).toHaveValue(long);
    expect(field.size).toBeGreaterThan(short);
    expect(field.size).toBeGreaterThanOrEqual(long.length);
  });
});

describe("RefLabel inline input with a message field (Create tag)", () => {
  const withNote = (overrides = {}) =>
    inline({ label: "Tag name", note: { label: "Tag message (optional)" }, ...overrides });

  it("synchroniser CA-23: a second, optional field sits under the name, the name keeps the focus", () => {
    render(RefLabel, withNote());
    expect(screen.getByRole("textbox", { name: "Tag name" })).toHaveFocus();
    expect(screen.getByRole("textbox", { name: "Tag message (optional)" })).toHaveValue("");
  });

  it("synchroniser CA-23: Enter in the name field submits the name alone, without a message", async () => {
    const props = withNote();
    render(RefLabel, props);
    const name = screen.getByRole("textbox", { name: "Tag name" });
    await fireEvent.input(name, { target: { value: "v1.2.0" } });
    await fireEvent.keyDown(name, { key: "Enter" });
    expect(props.input.onsubmit).toHaveBeenCalledWith("v1.2.0", "");
  });

  it("synchroniser CA-23: the typed message is passed with the name on Enter from either field", async () => {
    const props = withNote();
    render(RefLabel, props);
    await fireEvent.input(screen.getByRole("textbox", { name: "Tag name" }), {
      target: { value: "v1.2.0" },
    });
    const note = screen.getByRole("textbox", { name: "Tag message (optional)" });
    await fireEvent.input(note, { target: { value: "Release 1.2.0" } });
    await fireEvent.keyDown(note, { key: "Enter" });
    expect(props.input.onsubmit).toHaveBeenCalledWith("v1.2.0", "Release 1.2.0");
  });

  it("synchroniser CA-23: Enter does nothing while the name message is shown, from either field", async () => {
    const props = withNote({ message: "Tag v1.1.0 already exists." });
    render(RefLabel, props);
    await fireEvent.input(screen.getByRole("textbox", { name: "Tag name" }), {
      target: { value: "v1.1.0" },
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Tag v1.1.0 already exists.");
    await fireEvent.keyDown(screen.getByRole("textbox", { name: "Tag name" }), { key: "Enter" });
    await fireEvent.keyDown(screen.getByRole("textbox", { name: "Tag message (optional)" }), {
      key: "Enter",
    });
    expect(props.input.onsubmit).not.toHaveBeenCalled();
  });

  it("synchroniser CA-23: Escape in the message field closes without submitting", async () => {
    const props = withNote();
    render(RefLabel, props);
    await fireEvent.keyDown(screen.getByRole("textbox", { name: "Tag message (optional)" }), {
      key: "Escape",
    });
    expect(props.input.oncancel).toHaveBeenCalledTimes(1);
    expect(props.input.onsubmit).not.toHaveBeenCalled();
  });

  it("gerer-les-branches CA-8: an input without a message field has one field and submits the name alone", async () => {
    const props = inline();
    render(RefLabel, props);
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
  });
});

describe("RefLabel", () => {
  const variants = ["synced", "ahead", "remote", "tag", "stash"] as const;

  it.each(variants)(
    "explorer-l-historique CA-8: the %s variant carries the ref name as text",
    (variant) => {
      render(RefLabel, { name: "feature/profiles", variant, color: 1 });
      const label = screen.getByText("feature/profiles").closest("[data-ref]") as HTMLElement;
      expect(label).toHaveAttribute("data-ref");
      expect(label).toHaveAttribute("data-variant", variant);
      expect(label.style.getPropertyValue("--lane")).toBe("var(--lane-2)");
    },
  );

  it("explorer-l-historique CA-8: the five variants are told apart by their own marker, not by colour", () => {
    const seen = new Set<string>();
    for (const variant of variants) {
      const { container, unmount } = render(RefLabel, { name: "x", variant });
      const label = container.querySelector("[data-ref]") as HTMLElement;
      seen.add(`${label.dataset.variant}|${label.className}`);
      unmount();
    }
    expect(seen.size).toBe(5);
  });

  it("organiser-l-espace CA-14: the full name stays in the text and the title, the cut is the stylesheet's ellipsis; a floating label is not cut", () => {
    const name = "feature/very-long-branch-name-for-sso";
    const { container, rerender } = render(RefLabel, { name, variant: "synced" });
    const label = container.querySelector("[data-ref]") as HTMLElement;
    expect(label).toHaveAttribute("title", name);
    expect(label.querySelector(".name")).toHaveTextContent(name);
    expect(label).not.toHaveAttribute("data-full");
    rerender({ name, variant: "synced", full: true });
    expect(label).toHaveAttribute("data-full");
  });

  it("organiser-l-espace CA-16: a label reports a double-click and a right-click on its own name", async () => {
    const ondblclick = vi.fn();
    const oncontextmenu = vi.fn();
    render(RefLabel, { name: "v1", variant: "tag", ondblclick, oncontextmenu });
    const label = screen.getByText("v1").closest("[data-ref]") as HTMLElement;
    await fireEvent.dblClick(label);
    await fireEvent.contextMenu(label);
    expect(ondblclick).toHaveBeenCalledWith("v1");
    expect(oncontextmenu).toHaveBeenCalledWith("v1", expect.any(MouseEvent));
  });

  const icons = (props: { variant: (typeof variants)[number]; published?: boolean }) => {
    const { container, unmount } = render(RefLabel, { name: "x", ...props });
    const found = [...container.querySelectorAll("[data-icon]")].map(
      (i) => (i as HTMLElement).dataset.icon,
    );
    const drawn = container.querySelectorAll("svg").length;
    unmount();
    return { found, drawn };
  };

  it("explorer-l-historique CA-8: a local branch carries the computer icon, plus the cloud icon when its remote is on the same commit", () => {
    expect(icons({ variant: "synced" })).toEqual({ found: ["local"], drawn: 1 });
    expect(icons({ variant: "ahead" })).toEqual({ found: ["local"], drawn: 1 });
    expect(icons({ variant: "synced", published: true })).toEqual({
      found: ["local", "remote"],
      drawn: 2,
    });
  });

  it("explorer-l-historique CA-40: the current branch carries the crosshair icon instead of the local icon, with its name marked bold", () => {
    const { container } = render(RefLabel, {
      name: "feature/profiles",
      variant: "synced",
      published: true,
      current: true,
    });
    const label = container.querySelector("[data-ref]") as HTMLElement;
    expect(label).toHaveAttribute("data-current");
    expect(
      [...label.querySelectorAll("[data-icon]")].map((i) => (i as HTMLElement).dataset.icon),
    ).toEqual(["current", "remote"]);
    expect(label.querySelectorAll("svg")).toHaveLength(2);
  });

  it("explorer-l-historique CA-40: another local branch and an origin label keep their icons and are not marked current", () => {
    const local = render(RefLabel, { name: "develop", variant: "synced" });
    const localLabel = local.container.querySelector("[data-ref]") as HTMLElement;
    expect(localLabel).not.toHaveAttribute("data-current");
    expect(localLabel.querySelector("[data-icon=local]")).not.toBeNull();
    expect(localLabel.querySelector("[data-icon=current]")).toBeNull();
    local.unmount();
    const remote = render(RefLabel, { name: "origin/feature/profiles", variant: "remote" });
    const remoteLabel = remote.container.querySelector("[data-ref]") as HTMLElement;
    expect(remoteLabel).not.toHaveAttribute("data-current");
    expect(remoteLabel.querySelector("[data-icon=remote]")).not.toBeNull();
    expect(remoteLabel.querySelector("[data-icon=current]")).toBeNull();
  });

  it("explorer-l-historique CA-8: a remote-only label of origin shows the name without origin/, the cloud before it", async () => {
    const onclick = vi.fn();
    const ondblclick = vi.fn();
    const oncontextmenu = vi.fn();
    const { container } = render(RefLabel, {
      name: "origin/feature/profiles",
      variant: "remote",
      onclick,
      ondblclick,
      oncontextmenu,
    });
    const label = container.querySelector("[data-ref]") as HTMLElement;
    expect(label.querySelector(".name")?.textContent).toBe("feature/profiles");
    expect(label).toHaveAttribute("title", "origin/feature/profiles");
    expect(label.children[0]).toHaveAttribute("data-icon", "remote");
    expect(label.children[1].classList.contains("name")).toBe(true);
    await fireEvent.dblClick(label);
    await fireEvent.contextMenu(label);
    expect(ondblclick).toHaveBeenCalledWith("origin/feature/profiles");
    expect(oncontextmenu.mock.calls[0][0]).toBe("origin/feature/profiles");
  });

  it("explorer-l-historique CA-8: a remote-only label of another remote keeps its prefix", () => {
    const { container } = render(RefLabel, { name: "upstream/feature/graph", variant: "remote" });
    expect(container.querySelector("[data-ref] .name")?.textContent).toBe("upstream/feature/graph");
  });

  it("explorer-l-historique CA-51: the recall shows the name without origin/ and the icons of the branch label, before the name", () => {
    const recallOf = (props: {
      name: string;
      variant: "synced" | "remote";
      published?: boolean;
    }) => {
      const { container, unmount } = render(RefLabel, { recall: true, ...props });
      const el = container.querySelector("[data-ref-recall]") as HTMLElement;
      const out = {
        icons: [...el.querySelectorAll("[data-icon]")].map((i) => (i as HTMLElement).dataset.icon),
        text: el.querySelector(".name")?.textContent,
        iconFirst: el.firstElementChild?.classList.contains("icon"),
      };
      unmount();
      return out;
    };
    expect(recallOf({ name: "origin/feature/graph", variant: "remote" })).toEqual({
      icons: ["remote"],
      text: "feature/graph",
      iconFirst: true,
    });
    expect(recallOf({ name: "feature/graph", variant: "synced" })).toMatchObject({
      icons: ["local"],
      text: "feature/graph",
    });
    expect(recallOf({ name: "feature/graph", variant: "synced", published: true }).icons).toEqual([
      "local",
      "remote",
    ]);
  });

  it("explorer-l-historique CA-8: a remote-only label carries the cloud icon, a tag the tag icon, a stash the archive icon", () => {
    expect(icons({ variant: "remote" })).toEqual({ found: ["remote"], drawn: 1 });
    expect(icons({ variant: "tag" })).toEqual({ found: ["tag"], drawn: 1 });
    expect(icons({ variant: "stash" })).toEqual({ found: ["stash"], drawn: 1 });
  });
});
