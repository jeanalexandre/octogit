import { keepTextSelection } from "./keepTextSelection";

/** Lignes de code colorées ou rendues au texte uni ensemble. */
const BLOCK = 10;

/**
 * Suit, par blocs, les lignes de code proches de la zone visible, seules à recevoir leurs couleurs : chaque partie
 * colorée est un élément de la page, et un fichier aux lignes denses en compterait des centaines de milliers, qui la
 * figent. `root` contient les lignes (éléments `.t`) dont le texte sélectionné est gardé ; `scroller` est le sélecteur
 * de la zone qui les fait défiler. Chaque ligne doit être aussi large que la plus longue : une ligne observée sortie du
 * champ au défilement horizontal ferait perdre ses couleurs à tout son bloc.
 */
export function nearRows(root: () => Element | undefined, scroller: string) {
  /** Par rang de bloc ; un objet, pas un `SvelteSet` : un bloc qui change ne fait relire que ses lignes. */
  const near: Record<number, boolean> = $state({});
  const blockOf = new WeakMap<Element, number>();
  /**
   * Un seul observateur par zone : un défilement change tous ses blocs d'un coup. Lire la sélection met la page à jour,
   * et le faire bloc par bloc la fige.
   */
  const observers = new WeakMap<Element, IntersectionObserver>();

  function observerOf(zone: Element): IntersectionObserver {
    let observer = observers.get(zone);
    if (!observer) {
      observer = new IntersectionObserver(
        (entries) =>
          keepTextSelection(root(), () => {
            for (const { target, isIntersecting } of entries) {
              const block = blockOf.get(target)!;
              if (isIntersecting !== (near[block] ?? false)) near[block] = isIntersecting;
            }
          }),
        // Plus que la hauteur d'un bloc, barres « Hunk » comprises : son début peut être loin au-dessus de l'écran.
        { root: zone, rootMargin: "400px 0px" },
      );
      observers.set(zone, observer);
    }
    return observer;
  }

  return {
    isNear: (row: number) => near[Math.floor(row / BLOCK)] ?? false,

    /** Sur la première ligne de chaque bloc : le colore quand il approche, le rend au texte uni quand il s'éloigne. */
    watchRow(node: HTMLElement, row: number) {
      if (row % BLOCK !== 0) return;
      const block = row / BLOCK;
      blockOf.set(node, block);
      const observer = observerOf(node.closest(scroller)!);
      observer.observe(node);
      return {
        destroy() {
          observer.unobserve(node);
          near[block] = false;
        },
      };
    },
  };
}
