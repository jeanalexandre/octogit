import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import ConflictPane from "./ConflictPane.svelte";

const result = [
  "top",
  "<<<<<<< HEAD",
  "first ours",
  "=======",
  "first theirs",
  ">>>>>>> develop",
  "middle",
  "<<<<<<< HEAD",
  "second ours",
  "=======",
  "second theirs",
  ">>>>>>> develop",
  "bottom",
  "",
].join("\n");

function open(extra: Record<string, unknown> = {}) {
  const onresolve = vi.fn();
  render(ConflictPane, {
    file: "settings.txt",
    content: {
      mergeable: true,
      ours: "top\nfirst ours\nmiddle\nsecond ours\nbottom\n",
      theirs: "top\nfirst theirs\nmiddle\nsecond theirs\nbottom\n",
      result,
    },
    ours: { name: "feature/profiles", sha: "a3f9c21" },
    theirs: { name: "develop", sha: "e92a6b3" },
    oursLane: 0,
    theirsLane: 1,
    onresolve,
    ...extra,
  });
  return { onresolve };
}

const resultBox = () => screen.getByRole("textbox", { name: "Result" }) as HTMLTextAreaElement;
const arrow = (name: "Previous" | "Next") =>
  screen.getByRole("button", { name: `${name} conflict` });
/** Une flèche arrêtée garde le focus : `aria-disabled`, pas `disabled`. */
const stopped = () =>
  [arrow("Previous"), arrow("Next")].map((el) => el.getAttribute("aria-disabled"));
const takeButton = (side: "ours" | "theirs" | "both") =>
  screen.getByRole("button", { name: `Take ${side}` });
/** « ✓ Conflict 1 / 2 » : la coche est une image nommée « resolved ». */
const position = () => {
  const el = screen.getByText(/^Conflict \d+ \/ \d+$/);
  const check = el.querySelector('[role="img"][aria-label="resolved"]');
  return (check ? "✓ " : "") + el.textContent?.trim();
};
/** Remplace `what` dans Result comme une frappe : le curseur finit derrière `by`. */
async function typeOver(what: string, by: string) {
  const { value } = resultBox();
  const at = value.indexOf(what);
  resultBox().value = value.slice(0, at) + by + value.slice(at + what.length);
  resultBox().setSelectionRange(at + by.length, at + by.length);
  await fireEvent.input(resultBox());
}

describe("resoudre-les-conflits CA-2 : Ours, Theirs, Result", () => {
  it("labels Ours and Theirs with their branch and short SHA, tinted by their lane", () => {
    open();

    const ours = screen.getByRole("region", { name: "Ours" });
    const theirs = screen.getByRole("region", { name: "Theirs" });
    expect(ours.textContent).toContain("feature/profiles · a3f9c21");
    expect(theirs.textContent).toContain("develop · e92a6b3");
    expect(ours.getAttribute("data-lane")).toBe("1");
    expect(theirs.getAttribute("data-lane")).toBe("2");
    expect(ours.textContent).toContain("first ours");
    expect(theirs.textContent).toContain("first theirs");
    expect(resultBox().value).toBe(result);
  });

  it("walks every block with the arrows, resolved or not, and stops at both ends", async () => {
    open();

    expect(position()).toBe("Conflict 1 / 2");
    expect(stopped()).toEqual(["true", "false"]);
    await fireEvent.click(arrow("Next"));
    expect(position()).toBe("Conflict 2 / 2");
    expect(stopped()).toEqual(["false", "true"]);
    expect(arrow("Next")).not.toHaveAttribute("disabled");
    await fireEvent.click(arrow("Next"));
    expect(position()).toBe("Conflict 2 / 2");
    await fireEvent.click(takeButton("ours"));
    expect(position()).toBe("Conflict 1 / 2");
    await fireEvent.click(arrow("Next"));
    expect(position()).toBe("✓ Conflict 2 / 2");
  });

  it("keeps the arrows once every block is resolved, and the current block after Take all", async () => {
    open();

    await fireEvent.click(screen.getByRole("button", { name: "Take all theirs" }));
    expect(position()).toBe("✓ Conflict 1 / 2");
    await fireEvent.click(arrow("Next"));
    expect(position()).toBe("✓ Conflict 2 / 2");
    await fireEvent.click(arrow("Previous"));
    expect(position()).toBe("✓ Conflict 1 / 2");
  });

  it("keeps the current block when its markers are removed by hand", async () => {
    open();

    await typeOver("<<<<<<< HEAD\nfirst ours\n=======\nfirst theirs\n>>>>>>> develop\n", "typed\n");
    expect(position()).toBe("✓ Conflict 1 / 2");
    expect(screen.getByText("1 / 2 resolved")).toBeTruthy();
  });

  it("shows the path of the file, in monospace, at the head of the bar", () => {
    open();

    const path = screen.getByText("settings.txt", { selector: ".path" });
    expect(path.closest(".bar")?.firstElementChild).toContainElement(path);
  });

  it("puts Conflict i / n between the two arrows", () => {
    open();

    const previous = screen.getByRole("button", { name: "Previous conflict" });
    const position = screen.getByText("Conflict 1 / 2");
    const next = screen.getByRole("button", { name: "Next conflict" });
    expect(previous.nextElementSibling).toBe(position);
    expect(position.nextElementSibling).toBe(next);
  });

  it("says that Result is editable in its band", () => {
    open();

    const band = screen.getByText("Result", { selector: "label" }).closest(".band");
    expect(band?.textContent).toContain(
      "editable · written to the file and staged on “Mark as resolved”",
    );
  });

  it("highlights the lines of the blocks to do in Ours and Theirs", async () => {
    open();
    const lit = (name: string) =>
      [...screen.getByRole("region", { name }).querySelectorAll(".hl")].map((e) => e.textContent);

    expect(lit("Ours")).toEqual(["first ours", "second ours"]);
    expect(lit("Theirs")).toEqual(["first theirs", "second theirs"]);
    await fireEvent.click(screen.getByRole("button", { name: "Take ours" }));
    expect(lit("Ours")).toEqual(["second ours"]);
  });
});

describe("resoudre-les-conflits CA-3 : Take this block", () => {
  it("takes the current block on the Ours side, in place of the markers", async () => {
    open();

    await fireEvent.click(screen.getByRole("button", { name: "Take ours" }));

    expect(resultBox().value).toContain("top\nfirst ours\nmiddle\n<<<<<<< HEAD\nsecond ours");
    expect(screen.getByText("Conflict 2 / 2")).toBeTruthy();
  });

  it("takes the block on the Theirs side, or both, Ours then Theirs", async () => {
    open();

    await fireEvent.click(screen.getByRole("button", { name: "Take theirs" }));
    expect(resultBox().value).toContain("top\nfirst theirs\nmiddle\n");
    await fireEvent.click(screen.getByRole("button", { name: "Take both" }));
    expect(resultBox().value).toBe(
      "top\nfirst theirs\nmiddle\nsecond ours\nsecond theirs\nbottom\n",
    );
  });

  it("takes the block shown by the arrows", async () => {
    open();

    await fireEvent.click(screen.getByRole("button", { name: "Next conflict" }));
    await fireEvent.click(screen.getByRole("button", { name: "Take ours" }));

    expect(resultBox().value).toContain("<<<<<<< HEAD\nfirst ours\n=======\nfirst theirs");
    expect(resultBox().value).toContain("middle\nsecond ours\nbottom");
  });

  it("changes the choice of a resolved block, then goes to the next block to do", async () => {
    open();

    await fireEvent.click(takeButton("ours"));
    await fireEvent.click(arrow("Previous"));
    await fireEvent.click(takeButton("both"));
    expect(resultBox().value).toBe(
      result.replace(
        /<<<<<<< HEAD\n(first ours\n)=======\n(first theirs\n)>>>>>>> develop\n/,
        "$1$2",
      ),
    );
    expect(position()).toBe("Conflict 2 / 2");

    await fireEvent.click(takeButton("ours"));
    // Plus aucun bloc à résoudre : le bloc courant ne change pas, son choix se change sur place.
    expect(position()).toBe("✓ Conflict 2 / 2");
    await fireEvent.click(takeButton("theirs"));
    expect(position()).toBe("✓ Conflict 2 / 2");
    expect(resultBox().value).toBe(
      "top\nfirst ours\nfirst theirs\nmiddle\nsecond theirs\nbottom\n",
    );
  });

  it("changes a choice made by Take all, after an edit outside the block", async () => {
    open();

    await fireEvent.click(screen.getByRole("button", { name: "Take all ours" }));
    await typeOver("top\n", "typed 1\ntyped 2\n");
    expect(takeButton("theirs").getAttribute("aria-disabled")).toBe("false");
    await fireEvent.click(takeButton("theirs"));
    expect(resultBox().value).toBe("typed 1\ntyped 2\nfirst theirs\nmiddle\nsecond ours\nbottom\n");
  });

  it("Take all ours and Take all theirs resolve every block", async () => {
    open();
    await fireEvent.click(screen.getByRole("button", { name: "Take all ours" }));
    expect(resultBox().value).toBe("top\nfirst ours\nmiddle\nsecond ours\nbottom\n");
  });

  it("Take all theirs resolves every block", async () => {
    open();
    await fireEvent.click(screen.getByRole("button", { name: "Take all theirs" }));
    expect(resultBox().value).toBe("top\nfirst theirs\nmiddle\nsecond theirs\nbottom\n");
  });

  it("keeps Result editable at the keyboard", async () => {
    open();

    await fireEvent.input(resultBox(), { target: { value: "typed by hand\n" } });

    expect(resultBox().readOnly).toBe(false);
    expect(resultBox().value).toBe("typed by hand\n");
  });
});

describe("resoudre-les-conflits CA-4 : Mark as resolved", () => {
  it("is disabled while a marker line remains, and the counter says how many blocks are resolved", async () => {
    open();

    const mark = screen.getByRole("button", { name: "Mark as resolved" }) as HTMLButtonElement;
    expect(mark.disabled).toBe(true);
    expect(screen.getByText("0 / 2 resolved")).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Take ours" }));
    expect(mark.disabled).toBe(true);
    expect(screen.getByText("1 / 2 resolved")).toBeTruthy();
  });

  it("is enabled once no marker line remains, including after a manual edit", async () => {
    open();

    await fireEvent.click(screen.getByRole("button", { name: "Take all ours" }));
    const mark = screen.getByRole("button", { name: "Mark as resolved" }) as HTMLButtonElement;
    expect(mark.disabled).toBe(false);
    await fireEvent.input(resultBox(), { target: { value: "a\n=======\nb\n" } });
    expect(mark.disabled).toBe(true);
    await fireEvent.input(resultBox(), { target: { value: "a\nb\n" } });
    expect(mark.disabled).toBe(false);
  });
});

describe("resoudre-les-conflits CA-34 : avancement", () => {
  it("counts the resolved blocks after each Take, edit and Take all", async () => {
    open();

    expect(screen.getByText("0 / 2 resolved")).toBeTruthy();
    await typeOver("<<<<<<< HEAD\nsecond ours\n=======\nsecond theirs\n>>>>>>> develop\n", "");
    expect(screen.getByText("1 / 2 resolved")).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Take all ours" }));
    expect(screen.getByText("2 / 2 resolved")).toBeTruthy();
    expect(resultBox().value).toBe("top\nfirst ours\nmiddle\nbottom\n");
    expect(screen.queryByText(/to do/)).toBeNull();
  });

  it("says that marker lines remain when only isolated ones are left", async () => {
    open();

    await fireEvent.click(takeButton("ours"));
    expect(screen.queryByText("Marker lines remain")).toBeNull();
    await typeOver("<<<<<<< HEAD\nsecond ours\n", "");
    expect(screen.getByText("Marker lines remain")).toBeTruthy();
    expect(screen.getByText("1 / 2 resolved")).toBeTruthy();
    const mark = screen.getByRole("button", { name: "Mark as resolved" }) as HTMLButtonElement;
    expect(mark.disabled).toBe(true);
    await typeOver("=======\nsecond theirs\n>>>>>>> develop\n", "");
    expect(screen.queryByText("Marker lines remain")).toBeNull();
    expect(screen.getByText("2 / 2 resolved")).toBeTruthy();
    expect(mark.disabled).toBe(false);
  });

  it("shows Conflict 1 / 1, both arrows disabled, the count and the band for a single block", () => {
    open({ content: doc([5]) });

    expect(position()).toBe("Conflict 1 / 1");
    expect(stopped()).toEqual(["true", "true"]);
    expect(screen.getByText("0 / 1 resolved")).toBeTruthy();
    expect(document.querySelector(".overview")).not.toBeNull();
  });

  it("shows no arrow, no count and no band for a file that is not mergeable", () => {
    open({ content: { mergeable: false, ours: "", theirs: "", result: "" }, kind: "binary" });

    expect(screen.queryByRole("button", { name: /conflict$/ })).toBeNull();
    expect(screen.queryByText(/Conflict \d|resolved$/)).toBeNull();
    expect(document.querySelector(".overview")).toBeNull();
  });
});

describe("resoudre-les-conflits CA-35 : ne pas perdre une saisie", () => {
  const sides = ["ours", "theirs", "both"] as const;
  const closed = () => sides.map((side) => takeButton(side).getAttribute("aria-disabled"));

  it("closes the three Take buttons on a block edited by hand, with the reason", async () => {
    open();
    await fireEvent.click(takeButton("ours"));
    await fireEvent.click(arrow("Previous"));
    await typeOver("first ours", "first ours, edited");

    expect(position()).toBe("✓ Conflict 1 / 2");
    expect(closed()).toEqual(["true", "true", "true"]);
    const before = resultBox().value;
    for (const side of sides) await fireEvent.click(takeButton(side));
    expect(resultBox().value).toBe(before);
    for (const side of sides) {
      await fireEvent.focus(takeButton(side));
      expect(screen.getByRole("tooltip").textContent?.trim()).toBe("Edited by hand in Result.");
      await fireEvent.blur(takeButton(side));
    }

    await fireEvent.click(arrow("Next"));
    expect(closed()).toEqual(["false", "false", "false"]);
    await fireEvent.focus(takeButton("ours"));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("closes them on a block resolved by hand, and Take all leaves it alone", async () => {
    open();
    await typeOver("<<<<<<< HEAD\nfirst ours\n=======\nfirst theirs\n>>>>>>> develop\n", "typed\n");

    expect(closed()).toEqual(["true", "true", "true"]);
    await fireEvent.click(screen.getByRole("button", { name: "Take all theirs" }));
    expect(resultBox().value).toBe("top\ntyped\nmiddle\nsecond theirs\nbottom\n");
  });

  it("keeps them open when the empty line after the block goes, even next to an identical block", async () => {
    const block = "<<<<<<< HEAD\nmine\n=======\nyours\n>>>>>>> develop\n";
    open({
      content: {
        mergeable: true,
        ours: "top\nmine\nmiddle\nmine\n\nbottom\n",
        theirs: "top\nyours\nmiddle\nyours\n\nbottom\n",
        result: `top\n${block}middle\n${block}\nbottom\n`,
      },
    });
    await typeOver(block, "mine\n");
    expect(position()).toBe("✓ Conflict 1 / 2");
    await fireEvent.click(arrow("Next"));
    const text = `top\nmine\nmiddle\n${block}bottom\n`;
    await fireEvent.input(resultBox(), {
      target: { value: text, selectionEnd: text.indexOf("\nbottom") },
    });

    expect(position()).toBe("Conflict 2 / 2");
    expect(closed()).toEqual(["false", "false", "false"]);
    await fireEvent.click(arrow("Previous"));
    expect(position()).toBe("✓ Conflict 1 / 2");
    expect(closed()).toEqual(["true", "true", "true"]);
    await fireEvent.click(arrow("Next"));
    await fireEvent.click(takeButton("theirs"));
    expect(resultBox().value).toBe("top\nmine\nmiddle\nyours\nbottom\n");
  });

  it("undoing a deletion over two blocks gives back the count, the check, Take and Take all", async () => {
    open();
    const at = result.lastIndexOf("<<<<<<<") + 3;
    await typeOver(result.slice(0, at), "");
    expect(screen.getByText("1 / 2 resolved")).toBeTruthy();
    await typeOver("", result.slice(0, at));

    expect(resultBox().value).toBe(result);
    expect(screen.getByText("0 / 2 resolved")).toBeTruthy();
    expect(closed()).toEqual(["false", "false", "false"]);
    await fireEvent.click(arrow("Next"));
    expect(position()).toBe("Conflict 2 / 2");
    expect(closed()).toEqual(["false", "false", "false"]);
    await fireEvent.click(screen.getByRole("button", { name: "Take all ours" }));
    expect(resultBox().value).toBe("top\nfirst ours\nmiddle\nsecond ours\nbottom\n");
  });

  it("Take all leaves the choices already made", async () => {
    open();
    await fireEvent.click(takeButton("ours"));
    await fireEvent.click(screen.getByRole("button", { name: "Take all theirs" }));
    expect(resultBox().value).toBe("top\nfirst ours\nmiddle\nsecond theirs\nbottom\n");
  });
});

describe("resoudre-les-conflits CA-5 : Mark as resolved sends Result", () => {
  it("hands the content of Result to the caller", async () => {
    const { onresolve } = open();
    await fireEvent.click(screen.getByRole("button", { name: "Take all theirs" }));

    await fireEvent.click(screen.getByRole("button", { name: "Mark as resolved" }));

    expect(onresolve).toHaveBeenCalledWith("top\nfirst theirs\nmiddle\nsecond theirs\nbottom\n");
  });

  it("gives the file back with its CRLF line endings", async () => {
    const { onresolve } = open({
      content: {
        mergeable: true,
        ours: "a\r\n",
        theirs: "b\r\n",
        result: "<<<<<<< HEAD\r\na\r\n=======\r\nb\r\n>>>>>>> develop\r\nend",
      },
    });
    await fireEvent.click(screen.getByRole("button", { name: "Take ours" }));

    await fireEvent.click(screen.getByRole("button", { name: "Mark as resolved" }));

    expect(onresolve).toHaveBeenCalledWith("a\r\nend");
  });

  it("keeps the mixed line endings of the file, line by line", async () => {
    const { onresolve } = open({
      content: {
        mergeable: true,
        ours: "a\r\n",
        theirs: "b\n",
        result: "head\n<<<<<<< HEAD\r\na\r\n=======\nb\n>>>>>>> develop\r\ntail\r\nend",
      },
    });
    await fireEvent.click(screen.getByRole("button", { name: "Take ours" }));

    await fireEvent.click(screen.getByRole("button", { name: "Mark as resolved" }));

    expect(onresolve).toHaveBeenCalledWith("head\na\r\ntail\r\nend");
  });
});

/** Fichier de blocs d'une ligne par côté ; `gaps[k]` lignes communes avant le bloc k, puis 20 lignes. */
function doc(gaps: number[]) {
  const r: string[] = [];
  const o: string[] = [];
  const t: string[] = [];
  let n = 0;
  const filler = (count: number) => {
    for (let i = 0; i < count; i++, n++) {
      r.push(`f${n}`);
      o.push(`f${n}`);
      t.push(`f${n}`);
    }
  };
  gaps.forEach((gap, k) => {
    filler(gap);
    r.push("<<<<<<< HEAD", `o${k}`, "=======", `t${k}`, ">>>>>>> develop");
    o.push(`o${k}`);
    t.push(`t${k}`);
  });
  filler(20);
  const join = (lines: string[]) => lines.join("\n") + "\n";
  return { mergeable: true, ours: join(o), theirs: join(t), result: join(r) };
}

const LINE = 20;

/** jsdom ne fait aucune mise en page : la hauteur de ligne vient d'un `getComputedStyle` simulé. */
function lineHeight(px: number) {
  const real = window.getComputedStyle.bind(window);
  return vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
    const style = real(el, pseudo);
    return new Proxy(style, {
      get: (target, key) => {
        if (key === "lineHeight") return `${px}px`;
        const value = Reflect.get(target, key, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  });
}

const zones = () => [
  screen.getByRole("region", { name: "Ours" }).querySelector("pre") as HTMLElement,
  screen.getByRole("region", { name: "Theirs" }).querySelector("pre") as HTMLElement,
  resultBox(),
];
/** Première ligne visible (depuis 1) de chaque zone. */
const firstLines = () => zones().map((z) => z.scrollTop / LINE + 1);
const click = async (name: string) => {
  await fireEvent.click(screen.getByRole("button", { name }));
  await tick();
};
const scrollAll = async (top: number) => {
  for (const zone of zones()) zone.scrollTop = top;
  await fireEvent.scroll(resultBox());
};
const type = async () => {
  await fireEvent.input(resultBox(), { target: { value: resultBox().value } });
};

describe("resoudre-les-conflits CA-24 : ouverture sur le premier bloc, défilement lié", () => {
  afterEach(() => vi.restoreAllMocks());

  it("opens each zone 3 lines above the first block (line 120 gives line 117)", () => {
    lineHeight(LINE);
    open({ content: doc([119]) });

    expect(firstLines()).toEqual([117, 117, 117]);
    expect(screen.getByText("Conflict 1 / 1")).toBeTruthy();
  });

  it("starts at line 1 when the block starts before line 4, line 2 when it starts on line 5", () => {
    lineHeight(LINE);
    open({ content: doc([2]) });
    expect(firstLines()).toEqual([1, 1, 1]);
    cleanup();
    open({ content: doc([4]) });
    expect(firstLines()).toEqual([2, 2, 2]);
  });

  it("scrolling a zone scrolls the two others by the same height, without bounce", async () => {
    lineHeight(LINE);
    open({ content: doc([30]) });
    const [oursZone, theirsZone, box] = zones();

    oursZone.scrollTop = 400;
    await fireEvent.scroll(oursZone);
    expect([theirsZone.scrollTop, box.scrollTop]).toEqual([400, 400]);
    await fireEvent.scroll(theirsZone);
    await fireEvent.scroll(box);
    expect(zones().map((z) => z.scrollTop)).toEqual([400, 400, 400]);
    box.scrollTop = 80;
    await fireEvent.scroll(box);
    expect([oursZone.scrollTop, theirsZone.scrollTop]).toEqual([80, 80]);
  });
});

describe("resoudre-les-conflits CA-2 : flèches alignées", () => {
  afterEach(() => vi.restoreAllMocks());

  it("each arrow aligns the three zones on the block, each at its own line", async () => {
    lineHeight(LINE);
    open({ content: doc([10, 10, 10]) });
    expect(firstLines()).toEqual([8, 8, 8]);

    await click("Next conflict");
    // Result : bloc 2 à la ligne 25 (depuis 0) ; Ours et Theirs : ligne 21.
    expect(firstLines()).toEqual([19, 19, 23]);
    await click("Previous conflict");
    expect(firstLines()).toEqual([8, 8, 8]);
  });

  it("aligns Result too after it was edited at the keyboard", async () => {
    lineHeight(LINE);
    open({ content: doc([10, 10]) });
    await fireEvent.input(resultBox(), { target: { value: `x\n${resultBox().value}` } });
    await scrollAll(60);

    await click("Next conflict");

    // Result décalé d'une ligne par la saisie : bloc 2 à la ligne 26 ; Ours et Theirs : ligne 21.
    expect(firstLines()).toEqual([19, 19, 24]);
  });
});

describe("resoudre-les-conflits CA-2 : un bloc sans ligne reste atteignable", () => {
  afterEach(() => vi.restoreAllMocks());

  it("aligns Result on the place of a resolved block whose choice left no line", async () => {
    lineHeight(LINE);
    const content = doc([10, 10]);
    content.ours = content.ours.replace("o1\n", "");
    content.result = content.result.replace("o1\n", "");
    open({ content });
    await click("Next conflict");
    await click("Take ours");
    expect(position()).toBe("Conflict 1 / 2");

    await click("Next conflict");

    expect(position()).toBe("✓ Conflict 2 / 2");
    // Result : 10 + 5 + 10 lignes avant le bloc ; Ours et Theirs : 10 + 1 + 10.
    expect(firstLines()).toEqual([19, 19, 23]);
  });
});

describe("resoudre-les-conflits CA-25 : Take this block saute au prochain bloc", () => {
  afterEach(() => vi.restoreAllMocks());

  it("jumps to the next block below, in the three zones", async () => {
    lineHeight(LINE);
    open({ content: doc([10, 10, 10]) });

    await click("Take ours");

    expect(screen.getByText("Conflict 2 / 3")).toBeTruthy();
    // Bloc 2 : Result ligne 10 + 1 + 10 = 21 ; Ours et Theirs ligne 21.
    expect(firstLines()).toEqual([19, 19, 19]);
  });

  it("goes back to the first block left above when none is left below", async () => {
    lineHeight(LINE);
    open({ content: doc([10, 10, 10]) });

    await click("Next conflict");
    await click("Take ours");
    expect(screen.getByText("Conflict 3 / 3")).toBeTruthy();
    await click("Take theirs");

    expect(screen.getByText("Conflict 1 / 3")).toBeTruthy();
    expect(firstLines()).toEqual([8, 8, 8]);
  });

  it("does not move when Result was edited at the keyboard, but shows the next rank", async () => {
    lineHeight(LINE);
    open({ content: doc([10, 10, 10]) });
    await type();
    await scrollAll(60);

    await click("Take ours");

    expect(firstLines()).toEqual([4, 4, 4]);
    expect(screen.getByText("Conflict 2 / 3")).toBeTruthy();
  });

  it("follows the 4 blocks scenario of the spec", async () => {
    lineHeight(LINE);
    open({ content: doc([10, 10, 10, 10]) });
    await type();
    await scrollAll(60);
    const still = [4, 4, 4];

    await click("Take ours");
    expect(firstLines()).toEqual(still);
    expect(screen.getByText("Conflict 2 / 4")).toBeTruthy();

    await click("Take ours");
    expect(screen.getByText("Conflict 3 / 4")).toBeTruthy();
    // Bloc 3 : Result 10 + 1 + 10 + 1 + 10 = 32 ; Ours et Theirs : 32.
    expect(firstLines()).toEqual([30, 30, 30]);

    await type();
    await scrollAll(60);
    await click("Take ours");
    expect(firstLines()).toEqual(still);
    expect(screen.getByText("Conflict 4 / 4")).toBeTruthy();
  });

  it("the Take that follows a Take without typing aligns again", async () => {
    lineHeight(LINE);
    open({ content: doc([10, 10, 10]) });
    await type();
    await click("Take ours");
    await scrollAll(60);

    await click("Take ours");

    expect(screen.getByText("Conflict 3 / 3")).toBeTruthy();
    expect(firstLines()).toEqual([30, 30, 30]);
  });
});

describe("resoudre-les-conflits CA-26 : aucun défilement", () => {
  afterEach(() => vi.restoreAllMocks());

  it("does not move after the Take that leaves no block", async () => {
    lineHeight(LINE);
    open({ content: doc([10]) });
    await scrollAll(60);

    await click("Take both");

    expect(firstLines()).toEqual([4, 4, 4]);
  });

  it("does not move after Take all ours or Take all theirs", async () => {
    lineHeight(LINE);
    open({ content: doc([10, 10]) });
    await scrollAll(60);
    await click("Take all ours");
    expect(firstLines()).toEqual([4, 4, 4]);
    cleanup();

    open({ content: doc([10, 10]) });
    await scrollAll(60);
    await click("Take all theirs");
    expect(firstLines()).toEqual([4, 4, 4]);
  });

  it("aligns nothing for a file that is not mergeable", async () => {
    lineHeight(LINE);
    const onkeep = vi.fn();
    open({
      content: { mergeable: false, ours: "", theirs: "", result: "" },
      kind: "deletedOnOneSide",
      onkeep,
    });
    for (const name of ["Keep ours", "Keep theirs", "Delete"]) await click(name);

    expect(onkeep).toHaveBeenCalledTimes(3);
    expect(document.querySelector("pre")).toBeNull();
    expect(document.querySelector("textarea")).toBeNull();
  });
});

describe("resoudre-les-conflits CA-20 : a file that is not mergeable", () => {
  const unmergeable = { mergeable: false, ours: "", theirs: "", result: "" };
  const choices = () =>
    screen
      .getAllByRole("button")
      .map((b) => b.textContent?.trim())
      .filter((t) => t?.startsWith("Keep") || t === "Delete");

  it("shows no Result and no Mark as resolved, only whole-file choices", () => {
    open({ content: unmergeable, kind: "binary" });

    expect(screen.queryByRole("textbox", { name: "Result" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Mark as resolved" })).toBeNull();
    expect(screen.getByText("binary file")).toBeTruthy();
    expect(choices()).toEqual(["Keep ours", "Keep theirs"]);
  });

  it("offers Delete only when one side deleted the file", () => {
    open({ content: unmergeable, kind: "deletedOnOneSide" });

    expect(screen.getByText("deleted on one side")).toBeTruthy();
    expect(choices()).toEqual(["Keep ours", "Keep theirs", "Delete"]);
  });

  it("a renamed file gets Keep ours and Keep theirs without Result", () => {
    open({ content: unmergeable, kind: "renamed" });

    expect(screen.getByText("renamed")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Result" })).toBeNull();
    expect(choices()).toEqual(["Keep ours", "Keep theirs"]);
  });

  it("gives the choice to the parent", async () => {
    const onkeep = vi.fn();
    open({ content: unmergeable, kind: "deletedOnOneSide", onkeep });

    await fireEvent.click(screen.getByRole("button", { name: "Keep ours" }));
    await fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(onkeep.mock.calls).toEqual([["ours"], ["delete"]]);
  });
});
