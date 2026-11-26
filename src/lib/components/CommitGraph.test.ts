import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import CommitGraph from "./CommitGraph.svelte";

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
    wip: { count: 2 },
    wipSelected: options.wipSelected ?? false,
    onselect: vi.fn(),
    onhidecolumns: vi.fn(),
  });
}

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
