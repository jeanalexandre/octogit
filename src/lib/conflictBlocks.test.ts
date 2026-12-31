import { describe, expect, it } from "vitest";
import {
  blockLines,
  conflictLines,
  editDraft,
  hasMarkers,
  isByHand,
  isResolved,
  openDraft,
  parseBlocks,
  restoreEndings,
  sideStarts,
  takeAll,
  takeBlock,
  type Draft,
} from "./conflictBlocks";

describe("resoudre-les-conflits CA-5 : fins de ligne gardées ligne à ligne", () => {
  it("keeps CRLF and LF lines as they were in a file with mixed line endings", () => {
    const original = "a\r\nb\nc\r\nlast";
    expect(restoreEndings("a\nb\nc\nlast", original)).toBe(original);
  });

  it("follows the lines that moved or were taken from a block", () => {
    const original = "<<<<<<< HEAD\r\nours\r\n=======\nTheirs\n>>>>>>> develop\nend";
    expect(restoreEndings("ours\nend", original)).toBe("ours\r\nend");
    expect(restoreEndings("Theirs\nend", original)).toBe("Theirs\nend");
  });

  it("gives a new line the dominant ending and adds no final newline", () => {
    expect(restoreEndings("a\nnew\nb", "a\r\nb\r\nc\n")).toBe("a\r\nnew\r\nb");
    expect(restoreEndings("a\nnew\n", "a\nb\r\nc\n")).toBe("a\nnew\n");
  });
});

describe("resoudre-les-conflits CA-2 : lignes du bloc en conflit dans Ours et Theirs", () => {
  const result =
    "top\n<<<<<<< HEAD\nx\ny\n=======\nz\n>>>>>>> d\nmid\n<<<<<<< HEAD\nq\n=======\nr\n>>>>>>> d\nend\n";
  const ours = "top\nx\ny\nmid\nq\nend\n";

  it("marks the lines of the blocks still to do", () => {
    expect([...conflictLines(ours, result, "ours", [0, 1])]).toEqual([1, 2, 4]);
    expect([...conflictLines("top\nz\nmid\nr\nend\n", result, "theirs", [0, 1])]).toEqual([1, 3]);
    expect([...conflictLines(ours, result, "ours", [1])]).toEqual([4]);
    expect([...conflictLines(ours, result, "ours", [])]).toEqual([]);
  });

  it("places a block without a line on a side between its neighbours, not after the block before", () => {
    const head = "<<<<<<< HEAD";
    const text = [
      ...["a", head, "x", "=======", "y", ">>>>>>> d"],
      ...["}", "b", "}", head, "=======", "z", ">>>>>>> d", "end", ""],
    ].join("\n");
    expect(sideStarts("a\nx\n}\nb\n}\nend\n", text, "ours")).toEqual([1, 5]);
    // Une ligne fusionnée d'un seul côté décale la zone : les lignes voisines retrouvent la place.
    expect(sideStarts("a\nx\n}\n}\nend\n", text, "ours")).toEqual([1, 4]);
  });
});

const two = [
  "top",
  "<<<<<<< HEAD",
  "first ours",
  "=======",
  "first theirs",
  ">>>>>>> feature/profiles",
  "middle",
  "<<<<<<< HEAD",
  "second ours 1",
  "second ours 2",
  "=======",
  "second theirs",
  ">>>>>>> feature/profiles",
  "bottom",
  "",
].join("\n");

describe("resoudre-les-conflits CA-3 : Take this block", () => {
  it("finds each block with its Ours and Theirs lines", () => {
    const blocks = parseBlocks(two);
    expect(blocks).toHaveLength(2);
    expect(blocks[0].ours).toEqual(["first ours"]);
    expect(blocks[0].theirs).toEqual(["first theirs"]);
    expect(blocks[1].ours).toEqual(["second ours 1", "second ours 2"]);
  });

  it("takes Ours only in place of the markers", () => {
    expect(takeBlock(openDraft(two), 0, "ours").text).toBe(
      [
        "top",
        "first ours",
        "middle",
        "<<<<<<< HEAD",
        "second ours 1",
        "second ours 2",
        "=======",
        "second theirs",
        ">>>>>>> feature/profiles",
        "bottom",
        "",
      ].join("\n"),
    );
  });

  it("takes Theirs only", () => {
    const { text } = takeBlock(openDraft(two), 1, "theirs");
    expect(text).toContain("second theirs\nbottom");
    expect(text).not.toContain("second ours");
    expect(parseBlocks(text)).toHaveLength(1);
  });

  it("takes both sides, Ours then Theirs", () => {
    const { text } = takeBlock(openDraft(two), 0, "both");
    expect(text.startsWith("top\nfirst ours\nfirst theirs\nmiddle\n")).toBe(true);
    expect(parseBlocks(text)).toHaveLength(1);
  });

  it("Take all ours and Take all theirs resolve every block", () => {
    const ours = takeAll(openDraft(two), "ours");
    const theirs = takeAll(openDraft(two), "theirs");
    expect(ours.text).toBe("top\nfirst ours\nmiddle\nsecond ours 1\nsecond ours 2\nbottom\n");
    expect(theirs.text).toBe("top\nfirst theirs\nmiddle\nsecond theirs\nbottom\n");
    expect(hasMarkers(ours.text) || hasMarkers(theirs.text)).toBe(false);
  });

  it("keeps CRLF line endings and a missing final newline", () => {
    const crlf = "a\r\n<<<<<<< HEAD\r\nours\r\n=======\r\ntheirs\r\n>>>>>>> x\r\nz";
    expect(takeBlock(openDraft(crlf), 0, "both").text).toBe("a\r\nours\r\ntheirs\r\nz");
  });

  it("ignores a block number that does not exist", () => {
    expect(takeBlock(openDraft(two), 5, "ours").text).toBe(two);
  });

  it("adds no final newline to a block that ends the file without one", () => {
    const text = "a\n<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> x";
    expect(takeBlock(openDraft(text), 0, "both").text).toBe("a\nours\ntheirs");
    expect(takeAll(openDraft(text), "ours").text).toBe("a\nours");
  });

  it("changes a choice as many times as needed, without touching the rest", () => {
    let draft = takeBlock(openDraft(two), 0, "ours");
    draft = takeBlock(draft, 1, "both");
    draft = takeBlock(draft, 0, "both");
    draft = takeBlock(draft, 1, "theirs");
    draft = takeBlock(draft, 0, "theirs");
    expect(draft.text).toBe("top\nfirst theirs\nmiddle\nsecond theirs\nbottom\n");
    expect(states(draft)).toBe("resolved resolved");
  });

  it("keeps the place of a block whose choice left no line", () => {
    const text = "a\n<<<<<<< HEAD\n=======\ntheirs\n>>>>>>> x\nz\n";
    const emptied = takeBlock(openDraft(text), 0, "ours");
    expect(emptied.text).toBe("a\nz\n");
    expect(blockLines(emptied)).toEqual([{ start: 1, end: 1 }]);
    expect(takeBlock(emptied, 0, "theirs").text).toBe("a\ntheirs\nz\n");
  });
});

/** « todo » ou « resolved » par bloc, suivi de « by hand » si les boutons Take lui sont fermés. */
const states = (draft: Draft) =>
  draft.blocks
    .map(
      (block) =>
        (isResolved(draft.text, block) ? "resolved" : "todo") +
        (isByHand(draft.text, block) ? " by hand" : ""),
    )
    .join(" ");

/** Remplace `what` (la première fois après `after`) comme une frappe : le curseur finit derrière `by`. */
function type(draft: Draft, what: string, by: string, after = "") {
  const at = draft.text.indexOf(what, draft.text.indexOf(after));
  const text = draft.text.slice(0, at) + by + draft.text.slice(at + what.length);
  return editDraft(draft, text, at + by.length);
}

describe("resoudre-les-conflits CA-3, CA-35 : blocs suivis pendant une édition à la main", () => {
  const taken = () => takeBlock(openDraft(two), 0, "ours");

  it("an edit outside a block moves it without touching it, and a new choice still lands on it", () => {
    let draft = type(taken(), "top\n", "");
    draft = type(draft, "middle", "typed 1\ntyped 2\nmiddle");
    expect(states(draft)).toBe("resolved todo");
    draft = takeBlock(takeBlock(draft, 1, "theirs"), 0, "both");
    expect(draft.text).toBe(
      "first ours\nfirst theirs\ntyped 1\ntyped 2\nmiddle\nsecond theirs\nbottom\n",
    );
  });

  it("an edit inside a taken block marks it as edited by hand, undoing it opens it again", () => {
    const draft = type(taken(), "first ours", "first ours!");
    expect(states(draft)).toBe("resolved by hand todo");
    expect(states(type(draft, "ours!", "ours"))).toBe("resolved todo");
  });

  it("a whole block resolved by hand is resolved, by hand", () => {
    const block = two.slice(two.indexOf("<<<"), two.indexOf("middle"));
    expect(states(type(openDraft(two), block, "typed\n"))).toBe("resolved by hand todo");
    expect(states(type(openDraft(two), block, ""))).toBe("resolved by hand todo");
  });

  it("a block stays to do until its last marker line is gone", () => {
    let draft = type(openDraft(two), "<<<<<<< HEAD\n", "");
    expect(states(draft)).toBe("todo by hand todo");
    draft = type(draft, "=======\n", "");
    expect(states(draft)).toBe("todo by hand todo");
    draft = type(draft, ">>>>>>> feature/profiles\n", "");
    expect(states(draft)).toBe("resolved by hand todo");
  });

  it("undoing a deletion puts a block to do back as it was", () => {
    const draft = openDraft(two);
    const cut = (from: string, to: string) => {
      const [a, b] = [two.indexOf(from), two.indexOf(to)];
      return editDraft(draft, two.slice(0, a) + two.slice(b), a);
    };
    // Le bloc entier ; avec des lignes autour ; une partie de la première ligne ; la dernière ligne.
    for (const [from, to] of [
      ["<<<", "middle"],
      ["op", "dle"],
      ["<<<", "t ours"],
      [">>>", "middle"],
    ]) {
      const undone = editDraft(cut(from, to), two, two.indexOf(to));
      expect(states(undone)).toBe("todo todo");
      expect(takeBlock(undone, 0, "ours").text).toContain("top\nfirst ours\nmiddle");
    }
  });

  it("undoing marker lines deleted one by one puts the block back as it was", () => {
    const steps = [openDraft(two)];
    for (const line of ["<<<<<<< HEAD\n", ">>>>>>> feature/profiles\n", "=======\n"])
      steps.push(type(steps[steps.length - 1], line, ""));
    expect(states(steps[3])).toBe("resolved by hand todo");
    let draft = steps[3];
    for (const { text } of [steps[2], steps[1]]) {
      draft = editDraft(draft, text, text.length);
      expect(states(draft)).toBe("todo by hand todo");
    }
    expect(states(editDraft(draft, two, two.length))).toBe("todo todo");
  });

  it("undoing any deletion or any Enter gives every block its state back", () => {
    const small = [
      ...["t", "<<<<<<< H", "a", "=======", "b", ">>>>>>> d"],
      ...["m", "<<<<<<< H", "c", "=======", ">>>>>>> d", "z", ""],
    ].join("\n");
    const opened = openDraft(small);
    for (const draft of [opened, takeAll(opened, "ours"), takeBlock(opened, 1, "theirs")]) {
      const { text, blocks } = draft;
      const back = (edited: Draft, caret: number) =>
        expect(editDraft(edited, text, caret).blocks).toEqual(blocks);
      for (let from = 0; from <= text.length; from++) {
        const enter = text.slice(0, from) + "\n" + text.slice(from);
        back(editDraft(draft, enter, from + 1), from);
        for (let to = from + 1; to <= text.length; to++)
          back(editDraft(draft, text.slice(0, from) + text.slice(to), from), to);
      }
    }
  });

  it("undoing several edits at once, or a Take, gives the blocks their state back", () => {
    const draft = openDraft(two);
    // Frappe hors des blocs, puis suppression à cheval sur le premier, annulées d'un coup.
    const typed = type(draft, "middle", "xmiddle");
    const cut = type(typed, "feature/profiles\nxmid", "");
    expect(states(cut)).toBe("todo by hand todo");
    expect(editDraft(cut, two, 0).blocks).toEqual(draft.blocks);
    expect(editDraft(takeBlock(draft, 0, "both"), two, 0).blocks).toEqual(draft.blocks);
  });

  it("a block is never resolved while one of its marker lines is in Result", () => {
    const lines = two.split("\n");
    const starts = lines.map((_, i) => lines.slice(0, i).join("\n").length + (i > 0 ? 1 : 0));
    const owned = [
      [1, 3, 5],
      [7, 10, 12],
    ];
    for (let from = 0; from <= two.length; from += 3) {
      for (let to = from + 1; to <= two.length; to++) {
        const draft = editDraft(openDraft(two), two.slice(0, from) + two.slice(to), from);
        owned.forEach((markers, block) => {
          const left = markers.some((i) => starts[i + 1] <= from || starts[i] > to);
          if (left) expect(isResolved(draft.text, draft.blocks[block])).toBe(false);
        });
      }
    }
  });

  it("Enter at the end of a block to do edits it, like on a taken one", () => {
    const last = ">>>>>>> feature/profiles";
    expect(states(type(openDraft(two), last, last + "\n"))).toBe("todo by hand todo");
    expect(states(type(taken(), "first ours", "first ours\n"))).toBe("resolved by hand todo");
  });

  it("finds a block cut then pasted elsewhere, even past another one", () => {
    const first = two.slice(two.indexOf("<<<"), two.indexOf("middle"));
    for (const [before, text] of [
      ["ddle", `top\nmi${first}ddle\n`],
      ["bottom", `middle\n`],
    ]) {
      const cut = type(openDraft(two), first, "");
      expect(states(cut)).toBe("resolved by hand todo");
      const pasted = type(cut, before, first + before);
      expect(states(pasted)).toBe(before === "ddle" ? "todo by hand todo" : "todo todo");
      expect(pasted.text).toContain(text);
    }
    const moved = type(type(openDraft(two), first, ""), "bottom", first + "bottom");
    expect(blockLines(moved)).toEqual([
      { start: 8, end: 13 },
      { start: 2, end: 8 },
    ]);
    expect(takeBlock(moved, 1, "theirs").text).toBe(`top\nmiddle\nsecond theirs\n${first}bottom\n`);
    expect(takeAll(moved, "ours").text).toBe(
      "top\nmiddle\nsecond ours 1\nsecond ours 2\nfirst ours\nbottom\n",
    );
  });

  it("does not take the markers of an identical block for those of a deleted one", () => {
    const block = "<<<<<<< HEAD\na\n=======\nb\n>>>>>>> x\n";
    const draft = openDraft(`top\n${block}middle\n${block}end\n`);
    expect(states(editDraft(draft, `top\nmiddle\n${block}end\n`, 4))).toBe("resolved by hand todo");
  });

  /** Deux conflits identiques ; une ligne vide suit le second. */
  const twin = "<<<<<<< HEAD\na\n=======\nb\n>>>>>>> x\n";
  const twins = `top\n${twin}middle\n${twin}\nbottom\nend\n`;

  it("deleting the empty line, or whole lines, right after a block leaves it open to Take", () => {
    const sides = { ours: "a\n", theirs: "b\n", both: "a\nb\n" };
    const emptied = "top\n<<<<<<< HEAD\n=======\nb\n>>>>>>> x\n\nbottom\nend\n";
    for (const [draft, state] of [
      [openDraft(twins), "todo todo"],
      [takeBlock(openDraft(twins), 1, "both"), "todo resolved"],
      [takeBlock(openDraft(emptied), 0, "ours"), "resolved"],
    ] as const) {
      const last = draft.blocks.length - 1;
      const { from, to } = draft.blocks[last];
      // Retour arrière sur la ligne vide ; la ligne vide et la suivante, depuis le bout du bloc.
      for (const cut of ["\n", "\n\nbottom"]) {
        const text = draft.text.slice(0, to - 1) + draft.text.slice(to - 1 + cut.length);
        const edited = editDraft(draft, text, to - 1);
        expect(states(edited)).toBe(state);
        expect(edited.blocks[last]).toMatchObject({ from, to });
        for (const side of ["theirs", "both"] as const) {
          const own = draft.blocks[last].ours.length === 0 ? "b\n" : sides[side];
          expect(takeBlock(edited, last, side).text).toBe(
            text.slice(0, from) + own + text.slice(to),
          );
        }
      }
    }
  });

  it("joining the last line of a block to the text below still edits it", () => {
    const last = ">>>>>>> feature/profiles\n";
    expect(states(type(openDraft(two), last, last.trimEnd()))).toBe("todo by hand todo");
  });

  /** Aucune place à l'envers, aucun chevauchement. */
  const expectPlaces = ({ text, blocks }: Draft) => {
    const places = blocks
      .map(({ from, to }) => [from, to])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    places.forEach(([from, to], i) => {
      expect(from).toBeLessThanOrEqual(to);
      expect(to).toBeLessThanOrEqual(places[i + 1]?.[0] ?? text.length);
    });
  };

  it("a block resolved by hand never takes the place of an identical one left where it was", () => {
    const draft = type(openDraft(twins), twin, "a\n");
    const [first, second] = draft.blocks;
    for (let from = first.to; from <= draft.text.length; from++) {
      for (let to = from + 1; to <= draft.text.length; to++) {
        const text = draft.text.slice(0, from) + draft.text.slice(to);
        const edited = editDraft(draft, text, from);
        expect(edited.blocks[0]).toEqual(first);
        expectPlaces(edited);
        if (from >= second.to) expect(edited.blocks[1]).toEqual(second);
      }
    }
  });

  it("a block resolved by hand does not take the markers left by two others, once typed whole", () => {
    let draft = openDraft(`${twin}middle\n${twin}${twin}end\n`);
    draft = type(draft, twin, "a\n");
    const [first, second] = draft.blocks;
    // Les restes des deux derniers forment un bloc d'apparence complète, à une lettre près, tapée ensuite.
    const at = second.from + "<<<<<<< HE".length;
    draft = editDraft(draft, draft.text.slice(0, at) + draft.text.slice(at + 1 + twin.length), at);
    draft = editDraft(draft, draft.text.slice(0, at) + "A" + draft.text.slice(at), at + 1);
    expect(draft.text).toBe(`a\nmiddle\n${twin}end\n`);
    expect(draft.blocks[0]).toEqual(first);
    expectPlaces(draft);
  });

  it("text added at the end of a block edited by hand stays before the empty block that follows", () => {
    const empty = "<<<<<<< HEAD\n=======\nb\n>>>>>>> x\n";
    let draft = takeBlock(openDraft(`${twin}${empty}end\n`), 1, "ours");
    draft = type(draft, twin, "typed\n");
    draft = type(draft, "end", "more\nend");
    expectPlaces(draft);
    expect(takeBlock(draft, 1, "theirs").text).toBe("typed\nmore\nb\nend\n");
  });

  it("a choice on an empty block moves the block pasted right after it", () => {
    const empty = "<<<<<<< HEAD\n=======\nb\n>>>>>>> x\n";
    let draft = takeBlock(openDraft(`${twin}middle\n${empty}end\n`), 1, "ours");
    draft = type(type(draft, twin, ""), "end", `${twin}end`);
    draft = takeBlock(draft, 1, "theirs");
    expectPlaces(draft);
    expect(takeBlock(draft, 0, "ours").text).toBe("middle\nb\na\nend\n");
  });

  it("finds a block pasted without its line break in the place of a deleted one", () => {
    let draft = openDraft(`top\n${twin}middle\n${twin}\nbottom\n`);
    draft = type(type(draft, twin, ""), twin, "");
    const at = draft.text.indexOf("\nbottom");
    const pasted = twin.trimEnd();
    draft = editDraft(
      draft,
      draft.text.slice(0, at) + pasted + draft.text.slice(at),
      at + pasted.length,
    );
    expect(states(draft)).toBe("todo resolved by hand");
    expectPlaces(draft);
  });

  it("text typed on the edges of a block, on its own lines, is outside", () => {
    const draft = takeBlock(openDraft(two), 0, "ours");
    // Entrée au bout de la ligne d'avant, collage au début du bloc, frappe au début de la ligne d'après.
    expect(states(type(draft, "top", "top\n"))).toBe("resolved todo");
    expect(states(type(draft, "first ours", "pasted\nfirst ours"))).toBe("resolved todo");
    expect(states(type(draft, "middle", "the middle"))).toBe("resolved todo");
  });

  it("a block joined to the line above is touched, until the line break is back", () => {
    const joined = type(taken(), "top\n", "top");
    expect(states(joined)).toBe("resolved by hand todo");
    expect(states(type(joined, "top", "top\n"))).toBe("resolved todo");
  });

  it("tells which of two identical lines was deleted, by the caret", () => {
    const text = "a\n<<<<<<< HEAD\nsame\n=======\nother\n>>>>>>> x\nsame\nz\n";
    const draft = takeBlock(openDraft(text), 0, "ours");
    // « a same same z » : la première ligne est au bloc, la seconde non ; le texte obtenu est le même.
    expect(states(editDraft(draft, "a\nsame\nz\n", 2))).toBe("resolved by hand");
    expect(states(editDraft(draft, "a\nsame\nz\n", 7))).toBe("resolved");
  });

  it("finds the blocks left as they were in a text pasted over the whole file", () => {
    const three = two + "<<<<<<< HEAD\nthird ours\n=======\nthird theirs\n>>>>>>> x\nend\n";
    const pasted = three
      .replace(/<<<<<<< HEAD\nfirst[^>]*>>>>>>> .*\n/, "pasted\n")
      .replace("top", "new top")
      .replace("end", "new end");
    const draft = editDraft(openDraft(three), pasted, pasted.length);
    expect(states(draft)).toBe("resolved by hand todo todo");
    expect(takeBlock(draft, 2, "ours").text).toContain("bottom\nthird ours\nnew end");
  });

  it("Take all only changes the blocks to do", () => {
    let draft = takeBlock(openDraft(two), 0, "both");
    draft = type(draft, "first ours", "first by hand");
    draft = takeAll(draft, "theirs");
    expect(draft.text).toBe("top\nfirst by hand\nfirst theirs\nmiddle\nsecond theirs\nbottom\n");
  });

  it("a marker-like line brought by a choice is not a marker of the block", () => {
    const text = "<<<<<<< HEAD\na\n=======\nTitle\n=======\n>>>>>>> x\n";
    const draft = takeBlock(openDraft(text), 0, "theirs");
    expect(draft.text).toBe("Title\n=======\n");
    expect(states(draft)).toBe("resolved");
  });
});

describe("resoudre-les-conflits CA-4 : marker lines", () => {
  it("sees each kind of marker line", () => {
    expect(hasMarkers("a\n<<<<<<< HEAD\nb")).toBe(true);
    expect(hasMarkers("a\n=======\nb")).toBe(true);
    expect(hasMarkers("a\n>>>>>>> feature\nb")).toBe(true);
    expect(hasMarkers("a\r\n=======\r\nb")).toBe(true);
  });

  it("sees none in a resolved text or in a line that only contains seven signs", () => {
    expect(hasMarkers("a\nb\n")).toBe(false);
    expect(hasMarkers("x <<<<<<< y\n  =======\n========\n<<<<<<<<")).toBe(false);
  });
});
