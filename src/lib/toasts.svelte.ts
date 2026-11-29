/**
 * File partagée des `Toast` (S-77) : résultat d'un geste, affiché en bas à gauche par `ToastLayer`.
 * Un `Toast` simple disparaît seul après `TOAST_DURATION_MS` ; un `Toast` d'erreur ne disparaît que par un geste.
 */

export type ToastVariant = "simple" | "error";

export type ToastItem = {
  id: number;
  variant: ToastVariant;
  text: string;
  /** Sortie brute de Git, telle quelle : seul un `Toast` d'erreur issu d'une commande Git en a une. */
  details?: string;
  /** Nombre d'émissions identiques fusionnées (« ×n » à partir de 2). */
  count: number;
  /** Change à chaque fusion : la durée d'un `Toast` simple repart de zéro. */
  stamp: number;
};

/** Durée d'un `Toast` simple (entre 8 et 12 s). */
export const TOAST_DURATION_MS = 10_000;
/** Nombre de `Toast` visibles que le système tient en retirant des `Toast` simples. */
export const TOAST_LIMIT = 5;
/** « Dismiss all » apparaît à partir de ce nombre de `Toast` d'erreur. */
export const DISMISS_ALL_FROM = 3;

export const toastState: { items: ToastItem[]; windowActive: boolean } = $state({
  items: [],
  windowActive: true,
});

let nextId = 1;

/** Émet un résultat : fusionne avec un `Toast` identique (variante et texte), sinon en ajoute un. */
export function emit(toast: { variant: ToastVariant; text: string; details?: string }): void {
  const same = toastState.items.find((t) => t.variant === toast.variant && t.text === toast.text);
  if (same) {
    same.count += 1;
    same.stamp += 1;
    return;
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
    const oldest = toastState.items.findIndex((t) => t.variant === "simple" && t.id !== item.id);
    if (oldest !== -1) toastState.items.splice(oldest, 1);
  }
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
