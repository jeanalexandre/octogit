/** Un chemin affiché : ses dossiers, séparateur final compris (ou rien), puis le nom du fichier ou du dernier dossier. */
export type PathParts = { folders: string; name: string };

const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });

/** `\` pour un chemin Windows absolu seulement : ailleurs, Git écrit `/` et un nom peut contenir `\`. */
const separatorOf = (path: string) => (/^([A-Za-z]:\\|\\\\)/.test(path) ? "\\" : "/");

export function splitPath(path: string): PathParts {
  // Un séparateur final (dossier non suivi) reste avec le nom.
  const start = path.lastIndexOf(separatorOf(path), path.length - 2) + 1;
  return { folders: path.slice(0, start), name: path.slice(start) };
}

/**
 * Coupe un chemin trop long : des dossiers entiers laissent la place à un seul « … », les plus proches du nom d'abord.
 * Si le nom ne tient pas seul, il est coupé en son milieu et garde son extension.
 */
export function cutPath(path: string, fits: (text: string) => boolean): PathParts {
  const { folders, name } = splitPath(path);
  const separator = separatorOf(path);
  const list = folders.split(separator).slice(0, -1);
  for (let kept = list.length - 1; kept >= 0; kept--) {
    const start = [...list.slice(0, kept), "…", ""].join(separator);
    if (fits(start + name)) return { folders: start, name };
  }
  return { folders: "", name: fits(name) ? name : cutMiddle(name, fits) };
}

/** `CommitGraph.svelte` → `CommitG…ph.svelte` : la fin garde au moins l'extension, tant qu'elle tient. */
function cutMiddle(name: string, fits: (text: string) => boolean): string {
  const chars = Array.from(graphemes.segment(name), (part) => part.segment);
  const dot = chars.lastIndexOf(".");
  const extension = dot > 0 ? chars.length - dot : 0;
  for (let kept = chars.length - 1; kept > 0; kept--) {
    const half = Math.min(kept, Math.floor(kept / 2) + 1);
    const end = kept > extension ? Math.max(half, extension) : half;
    const text = `${chars.slice(0, kept - end).join("")}…${chars.slice(-end).join("")}`;
    if (fits(text)) return text;
  }
  return "…";
}
