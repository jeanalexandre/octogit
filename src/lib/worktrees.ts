import type { RefView, WorktreeView } from "./bindings";

const collator = new Intl.Collator("en", { numeric: true });

/** Worktrees à montrer : le principal, puis les autres par ordre alphabétique ; aucun quand le principal est seul. */
export function listedWorktrees(worktrees: WorktreeView[]): WorktreeView[] {
  if (worktrees.every((w) => w.main)) return [];
  return [...worktrees].sort(
    (a, b) =>
      Number(b.main) - Number(a.main) ||
      collator.compare(a.name, b.name) ||
      collator.compare(a.path, b.path),
  );
}

/** Branche du worktree, ou SHA abrégé de son commit si sa HEAD est détachée. */
export function worktreeHead(worktree: WorktreeView): string {
  return worktree.branch ?? worktree.head?.slice(0, 7) ?? "";
}

/**
 * Worktree, autre que celui ouvert, qui occupe la branche de `name` : une branche locale, ou la locale de même nom
 * d'une `origin/…` (celle que son checkout rendrait courante). `null` : la branche est libre.
 */
export function occupantOf(
  worktrees: WorktreeView[],
  refs: Pick<RefView, "name" | "kind">[],
  name: string,
): WorktreeView | null {
  const kind = refs.find((r) => r.name === name)?.kind;
  if (kind !== "branch" && kind !== "remote") return null;
  const branch = kind === "remote" ? name.slice(name.indexOf("/") + 1) : name;
  return worktrees.find((w) => !w.current && w.branch === branch) ?? null;
}

export function checkedOutText(worktree: WorktreeView): string {
  return `Checked out in worktree ${worktree.name}`;
}

/** Pourquoi « Delete worktree » est désactivé, ou `undefined`. `blocked` : une opération est en cours dans celui ouvert. */
export function deleteWorktreeTip(worktree: WorktreeView, blocked: boolean): string | undefined {
  if (worktree.main) return "Main worktree cannot be deleted.";
  if (worktree.current) return "Current worktree cannot be deleted.";
  if (worktree.locked) return "Worktree is locked.";
  return blocked || worktree.operation ? "Operation in progress." : undefined;
}

/** Infobulle d'un worktree : son chemin, ou l'annonce que ce dossier a disparu. */
export function worktreeTitle(worktree: WorktreeView): string {
  return worktree.missing ? `Folder not found: ${worktree.path}` : worktree.path;
}
