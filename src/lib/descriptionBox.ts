/** Description bornée à 8 lignes de 20 px (160 px), puis défilement interne (S-98). */
export const DESCRIPTION_LINES = 8;
export const DESCRIPTION_LINE_HEIGHT = 20;
export const DESCRIPTION_MAX_HEIGHT = DESCRIPTION_LINES * DESCRIPTION_LINE_HEIGHT;

const px = (value: string) => Number.parseFloat(value) || 0;

/**
 * Action Svelte d'un `textarea` : sa hauteur suit le nombre de lignes jusqu'à 8, puis reste fixe
 * et le champ défile. La valeur n'est jamais touchée. Sans `field-sizing` (macOS 13).
 */
export function fitDescription(node: HTMLTextAreaElement, value?: string) {
  // `value` ne sert qu'à relancer l'action (`update`) quand le texte change.
  void value;
  const fit = () => {
    const style = getComputedStyle(node);
    const padding = px(style.paddingTop) + px(style.paddingBottom);
    const border = px(style.borderTopWidth) + px(style.borderBottomWidth);
    node.style.height = "auto";
    const wanted = node.scrollHeight + border;
    node.style.height = `${Math.min(wanted, DESCRIPTION_MAX_HEIGHT + padding + border)}px`;
  };
  fit();
  // Le retour à la ligne change avec la largeur : on recalcule aussi à chaque redimensionnement.
  const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(fit);
  observer?.observe(node);
  return { update: fit, destroy: () => observer?.disconnect() };
}
