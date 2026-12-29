/**
 * Mots modifiés d'une ligne du diff (`DiffView`) : quelle ligne ajoutée remplace quelle ligne supprimée, et ce qui
 * a changé entre les deux. Fonctions pures ; les parties d'une ligne, mises bout à bout, rendent exactement son texte.
 */
import type { DiffLineView_Serialize as DiffLineView } from "./bindings";

/** Une partie du texte d'une ligne ; `changed` : à surligner. */
export type Segment = { text: string; changed: boolean };

export type Pair = { before: DiffLineView | null; after: DiffLineView | null };

/** Au-delà de ce nombre de caractères d'un côté, la ligne n'a aucun mot surligné. */
const LENGTH_LIMIT = 1000;

/** Part commune des deux lignes (voir `weight`) à dépasser : en dessous, la ligne est presque entièrement réécrite. */
const COMMON_SHARE = 0.4;

const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });
const ASCII_ONLY = /^[\0-\x7f]*$/;
const STARTS_WORD = /^[\p{L}\p{N}_]/u;
const BLANK = /^\s/;

/** Côte à côte : le contexte sur les deux côtés, un bloc supprimé en face du bloc ajouté qui le remplace. */
export function pairLines(lines: DiffLineView[]): Pair[] {
  const out: Pair[] = [];
  let removed: DiffLineView[] = [];
  let added: DiffLineView[] = [];
  const flush = () => {
    const count = Math.max(removed.length, added.length);
    for (let i = 0; i < count; i++)
      out.push({ before: removed[i] ?? null, after: added[i] ?? null });
    removed = [];
    added = [];
  };
  for (const line of lines) {
    if (line.kind === "removed") {
      if (added.length > 0) flush();
      removed.push(line);
    } else if (line.kind === "added") {
      added.push(line);
    } else {
      flush();
      out.push({ before: line, after: line });
    }
  }
  flush();
  return out;
}

/**
 * Un mot ou un identifiant entier, sinon une espace ou une ponctuation seule. Hors ASCII, la coupe se fait entre
 * caractères affichés (graphèmes) : jamais dans un accent décomposé, un emoji composé ou une paire de substitution.
 */
function tokens(text: string): string[] {
  if (ASCII_ONLY.test(text)) return text.match(/\w+|\W/g) ?? [];
  const out: string[] = [];
  let inWord = false;
  for (const { segment } of graphemes.segment(text)) {
    const word = STARTS_WORD.test(segment);
    if (word && inWord) out[out.length - 1] += segment;
    else out.push(segment);
    inWord = word;
  }
  return out;
}

/** Poids dans la part commune : un mot compte double d'une ponctuation, une espace ne compte pas. */
function weight(token: string): number {
  if (BLANK.test(token)) return 0;
  return STARTS_WORD.test(token) ? 2 : 1;
}

const total = (list: string[]) => list.reduce((sum, token) => sum + weight(token), 0);

function tooLong(text: string): boolean {
  if (text.length <= LENGTH_LIMIT) return false;
  // Un caractère occupe au plus deux unités UTF-16 : inutile de compter ceux d'une très longue ligne.
  return text.length > 2 * LENGTH_LIMIT || [...text].length > LENGTH_LIMIT;
}

/** Poids commun au mieux, sans tenir compte de l'ordre : écarte une ligne réécrite sans la comparer. */
function commonAtMost(a: string[], b: string[]): number {
  const left = new Map<string, number>();
  for (const token of a) left.set(token, (left.get(token) ?? 0) + 1);
  let sum = 0;
  for (const token of b) {
    const count = left.get(token) ?? 0;
    if (count === 0) continue;
    left.set(token, count - 1);
    sum += weight(token);
  }
  return sum;
}

/** Plus longue suite commune de `a` et `b`, les mots d'abord : les rangs gardés de chaque côté. */
function common(a: string[], b: string[]): { a: Set<number>; b: Set<number> } {
  const kept = { a: new Set<number>(), b: new Set<number>() };
  const width = b.length + 1;
  // Des nombres au lieu des textes : la table compte jusqu'à un million de cases par ligne, pour des milliers de lignes.
  const ids = new Map<string, number>();
  const idOf = (token: string) => {
    const id = ids.get(token) ?? ids.size;
    ids.set(token, id);
    return id;
  };
  const x = Int32Array.from(a, idOf);
  const y = Int32Array.from(b, idOf);
  const best = new Int32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    // Toutes les espaces d'une ligne (1 000 au plus) pèsent moins qu'une seule ponctuation.
    const value = weight(a[i]) * 1024 || 1;
    const id = x[i];
    const row = i * width;
    const below = row + width;
    let right = 0;
    for (let j = b.length - 1; j >= 0; j--) {
      const down = best[below + j];
      if (id === y[j]) right = best[below + j + 1] + value;
      else if (down > right) right = down;
      best[row + j] = right;
    }
  }
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (x[i] === y[j]) {
      kept.a.add(i++);
      kept.b.add(j++);
    } else if (best[(i + 1) * width + j] >= best[i * width + j + 1]) i++;
    else j++;
  }
  return kept;
}

/** Regroupe les morceaux voisins de même état. */
function segmentsOf(list: string[], isChanged: (index: number) => boolean): Segment[] {
  const out: Segment[] = [];
  list.forEach((text, i) => {
    const changed = isChanged(i);
    const last = out.at(-1);
    if (last && last.changed === changed) last.text += text;
    else out.push({ text, changed });
  });
  return out;
}

/**
 * Les deux lignes découpées en parties communes et modifiées ; `null` quand rien n'est à surligner : même texte,
 * ligne presque entièrement réécrite, ou l'une des deux de plus de 1 000 caractères.
 */
export function changedWords(
  before: string,
  after: string,
): { before: Segment[]; after: Segment[] } | null {
  if (before === after || tooLong(before) || tooLong(after)) return null;
  const a = tokens(before);
  const b = tokens(after);

  // Le début et la fin identiques sont communs d'office : seul le milieu est comparé.
  const shortest = Math.min(a.length, b.length);
  let head = 0;
  while (head < shortest && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < shortest - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const middleA = a.slice(head, a.length - tail);
  const middleB = b.slice(head, b.length - tail);

  const all = total(a) + total(b);
  const edges = total(a) - total(middleA);
  const rewritten = (shared: number) => all > 0 && (2 * (edges + shared)) / all <= COMMON_SHARE;
  if (rewritten(commonAtMost(middleA, middleB))) return null;
  const kept = common(middleA, middleB);
  if (rewritten(total(middleA.filter((_, i) => kept.a.has(i))))) return null;

  const outside = (i: number, list: string[]) => i < head || i >= list.length - tail;
  return {
    before: segmentsOf(a, (i) => !outside(i, a) && !kept.a.has(i - head)),
    after: segmentsOf(b, (i) => !outside(i, b) && !kept.b.has(i - head)),
  };
}

/**
 * Les parties de chaque ligne qui a des mots surlignés : une ligne supprimée et la ligne ajoutée de même rang dans
 * le bloc qui la remplace, comme côte à côte. Une ligne absente du résultat s'affiche telle quelle.
 */
export function wordSegments(lines: DiffLineView[]): Map<DiffLineView, Segment[]> {
  const out = new Map<DiffLineView, Segment[]>();
  for (const { before, after } of pairLines(lines)) {
    if (!before || !after || before === after) continue;
    const words = changedWords(before.text, after.text);
    if (!words) continue;
    out.set(before, words.before);
    out.set(after, words.after);
  }
  return out;
}
