import type { ColumnWidth, SizedColumn } from "./bindings";
import { MIN_MESSAGE_WIDTH } from "./graphWidth";

/** Largeurs réglées (pixels) des colonnes redimensionnables ; une colonne absente est à son défaut. */
export type ColumnWidths = Partial<Record<SizedColumn, number>>;

const ORDER: SizedColumn[] = ["refs", "author", "date", "sha"];

/** Largeurs reçues de Rust (liste) en table par colonne. */
export function widthsFromList(list: ColumnWidth[]): ColumnWidths {
  return Object.fromEntries(list.map((entry) => [entry.column, entry.width]));
}

/** Table des largeurs réglées en liste pour Rust, dans l'ordre refs, auteur, date, SHA. */
export function widthsToList(widths: ColumnWidths): ColumnWidth[] {
  return ORDER.flatMap((column) => {
    const width = widths[column];
    return width === undefined ? [] : [{ column, width }];
  });
}

/** Largeurs par défaut : refs 180 px (CA-14), auteur 160, date 110, SHA 76. */
export const DEFAULT_COLUMN_WIDTHS: Record<SizedColumn, number> = {
  refs: 180,
  author: 160,
  date: 110,
  sha: 76,
};

/**
 * Largeur du titre entier (avec ses 10 px de marge à gauche) quand l'en-tête n'est pas mesurable (jsdom) ;
 * dans le navigateur, la largeur mesurée la remplace.
 */
export const FALLBACK_TITLE_WIDTHS: Record<SizedColumn, number> = {
  refs: 100,
  author: 60,
  date: 44,
  sha: 40,
};

/** Borne une largeur réglée : jamais sous le titre entier, jamais au-delà de `max` (le titre l'emporte). */
export function clampColumnWidth(width: number, min: number, max: number): number {
  return Math.round(Math.max(min, Math.min(width, max)));
}

/**
 * Plus grande largeur d'une colonne qui laisse 200 px au message, le graphe et les autres colonnes
 * (`others`) gardant leur largeur. Zone pas encore mesurée (`0`) : aucune borne.
 */
export function maxColumnWidth(zone: number, graph: number, others: number): number {
  if (zone <= 0) return Number.POSITIVE_INFINITY;
  return zone - graph - MIN_MESSAGE_WIDTH - others;
}

/**
 * Largeurs affichées quand les colonnes ne tiennent pas dans `room` : elles rétrécissent ensemble, chacune
 * proportionnellement à ce qu'elle a au-dessus de son minimum, aucune sous son minimum. Les largeurs
 * réglées ne sont pas modifiées : seul l'affichage est contraint.
 */
export function fitWidths(widths: number[], mins: number[], room: number): number[] {
  const wanted = widths.map((w, i) => Math.max(w, mins[i]));
  const total = wanted.reduce((a, b) => a + b, 0);
  if (total <= room) return wanted;
  const slack = wanted.reduce((a, w, i) => a + w - mins[i], 0);
  if (slack <= 0) return wanted;
  const ratio = Math.min(1, (total - room) / slack);
  const fitted = wanted.map((w, i) => Math.floor(w - (w - mins[i]) * ratio));
  // Les arrondis à l'entier inférieur perdent moins d'un pixel par colonne : on les rend, un par un, pour que
  // les colonnes remplissent exactement `room` et que le message ait ses 200 px, pas quelques pixels de plus.
  let left = Math.floor(room) - fitted.reduce((a, b) => a + b, 0);
  for (let i = 0; i < fitted.length && left > 0; i++) {
    if (fitted[i] < wanted[i]) {
      fitted[i] += 1;
      left -= 1;
    }
  }
  return fitted;
}
