/**
 * Signaler un bug (J-22) : adresse de la page de nouvelle issue de `jeanalexandre/octogit`, pré-remplie sur le
 * formulaire « Signaler un bug » (`.github/ISSUE_TEMPLATE/`). Octogit ne crée pas l'issue : la personne la relit et
 * l'envoie sur GitHub. L'adresse ne porte que le titre, les trois textes, la version et le système.
 */

/** Textes saisis dans `ReportBugDialog`, gardés en mémoire seulement (jamais écrits sur le disque). */
export type BugDraft = {
  title: string;
  steps: string;
  actual: string;
  expected: string;
};

/** Nom du fichier du formulaire d'issue dans `.github/ISSUE_TEMPLATE/` (paramètre `template`). */
export const BUG_REPORT_FORM = "signaler-un-bug.yml";

/** Longueur maximale de l'adresse encodée : au-delà, le signalement est refusé, jamais tronqué. */
export const BUG_REPORT_MAX_LENGTH = 8000;

const NEW_ISSUE_PAGE = "https://github.com/jeanalexandre/octogit/issues/new";

/** Champs obligatoires dans l'ordre du dialogue, avec la raison donnée quand ils sont vides. */
const REQUIRED: ReadonlyArray<[keyof BugDraft, string]> = [
  ["title", "Enter a title."],
  ["steps", "Enter the steps to reproduce."],
  ["actual", "Enter what happened."],
  ["expected", "Enter what was expected."],
];

export function emptyBugDraft(): BugDraft {
  return { title: "", steps: "", actual: "", expected: "" };
}

/**
 * Adresse pré-remplie. `title` remplit le titre de l'issue, les autres paramètres les champs du formulaire par leur
 * `id`. Les textes sont encodés tels que saisis (`encodeURIComponent` : accents, retours à la ligne, `&`, `#`, `%`).
 */
export function bugReportAddress(draft: BugDraft, version: string, system: string): string {
  const params: Array<[string, string]> = [
    ["template", BUG_REPORT_FORM],
    ["title", draft.title],
    ["steps", draft.steps],
    ["actual", draft.actual],
    ["expected", draft.expected],
    ["version", version],
    ["system", system],
  ];
  const query = params.map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join("&");
  return `${NEW_ISSUE_PAGE}?${query}`;
}

/**
 * Raison unique de « Continue on GitHub » désactivé : le premier champ vide (ou seulement d'espaces), sinon une
 * adresse trop longue ; `null` : le signalement peut partir.
 */
export function bugReportReason(draft: BugDraft, version: string, system: string): string | null {
  const missing = REQUIRED.find(([key]) => draft[key].trim() === "");
  if (missing) return missing[1];
  if (bugReportAddress(draft, version, system).length > BUG_REPORT_MAX_LENGTH)
    return "The report is too long.";
  return null;
}
