import type { CommitView } from "./bindings";
import type { RefLabelData } from "./refLabels";

/** Branche locale la plus prioritaire d'un commit (la courante d'abord), sinon une distante seule ; jamais un tag. */
function branchLabel(labels: RefLabelData[] | undefined): RefLabelData | null {
  const local = labels?.find((l) => l.variant === "synced" || l.variant === "ahead");
  return local ?? labels?.find((l) => l.variant === "remote") ?? null;
}

/**
 * Branche de la lane d'une ligne : en remontant les premiers parents depuis le commit `index` (vers les
 * lignes plus récentes, au-dessus), le premier commit qui porte une branche. Calcul à la demande pour une
 * seule ligne, déduit des arêtes de la mise en page : la lane `f` d'un commit est attendue par son enfant le
 * plus proche au-dessus qui a une arête `out` de `f` vers `f` (son premier parent). Une arête `out` qui
 * arrive sur `f` depuis une autre lane est un second parent : la chaîne s'arrête. `null` si aucune branche
 * n'est atteinte. Renvoie l'étiquette de cette branche (nom, variante, `published`, `current`) : le rappel
 * en tire son texte et les icônes de la `RefLabel` de la branche.
 */
export function laneBranch(
  commits: CommitView[],
  index: number,
  labels: Record<string, RefLabelData[]>,
): RefLabelData | null {
  let at = index;
  while (at > 0) {
    const lane = commits[at].lane;
    let child = -1;
    for (let j = at - 1; j >= 0 && child < 0; j--) {
      const { edges } = commits[j];
      const arrival = edges.find((e) => e.kind === "out" && e.to === lane);
      if (!arrival) continue;
      if (arrival.from === lane) {
        child = j;
      } else if (!edges.some((e) => e.kind === "through" && e.from === lane)) {
        // Second parent d'un merge qui ouvre cette lane : elle ne mène à aucune branche qu'on remonte.
        return null;
      }
      // Sinon, un merge se raccorde à une lane déjà ouverte au-dessus : elle continue.
    }
    if (child < 0) return null;
    const found = branchLabel(labels[commits[child].id]);
    if (found !== null) return found;
    at = child;
  }
  return null;
}
