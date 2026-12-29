import type { FileChangeView, WorkingTreeView } from "./bindings";

/** Statuts comptés par la ligne WIP, dans l'ordre d'affichage. Un fichier non suivi compte dans « added ». */
export const WIP_STATUSES = ["modified", "added", "deleted", "renamed", "conflicted"] as const;
export type WipStatus = (typeof WIP_STATUSES)[number];

/** Nombre de fichiers distincts par statut ; un statut absent vaut 0. */
export type WipCounts = Partial<Record<WipStatus, number>>;

export type WipCounter = { status: WipStatus; count: number; label: string };

/** Statut d'un fichier pour les compteurs : un fichier non suivi est un ajout. */
const asWip = (status: FileChangeView["status"]): WipStatus =>
  status === "untracked" ? "added" : status;

/**
 * Compte les fichiers distincts de l'arbre de travail par statut. Un fichier présent dans Staged et dans
 * Unstaged compte une fois : conflit s'il est en conflit, supprimé s'il est supprimé dans Unstaged, sinon
 * son statut dans Staged.
 */
export function wipCounts(tree: WorkingTreeView): Required<WipCounts> {
  const statuses = new Map<string, WipStatus>();
  for (const file of tree.staged) statuses.set(file.path, asWip(file.status));
  for (const file of tree.unstaged) {
    const staged = statuses.get(file.path);
    if (staged === undefined || file.status === "conflicted" || file.status === "deleted")
      statuses.set(file.path, asWip(file.status));
  }
  const counts = { modified: 0, added: 0, deleted: 0, renamed: 0, conflicted: 0 };
  for (const status of statuses.values()) counts[status]++;
  return counts;
}

const label = (status: WipStatus, count: number) =>
  status === "conflicted"
    ? `${count} ${count === 1 ? "conflict" : "conflicts"}`
    : `${count} ${status}`;

/** Compteurs non nuls, dans l'ordre d'affichage, avec le texte de leur infobulle et de leur nom accessible. */
export function wipCounters(counts: WipCounts): WipCounter[] {
  return WIP_STATUSES.flatMap((status) => {
    const count = counts[status] ?? 0;
    return count > 0 ? [{ status, count, label: label(status, count) }] : [];
  });
}
