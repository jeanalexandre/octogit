import { flushSync } from "svelte";

/** Un bout de la sélection : la ligne (élément `.t`) où il est, et le nombre de caractères avant lui. */
type End = { cell: Element; at: number };

function endOf(node: Node | null, offset: number, root: Element): End | null {
  const cell = (node instanceof Element ? node : node?.parentElement)?.closest(".t");
  if (!node || !cell || !root.contains(cell)) return null;
  const range = document.createRange();
  range.setStart(cell, 0);
  range.setEnd(node, offset);
  return { cell, at: range.toString().length };
}

/** Le nœud de texte et le rang où se trouve ce bout maintenant. */
function placeOf({ cell, at }: End): [Node, number] {
  const texts = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
  let last: [Node, number] = [cell, 0];
  for (let left = at; texts.nextNode(); left -= last[1]) {
    const text = texts.currentNode as Text;
    if (left <= text.length) return [text, left];
    last = [text, text.length];
  }
  return last;
}

/**
 * Applique un changement d'état qui redécoupe des lignes de `root` (éléments `.t`) sans changer leur texte, et garde le
 * texte sélectionné : le navigateur perd un bout de sélection quand le nœud qui le porte est remplacé.
 */
export function keepTextSelection(root: Element | undefined, change: () => void) {
  const selection = window.getSelection();
  if (!root || !selection || selection.isCollapsed) return change();
  const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
  const anchor = endOf(anchorNode, anchorOffset, root);
  const focus = endOf(focusNode, focusOffset, root);
  change();
  if (!anchor && !focus) return;
  flushSync();
  const from = anchor ? placeOf(anchor) : ([anchorNode!, anchorOffset] as const);
  const to = focus ? placeOf(focus) : ([focusNode!, focusOffset] as const);
  selection.setBaseAndExtent(...from, ...to);
}
