/**
 * Où se trouve chaque ligne d'un diff affiché (`DiffView`), sans rien mesurer dans la page : toutes les lignes ont la
 * même hauteur, toutes les barres « Hunk » aussi. Fonctions pures. Une « rangée » est une ligne en unifié, une ligne
 * et celle d'en face côte à côte ; un rang fractionnaire tombe à l'intérieur d'une rangée.
 */

/** Hauteurs d'une rangée et d'une barre, en px : `DiffView` les donne à sa feuille de style. */
export const LINE = 18;
export const BAR = 30;

/** Lignes de contexte au-dessus d'un bloc aligné, comme dans `ConflictPane`. */
const CONTEXT = 3;

/** Hauteur minimale d'une marque de la bande, en px : une seule ligne modifiée se voit dans un très long diff. */
const MIN_MARK = 2;

export type Row = { removed: boolean; added: boolean };

/** Des rangées modifiées consécutives, de `start` compris à `end` non compris. */
export type Block = { start: number; end: number };

/** Les barres du diff : aucune (unifié), une en tête (côte à côte), une avant chaque bloc (travail et indexé). */
export type Bars = "none" | "header" | "hunks";

export type DiffMap = {
  blocks: Block[];
  /** Ordonnée d'un rang dans le contenu, en px. */
  topOf: (row: number) => number;
  /** Rang à cette ordonnée, entre 0 et le nombre de rangées ; une barre compte pour le début de ce qui la suit. */
  rowAt: (y: number) => number;
  /** Ordonnée des lignes du bloc `i`, sans sa barre. */
  blockTop: (i: number) => number;
  /** Défilement qui montre le bloc `i` : la 3e rangée au-dessus de lui en premier, ou le haut du diff. */
  alignTop: (i: number) => number;
};

export function diffMap(rows: Row[], bars: Bars): DiffMap {
  const blocks: Block[] = [];
  rows.forEach((row, i) => {
    if (!row.removed && !row.added) return;
    const last = blocks[blocks.length - 1];
    if (last?.end === i) last.end++;
    else blocks.push({ start: i, end: i + 1 });
  });
  const header = bars === "header" ? BAR : 0;
  const bar = bars === "hunks" ? BAR : 0;
  const blockTop = (i: number) => header + blocks[i].start * LINE + (i + 1) * bar;

  /** Nombre de blocs, du premier, pour lesquels `above` est vrai. */
  const count = (above: (i: number) => boolean) => {
    const first = blocks.findIndex((_, i) => !above(i));
    return first < 0 ? blocks.length : first;
  };
  const topOf = (row: number) =>
    header + row * LINE + (bar && count((i) => blocks[i].start <= row) * bar);

  return {
    blocks,
    topOf,
    rowAt(y) {
      const passed = bar && count((i) => blockTop(i) - bar <= y);
      const row = (y - header - passed * bar) / LINE;
      const start = passed ? blocks[passed - 1].start : 0;
      return Math.min(Math.max(row, start), rows.length);
    },
    blockTop,
    alignTop: (i) => (blocks[i].start <= CONTEXT ? 0 : topOf(blocks[i].start - CONTEXT)),
  };
}

/**
 * Bloc courant d'une zone défilée à la main : le premier visible, sinon le dernier au-dessus, sinon le premier.
 * `previous` et `next` sont les voisins de la zone, hors des bornes de `blocks` s'il n'y en a pas.
 */
export function blockAround({ blocks, blockTop }: DiffMap, top: number, height: number) {
  // Moins d'un pixel visible, sur un écran à échelle fractionnaire, ne compte pas.
  const below = blocks.findIndex(
    ({ start, end }, i) => blockTop(i) + (end - start) * LINE >= top + 1,
  );
  const first = below < 0 ? blocks.length : below;
  const visible = first < blocks.length && blockTop(first) <= top + height - 1;
  return {
    current: visible ? first : Math.max(first - 1, 0),
    previous: first - 1,
    next: visible ? first + 1 : first,
  };
}

/** Une marque de la bande, en px. `block` : rang du bloc qu'un clic dessus choisit. */
export type Mark = { top: number; height: number; block?: number };

/** Marque des rangs `start` à `end` (non compris) sur `total`, dans une bande haute de `height` px. */
export function markOf(start: number, end: number, total: number, height: number): Mark {
  const top = Math.min(Math.round((start / total) * height), height - MIN_MARK);
  return { top, height: Math.max(Math.round((end / total) * height) - top, MIN_MARK) };
}

/** Marques de la bande d'aperçu, haute de `height` px : celles qui se touchent n'en font qu'une. */
export function marksOf(rows: Row[], height: number): { removed: Mark[]; added: Mark[] } {
  const side = (kind: keyof Row) => {
    const out: Mark[] = [];
    if (height <= 0) return out;
    rows.forEach((row, i) => {
      if (!row[kind]) return;
      const mark = markOf(i, i + 1, rows.length, height);
      const last = out[out.length - 1];
      if (last && mark.top <= last.top + last.height)
        last.height = Math.max(last.height, mark.top + mark.height - last.top);
      else out.push(mark);
    });
    return out;
  };
  return { removed: side("removed"), added: side("added") };
}
