import type { RefView, WorktreeView } from "./bindings";
import { checkedOutText, listedWorktrees, occupantOf } from "./worktrees";

export type RefLabelData = {
  name: string;
  /** `worktree` : un worktree en HEAD détachée, au nom de son dossier ; ce n'est pas une ref. */
  variant: "synced" | "ahead" | "remote" | "tag" | "stash" | "worktree";
  /** Branche locale dont la distante suivie désigne le même commit : elle porte aussi l'icône nuage. */
  published: boolean;
  /** Branche locale courante (HEAD) : icône cible et nom en gras. */
  current: boolean;
  /** Worktree détaché de l'étiquette, ou autre worktree qui occupe la branche locale : icône d'arbre. */
  worktree?: WorktreeView;
};

/**
 * Texte affiché d'une étiquette : une distante seule de `origin` perd son premier segment « origin/ » ;
 * celle d'un autre remote garde son préfixe, comme toute autre variante. Le nom complet reste la ref.
 */
export function displayName(name: string, variant: RefLabelData["variant"]): string {
  return variant === "remote" && name.startsWith("origin/") ? name.slice("origin/".length) : name;
}

/** Nom accessible d'une étiquette : son nom, et le worktree qui l'occupe ou qu'elle désigne. */
export function accessibleName(label: RefLabelData): string {
  if (!label.worktree) return label.name;
  return label.variant === "worktree"
    ? `${label.name} (detached worktree)`
    : `${label.name} (${checkedOutText(label.worktree)})`;
}

/** Rang d'affichage : courante, locale, distante seule, tag, stash. */
function rank(ref: RefView): number {
  if (ref.kind === "branch") return ref.current ? 0 : 1;
  return { remote: 2, tag: 3, stash: 4 }[ref.kind];
}

/**
 * Étiquettes par commit, la prioritaire en premier (courante, sinon locale, sinon distante seule, sinon
 * tag, puis stash ; à rang égal, par nom). Une distante suivie qui désigne le même commit que sa locale
 * ne s'affiche pas seule : la locale porte l'icône nuage en plus de l'icône ordinateur. Un worktree en HEAD détachée a
 * son étiquette sur son commit, après les branches locales.
 */
export function labelsByCommit(
  refs: RefView[],
  worktrees: WorktreeView[] = [],
): Record<string, RefLabelData[]> {
  const map: Record<string, RefLabelData[]> = {};
  const sorted = [...refs].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  const merged: string[] = [];
  const published: string[] = [];
  // Distante du même commit : la suivie, ou à défaut `<distante>/<nom de la locale>`.
  const sameCommitRemote = (branch: RefView) =>
    refs.find(
      (r) =>
        r.kind === "remote" &&
        r.target === branch.target &&
        (r.name === branch.upstream || r.name.slice(r.name.indexOf("/") + 1) === branch.name),
    );
  for (const ref of sorted) {
    if (ref.kind !== "branch") continue;
    const remote = sameCommitRemote(ref);
    if (!remote) continue;
    merged.push(remote.name);
    published.push(ref.name);
  }
  for (const ref of sorted) {
    if (ref.kind === "remote" && merged.includes(ref.name)) continue;
    const occupant = ref.kind === "branch" ? occupantOf(worktrees, refs, ref.name) : null;
    (map[ref.target] ??= []).push({
      name: ref.name,
      variant:
        ref.kind === "branch"
          ? // La branche courante sans suivi (« Not published ») porte des commits que la distante n'a pas.
            ref.ahead > 0 || (ref.current && !ref.upstream)
            ? "ahead"
            : "synced"
          : ref.kind,
      published: ref.kind === "branch" && published.includes(ref.name),
      current: ref.kind === "branch" && ref.current,
      ...(occupant && { worktree: occupant }),
    });
  }
  // Insérés du dernier au premier, au même rang : ils gardent leur ordre.
  for (const worktree of listedWorktrees(worktrees).reverse()) {
    if (worktree.branch != null || worktree.head == null) continue;
    const labels = (map[worktree.head] ??= []);
    const locals = labels.filter((l) => l.variant === "synced" || l.variant === "ahead").length;
    labels.splice(locals, 0, {
      name: worktree.name,
      variant: "worktree",
      published: false,
      current: worktree.current,
      worktree,
    });
  }
  return map;
}
