import type { FileChangeView } from "./bindings";

/** Décompte des fichiers distincts perdus par « Discard all », un seul type par fichier. */
export type DiscardCounts = { staged: number; unstaged: number; untracked: number };

/**
 * Un fichier compte une fois : « staged » s'il a une partie indexée (même modifié de nouveau ensuite), sinon
 * « untracked » s'il n'est pas suivi, sinon « unstaged ».
 */
export function discardCounts(tree: {
  staged: FileChangeView[];
  unstaged: FileChangeView[];
}): DiscardCounts {
  const staged = new Set(tree.staged.map((f) => f.path));
  const untracked = new Set<string>();
  const unstaged = new Set<string>();
  for (const file of tree.unstaged) {
    if (staged.has(file.path)) continue;
    (file.status === "untracked" ? untracked : unstaged).add(file.path);
  }
  return { staged: staged.size, unstaged: unstaged.size, untracked: untracked.size };
}

/** « 2 staged, 1 unstaged and 1 untracked files will be lost. Untracked files will be deleted. » */
export function discardSentence(counts: DiscardCounts): string {
  const parts = (
    [
      [counts.staged, "staged"],
      [counts.unstaged, "unstaged"],
      [counts.untracked, "untracked"],
    ] as const
  )
    .filter(([n]) => n > 0)
    .map(([n, type]) => `${n} ${type}`);
  const total = counts.staged + counts.unstaged + counts.untracked;
  if (total === 0) return "Nothing will be lost.";
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  const lost = `${list} ${total === 1 ? "file" : "files"} will be lost.`;
  return counts.untracked > 0 ? `${lost} Untracked files will be deleted.` : lost;
}
