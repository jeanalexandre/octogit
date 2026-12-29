import type { ForcePushView } from "./bindings";

/**
 * Étape d'un force push en deux clics : `reading` (premier clic, la réécriture est relue, rien n'est encore affiché),
 * `armed` (« Force push » et la barre d'avertissement attendent le second clic), `sending` (envoi en cours).
 */
export type ForcePushPhase = "reading" | "armed" | "sending";

/** Une seconde activation plus proche de la première est un double-clic : elle est ignorée. */
export const FORCE_PUSH_CONFIRM_MS = 500;

/** Texte de la barre d'avertissement. */
export function overwriteWarning(view: Pick<ForcePushView, "count" | "upstream">): string {
  return `${view.count} ${view.count === 1 ? "commit" : "commits"} on ${view.upstream} will be overwritten.`;
}

/** Les deux lectures décrivent le même force push : ni la branche ni sa distante n'ont bougé entre elles. */
export function sameRewrite(a: ForcePushView, b: ForcePushView | null): boolean {
  return (
    b !== null &&
    a.branch === b.branch &&
    a.upstream === b.upstream &&
    a.remote === b.remote &&
    a.expected === b.expected &&
    a.head === b.head &&
    a.count === b.count
  );
}
