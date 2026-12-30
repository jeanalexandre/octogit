/**
 * Mots modifiés d'une ligne du diff (`DiffView`) : quelle ligne ajoutée remplace quelle ligne supprimée, et ce qui
 * a changé entre les deux. Fonctions pures ; les parties d'une ligne, mises bout à bout, rendent exactement son texte.
 */
import type { DiffLineView_Serialize as DiffLineView } from "./bindings";

/** Une partie du texte d'une ligne ; `changed` : à surligner. */
export type Segment = { text: string; changed: boolean };

/** Les parties des deux lignes d'une paire. */
type Words = { before: Segment[]; after: Segment[] };

export type Pair = { before: DiffLineView | null; after: DiffLineView | null };

/** Au-delà de ce nombre de caractères d'un côté, la ligne n'a aucun mot surligné. */
const LENGTH_LIMIT = 1000;

/** Part commune des deux lignes (voir `weight`) à dépasser : en dessous, la ligne est presque entièrement réécrite. */
const COMMON_SHARE = 0.4;

/**
 * Au-delà de ce nombre de parties surlignées dans un diff, seules les lignes peu modifiées gardent les leurs : chaque
 * partie est un élément de la page, et des centaines de milliers la figent ou la font planter.
 */
const WORDS_LIMIT = 10_000;

/** Parties surlignées qu'une ligne peut garder dans un diff qui dépasse `WORDS_LIMIT`. */
const FEW_WORDS = 2;

/** Positions comparées d'un coup dans `heaviest` : 30 bits, pour que l'addition avec retenue tienne dans un entier. */
const BITS = 30;
const ALL = 2 ** BITS - 1;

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

const classify = (token: string) => (BLANK.test(token) ? 0 : STARTS_WORD.test(token) ? 2 : 1);

/** Poids des morceaux qui commencent en ASCII, presque tous : relu des millions de fois sur un gros diff. */
const ASCII_WEIGHTS = Uint8Array.from({ length: 128 }, (_, code) =>
  classify(String.fromCharCode(code)),
);

/** Poids dans la part commune : un mot compte double d'une ponctuation, une espace ne compte pas. */
function weight(token: string): number {
  const code = token.charCodeAt(0);
  return code < 128 ? ASCII_WEIGHTS[code] : classify(token);
}

const total = (list: string[]) => list.reduce((sum, token) => sum + weight(token), 0);

/** Plus de 1 000 caractères : ni mot surligné, ni coloration syntaxique. */
export function tooLong(text: string): boolean {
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

/**
 * Suite commune de `a` et `b` la plus lourde, exacte : les couples de rangs, dans l'ordre.
 *
 * Plus longue suite commune par vecteurs de bits (Hyyrö, 2004), en partant de la fin : le poids commun ne change que
 * d'une unité au plus d'une position à la suivante, donc un bit par position suffit et une ligne de la table se calcule
 * par paquets de `BITS`. Un morceau de poids 2 occupe deux positions, ce qui donne le même résultat que de le peser.
 */
function heaviest(a: string[], b: string[]): [number, number][] {
  if (a.length === 0 || b.length === 0) return [];
  const units = (token: string) => weight(token) || 1;
  // Un numéro par texte de `a`, et la première position de chaque morceau, comptée depuis la fin.
  const ids = new Map<string, number>();
  const x = new Int32Array(a.length);
  const start = new Int32Array(a.length);
  let positions = 0;
  for (let i = a.length - 1; i >= 0; i--) {
    const id = ids.get(a[i]) ?? ids.size;
    if (id === ids.size) ids.set(a[i], id);
    x[i] = id;
    start[i] = positions;
    positions += units(a[i]);
  }
  const width = Math.ceil(positions / BITS);

  // Pour chaque texte de `a`, les positions où il se trouve.
  const places = new Int32Array(ids.size * width);
  for (let i = 0; i < a.length; i++)
    for (let p = start[i]; p < start[i] + units(a[i]); p++)
      places[x[i] * width + Math.floor(p / BITS)] |= 1 << (p % BITS);

  // Ligne `j` : bit à 0 quand cette position de `a` ajoute une unité au poids commun avec la fin de `b` depuis `j`.
  const rows = new Int32Array((b.length + 1) * width).fill(ALL, b.length * width);
  const y = new Int32Array(b.length);
  for (let j = b.length - 1; j >= 0; j--) {
    const row = j * width;
    // Le premier passage part de la ligne `j + 1`, le second de ce que le premier a écrit.
    let from = row + width;
    y[j] = ids.get(b[j]) ?? -1;
    if (y[j] < 0) {
      rows.copyWithin(row, from, from + width);
      continue;
    }
    const place = y[j] * width;
    for (let pass = units(b[j]); pass > 0; pass--) {
      let carry = 0;
      for (let k = 0; k < width; k++) {
        const bits = rows[from + k];
        const hit = bits & places[place + k];
        const sum = bits + hit + carry;
        carry = sum >>> BITS;
        rows[row + k] = (sum & ALL) | (bits & ~hit);
      }
      from = row;
    }
  }

  /** Le morceau `i` de `a` n'ajoute rien au poids commun avec `b` depuis `j`. */
  const useless = (i: number, j: number) => {
    for (let p = start[i]; p < start[i] + units(a[i]); p++)
      if (!(rows[j * width + Math.floor(p / BITS)] & (1 << (p % BITS)))) return false;
    return true;
  };
  const out: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (x[i] === y[j]) out.push([i++, j++]);
    else if (useless(i, j)) i++;
    else j++;
  }
  return out;
}

/** Les rangs communs de `a` et `b` (à 1) : les mots et ponctuations d'abord, puis les espaces entre eux. */
function common(a: string[], b: string[]): { a: Uint8Array; b: Uint8Array } {
  const kept = { a: new Uint8Array(a.length), b: new Uint8Array(b.length) };
  const ranks = (list: string[], from: number, to: number, blank: boolean) => {
    const out: number[] = [];
    for (let i = from; i < to; i++) if ((weight(list[i]) === 0) === blank) out.push(i);
    return out;
  };
  const keep = (inA: number[], inB: number[]) => {
    const textsA = inA.map((i) => a[i]);
    const textsB = inB.map((j) => b[j]);
    for (const [i, j] of heaviest(textsA, textsB)) {
      kept.a[inA[i]] = 1;
      kept.b[inB[j]] = 1;
    }
  };
  keep(ranks(a, 0, a.length, false), ranks(b, 0, b.length, false));

  let i = 0;
  let j = 0;
  while (i <= a.length && j <= b.length) {
    let endA = i;
    while (endA < a.length && !kept.a[endA]) endA++;
    let endB = j;
    while (endB < b.length && !kept.b[endB]) endB++;
    keep(ranks(a, i, endA, true), ranks(b, j, endB, true));
    i = endA + 1;
    j = endB + 1;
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
export function changedWords(before: string, after: string): Words | null {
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
  if (rewritten(total(middleA.filter((_, i) => kept.a[i])))) return null;

  const outside = (i: number, list: string[]) => i < head || i >= list.length - tail;
  return {
    before: segmentsOf(a, (i) => !outside(i, a) && !kept.a[i - head]),
    after: segmentsOf(b, (i) => !outside(i, b) && !kept.b[i - head]),
  };
}

const changedCount = (segments: Segment[]) => segments.filter((s) => s.changed).length;

/**
 * Les parties de chaque ligne qui a des mots surlignés : une ligne supprimée et la ligne ajoutée de même rang dans
 * le bloc qui la remplace, comme côte à côte. Une ligne absente du résultat s'affiche telle quelle. Quand le diff compte
 * plus de `WORDS_LIMIT` parties surlignées, une paire dont une ligne en a plus de `FEW_WORDS` n'en a plus aucune.
 */
export function wordSegments(lines: DiffLineView[]): Map<DiffLineView, Segment[]> {
  const pairs: { before: DiffLineView; after: DiffLineView; words: Words; most: number }[] = [];
  let count = 0;
  for (const { before, after } of pairLines(lines)) {
    if (!before || !after || before === after) continue;
    const words = changedWords(before.text, after.text);
    if (!words) continue;
    const removed = changedCount(words.before);
    const added = changedCount(words.after);
    count += removed + added;
    const most = Math.max(removed, added);
    // Limite déjà dépassée : inutile de garder en mémoire ce qui ne sera pas surligné.
    if (count > WORDS_LIMIT && most > FEW_WORDS) continue;
    pairs.push({ before, after, words, most });
  }
  const out = new Map<DiffLineView, Segment[]>();
  for (const { before, after, words, most } of pairs) {
    if (count > WORDS_LIMIT && most > FEW_WORDS) continue;
    out.set(before, words.before);
    out.set(after, words.after);
  }
  return out;
}
