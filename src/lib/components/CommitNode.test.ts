import { render } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import CommitNode from "./CommitNode.svelte";

describe("CommitNode", () => {
  it("explorer-l-historique CA-30: a stash node is a square with an archive icon and no initials", () => {
    const { container } = render(CommitNode, {
      author: "Jean-Alexandre Gautreau",
      color: 2,
      stash: true,
    });
    const node = container.querySelector("[data-node]") as HTMLElement;
    expect(node).toHaveAttribute("data-shape", "square");
    expect(node.style.getPropertyValue("--lane")).toBe("var(--lane-3)");
    expect(node.querySelector("[data-icon=stash]")).not.toBeNull();
    expect(node.textContent?.trim()).toBe("");
  });

  it("preparer-un-commit CA-1: the WIP node is a dashed circle without initials, told apart by its data attribute", () => {
    const { container } = render(CommitNode, { author: "Alice Martin", color: 1, wip: true });
    const node = container.querySelector("[data-node]") as HTMLElement;
    expect(node).toHaveAttribute("data-shape", "circle");
    expect(node).toHaveAttribute("data-wip");
    expect(node.style.getPropertyValue("--lane")).toBe("var(--lane-2)");
    expect(node.textContent?.trim()).toBe("");
    expect(node.querySelector("svg")).toBeNull();
  });

  it("preparer-un-commit CA-1: a commit node is not a WIP node", () => {
    const { container } = render(CommitNode, { author: "Alice Martin", color: 1 });
    expect(container.querySelector("[data-node]")).not.toHaveAttribute("data-wip");
  });

  it("proteger-l-identite CA-23: a faulty node carries a ✕ mark that names the field, and others carry none", () => {
    for (const fault of ["author", "committer"] as const) {
      const { container, unmount } = render(CommitNode, {
        author: "Jag Perso",
        color: 1,
        fault,
      });
      const mark = container.querySelector("[data-node] [data-fault]") as HTMLElement;
      expect(mark).toHaveAttribute("data-fault", fault);
      expect(mark).toHaveTextContent("✕");
      expect(mark).toHaveAccessibleName(`✕ ${fault}`);
      unmount();
    }
    const { container } = render(CommitNode, { author: "Alice Client", color: 1 });
    expect(container.querySelector("[data-fault]")).toBeNull();
  });

  it("explorer-l-historique CA-55: a merge node is a plain dot in the lane color, without initials or text", () => {
    const { container } = render(CommitNode, {
      author: "Jean-Alexandre Gautreau",
      color: 2,
      merge: true,
    });
    const node = container.querySelector("[data-node]") as HTMLElement;
    expect(node).toHaveAttribute("data-shape", "dot");
    expect(node.style.getPropertyValue("--lane")).toBe("var(--lane-3)");
    expect(node.textContent?.trim()).toBe("");
    expect(node.querySelector("svg")).toBeNull();
    expect(node).not.toHaveAttribute("data-wip");
  });

  it("explorer-l-historique CA-55: a merge dot has an accessible name, without visible text, and other nodes have none", () => {
    const { container } = render(CommitNode, {
      author: "Jean-Alexandre Gautreau",
      color: 2,
      merge: true,
      fault: "author",
    });
    const node = container.querySelector("[data-node]") as HTMLElement;
    const dot = node.querySelector("[data-merge-dot]") as HTMLElement;
    expect(dot).toHaveAccessibleName("merge");
    expect(dot.textContent?.trim()).toBe("");
    expect(node.querySelector("[data-fault]")).toHaveAccessibleName("✕ author");

    const plain = render(CommitNode, { author: "Jean-Alexandre Gautreau", color: 2 });
    expect(plain.container.querySelector("[data-merge-dot]")).toBeNull();
  });

  it("explorer-l-historique CA-55: a faulty merge node keeps its ✕ mark and its accessible name", () => {
    const { container } = render(CommitNode, {
      author: "Jean-Alexandre Gautreau",
      color: 2,
      merge: true,
      fault: "committer",
    });
    const node = container.querySelector("[data-node]") as HTMLElement;
    expect(node).toHaveAttribute("data-shape", "dot");
    const mark = node.querySelector("[data-fault]") as HTMLElement;
    expect(mark).toHaveAccessibleName("✕ committer");
    expect(node.textContent?.trim()).toBe("✕");
  });

  it("explorer-l-historique CA-30: a stash node stays a square even when it is a merge", () => {
    const { container } = render(CommitNode, {
      author: "Jean-Alexandre Gautreau",
      color: 2,
      stash: true,
      merge: true,
    });
    const node = container.querySelector("[data-node]") as HTMLElement;
    expect(node).toHaveAttribute("data-shape", "square");
    expect(node.querySelector("[data-icon=stash]")).not.toBeNull();
  });

  it("explorer-l-historique CA-12: a node that is not a merge stays a circle with initials", () => {
    const { container } = render(CommitNode, {
      author: "Jean-Alexandre Gautreau",
      color: 2,
      merge: false,
    });
    const node = container.querySelector("[data-node]") as HTMLElement;
    expect(node).toHaveAttribute("data-shape", "circle");
    expect(node.textContent?.trim()).toBe("JG");
  });

  it("explorer-l-historique CA-30: a commit node stays a circle with initials and no icon", () => {
    const { container } = render(CommitNode, { author: "Jean-Alexandre Gautreau", color: 2 });
    const node = container.querySelector("[data-node]") as HTMLElement;
    expect(node).toHaveAttribute("data-shape", "circle");
    expect(node.textContent?.trim()).toBe("JG");
    expect(node.querySelector("svg")).toBeNull();
  });
});
