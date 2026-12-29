/** Menus, sélecteurs, dialogues et volet flottant de `BranchSidebar` : ouverts, ils consomment les flèches et Échap. */
export const OVERLAYS =
  '[role="menu"], [role="listbox"], [role="dialog"], [aria-modal="true"], [data-flyout]';

/** Champs où l'on tape du texte. */
export const TEXT_FIELDS =
  'input:not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable]:not([contenteditable="false"])';
