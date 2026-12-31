import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DiffView from "./DiffView.svelte";
import { BAR, LINE } from "../diffMap";
import type { FileDiffView_Serialize as FileDiffView } from "../bindings";

// Se repérer dans un diff : ouverture, Previous hunk et Next hunk, « Hunk i / n », bande d'aperçu.
// jsdom ne met rien en page : une zone de 10 lignes, dont le contenu a la hauteur de ses lignes et de ses barres.

const VIEW = 10 * LINE;
const BAND = 200;

const contentHeight = (el: Element) => {
  const side = el.querySelector("[data-side]") ?? el;
  return (
    side.querySelectorAll(".ln").length * LINE + side.querySelectorAll(".hunk").length * BAR || 0
  );
};
const tops = new WeakMap<Element, number>();
const maxTop = (el: Element) => Math.max(0, contentHeight(el) - VIEW);

beforeEach(() => {
  const size = (el: Element) =>
    el.classList.contains("scroller") ? VIEW : el.classList.contains("overview") ? BAND : 0;
  vi.spyOn(Element.prototype, "clientHeight", "get").mockImplementation(function (this: Element) {
    return size(this);
  });
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockImplementation(function (this: Element) {
    return Math.max(size(this), contentHeight(this));
  });
  vi.spyOn(Element.prototype, "scrollTop", "get").mockImplementation(function (this: Element) {
    return Math.min(tops.get(this) ?? 0, maxTop(this));
  });
  vi.spyOn(Element.prototype, "scrollTop", "set").mockImplementation(function (
    this: Element,
    top: number,
  ) {
    tops.set(this, Math.min(Math.max(0, top), maxTop(this)));
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return new DOMRect(0, 0, 16, size(this));
  });
  vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** Diff de `count` lignes : chaque rang de `changed` est une ligne ajoutée, seule ou suivie d'autres. */
function diffOf(count: number, changed: number[], path = "a.txt"): FileDiffView {
  return {
    path,
    status: "modified",
    binary: false,
    oldSize: null,
    newSize: null,
    lines: Array.from({ length: count }, (_, i) =>
      changed.includes(i)
        ? { kind: "added", oldNumber: null, newNumber: i + 1, text: `row ${i}` }
        : { kind: "context", oldNumber: i + 1, newNumber: i + 1, text: `row ${i}` },
    ),
  };
}

type Mode = "commit" | "work" | "staged";
async function open(mode: Mode, diff: FileDiffView, extra: Record<string, unknown> = {}) {
  let shown = diff;
  const apply = vi.fn(async () => {});
  const props = {
    mode,
    files: [{ path: diff.path, status: diff.status }],
    start: 0,
    loadDiff: async () => shown,
    apply,
    onclose: vi.fn(),
    ...extra,
  };
  const { rerender } = render(DiffView, props);
  await waitFor(() => expect(document.querySelector("header .stats, .notice")).not.toBeNull());
  await tick();
  let revision = 0;
  return {
    apply,
    /** Le diff que rendra la prochaine lecture. */
    next: (diff: FileDiffView) => (shown = diff),
    reread: async (diff: FileDiffView) => {
      shown = diff;
      await rerender({ revision: ++revision });
      await settle();
    },
  };
}
const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve));
  await tick();
};

const scroller = () => document.querySelector<HTMLElement>(".scroller")!;
const band = () => document.querySelector<HTMLElement>(".overview");
const top = () => scroller().scrollTop;
const button = (name: string) => screen.getByRole("button", { name });
/** Le compteur de l'en-tête. */
const counter = () =>
  [...document.querySelectorAll("header .position")].map((el) => el.textContent)[1];
const scrollTo = async (y: number) => {
  scroller().scrollTop = y;
  await fireEvent.scroll(scroller());
};
const px = (el: Element | null, side: "top" | "height") =>
  parseFloat((el as HTMLElement).style[side]);

describe("explorer-l-historique CA-84: a diff opens on its first change", () => {
  it("shows the 3rd row above the first hunk first, in every mode and layout", async () => {
    const diff = diffOf(100, [40, 41, 60]);
    await open("commit", diff);
    expect(top()).toBe(37 * LINE);
    expect(counter()).toBe("Hunk 1 / 2");
  });

  it("side by side, counts the header of the two sides", async () => {
    await open("commit", diffOf(100, [40, 41, 60]), { layout: "split" });
    expect(top()).toBe(BAR + 37 * LINE);
  });

  for (const mode of ["work", "staged"] as const)
    it(`in ${mode} mode, the bar of the hunk is between the 3 rows and the hunk`, async () => {
      await open(mode, diffOf(100, [40, 41, 60]));
      expect(top()).toBe(37 * LINE);
    });

  it("stops at the top or at the bottom of the file", async () => {
    await open("commit", diffOf(100, [2]));
    expect(top()).toBe(0);
    cleanup();
    await open("commit", diffOf(100, [98]));
    expect(top()).toBe(100 * LINE - VIEW);
    expect(counter()).toBe("Hunk 1 / 1");
  });

  it("aligns each file reached by Next file and Previous file", async () => {
    const diffs = [diffOf(100, [40], "a.txt"), diffOf(100, [70], "b.txt")];
    await open("commit", diffs[0], {
      files: diffs.map(({ path, status }) => ({ path, status })),
      loadDiff: async (path: string) => diffs.find((d) => d.path === path)!,
    });
    await fireEvent.click(button("Next file"));
    await settle();
    expect(top()).toBe(67 * LINE);
    await scrollTo(0);
    await fireEvent.click(button("Previous file"));
    await settle();
    expect(top()).toBe(37 * LINE);
  });
});

describe("explorer-l-historique CA-85 and CA-86: Previous hunk, Next hunk and Hunk i / n", () => {
  it("each button aligns the neighbour, and is disabled without one", async () => {
    await open("commit", diffOf(200, [40, 80, 120]));
    expect(button("Previous hunk")).toBeDisabled();
    await fireEvent.click(button("Next hunk"));
    expect(top()).toBe(77 * LINE);
    expect(counter()).toBe("Hunk 2 / 3");
    await fireEvent.click(button("Next hunk"));
    expect(top()).toBe(117 * LINE);
    expect(button("Next hunk")).toBeDisabled();
    await fireEvent.click(button("Previous hunk"));
    expect(top()).toBe(77 * LINE);
    expect(button("Next hunk")).toBeEnabled();
  });

  it("announces the rank of the hunk it went to", async () => {
    await open("commit", diffOf(200, [40, 80]));
    const live = document.querySelector("header [aria-live=polite]");
    expect(live).toHaveTextContent("Hunk 1 / 2");
    await fireEvent.click(button("Next hunk"));
    expect(live).toBeInTheDocument();
    expect(live).toHaveTextContent("Hunk 2 / 2");
  });

  it("counts the hunk it went to, even when the end of the file keeps it from being aligned", async () => {
    await open("commit", diffOf(100, [40, 93, 97]));
    await fireEvent.click(button("Next hunk"));
    await fireEvent(scroller(), new Event("scroll"));
    expect(counter()).toBe("Hunk 2 / 3");
    await fireEvent.click(button("Next hunk"));
    await fireEvent(scroller(), new Event("scroll"));
    expect(counter()).toBe("Hunk 3 / 3");
    expect(top()).toBe(100 * LINE - VIEW);
    await fireEvent.click(button("Previous hunk"));
    expect(counter()).toBe("Hunk 2 / 3");
  });

  it("after a scroll by hand, follows the shown area, and the buttons leave from it", async () => {
    await open("commit", diffOf(200, [40, 80, 120]));
    await scrollTo(75 * LINE);
    expect(counter()).toBe("Hunk 2 / 3");
    // Aucun bloc visible : le dernier au-dessus, et les boutons vont au plus proche.
    await scrollTo(100 * LINE);
    expect(counter()).toBe("Hunk 2 / 3");
    await fireEvent.click(button("Previous hunk"));
    expect(top()).toBe(77 * LINE);
    await scrollTo(100 * LINE);
    await fireEvent.click(button("Next hunk"));
    expect(top()).toBe(117 * LINE);
    await scrollTo(0);
    expect(counter()).toBe("Hunk 1 / 3");
    expect(button("Previous hunk")).toBeDisabled();
    await fireEvent.click(button("Next hunk"));
    expect(top()).toBe(37 * LINE);
    await scrollTo(180 * LINE);
    expect(counter()).toBe("Hunk 3 / 3");
    expect(button("Next hunk")).toBeDisabled();
    await fireEvent.click(button("Previous hunk"));
    expect(top()).toBe(117 * LINE);
  });
});

describe("explorer-l-historique CA-87 and CA-88: the overview band", () => {
  it("marks every changed row at its place, and a frame shows the visible part", async () => {
    await open("commit", diffOf(100, [40, 80]));
    expect(band()).toHaveAttribute("aria-hidden", "true");
    const marks = [...band()!.querySelectorAll("[data-mark=added]")];
    expect(marks.map((m) => px(m, "top"))).toEqual([80, 160]);
    expect(band()!.querySelector("[data-mark=removed]")).toBeNull();
    const frame = band()!.querySelector(".frame");
    expect([px(frame, "top"), px(frame, "height")]).toEqual([74, 20]);
    await scrollTo(50 * LINE);
    expect(px(band()!.querySelector(".frame"), "top")).toBe(100);
  });

  it("side by side, one band marks the removed rows and the added rows of both sides", async () => {
    const diff = diffOf(4, []);
    diff.lines[1] = { kind: "removed", oldNumber: 2, newNumber: null, text: "old" };
    diff.lines[2] = { kind: "added", oldNumber: null, newNumber: 2, text: "new" };
    await open("commit", diff, { layout: "split" });
    expect(document.querySelectorAll(".overview")).toHaveLength(1);
    // Trois rangées : les deux lignes se font face.
    for (const kind of ["removed", "added"])
      expect(px(band()!.querySelector(`[data-mark=${kind}]`), "top")).toBe(67);
  });

  it("a press brings its place to the middle of the area, a drag keeps scrolling", async () => {
    await open("commit", diffOf(100, [40]));
    await fireEvent.pointerDown(band()!, { button: 0, clientY: 160 });
    expect(top()).toBe(80 * LINE - VIEW / 2);
    await fireEvent.pointerMove(band()!, { clientY: 100 });
    expect(top()).toBe(50 * LINE - VIEW / 2);
    await fireEvent.pointerMove(band()!, { clientY: -40 });
    expect(top()).toBe(0);
    await fireEvent.pointerUp(band()!);
    await fireEvent.pointerMove(band()!, { clientY: 100 });
    expect(top()).toBe(0);
  });

  it("a press on the frame does not move the diff, then the diff follows the drag", async () => {
    await open("commit", diffOf(100, [40]));
    await fireEvent.pointerDown(band()!, { button: 0, clientY: 78 });
    expect(top()).toBe(37 * LINE);
    await fireEvent.pointerMove(band()!, { clientY: 98 });
    expect(top()).toBe(47 * LINE);
  });

  it("the wheel over the band scrolls the diff", async () => {
    await open("commit", diffOf(100, [40]));
    await fireEvent.wheel(band()!, { deltaY: 100 });
    expect(top()).toBe(37 * LINE + 100);
  });
});

describe("preparer-un-commit CA-54: after Stage hunk or Unstage hunk", () => {
  for (const [mode, verb] of [
    ["work", "Stage"],
    ["staged", "Unstage"],
  ] as const)
    it(`${verb} hunk aligns the first hunk left below, or the first of the file`, async () => {
      const view = await open(mode, diffOf(200, [40, 80, 120]));
      const hunks = () => screen.getAllByRole("button", { name: `${verb} hunk` });
      view.next(diffOf(200, [40, 120]));
      await fireEvent.click(hunks()[1]);
      await settle();
      expect(top()).toBe(117 * LINE + BAR);
      expect(counter()).toBe("Hunk 2 / 2");
      expect(band()!.querySelectorAll("[data-mark=added]")).toHaveLength(2);

      view.next(diffOf(200, [40]));
      await fireEvent.click(hunks()[1]);
      await settle();
      expect(top()).toBe(37 * LINE);
      expect(counter()).toBe("Hunk 1 / 1");

      view.next(diffOf(200, []));
      await fireEvent.click(hunks()[0]);
      await screen.findByText("No more changes in this file");
      expect(band()).toBeNull();
      expect(screen.queryByRole("button", { name: "Next hunk" })).toBeNull();
      expect(counter()).toBeUndefined();
    });

  it("a hunk refused by Git, then a later change of the tree, keep the scroll position", async () => {
    const apply = vi.fn(async () => {
      throw "Git refused.";
    });
    const view = await open("work", diffOf(200, [40, 80, 120]), { apply });
    await scrollTo(60 * LINE);
    await fireEvent.click(screen.getAllByRole("button", { name: "Stage hunk" })[1]);
    await screen.findByText("Git refused.");
    expect(top()).toBe(60 * LINE);
    await view.reread(diffOf(200, [40, 120]));
    expect(top()).toBe(60 * LINE);
  });
});

describe("explorer-l-historique CA-89: what does not move the diff", () => {
  it("Stage selected lines and a change of the tree keep the scroll position", async () => {
    const view = await open("work", diffOf(200, [40, 80, 120]));
    await scrollTo(75 * LINE);
    await fireEvent.pointerDown(document.querySelector("[data-line='80']")!, { button: 0 });
    view.next(diffOf(200, [40, 120]));
    await fireEvent.click(button("Stage selected lines"));
    await settle();
    expect(top()).toBe(75 * LINE);
    expect(counter()).toBe("Hunk 1 / 2");

    await view.reread(diffOf(200, [40, 77, 120]));
    expect(top()).toBe(75 * LINE);
    expect(counter()).toBe("Hunk 2 / 3");
    // Dans la limite de la nouvelle hauteur.
    await view.reread(diffOf(50, [40]));
    expect(top()).toBe(50 * LINE + BAR - VIEW);
  });

  it("switching between unified and side by side keeps the same line at the top", async () => {
    // Deux lignes supprimées puis deux ajoutées : 4 rangées en unifié, 2 côte à côte.
    const diff = diffOf(100, [22, 23, 60]);
    for (const at of [20, 21])
      diff.lines[at] = { kind: "removed", oldNumber: at + 1, newNumber: null, text: `row ${at}` };
    await open("commit", diff);
    await fireEvent.click(button("Next hunk"));
    await scrollTo(50 * LINE + 5);
    await fireEvent.click(screen.getByRole("radio", { name: "Side by side" }));
    expect(top()).toBe(BAR + 48 * LINE + 5);
    await fireEvent.click(screen.getByRole("radio", { name: "Unified" }));
    expect(top()).toBe(50 * LINE + 5);
    // Une ligne ajoutée en haut : sa rangée, en face de la ligne qu'elle remplace.
    await scrollTo(23 * LINE);
    await fireEvent.click(screen.getByRole("radio", { name: "Side by side" }));
    expect(top()).toBe(BAR + 21 * LINE);
    await scrollTo(0);
    await fireEvent.click(screen.getByRole("radio", { name: "Unified" }));
    expect(top()).toBe(0);
  });
});

describe("explorer-l-historique CA-90: nothing to look for", () => {
  it("a file only added opens on line 1, with one hunk and a band marked all along", async () => {
    const all = Array.from({ length: 50 }, (_, i) => i);
    for (const mode of ["commit", "work"] as const) {
      await open(mode, { ...diffOf(50, all), status: "added" });
      expect(top()).toBe(0);
      expect(counter()).toBe("Hunk 1 / 1");
      expect(button("Previous hunk")).toBeDisabled();
      expect(button("Next hunk")).toBeDisabled();
      const marks = band()!.querySelectorAll("[data-mark]");
      expect(marks).toHaveLength(1);
      expect([px(marks[0], "top"), px(marks[0], "height")]).toEqual([0, BAND]);
      cleanup();
    }
  });

  it("a file only deleted opens on line 1, with one hunk and a band marked all along", async () => {
    const lines = Array.from({ length: 50 }, (_, i) => ({
      kind: "removed" as const,
      oldNumber: i + 1,
      newNumber: null,
      text: `row ${i}`,
    }));
    for (const layout of ["unified", "split"]) {
      await open("commit", { ...diffOf(0, []), status: "deleted", lines }, { layout });
      expect(top()).toBe(0);
      expect(counter()).toBe("Hunk 1 / 1");
      const marks = band()!.querySelectorAll("[data-mark]");
      expect(marks).toHaveLength(1);
      expect(marks[0]).toHaveAttribute("data-mark", "removed");
      expect([px(marks[0], "top"), px(marks[0], "height")]).toEqual([0, BAND]);
      cleanup();
    }
  });

  it("a binary file and a folded diff have neither buttons, nor counter, nor band", async () => {
    const none = () => {
      expect(screen.queryByRole("button", { name: /^(Previous|Next) hunk$/ })).toBeNull();
      expect(counter()).toBeUndefined();
      expect(band()).toBeNull();
    };
    await open("commit", { ...diffOf(0, []), binary: true, oldSize: 1, newSize: 2 });
    none();
    cleanup();
    await open("commit", diffOf(5001, [4000]));
    none();
    await fireEvent.click(button("Show diff"));
    await settle();
    expect(top()).toBe(3997 * LINE);
    expect(band()).not.toBeNull();
  }, 20_000);

  it("a renamed file without any change has a band to scroll, but no hunk to go to", async () => {
    await open("commit", { ...diffOf(50, []), status: "renamed" });
    expect(band()).not.toBeNull();
    expect(counter()).toBeUndefined();
    expect(screen.queryByRole("button", { name: "Next hunk" })).toBeNull();
  });
});
