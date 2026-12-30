import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { keepTextSelection } from "./keepTextSelection";

let root: HTMLElement;
const cell = (i: number) => root.querySelectorAll(".t")[i];
const selected = () => window.getSelection()!.toString();

/** Redécoupe chaque ligne en parties d'un caractère : le texte reste, ses nœuds sont neufs. */
function cut() {
  for (const t of root.querySelectorAll(".t"))
    t.replaceChildren(
      ...[...t.textContent].map((char) => {
        const part = document.createElement("span");
        part.textContent = char;
        return part;
      }),
    );
}

beforeEach(() => {
  root = document.createElement("section");
  root.innerHTML = '<p><span class="t">one</span></p><p><span class="t">two</span></p>';
  document.body.append(root);
});
afterEach(() => {
  window.getSelection()?.removeAllRanges();
  root.remove();
});

describe("keepTextSelection", () => {
  it("explorer-l-historique CA-80: keeps the selected text, its direction too, when its lines are cut again", () => {
    const [first, last] = [cell(0).firstChild!, cell(1).firstChild!];
    window.getSelection()!.setBaseAndExtent(first, 1, last, 2);
    const before = selected();
    keepTextSelection(root, cut);
    expect(selected()).toBe(before);
    expect(cell(0).contains(window.getSelection()!.anchorNode)).toBe(true);

    window.getSelection()!.setBaseAndExtent(cell(1), cell(1).childNodes.length, cell(0), 0);
    keepTextSelection(root, cut);
    expect(selected()).toBe("onetwo");
    expect(cell(1).contains(window.getSelection()!.anchorNode)).toBe(true);
  });

  it("applies the change without a selection, and leaves one made elsewhere alone", () => {
    keepTextSelection(root, cut);
    expect(cell(0).children).toHaveLength(3);
    const outside = document.createElement("p");
    outside.textContent = "outside";
    document.body.append(outside);
    window.getSelection()!.setBaseAndExtent(outside.firstChild!, 0, outside.firstChild!, 3);
    keepTextSelection(root, cut);
    expect(selected()).toBe("out");
    outside.remove();
  });
});
