import { commands } from "./bindings";

/** Éléments `input` dont le type n'accepte pas de texte : pas de menu d'édition. */
const NON_TEXT_INPUT_TYPES = new Set([
  "checkbox",
  "radio",
  "button",
  "submit",
  "reset",
  "image",
  "file",
  "range",
  "color",
  "hidden",
]);

function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const field = target.closest("input, textarea, [contenteditable]");
  if (!field) return false;
  if (field instanceof HTMLInputElement) {
    if (field.readOnly || field.disabled) return false;
    return !NON_TEXT_INPUT_TYPES.has(field.type.toLowerCase());
  }
  if (field instanceof HTMLTextAreaElement) return !field.readOnly && !field.disabled;
  const value = field.getAttribute("contenteditable");
  return value !== null && value.toLowerCase() !== "false";
}

/**
 * Pose l'écouteur `contextmenu` racine : supprime le menu natif de la vue web partout et ouvre le menu
 * d'édition natif (Cut, Copy, Paste, Select All) dans les champs de saisie. Un menu prévu qui a déjà traité
 * l'événement (`defaultPrevented`) n'est pas doublé. Renvoie la fonction qui retire l'écouteur.
 */
export function installContextMenu(): () => void {
  const listener = (event: Event) => {
    const handled = event.defaultPrevented;
    event.preventDefault();
    if (!handled && isTextField(event.target)) void commands.openEditMenu();
  };
  document.addEventListener("contextmenu", listener);
  return () => document.removeEventListener("contextmenu", listener);
}
