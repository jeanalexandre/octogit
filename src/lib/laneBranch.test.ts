import { describe, expect, it } from "vitest";
import type { CommitView, EdgeView } from "./bindings";
import { laneBranch } from "./laneBranch";
import type { RefLabelData } from "./refLabels";

const edge = (kind: EdgeView["kind"], from: number, to = from): EdgeView => ({
  kind,
  from,
  to,
  color: 0,
});

const row = (id: string, lane: number, edges: EdgeView[]): CommitView => ({
  id,
  summary: id,
  author: "Alice Martin",
  authorEmail: "alice@example.com",
  merge: false,
  timestamp: 0,
  lane,
  color: 0,
  edges,
});

const label = (name: string, variant: RefLabelData["variant"]): RefLabelData => ({
  name,
  variant,
  published: false,
  current: false,
});

/** Trois commits sur une seule lane : `top` (le plus récent), `middle`, `base`. */
const chain = [
  row("top", 0, [edge("out", 0)]),
  row("middle", 0, [edge("in", 0), edge("out", 0)]),
  row("base", 0, [edge("in", 0)]),
];

describe("laneBranch (explorer-l-historique CA-51)", () => {
  it("rises through the first parents up to the first commit that carries a branch", () => {
    const labels = { top: [label("feature/graph", "synced")] };
    expect(laneBranch(chain, 1, labels)?.name).toBe("feature/graph");
    expect(laneBranch(chain, 2, labels)?.name).toBe("feature/graph");
  });

  it("stops at the nearest branch, not at a farther one", () => {
    const labels = {
      top: [label("far", "synced")],
      middle: [label("near", "synced")],
    };
    expect(laneBranch(chain, 2, labels)?.name).toBe("near");
  });

  it("finds nothing at the top of the lane, or when no branch is reached", () => {
    expect(laneBranch(chain, 0, { top: [label("feature/graph", "synced")] })).toBeNull();
    expect(laneBranch(chain, 2, {})).toBeNull();
  });

  it("skips tags and stashes, and keeps rising", () => {
    const labels = {
      top: [label("develop", "ahead")],
      middle: [label("v1.0", "tag"), label("stash@{0}", "stash")],
    };
    expect(laneBranch(chain, 2, labels)?.name).toBe("develop");
    expect(laneBranch(chain, 2, { middle: [label("v1.0", "tag")] })).toBeNull();
  });

  it("prefers a local branch to a remote one, and takes a lone remote", () => {
    const both = { top: [label("origin/x", "remote"), label("x", "synced")] };
    expect(laneBranch(chain, 2, both)?.name).toBe("x");
    expect(laneBranch(chain, 2, { top: [label("origin/x", "remote")] })?.name).toBe("origin/x");
  });

  it("returns what the recall icons need: local alone, remote alone, local with its remote", () => {
    const remote = laneBranch(chain, 2, { top: [label("origin/feature/graph", "remote")] });
    expect(remote).toMatchObject({ variant: "remote", published: false, current: false });
    const local = laneBranch(chain, 2, { top: [label("feature/graph", "synced")] });
    expect(local).toMatchObject({ variant: "synced", published: false });
    const both = laneBranch(chain, 2, {
      top: [{ ...label("feature/graph", "synced"), published: true, current: true }],
    });
    expect(both).toMatchObject({ variant: "synced", published: true, current: true });
  });

  it("follows the first parent of a merge, not the second", () => {
    // `merge` a pour premier parent `first` (lane 0) et pour second parent `second` (lane 1).
    const merge = [
      row("merge", 0, [edge("out", 0), edge("out", 0, 1)]),
      row("first", 0, [edge("in", 0), edge("through", 1)]),
      row("second", 1, [edge("through", 0), edge("in", 1)]),
    ];
    const labels = { merge: [label("main", "synced")] };
    expect(laneBranch(merge, 1, labels)?.name).toBe("main");
    expect(laneBranch(merge, 2, labels)).toBeNull();
  });

  it("keeps rising past a merge that joins the lane as a second parent", () => {
    // `tip` (lane 1) attend `base` ; `merge` (lane 0) se raccorde à cette lane par son second parent.
    const rows = [
      row("tip", 1, [edge("through", 0), edge("out", 1)]),
      row("merge", 0, [edge("out", 0), edge("through", 1), edge("out", 0, 1)]),
      row("main-parent", 0, [edge("in", 0), edge("through", 1)]),
      row("base", 1, [edge("through", 0), edge("in", 1)]),
    ];
    expect(laneBranch(rows, 3, { tip: [label("feature/x", "synced")] })?.name).toBe("feature/x");
  });

  it("is not fooled by an unrelated commit on the same lane above a finished branch", () => {
    // `old` a fini sa lane (racine) ; `fresh` rouvre la lane 0 plus bas : aucun lien avec `old`.
    const rows = [
      row("old", 0, []),
      row("fresh", 0, [edge("out", 0)]),
      row("fresh-parent", 0, [edge("in", 0)]),
    ];
    expect(laneBranch(rows, 2, { old: [label("main", "synced")] })).toBeNull();
  });
});
