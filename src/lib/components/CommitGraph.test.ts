import { fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RefView } from "../bindings";
import CommitGraph from "./CommitGraph.svelte";
import type { WipCounts } from "../wipCounts";

const TIMESTAMP = 1705310400;

/** « 2024-01-15 10:00 » au format de `formatAbsolute`, fuseau local (calculé sans cette fonction). */
function absolute(timestamp: number): string {
  const d = new Date(timestamp * 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

function renderGraph(hiddenColumns: ("author" | "date" | "sha")[] = []) {
  return render(CommitGraph, {
    commits: [
      {
        id: "a".repeat(40),
        summary: "Work",
        author: "Alice Martin",
        authorEmail: "alice@example.com",
        merge: false,
        timestamp: TIMESTAMP,
        lane: 0,
        color: 0,
        edges: [],
      },
    ],
    refs: [],
    selected: null,
    hiddenColumns,
    onselect: vi.fn(),
    onhidecolumns: vi.fn(),
  });
}

const commit = (letter: string, summary: string) => ({
  id: letter.repeat(40),
  summary,
  author: "Alice Martin",
  authorEmail: "alice@example.com",
  merge: false,
  timestamp: TIMESTAMP,
  lane: 0,
  color: 0,
  edges: [],
});

function renderFramed(
  selected: string | null,
  options: { wipSelected?: boolean; hiddenColumns?: ("author" | "date" | "sha")[] } = {},
) {
  return render(CommitGraph, {
    commits: [commit("a", "One"), commit("b", "Two"), commit("c", "Stashed")],
    refs: [
      {
        name: "stash@{0}",
        kind: "stash" as const,
        target: "c".repeat(40),
        current: false,
        upstream: null,
        ahead: 0,
        behind: 0,
      },
    ],
    selected,
    hiddenColumns: options.hiddenColumns ?? [],
    wip: { counts: { modified: 2 } },
    wipSelected: options.wipSelected ?? false,
    onselect: vi.fn(),
    onhidecolumns: vi.fn(),
  });
}

describe("CommitGraph merge node", () => {
  const edges = [
    { kind: "out" as const, from: 0, to: 0, color: 0 },
    { kind: "out" as const, from: 0, to: 1, color: 1 },
  ];
  const draw = (merge: boolean, stash = false) =>
    render(CommitGraph, {
      commits: [
        {
          id: "m".repeat(40),
          summary: "Merge feature/graph",
          author: "Jean-Alexandre Gautreau",
          authorEmail: "jag@example.com",
          timestamp: TIMESTAMP,
          lane: 0,
          color: 0,
          edges,
          merge,
        },
      ],
      refs: stash
        ? [
            {
              name: "stash@{0}",
              kind: "stash" as const,
              target: "m".repeat(40),
              current: false,
              upstream: null,
              ahead: 0,
              behind: 0,
            },
          ]
        : [],
      selected: null,
      hiddenColumns: [],
      onselect: vi.fn(),
      onhidecolumns: vi.fn(),
    });

  it("explorer-l-historique CA-55: merge true draws the dot, merge false the circle, with the same edges", () => {
    const first = draw(true);
    const dot = first.container.querySelector("[data-node]") as HTMLElement;
    expect(dot).toHaveAttribute("data-shape", "dot");
    expect(dot.textContent?.trim()).toBe("");
    expect(first.container.querySelector(".author")).toHaveTextContent("Jean-Alexandre Gautreau");
    first.unmount();
    const second = draw(false);
    const circle = second.container.querySelector("[data-node]") as HTMLElement;
    expect(circle).toHaveAttribute("data-shape", "circle");
    expect(circle.textContent?.trim()).toBe("JG");
  });

  it("explorer-l-historique CA-30: a stash row stays a square even when merge is true", () => {
    const { container } = draw(true, true);
    expect(container.querySelector("[data-node]")).toHaveAttribute("data-shape", "square");
  });
});

describe("CommitGraph selection frame", () => {
  it("explorer-l-historique CA-36: a selected commit has one frame, in its row only", () => {
    renderFramed("b".repeat(40));
    const frames = document.querySelectorAll("[data-frame]");
    expect(frames).toHaveLength(1);
    expect(
      frames[0].closest(".row")?.querySelector('[data-commit="' + "b".repeat(40) + '"]'),
    ).not.toBeNull();
  });

  it("explorer-l-historique CA-36: a selected stash row has one frame", () => {
    renderFramed("c".repeat(40));
    const frames = document.querySelectorAll("[data-frame]");
    expect(frames).toHaveLength(1);
    expect(
      frames[0].closest(".row")?.querySelector('[data-node][data-shape="square"]'),
    ).not.toBeNull();
  });

  it("explorer-l-historique CA-36: the WIP row has the frame when selected, and no other row has one", () => {
    renderFramed(null, { wipSelected: true });
    const frames = document.querySelectorAll("[data-frame]");
    expect(frames).toHaveLength(1);
    expect(frames[0].closest(".row")?.classList.contains("wip")).toBe(true);
  });

  it("explorer-l-historique CA-36: the frame spans the grid from the Graph column to the last one, whatever columns are hidden", () => {
    renderFramed("a".repeat(40), { hiddenColumns: ["sha"] });
    const row = document.querySelector("[data-frame]")!.closest(".row")!;
    expect(row.querySelector(".sha")).toBeNull();
    expect(row.querySelector(".author")).not.toBeNull();
    expect(document.querySelectorAll("[data-frame]")).toHaveLength(1);
  });
});

describe("CommitGraph deselection", () => {
  const setup = (selected: string | null, wipSelected = false) => {
    const ondeselect = vi.fn();
    const onselect = vi.fn();
    const onselectwip = vi.fn();
    render(CommitGraph, {
      commits: [commit("a", "One"), commit("b", "Two")],
      refs: [],
      selected,
      hiddenColumns: [],
      wip: { counts: { modified: 2 } },
      wipSelected,
      onselect,
      onselectwip,
      ondeselect,
      onhidecolumns: vi.fn(),
    });
    return { ondeselect, onselect, onselectwip };
  };
  const one = () => screen.getByRole("button", { name: /One/ });
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it("explorer-l-historique CA-48: a lone click on the selected commit deselects it once the double-click window is over", async () => {
    vi.useFakeTimers();
    try {
      const { ondeselect, onselect } = setup("a".repeat(40));
      await fireEvent.click(one(), { detail: 1 });
      await wait(400);
      expect(ondeselect).not.toHaveBeenCalled();
      await wait(200);
      expect(ondeselect).toHaveBeenCalledTimes(1);
      expect(onselect).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("explorer-l-historique CA-48: a lone click on the selected WIP row deselects it", async () => {
    vi.useFakeTimers();
    try {
      const { ondeselect } = setup(null, true);
      await fireEvent.click(screen.getByRole("button", { name: /WIP/ }), { detail: 1 });
      await wait(500);
      expect(ondeselect).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("explorer-l-historique CA-48: a second click or a dblclick cancels the deselection; Enter never deselects", async () => {
    vi.useFakeTimers();
    try {
      const { ondeselect } = setup("a".repeat(40));
      await fireEvent.click(one(), { detail: 1 });
      await fireEvent.click(one(), { detail: 2 });
      await fireEvent.dblClick(one());
      await wait(500);
      expect(ondeselect).not.toHaveBeenCalled();
      await fireEvent.click(one(), { detail: 1 });
      await fireEvent.dblClick(one());
      await wait(500);
      expect(ondeselect).not.toHaveBeenCalled();
      await fireEvent.click(one(), { detail: 0 });
      await wait(500);
      expect(ondeselect).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("preparer-un-commit CA-55: the end of a double-click started on DiffView, that the graph just replaced, selects no row", async () => {
    const { onselect } = setup(null, true);
    await fireEvent.click(one(), { detail: 2 });
    expect(onselect).not.toHaveBeenCalled();
  });

  it("explorer-l-historique CA-48: a click on a row that is not selected selects it at once, without delay", async () => {
    vi.useFakeTimers();
    try {
      const { onselect, ondeselect } = setup("a".repeat(40));
      await fireEvent.click(screen.getByRole("button", { name: /Two/ }), { detail: 1 });
      expect(onselect).toHaveBeenCalledWith("b".repeat(40));
      await wait(500);
      expect(ondeselect).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("CommitGraph WIP link", () => {
  const headRef = (letter: string) => ({
    name: "main",
    kind: "branch" as const,
    target: letter.repeat(40),
    current: true,
    upstream: null,
    ahead: 0,
    behind: 0,
  });

  function renderWip(wip: { counts: WipCounts } | null, head = "c") {
    return render(CommitGraph, {
      commits: [commit("a", "One"), commit("b", "Two"), commit("c", "Three"), commit("d", "Four")],
      refs: [headRef(head)],
      selected: null,
      hiddenColumns: [],
      wip,
      onselect: vi.fn(),
      onhidecolumns: vi.fn(),
    });
  }

  it("explorer-l-historique CA-39: a dashed link in the lane colour of the current branch goes from the WIP row to the last commit, drawn after the rows", () => {
    renderWip({ counts: { modified: 1 } });
    const link = document.querySelector("[data-wip-link]") as SVGElement;
    expect(link).not.toBeNull();
    expect(link.querySelector("path.wip-link-line")).not.toBeNull();
    expect(link.getAttribute("height")).toBe(String(2 * 34 + 17));
    expect(link.style.getPropertyValue("--lane")).toBe("var(--lane-1)");
    const rows = [...document.querySelectorAll(".spacer > .row")];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[rows.length - 1].compareDocumentPosition(link)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("explorer-l-historique CA-39: the link spans rows that are not rendered, up to the last commit of a long history", () => {
    const many = Array.from({ length: 300 }, (_, i) => ({
      ...commit("a", `Commit ${i}`),
      id: String(i).padStart(40, "0"),
    }));
    render(CommitGraph, {
      commits: many,
      refs: [{ ...headRef("0"), target: many[250].id }],
      selected: null,
      hiddenColumns: [],
      wip: { counts: { modified: 1 } },
      onselect: vi.fn(),
      onhidecolumns: vi.fn(),
    });
    expect(document.querySelectorAll(".spacer > .row").length).toBeLessThan(250);
    const link = document.querySelector("[data-wip-link]") as SVGElement;
    expect(link.getAttribute("height")).toBe(String(250 * 34 + 17));
  });

  it("explorer-l-historique CA-39: a clean tree has neither a WIP node nor a link", () => {
    renderWip(null);
    expect(document.querySelector("[data-wip-link]")).toBeNull();
    expect(document.querySelector("[data-node][data-wip]")).toBeNull();
  });

  it("explorer-l-historique CA-39: with the last commit on the first row, the link still reaches its node", () => {
    renderWip({ counts: { modified: 1 } }, "a");
    expect(document.querySelector("[data-wip-link]")?.getAttribute("height")).toBe("17");
    expect(document.querySelector("[data-node][data-wip]")).not.toBeNull();
  });
});

describe("CommitGraph WIP lane", () => {
  afterEach(() => vi.restoreAllMocks());
  const e = (kind: "through" | "in" | "out", lane: number) => ({
    kind,
    from: lane,
    to: lane,
    color: lane,
  });
  // A on lane 0, the current branch `h` on lane 1, B on lane 2.
  const commits = [
    { ...commit("b", "B tip"), lane: 2, color: 2, edges: [e("through", 0), e("out", 2)] },
    {
      ...commit("h", "Head"),
      lane: 1,
      color: 1,
      edges: [e("through", 0), e("out", 1), e("through", 2)],
    },
    { ...commit("a", "A"), lane: 0, color: 0, edges: [e("out", 0)] },
  ];
  const refs = [
    {
      name: "feature/profiles",
      kind: "branch" as const,
      target: "h".repeat(40),
      current: true,
      upstream: null,
      ahead: 0,
      behind: 0,
    },
  ];
  function renderLanes(wip: { counts: WipCounts } | null, savedWidth?: number) {
    return render(CommitGraph, {
      savedWidth,
      commits,
      refs,
      selected: null,
      hiddenColumns: [],
      wip,
      onselect: vi.fn(),
      onhidecolumns: vi.fn(),
    });
  }
  const slotLeft = (row: Element) => (row.querySelector(".node-slot") as HTMLElement).style.left;
  const dataRows = () => [...document.querySelectorAll(".spacer > .row")];
  const pathStarts = (row: Element) =>
    [...row.querySelectorAll("svg path")].map((p) => p.getAttribute("d")?.split(/[VHQ]/)[0]);

  it("explorer-l-historique CA-39: with the WIP row, the WIP node sits on the lane of the current branch and nothing is projected: A, the current branch and B keep their lanes", () => {
    renderLanes({ counts: { modified: 1 } }, 200);
    const [b, h, a] = dataRows();
    expect(slotLeft(document.querySelector(".row.wip")!)).toBe("30px");
    expect(slotLeft(h)).toBe("30px");
    expect(slotLeft(b)).toBe("56px");
    expect(slotLeft(a)).toBe("4px");
    expect(pathStarts(b)).toEqual(["M16 0", "M68 17"]);
    expect(pathStarts(h)).toEqual(["M16 0", "M42 17", "M68 0"]);
  });

  it("explorer-l-historique CA-39: the dashed link is a straight vertical segment in the lane of the current branch, from the WIP row to the node of its last commit, without elbow", () => {
    renderLanes({ counts: { modified: 1 } });
    const link = document.querySelector("[data-wip-link]")!;
    expect(link.getAttribute("height")).toBe(String(34 + 17));
    const d = link.querySelector("path.wip-link-line")!.getAttribute("d")!;
    expect(d).toBe("M42 0V51");
    expect(link.querySelector("path.wip-link-gap")).toBeNull();
  });

  it("explorer-l-historique CA-39: the rows are drawn the same with and without the WIP row", async () => {
    const { rerender } = renderLanes(null);
    const snapshot = () => dataRows().map((row) => [slotLeft(row), pathStarts(row)]);
    const clean = snapshot();
    await rerender({ wip: { counts: { modified: 1 } } });
    expect(snapshot()).toEqual(clean);
    expect(clean[1]).toEqual(["30px", ["M16 0", "M42 17", "M68 0"]]);
  });

  it("explorer-l-historique CA-54: the width does not move when the WIP appears, a double-click recomputes it counting the lanes of the layout with the WIP", async () => {
    // Zone mesurée et arbre lu : le défaut est figé à l'ouverture, avant l'apparition du WIP.
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1000);
    const { rerender } = render(CommitGraph, {
      commits,
      refs,
      selected: null,
      hiddenColumns: [],
      wip: null,
      settled: true,
      onselect: vi.fn(),
      onhidecolumns: vi.fn(),
    });
    const separator = () => document.querySelector('[role=separator][aria-label="Resize graph"]')!;
    expect(separator().getAttribute("aria-valuenow")).toBe("84");
    // La mise en page avec WIP pousse une branche sur une lane de plus.
    const pushed = commits.map((c) => (c.id === "b".repeat(40) ? { ...c, lane: 3 } : c));
    await rerender({ wip: { counts: { modified: 1 } }, commits: pushed });
    expect(separator().getAttribute("aria-valuenow")).toBe("84");
    expect(document.querySelector("[data-fade]")).not.toBeNull();
    await fireEvent.dblClick(separator());
    expect(separator().getAttribute("aria-valuenow")).toBe("110");
  });
});

describe("CommitGraph resizable columns", () => {
  type Id = "refs" | "author" | "date" | "sha";
  const FALLBACK: Record<Id, number> = { refs: 100, author: 60, date: 44, sha: 40 };
  let rowsWidth = 0;

  beforeEach(() => {
    rowsWidth = 0;
    vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(function (this: Element) {
      return this.classList.contains("rows") ? rowsWidth : 0;
    });
    HTMLElement.prototype.setPointerCapture = vi.fn();
  });
  afterEach(() => vi.restoreAllMocks());

  const handle = (id: Id) =>
    document.querySelector<HTMLElement>(`[role=separator][data-column=${id}]`)!;
  const splitter = () =>
    document.querySelector<HTMLElement>("[role=separator]:not([data-column])")!;
  const width = (id: Id) => Number(handle(id).getAttribute("aria-valuenow"));
  const widths = () => ({
    refs: width("refs"),
    author: width("author"),
    date: width("date"),
    sha: width("sha"),
  });
  const pointer = (el: Element, type: string, clientX: number) =>
    fireEvent(el, new MouseEvent(type, { clientX, button: 0, bubbles: true }));
  async function drag(id: Id, from: number, to: number) {
    await pointer(handle(id), "pointerdown", from);
    await pointer(handle(id), "pointermove", to);
    await pointer(handle(id), "pointerup", to);
  }

  function renderWidths(
    columnWidths: Partial<Record<Id, number>> = {},
    extra: Record<string, unknown> = {},
  ) {
    const oncolumnwidth = vi.fn();
    const onwidth = vi.fn();
    const view = render(CommitGraph, {
      commits: [{ ...commit("a", "One"), lane: 4 }],
      refs: [],
      selected: null,
      hiddenColumns: [],
      columnWidths,
      oncolumnwidth,
      onwidth,
      onselect: vi.fn(),
      onhidecolumns: vi.fn(),
      ...extra,
    });
    return { ...view, oncolumnwidth, onwidth };
  }

  it("organiser-l-espace CA-19: dragging the right edge of a header sets its width alone, written once at the end of the gesture", async () => {
    rowsWidth = 1400;
    const { oncolumnwidth } = renderWidths();
    const before = widths();
    const graph = splitter().getAttribute("aria-valuenow");
    await pointer(handle("author"), "pointerdown", 500);
    await pointer(handle("author"), "pointermove", 520);
    await pointer(handle("author"), "pointermove", 540);
    expect(width("author")).toBe(200);
    expect(oncolumnwidth).not.toHaveBeenCalled();
    await pointer(handle("author"), "pointerup", 540);
    expect(widths()).toEqual({ ...before, author: 200 });
    expect(splitter().getAttribute("aria-valuenow")).toBe(graph);
    expect(oncolumnwidth).toHaveBeenCalledTimes(1);
    expect(oncolumnwidth).toHaveBeenCalledWith({ author: 200 });
    expect(document.querySelector<HTMLElement>(".graph")!.getAttribute("style")).toContain("200px");
  });

  it("organiser-l-espace CA-19: a gesture that moves nothing writes nothing, and a width set before is shown", async () => {
    rowsWidth = 1400;
    const { oncolumnwidth } = renderWidths({ refs: 260, sha: 90 });
    expect(widths()).toEqual({ refs: 260, author: 160, date: 110, sha: 90 });
    await drag("date", 300, 300);
    expect(oncolumnwidth).not.toHaveBeenCalled();
  });

  it("organiser-l-espace CA-17: the grid exposes the real refs column width, which the inline message follows", () => {
    rowsWidth = 1400;
    renderWidths({ refs: 260 });
    expect(
      document.querySelector<HTMLElement>(".graph")!.style.getPropertyValue("--refs-width"),
    ).toBe("260px");
  });

  it("organiser-l-espace CA-20: double-click on the right edge goes back to the default and clears the stored width", async () => {
    rowsWidth = 1400;
    const { oncolumnwidth } = renderWidths({ refs: 260, author: 220, date: 150, sha: 100 });
    expect(width("refs")).toBe(260);
    await fireEvent.dblClick(handle("refs"));
    expect(width("refs")).toBe(180);
    expect(oncolumnwidth).toHaveBeenLastCalledWith({ author: 220, date: 150, sha: 100 });
    await fireEvent.dblClick(handle("author"));
    await fireEvent.dblClick(handle("date"));
    await fireEvent.dblClick(handle("sha"));
    expect(widths()).toEqual({ refs: 180, author: 160, date: 110, sha: 76 });
    expect(oncolumnwidth).toHaveBeenLastCalledWith({});
  });

  it("organiser-l-espace CA-21: dragging left stops at the whole title, the fallback width without measure", async () => {
    rowsWidth = 1400;
    renderWidths();
    for (const id of ["refs", "author", "date", "sha"] as const) {
      await drag(id, 900, 0);
      expect(width(id)).toBe(FALLBACK[id]);
      expect(handle(id).getAttribute("aria-valuemin")).toBe(String(FALLBACK[id]));
    }
  });

  it("organiser-l-espace CA-21: dragging right stops when the message reaches 200 px, graph included", async () => {
    rowsWidth = 1000;
    renderWidths();
    const graph = Number(splitter().getAttribute("aria-valuenow"));
    const others = width("author") + width("date") + width("sha");
    await drag("refs", 0, 5000);
    expect(width("refs")).toBe(1000 - graph - 200 - others);
    expect(handle("refs").getAttribute("aria-valuemax")).toBe(String(width("refs")));
  });

  it("organiser-l-espace CA-21: the arrows move a column by 10 px within the same bounds", async () => {
    rowsWidth = 1400;
    const { oncolumnwidth } = renderWidths();
    await fireEvent.keyDown(handle("date"), { key: "ArrowRight" });
    expect(width("date")).toBe(120);
    expect(oncolumnwidth).toHaveBeenLastCalledWith({ date: 120 });
    for (let i = 0; i < 20; i++) await fireEvent.keyDown(handle("date"), { key: "ArrowLeft" });
    expect(width("date")).toBe(FALLBACK.date);
  });

  it("organiser-l-espace CA-23: a narrow zone shrinks the four columns together, none under its title, and writes nothing", async () => {
    rowsWidth = 1000;
    const { oncolumnwidth } = renderWidths({ refs: 300, author: 300, date: 300, sha: 300 });
    const graph = Number(splitter().getAttribute("aria-valuenow"));
    const shown = widths();
    const total = shown.refs + shown.author + shown.date + shown.sha;
    expect(total).toBe(1000 - graph - 200);
    for (const id of ["refs", "author", "date", "sha"] as const) {
      expect(shown[id]).toBeLessThan(300);
      expect(shown[id]).toBeGreaterThanOrEqual(FALLBACK[id]);
    }
    expect(oncolumnwidth).not.toHaveBeenCalled();
  });

  it("organiser-l-espace CA-23: a hidden column does not count, and keeps its set width when shown again", async () => {
    rowsWidth = 900;
    const { rerender } = renderWidths({ author: 300 }, { hiddenColumns: ["author"] });
    expect(document.querySelector("[data-column=author]")).toBeNull();
    expect(width("refs")).toBe(180);
    expect(width("date")).toBe(110);
    expect(width("sha")).toBe(76);
    await rerender({ hiddenColumns: [] });
    expect(width("author")).toBeGreaterThan(160);
  });

  it("organiser-l-espace CA-13: the graph splitter keeps 200 px for the message and never goes under 64 px", async () => {
    rowsWidth = 800;
    const { onwidth } = renderWidths({}, { commits: [{ ...commit("a", "One"), lane: 20 }] });
    for (let i = 0; i < 30; i++) await fireEvent.keyDown(splitter(), { key: "ArrowLeft" });
    expect(splitter().getAttribute("aria-valuenow")).toBe("64");
    for (let i = 0; i < 30; i++) await fireEvent.keyDown(splitter(), { key: "ArrowRight" });
    const graph = Number(splitter().getAttribute("aria-valuenow"));
    const minColumns = FALLBACK.refs + FALLBACK.author + FALLBACK.date + FALLBACK.sha;
    expect(graph).toBe(800 - 200 - minColumns);
    expect(splitter().getAttribute("aria-valuemax")).toBe(String(graph));
    expect(onwidth).toHaveBeenLastCalledWith(graph);
    await pointer(splitter(), "pointerdown", 0);
    await pointer(splitter(), "pointermove", 5000);
    await pointer(splitter(), "pointerup", 5000);
    expect(Number(splitter().getAttribute("aria-valuenow"))).toBe(graph);
  });
});

describe("CommitGraph line band", () => {
  it("explorer-l-historique CA-9: every row, WIP included, has a band from its node and no leading trait", () => {
    renderFramed(null);
    const rows = [...document.querySelectorAll(".row")];
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row.querySelector("[data-band]")).not.toBeNull();
      expect(row.querySelector("[data-lanes] [data-band-graph]")).not.toBeNull();
    }
    expect(document.querySelector("[data-trait]")).toBeNull();
    expect(document.querySelector(".trait")).toBeNull();
  });

  it("explorer-l-historique CA-9: the graph segment starts at the centre of the node (16 px for lane 0)", () => {
    renderFramed(null);
    const segment = document.querySelector("[data-band-graph]") as HTMLElement;
    expect(segment.style.left).toBe("16px");
  });

  it("explorer-l-historique CA-9: a lane cut by the graph width has no graph segment, the message band stays", () => {
    render(CommitGraph, {
      commits: [{ ...commit("a", "Far"), lane: 20 }],
      refs: [],
      selected: null,
      hiddenColumns: [],
      savedWidth: 120,
      onselect: vi.fn(),
      onhidecolumns: vi.fn(),
    });
    expect(document.querySelector("[data-band]")).not.toBeNull();
    expect(document.querySelector("[data-band-graph]")).toBeNull();
  });
});

describe("CommitGraph branch recall", () => {
  const edge = (kind: "through" | "in" | "out") => ({ kind, from: 0, to: 0, color: 0 });
  const chain = [
    { ...commit("a", "Tip"), edges: [edge("out")] },
    { ...commit("b", "Middle"), edges: [edge("in"), edge("out")] },
    { ...commit("c", "Base"), edges: [edge("in")] },
  ];
  const branch: RefView = {
    name: "feature/graph",
    kind: "branch",
    target: "a".repeat(40),
    current: false,
    upstream: null,
    ahead: 0,
    behind: 0,
  };

  function renderChain(refs = [branch], extra: Record<string, unknown> = {}) {
    return render(CommitGraph, {
      commits: chain,
      refs,
      selected: null,
      hiddenColumns: [],
      onselect: vi.fn(),
      onhidecolumns: vi.fn(),
      ...extra,
    });
  }

  const rowOf = (summary: string) => screen.getByRole("button", { name: summary }).closest(".row")!;

  it("explorer-l-historique CA-51: hovering a row without RefLabel shows the branch of its lane, and leaving removes it", async () => {
    renderChain();
    expect(document.querySelector("[data-ref-recall]")).toBeNull();
    await fireEvent.mouseEnter(rowOf("Base"));
    const recall = rowOf("Base").querySelector("[data-ref-recall]");
    expect(recall).toHaveTextContent("feature/graph");
    expect(document.querySelectorAll("[data-ref-recall]")).toHaveLength(1);
    await fireEvent.mouseLeave(rowOf("Base"));
    expect(document.querySelector("[data-ref-recall]")).toBeNull();
  });

  it("explorer-l-historique CA-51: the keyboard focus of the summary shows it too, and the blur removes it", async () => {
    renderChain();
    await fireEvent.focus(screen.getByRole("button", { name: "Middle" }));
    expect(rowOf("Middle").querySelector("[data-ref-recall]")).toHaveTextContent("feature/graph");
    await fireEvent.blur(screen.getByRole("button", { name: "Middle" }));
    expect(document.querySelector("[data-ref-recall]")).toBeNull();
  });

  it("explorer-l-historique CA-51: the recall is not a ref label: no checkout, no branch menu", async () => {
    const onrefdblclick = vi.fn();
    const onrefcontextmenu = vi.fn();
    renderChain([branch], { onrefdblclick, onrefcontextmenu, onrefclick: vi.fn() });
    await fireEvent.mouseEnter(rowOf("Base"));
    const recall = rowOf("Base").querySelector("[data-ref-recall]")!;
    expect(recall.hasAttribute("data-ref")).toBe(false);
    expect(recall.querySelector("button")).toBeNull();
    await fireEvent.dblClick(recall);
    await fireEvent.contextMenu(recall);
    expect(onrefdblclick).not.toHaveBeenCalled();
    expect(onrefcontextmenu).not.toHaveBeenCalled();
  });

  it("explorer-l-historique CA-51: the recall has no origin/ and the icons of the branch label", async () => {
    const iconsAt = async (refs: RefView[]) => {
      const view = renderChain(refs);
      await fireEvent.mouseEnter(rowOf("Base"));
      const recall = rowOf("Base").querySelector("[data-ref-recall]") as HTMLElement;
      const out = {
        text: recall.querySelector(".name")?.textContent,
        icons: [...recall.querySelectorAll("[data-icon]")].map(
          (i) => (i as HTMLElement).dataset.icon,
        ),
      };
      view.unmount();
      return out;
    };
    const remote: RefView = { ...branch, name: "origin/feature/graph", kind: "remote" };
    expect(await iconsAt([remote])).toEqual({ text: "feature/graph", icons: ["remote"] });
    expect(await iconsAt([branch])).toEqual({ text: "feature/graph", icons: ["local"] });
    expect(await iconsAt([{ ...branch, upstream: "origin/feature/graph" }, remote])).toEqual({
      text: "feature/graph",
      icons: ["local", "remote"],
    });
  });

  it("explorer-l-historique CA-51: a row that carries a RefLabel has no recall", async () => {
    renderChain();
    await fireEvent.mouseEnter(rowOf("Tip"));
    expect(document.querySelector("[data-ref-recall]")).toBeNull();
    expect(rowOf("Tip").querySelector("[data-ref]")).not.toBeNull();
  });

  it("explorer-l-historique CA-51: no recall when no branch is reached (a tag does not count)", async () => {
    renderChain([{ ...branch, kind: "tag", name: "v1.0" }]);
    await fireEvent.mouseEnter(rowOf("Base"));
    expect(document.querySelector("[data-ref-recall]")).toBeNull();
    await fireEvent.mouseEnter(rowOf("Middle"));
    expect(document.querySelector("[data-ref-recall]")).toBeNull();
  });
});

describe("CommitGraph node tooltip", () => {
  const TEXT = "Valérie Olivier <v.olivier@pro-company.fr>";
  const edges = [
    { kind: "out" as const, from: 0, to: 0, color: 0 },
    { kind: "out" as const, from: 0, to: 1, color: 1 },
  ];
  const draw = (merge: boolean, hiddenColumns: ("author" | "date" | "sha")[] = []) =>
    render(CommitGraph, {
      commits: [
        {
          id: "v".repeat(40),
          summary: "Single sign-on",
          author: "Valérie Olivier",
          authorEmail: "v.olivier@pro-company.fr",
          merge,
          timestamp: TIMESTAMP,
          lane: 0,
          color: 0,
          edges: merge ? edges : [],
        },
      ],
      refs: [],
      selected: null,
      hiddenColumns,
      onselect: vi.fn(),
      onhidecolumns: vi.fn(),
    });

  for (const merge of [false, true]) {
    it(`explorer-l-historique CA-56: the ${merge ? "merge dot" : "circle"} shows the author tooltip on hover and on focus, same text as the Author column`, async () => {
      draw(merge);
      const node = document.querySelector("[data-node]")!.closest("[tabindex]") as HTMLElement;
      expect(node).not.toBeNull();
      expect(screen.queryByRole("tooltip")).toBeNull();

      await fireEvent.mouseEnter(node);
      const tip = screen.getByRole("tooltip");
      expect(tip.textContent).toBe(TEXT);
      expect(node.getAttribute("aria-describedby")).toBe(tip.id);
      await fireEvent.mouseLeave(node);
      expect(screen.queryByRole("tooltip")).toBeNull();
      expect(node.getAttribute("aria-describedby")).toBeNull();

      await fireEvent.focus(node);
      expect(screen.getByRole("tooltip").textContent).toBe(TEXT);
      await fireEvent.blur(node);
      expect(screen.queryByRole("tooltip")).toBeNull();

      // Même texte que l'infobulle de la colonne Auteur.
      await fireEvent.mouseEnter(document.querySelector(".author")!);
      expect(screen.getByRole("tooltip").textContent).toBe(TEXT);
    });
  }

  it("explorer-l-historique CA-56: the node keeps its tooltip when the Author column is hidden", async () => {
    draw(false, ["author"]);
    const node = document.querySelector("[data-node]")!.closest("[tabindex]") as HTMLElement;
    await fireEvent.focus(node);
    expect(screen.getByRole("tooltip").textContent).toBe(TEXT);
  });

  it("explorer-l-historique CA-56: the WIP node and a stash node have no tooltip and no focus stop", async () => {
    renderFramed(null);
    const nodes = [...document.querySelectorAll("[data-node]")] as HTMLElement[];
    const wip = nodes.find((n) => n.hasAttribute("data-wip"))!;
    const stash = nodes.find((n) => n.getAttribute("data-shape") === "square")!;
    for (const node of [wip, stash]) {
      expect(node.closest("[tabindex]")).toBeNull();
      await fireEvent.mouseEnter(node.parentElement!);
      await fireEvent.focus(node.parentElement!);
      expect(screen.queryByRole("tooltip")).toBeNull();
    }
  });
});

describe("CommitGraph date tooltip", () => {
  it("explorer-l-historique CA-15: the absolute date shows when the summary button has the focus and goes away on blur", async () => {
    renderGraph();
    const summary = screen.getByRole("button", { name: "Work" });
    expect(screen.queryByRole("tooltip")).toBeNull();

    await fireEvent.focus(summary);
    const tip = screen.getByRole("tooltip");
    expect(tip.textContent).toBe(absolute(TIMESTAMP));
    expect(summary.getAttribute("aria-describedby")).toBe(tip.id);

    await fireEvent.blur(summary);
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(summary.getAttribute("aria-describedby")).toBeNull();
  });

  it("explorer-l-historique CA-15: hovering the date still shows it", async () => {
    renderGraph();
    await fireEvent.mouseEnter(document.querySelector("time")!);
    expect(screen.getByRole("tooltip").textContent).toBe(absolute(TIMESTAMP));
  });

  it("explorer-l-historique CA-15: a hidden date column shows nothing at the focus", async () => {
    renderGraph(["date"]);
    await fireEvent.focus(screen.getByRole("button", { name: "Work" }));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("CommitGraph WIP counters", () => {
  function renderCounters(counts: WipCounts | null) {
    return render(CommitGraph, {
      commits: [commit("a", "One")],
      refs: [],
      selected: null,
      hiddenColumns: [],
      wip: { counts },
      onselect: vi.fn(),
      onhidecolumns: vi.fn(),
    });
  }
  const wipRow = () => document.querySelector("button[data-wip]") as HTMLElement;
  const counters = () => [...wipRow().querySelectorAll("[data-wip-count]")] as HTMLElement[];

  it("preparer-un-commit CA-1, CA-47: after WIP, pencil 3, + 5, − 2, → 1 in this order, with the file status icons, colours and tooltips, and no « changed files »", () => {
    renderCounters({ modified: 3, added: 5, deleted: 2, renamed: 1 });
    expect(wipRow().textContent).not.toMatch(/changed file/);
    const all = counters();
    expect(all.map((c) => c.textContent?.trim())).toEqual(["3", "5", "2", "1"]);
    expect(all.map((c) => c.getAttribute("title"))).toEqual([
      "3 modified",
      "5 added",
      "2 deleted",
      "1 renamed",
    ]);
    const icons = all.map((c) => c.querySelector(".file-status")!);
    expect(
      icons.map((i) =>
        [...i.classList].find((k) => k !== "file-status" && !k.startsWith("svelte-")),
      ),
    ).toEqual(["modified", "added", "deleted", "renamed"]);
    expect(icons[0].querySelector("svg")!.classList.contains("lucide-pencil")).toBe(true);
    expect(icons[1].querySelector("svg")!.classList.contains("lucide-plus")).toBe(true);
    expect(icons[2].querySelector("svg")!.classList.contains("lucide-minus")).toBe(true);
    expect(icons[3].querySelector("svg")!.classList.contains("lucide-arrow-right")).toBe(true);
    // L'icône du compteur ne porte pas son propre nom : l'infobulle et le nom accessible sont ceux du compteur.
    for (const icon of icons) {
      expect(icon).not.toHaveAttribute("title");
      expect(icon).toHaveAttribute("aria-hidden", "true");
    }
    expect(all[0].compareDocumentPosition(wipRow().querySelector(".wip-name")!)).toBe(
      Node.DOCUMENT_POSITION_PRECEDING,
    );
  });

  it("preparer-un-commit CA-44: only the non-zero counters are shown", () => {
    renderCounters({ modified: 1, added: 0, deleted: 0, renamed: 0, conflicted: 0 });
    expect(counters().map((c) => c.getAttribute("title"))).toEqual(["1 modified"]);
  });

  it("preparer-un-commit CA-45, CA-47: a conflict counter comes last, after →, with the warning icon and its plural", () => {
    renderCounters({ conflicted: 2, renamed: 1, modified: 1 });
    const all = counters();
    expect(all.map((c) => c.getAttribute("title"))).toEqual([
      "1 modified",
      "1 renamed",
      "2 conflicts",
    ]);
    expect(all[2].querySelector(".file-status")!.classList.contains("conflicted")).toBe(true);
    expect(all[2].querySelector("svg")!.classList.contains("lucide-triangle-alert")).toBe(true);
  });

  it("preparer-un-commit CA-48: the accessible name starts with WIP and states the counters shown", () => {
    renderCounters({ modified: 3, added: 5, conflicted: 1 });
    expect(screen.getByRole("button", { name: "WIP, 3 modified, 5 added, 1 conflict" })).toBe(
      wipRow(),
    );
  });

  it("preparer-un-commit CA-49: without any change, or before the tree is read, the WIP row has no counter", async () => {
    const { rerender } = renderCounters({});
    expect(counters()).toHaveLength(0);
    expect(screen.getByRole("button", { name: "WIP" })).toBe(wipRow());
    await rerender({ wip: { counts: null } });
    expect(counters()).toHaveLength(0);
  });
});

describe("CommitGraph gitmoji", () => {
  it("explorer-l-historique CA-70: a gitmoji code of the message reads as its emoji, accessible name included", () => {
    render(CommitGraph, {
      commits: [commit("a", ":bug: fix the token check")],
      refs: [],
      selected: null,
      hiddenColumns: [],
      onselect: vi.fn(),
      onhidecolumns: vi.fn(),
    });
    expect(screen.getByRole("button", { name: "🐛 fix the token check" })).toHaveAttribute(
      "data-commit",
    );
  });
});
