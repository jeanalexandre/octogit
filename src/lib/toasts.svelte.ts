/**
 * File partagée des `Toast` (S-77) : résultat d'un geste, affiché en bas à gauche par `ToastLayer`.
 * Un `Toast` de succès ou neutre disparaît seul après `TOAST_DURATION_MS` ; un refus, une erreur ou un hors ligne ne disparaît que par un geste.
 */

/**
 * Type d'un `Toast`, choisi par l'appelant : succès, neutre (« Already up to date. »), refus ou erreur, hors ligne.
 * `error` et `offline` ne partent jamais seuls et suivent les mêmes règles de pile.
 */
export type ToastVariant = "success" | "neutral" | "error" | "offline";

/** Un `Toast` de succès ou neutre disparaît seul ; un refus, une erreur ou un hors ligne, jamais. */
export const isTransient = (variant: ToastVariant): boolean =>
  variant === "success" || variant === "neutral";

export type ToastItem = {
  id: number;
  variant: ToastVariant;
  text: string;
  /** Sortie brute de Git, telle quelle : seul un `Toast` de refus ou d'erreur issu d'une commande Git en a une. */
  details?: string;
  /** Nombre d'émissions identiques fusionnées (« ×n » à partir de 2). */
  count: number;
  /** Change à chaque fusion : la durée d'un `Toast` de succès ou neutre repart de zéro. */
  stamp: number;
};

/** Durée d'un `Toast` de succès ou neutre (entre 8 et 12 s). */
export const TOAST_DURATION_MS = 10_000;
/** Nombre de `Toast` visibles que le système tient en retirant des `Toast` de succès ou neutres. */
export const TOAST_LIMIT = 5;
/** « Dismiss all » apparaît à partir de ce nombre de `Toast` de refus, d'erreur ou hors ligne. */
export const DISMISS_ALL_FROM = 3;

export const toastState: { items: ToastItem[]; windowActive: boolean } = $state({
  items: [],
  windowActive: true,
});

let nextId = 1;

/**
 * Émet un résultat : fusionne avec un `Toast` identique (variante et texte), sinon en ajoute un. Rend l'identifiant du
 * `Toast` affiché (celui fusionné ou le nouveau), pour le retirer par `dismiss` ou savoir s'il l'est encore.
 */
export function emit(toast: { variant: ToastVariant; text: string; details?: string }): number {
  const same = toastState.items.find((t) => t.variant === toast.variant && t.text === toast.text);
  if (same) {
    same.count += 1;
    same.stamp += 1;
    return same.id;
  }
  const item: ToastItem = {
    id: nextId++,
    variant: toast.variant,
    text: toast.text,
    details: toast.details === undefined || toast.details === "" ? undefined : toast.details,
    count: 1,
    stamp: 0,
  };
  toastState.items.push(item);
  if (toastState.items.length > TOAST_LIMIT) {
    // Jamais le `Toast` qui vient d'arriver ni un refus ou une erreur.
    const oldest = toastState.items.findIndex((t) => isTransient(t.variant) && t.id !== item.id);
    if (oldest !== -1) toastState.items.splice(oldest, 1);
  }
  return item.id;
}

export function dismiss(id: number): void {
  const at = toastState.items.findIndex((t) => t.id === id);
  if (at !== -1) toastState.items.splice(at, 1);
}

export function dismissAll(): void {
  toastState.items.splice(0);
}

/** Retour à l'état initial (tests). */
export function resetToasts(): void {
  toastState.items.splice(0);
  toastState.windowActive = true;
}
