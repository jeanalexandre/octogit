import { fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConflictPane from "./ConflictPane.svelte";

// Bande d'aperçu de `ConflictPane`. jsdom ne met rien en page : des zones de 10 lignes de 20 px, une bande de 200 px.
const LINE = 20;
const VIEW = 10 * LINE;
const BAND = 200;

beforeEach(() => {
  const size = (el: Element) =>
    el.classList.contains("overview") ? BAND : el.matches("textarea, pre") ? VIEW : 0;
  vi.spyOn(Element.prototype, "clientHeight", "get").mockImplementation(function (this: Element) {
    return size(this);
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return new DOMRect(0, 0, 16, size(this));
  });
  vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => {});
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
    const style = real(el, pseudo);
    return new Proxy(style, {
      get: (target, key) => {
        if (key === "lineHeight") return `${LINE}px`;
        const value = Reflect.get(target, key, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  });
});
afterEach(() => vi.restoreAllMocks());

/**
 * `count` lignes, un bloc d'une ligne par côté devant chacun des rangs de `at`. Sans `sides`, Ours et Theirs sont
 * vides : jsdom met 40 s à afficher deux fois 5 000 lignes, et la bande ne lit que Result.
 */
function open(count: number, at: number[], sides = true) {
  const [ours, theirs, result]: string[][] = [[], [], []];
  for (let i = 0; i < count; i++) {
    if (at.includes(i)) {
      ours.push(`o${i}`);
      theirs.push(`t${i}`);
      result.push("<<<<<<< HEAD", `o${i}`, "=======", `t${i}`, ">>>>>>> develop");
    }
    for (const lines of [ours, theirs, result]) lines.push(`f${i}`);
  }
  render(ConflictPane, {
    file: "long.txt",
    content: {
      mergeable: true,
      ours: sides ? ours.join("\n") : "",
      theirs: sides ? theirs.join("\n") : "",
      result: result.join("\n"),
    },
    ours: { name: "feature/profiles", sha: "a3f9c21" },
    theirs: { name: "develop", sha: "e92a6b3" },
    oursLane: 0,
    theirsLane: 1,
    onresolve: vi.fn(),
  });
}

const band = () => document.querySelector<HTMLElement>(".overview")!;
const box = () => screen.getByRole("textbox", { name: "Result" }) as HTMLTextAreaElement;
const scrolls = () => [...document.querySelectorAll("pre"), box()].map((zone) => zone.scrollTop);
const px = (el: HTMLElement) => [parseFloat(el.style.top), parseFloat(el.style.height)];
/** Les marques de la bande, dans l'ordre du fichier : sorte, haut, hauteur. */
const marks = () =>
  [...document.querySelectorAll<HTMLElement>("[data-mark]")]
    .map((el) => [el.dataset.mark, ...px(el)] as [string, number, number])
    .sort((a, b) => a[1] - b[1]);
const frame = () => px(document.querySelector<HTMLElement>(".overview .frame")!);
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
async function clickBand(clientY: number) {
  await fireEvent.pointerDown(band(), { button: 0, clientY });
  await fireEvent.pointerUp(band(), { clientY });
}

describe("resoudre-les-conflits CA-36 : la bande d'aperçu", () => {
  it("marks each block at its place among the lines of Result, hidden from screen readers", async () => {
    // 90 lignes et deux blocs de 5 : 100 lignes sur 200 px.
    open(90, [20, 60]);

    expect(document.querySelectorAll(".overview")).toHaveLength(1);
    expect(band().getAttribute("aria-hidden")).toBe("true");
    expect(marks()).toEqual([
      ["todo", 40, 10],
      ["todo", 130, 10],
    ]);

    // Le bloc 1 ne garde qu'une ligne : 96 lignes, le bloc 2 remonte de 4.
    await click("Take ours");
    expect(marks().map(([kind]) => kind)).toEqual(["resolved", "todo"]);
    expect(marks()[0][1]).toBe(Math.round((20 / 96) * BAND));
    expect(marks()[1][1]).toBe(Math.round((61 / 96) * BAND));
  });

  it("follows an edit by hand", async () => {
    open(90, [20, 60]);
    const text = "typed\n".repeat(100) + box().value;
    box().value = text;
    box().setSelectionRange(600, 600);
    await fireEvent.input(box());

    expect(marks().map(([, top]) => top)).toEqual([120, 165]);
  });

  it("keeps the mark of a one-line or empty block visible in a file of 5,000 lines", async () => {
    open(5000, [2500, 4999], false);
    await click("Take all ours");
    expect(marks()).toHaveLength(2);

    box().value = box().value.replace("o2500\n", "");
    await fireEvent.input(box());
    for (const [kind, top, height] of marks()) {
      expect(kind).toBe("resolved");
      expect(height).toBeGreaterThanOrEqual(2);
      expect(top + height).toBeLessThanOrEqual(BAND);
    }
  });

  it("frames the visible part of Result, at the opening and on scroll", async () => {
    open(90, [20, 60]);
    // Première ligne visible : 17 (rang), 10 lignes visibles sur 100.
    expect(frame()).toEqual([34, 20]);

    box().scrollTop = 50 * LINE;
    await fireEvent.scroll(box());
    expect(frame()).toEqual([100, 20]);

    const ours = document.querySelector("pre")!;
    ours.scrollTop = 10 * LINE;
    await fireEvent.scroll(ours);
    await fireEvent.scroll(box());
    expect(frame()).toEqual([20, 20]);
  });
});

describe("resoudre-les-conflits CA-37 : se déplacer par la bande", () => {
  it("a click on a mark makes its block the current one, like the arrows", async () => {
    open(90, [20, 60]);

    await clickBand(133);

    expect(screen.getByText("Conflict 2 / 2")).toBeTruthy();
    // Bloc 2 : ligne 65 de Result, ligne 61 d'Ours et de Theirs ; 3 lignes de contexte.
    expect(scrolls()).toEqual([58 * LINE, 58 * LINE, 62 * LINE]);
  });

  it("a click elsewhere brings that place on screen and keeps the current block", async () => {
    open(90, [20, 60]);

    await clickBand(180);

    expect(screen.getByText("Conflict 1 / 2")).toBeTruthy();
    // Ligne 90 au milieu de 10 lignes visibles.
    expect(scrolls()).toEqual([85 * LINE, 85 * LINE, 85 * LINE]);
  });

  it("a drag scrolls the three areas, from the frame or from a mark, without changing the block", async () => {
    open(90, [20, 60]);

    // Dans le cadre : rien ne bouge à l'appui, puis le cadre suit la souris.
    await fireEvent.pointerDown(band(), { button: 0, clientY: 36 });
    expect(scrolls()[2]).toBe(17 * LINE);
    await fireEvent.pointerMove(band(), { clientY: 76 });
    expect(scrolls()).toEqual([37 * LINE, 37 * LINE, 37 * LINE]);
    expect(frame()).toEqual([74, 20]);
    await fireEvent.pointerUp(band(), { clientY: 76 });

    // Depuis la marque du bloc 2.
    await fireEvent.pointerDown(band(), { button: 0, clientY: 134 });
    await fireEvent.pointerMove(band(), { clientY: 160 });
    expect(scrolls()).toEqual([75 * LINE, 75 * LINE, 75 * LINE]);
    await fireEvent.pointerUp(band(), { clientY: 160 });
    expect(screen.getByText("Conflict 1 / 2")).toBeTruthy();
    expect(scrolls()[2]).toBe(75 * LINE);
  });

  it("the wheel over the band scrolls the areas", async () => {
    open(90, [20, 60]);
    await fireEvent.wheel(band(), { deltaY: 3 * LINE });
    expect(scrolls()).toEqual([20 * LINE, 20 * LINE, 20 * LINE]);
  });
});
