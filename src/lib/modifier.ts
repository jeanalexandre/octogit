/**
 * Touche de commande et libellés de raccourcis selon le système : Cmd sous macOS, Ctrl sous Windows et Linux.
 * Détection par `navigator` (aucune dépendance, aucune commande Tauri) ; macOS par défaut quand rien d'autre n'est reconnu.
 */
export type Os = "macos" | "windows" | "linux";

type NavigatorLike = { platform?: string; userAgent?: string };

/** Système d'après `navigator.platform` puis `userAgent`. */
export function detectOs(nav: NavigatorLike | undefined): Os {
  const text = `${nav?.platform ?? ""} ${nav?.userAgent ?? ""}`.toLowerCase();
  if (text.includes("win")) return "windows";
  if (text.includes("linux") || text.includes("x11")) return "linux";
  return "macos";
}

let override: Os | null = null;

/** Remplace le système détecté (tests) ; `null` rend la détection. */
export function setOsForTests(os: Os | null) {
  override = os;
}

export function currentOs(): Os {
  if (override !== null) return override;
  return detectOs(typeof navigator === "undefined" ? undefined : navigator);
}

/** La touche de commande du système est pressée, et pas l'autre (Cmd seul hors macOS, Ctrl seul sous macOS : sans effet). */
export function commandKey(event: KeyboardEvent): boolean {
  return currentOs() === "macos"
    ? event.metaKey && !event.ctrlKey
    : event.ctrlKey && !event.metaKey;
}

/** Libellé d'un raccourci : `⌘F` sous macOS, `Ctrl+F` ailleurs ; `shift` donne `⌘⇧C` / `Ctrl+Shift+C`. */
export function shortcutLabel(key: string, shift = false): string {
  if (currentOs() === "macos") return `⌘${shift ? "⇧" : ""}${key}`;
  return `Ctrl+${shift ? "Shift+" : ""}${key}`;
}

/** Libellé de la validation au clavier : `⌘↵` / `Ctrl+↵`. */
export const submitLabel = () => shortcutLabel("↵");

/** Valeur d'`aria-keyshortcuts` : `Meta+F` sous macOS, `Control+F` ailleurs. */
export function ariaShortcut(key: string): string {
  return `${currentOs() === "macos" ? "Meta" : "Control"}+${key}`;
}
