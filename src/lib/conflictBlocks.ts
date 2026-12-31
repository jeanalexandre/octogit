/**
 * Blocs de conflit d'un fichier en cours de résolution (`ConflictPane`) : repérage des marqueurs, suivi de chaque bloc
 * dans Result, Take this block, Take all. Fonctions pures ; les fins de ligne (`\r\n`, absence de retour final) sont
 * gardées telles quelles.
 */

export type Side = "ours" | "theirs" | "both";

export type Block = {
  /** Rang, dans les lignes du texte (coupé sur `\n`), de la ligne `<<<<<<<`. */
  start: number;
  /** Rang de la ligne `>>>>>>>`. */
  end: number;
  ours: string[];
  theirs: string[];
};

const MARKER = /^(<{7}|={7}|>{7})(?: .*)?\r?$/;
const OPEN = /^<{7}(?: .*)?\r?$/;
const BASE = /^\|{7}(?: .*)?\r?$/;
const MIDDLE = /^={7}\r?$/;
const CLOSE = /^>{7}(?: .*)?\r?$/;

/** Une ligne de marqueur (`<<<<<<<`, `=======` ou `>>>>>>>`) reste-t-elle ? Alors Mark as resolved est désactivé. */
export function hasMarkers(text: string): boolean {
  return text.split("\n").some((line) => MARKER.test(line));
}

/** Les blocs complets (ouverture, séparateur, fermeture), dans l'ordre du fichier. */
export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let open: {
    start: number;
    ours: string[];
    theirs: string[];
    part: "ours" | "base" | "theirs";
  } | null = null;
  text.split("\n").forEach((line, i) => {
    if (OPEN.test(line)) {
      open = { start: i, ours: [], theirs: [], part: "ours" };
    } else if (open && open.part === "ours" && BASE.test(line)) {
      open.part = "base";
    } else if (open && open.part !== "theirs" && MIDDLE.test(line)) {
      open.part = "theirs";
    } else if (open && open.part === "theirs" && CLOSE.test(line)) {
      blocks.push({ start: open.start, end: i, ours: open.ours, theirs: open.theirs });
      open = null;
    } else if (open && open.part === "ours") {
      open.ours.push(line);
    } else if (open && open.part === "theirs") {
      open.theirs.push(line);
    }
  });
  return blocks;
}

function pick(block: Pick<Block, "ours" | "theirs">, side: Side): string[] {
  return side === "ours"
    ? block.ours
    : side === "theirs"
      ? block.theirs
      : [...block.ours, ...block.theirs];
}

/** Un bloc d'origine, suivi dans le texte de Result même une fois résolu. */
export type TrackedBlock = {
  /** Place dans le texte, retour à la ligne final compris ; `from` = `to` si le bloc n'a plus aucune ligne. */
  from: number;
  to: number;
  /** Lignes de chaque côté à l'ouverture. */
  ours: string[];
  theirs: string[];
  /** Texte du bloc à l'ouverture, marqueurs compris. */
  source: string;
  /** Texte posé par le dernier Take ; `null` : aucun Take. */
  taken: string | null;
};

/**
 * Result et ses blocs, dans l'ordre du fichier à l'ouverture et sans chevauchement. Un bloc coupé puis collé plus loin
 * garde son rang.
 */
export type Draft = { text: string; blocks: TrackedBlock[]; past: Past | null };

/** Blocs de chaque texte déjà passé dans Result, du plus récent au plus ancien ; du texte, l'empreinte seule. */
type Past = { print: string; blocks: TrackedBlock[]; before: Past | null };

/** Empreinte de 64 bits et longueur : garder chaque texte entier coûterait sa taille à chaque frappe. */
function fingerprint(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 0x9e3779b1);
    b = Math.imul(b ^ code, 0x5f356495);
  }
  return `${text.length}:${a}:${b}`;
}

const remember = ({ text, blocks, past }: Draft): Past => ({
  print: fingerprint(text),
  blocks,
  before: past,
});

const isLineStart = (text: string, at: number) => at === 0 || text[at - 1] === "\n";

export function openDraft(text: string): Draft {
  const offsets = [0];
  for (const line of text.split("\n")) offsets.push(offsets[offsets.length - 1] + line.length + 1);
  const blocks = parseBlocks(text).map(({ start, end, ours, theirs }) => {
    const from = offsets[start];
    const to = Math.min(offsets[end + 1], text.length);
    return { from, to, ours, theirs, source: text.slice(from, to), taken: null };
  });
  return { text, blocks, past: null };
}

/** Plus aucune ligne de marqueur du bloc ne reste ; une ligne semblable venue du côté choisi n'en est pas une. */
export function isResolved(text: string, { from, to, taken }: TrackedBlock): boolean {
  const start = text.slice(0, from).lastIndexOf("\n") + 1;
  const next = isLineStart(text, to) ? to : text.indexOf("\n", to);
  const chosen = taken?.split("\n") ?? [];
  return !text
    .slice(start, next < 0 ? text.length : next)
    .split("\n")
    .some((line) => MARKER.test(line) && !chosen.includes(line));
}

/** Le bloc contient toujours ce que Git ou le dernier Take y a mis. */
function isKept(text: string, { from, to, source, taken }: TrackedBlock): boolean {
  const own = text.slice(from, to);
  return own === source || own === taken;
}

/** Le bloc a été touché dans Result, ou collé à une ligne voisine : un Take effacerait une saisie. */
export function isByHand(text: string, block: TrackedBlock): boolean {
  return (
    !isKept(text, block) ||
    !isLineStart(text, block.from) ||
    !(isLineStart(text, block.to) || block.to === text.length)
  );
}

/** Texte posé par un Take ; un bloc qui finit le fichier sans retour à la ligne n'en gagne pas. */
function choice(block: TrackedBlock, side: Side): string {
  const lines = pick(block, side)
    .map((line) => line + "\n")
    .join("");
  return block.source.endsWith("\n") ? lines : lines.slice(0, -1);
}

function put({ text, blocks, past }: Draft, index: number, content: string, taken: string): Draft {
  const { from, to } = blocks[index];
  const shift = content.length - (to - from);
  return {
    text: text.slice(0, from) + content + text.slice(to),
    blocks: blocks.map((block, i) => {
      if (i === index) return { ...block, to: to + shift, taken };
      const after = block.from >= to && (i > index || block.to > from);
      return after ? { ...block, from: block.from + shift, to: block.to + shift } : block;
    }),
    past,
  };
}

/** Take this block : Ours, Theirs ou les deux (Ours puis Theirs), à la place du bloc `index` ou de son choix précédent. */
export function takeBlock(draft: Draft, index: number, side: Side): Draft {
  const block = draft.blocks[index];
  if (!block) return draft;
  const taken = choice(block, side);
  return put({ ...draft, past: remember(draft) }, index, taken, taken);
}

/** Take all ours / Take all theirs : tous les blocs encore à résoudre, avec leurs lignes telles qu'elles sont dans Result. */
export function takeAll(draft: Draft, side: "ours" | "theirs"): Draft {
  const remembered: Draft = { ...draft, past: remember(draft) };
  return draft.blocks.reduce((done, _, i) => {
    const block = done.blocks[i];
    if (isResolved(done.text, block) || !isLineStart(done.text, block.from)) return done;
    const own = done.text.slice(block.from, block.to);
    const found = parseBlocks(own);
    if (found.length === 0) return done;
    const lines = own.split("\n");
    for (const { start, end, ...sides } of found.reverse())
      lines.splice(start, end - start + 1, ...pick(sides, side));
    return put(done, i, lines.join("\n"), choice(block, side));
  }, remembered);
}

/** Place de ce que Git ou le dernier Take a mis dans le bloc ; `null` s'il n'y est plus en entier. */
function intact(text: string, block: TrackedBlock): { from: number; to: number } | null {
  if (isKept(text, block)) return { from: block.from, to: block.to };
  const at = text.slice(block.from, block.to).indexOf(block.source);
  if (at < 0) return null;
  return { from: block.from + at, to: block.from + at + block.source.length };
}

/**
 * Un bloc sans marqueur à sa place, dont le texte d'origine vient d'être collé ailleurs, s'y retrouve. `head` à `added` :
 * le texte ajouté. Hors de lui, un texte semblable est celui d'un autre bloc ; seul le retour à la ligne final peut avoir
 * déjà été là.
 */
function findMoved(
  text: string,
  blocks: TrackedBlock[],
  head: number,
  added: number,
): TrackedBlock[] {
  return blocks.reduce((done, _, i) => {
    const block = done[i];
    if (isKept(text, block) || !isResolved(text, block)) return done;
    const { length } = block.source;
    const others = done.map((other, k) => (k === i ? null : intact(text, other)));
    let at = text.indexOf(block.source, head);
    while (at >= 0 && others.some((o) => o && o.from < at + length && o.to > at))
      at = text.indexOf(block.source, at + 1);
    if (at < 0 || at + length > added + 1) return done;
    const [from, to] = [at, at + length];
    return done.map((other, k) => {
      if (k === i) return { ...block, from, to };
      if (other.from >= to || other.to <= from) return other;
      // Le bloc où il a été collé lui laisse la place.
      const rest = other.from < from ? { to: from } : { from: to, to: Math.max(to, other.to) };
      return { ...other, ...(others[k] ?? rest) };
    });
  }, blocks);
}

/**
 * Result édité à la main : chaque bloc garde sa place dans le nouveau texte. Un texte déjà vu rend ses blocs tels qu'ils
 * étaient : une annulation ne dit pas à quel bloc revient ce qu'elle remet. `caret` : curseur après l'édition, qui dit
 * où elle finit quand plusieurs endroits donneraient le même texte. Un ajout au bord d'un bloc est hors de lui, sauf si le
 * bloc est déjà touché : c'est alors peut-être sa suite.
 */
export function editDraft(draft: Draft, text: string, caret: number): Draft {
  const past = remember(draft);
  const print = fingerprint(text);
  for (let seen: Past | null = past; seen; seen = seen.before)
    if (seen.print === print) return { text, blocks: seen.blocks, past };

  const { text: old, blocks } = draft;
  // Une seule plage change : `old` de `head` à `end`, remplacé par `text` de `head` à `added`.
  const most = Math.min(old.length, text.length);
  let tail = 0;
  const growTail = (limit: number) => {
    while (tail < limit && old[old.length - 1 - tail] === text[text.length - 1 - tail]) tail++;
  };
  growTail(Math.min(most, text.length - caret));
  let head = 0;
  while (head < most - tail && old[head] === text[head]) head++;
  growTail(most - head);
  let end = old.length - tail;
  let added = text.length - tail;
  const shift = added - end;
  // Suppression depuis le bout d'un bloc, avec un retour à la ligne juste après : le même texte que sans la ligne vide,
  // ou les lignes, qui suivent le bloc. Il garde donc son propre retour à la ligne.
  const removed = added === head && end > head;
  if (removed && old[head] === "\n" && old[end] === "\n" && blocks.some((b) => b.to === head + 1)) {
    head++;
    end++;
    added++;
  }

  const hit = blocks
    .filter(
      (block) =>
        (block.to > head && block.from < end) ||
        (head === end && block.from <= head && block.to >= head && !isKept(old, block)),
    )
    .sort((a, b) => a.from - b.from);
  const moved = blocks.map((block) => {
    if (!hit.includes(block))
      return block.from >= end && (block.to > head || hit.some(({ from }) => from < head))
        ? { ...block, from: block.from + shift, to: block.to + shift }
        : block;
    // Chacun garde ce qui lui reste ; le texte ajouté va au premier.
    const place = {
      ...block,
      from: block === hit[0] ? Math.min(block.from, head) : added,
      to: block.to >= end ? block.to + shift : added,
    };
    // Un texte recollé par-dessus le bloc et ses alentours : seul le bloc est à lui.
    const over = head < block.from || end > block.to;
    return over ? { ...place, ...intact(text, place) } : place;
  });
  return { text, blocks: findMoved(text, moved, head, added), past };
}

/** Lignes de Result (rangs depuis 0) où commence et finit chaque bloc, `end` non compris. */
export function blockLines({ text, blocks }: Draft): { start: number; end: number }[] {
  let at = 0;
  let line = 0;
  const lineAt = (offset: number) => {
    if (offset < at) at = line = 0;
    for (; at < offset; at++) if (text[at] === "\n") line++;
    return line;
  };
  return blocks.map(({ from, to }) => ({ start: lineAt(from), end: lineAt(to) }));
}

/**
 * Lignes d'Ours ou de Theirs (rangs depuis 0) qui appartiennent à un bloc encore à faire. `result` : Result à
 * l'ouverture (les blocs d'origine) ; `pending` : rangs d'origine des blocs à faire. Les deux textes sont en `\n`.
 */
export function conflictLines(
  side: string,
  result: string,
  which: "ours" | "theirs",
  pending: number[],
): Set<number> {
  const lines = side.split("\n");
  const lit = new Set<number>();
  let cursor = 0;
  parseBlocks(result).forEach((block, rank) => {
    const wanted = block[which];
    if (wanted.length === 0) return;
    for (let at = cursor; at + wanted.length <= lines.length; at++) {
      if (wanted.every((line, k) => lines[at + k] === line)) {
        if (pending.includes(rank)) wanted.forEach((_, k) => lit.add(at + k));
        cursor = at + wanted.length;
        return;
      }
    }
  });
  return lit;
}

/**
 * Ligne (rang depuis 0) où commence, dans Ours ou Theirs, chaque bloc d'origine de `result`. Un bloc sans ligne de ce
 * côté se place entre les lignes qui l'entourent dans `result` ; un bloc introuvable donne `null`. Les deux textes sont
 * en `\n`.
 */
export function sideStarts(
  side: string,
  result: string,
  which: "ours" | "theirs",
): (number | null)[] {
  const lines = side.split("\n");
  const around = result.split("\n");
  let cursor = 0;
  /** Ligne de `result` qui suit le bloc précédent, en face de `cursor`. */
  let after = 0;
  return parseBlocks(result).map((block) => {
    const wanted = block[which];
    const expected = Math.min(cursor + block.start - after, lines.length);
    const fits = (at: number) =>
      wanted.length > 0
        ? wanted.every((line, k) => lines[at + k] === line)
        : lines[at - 1] === around[block.start - 1] && lines[at] === around[block.end + 1];
    let found: number | null = null;
    for (let at = cursor; at + wanted.length <= lines.length; at++) {
      if (!fits(at)) continue;
      // Avec des lignes, la première place ; sans ligne, la plus proche de celle attendue.
      if (found === null || Math.abs(at - expected) < Math.abs(found - expected)) found = at;
      if (wanted.length > 0) break;
    }
    if (wanted.length === 0) found ??= expected;
    if (found !== null) {
      cursor = found + wanted.length;
      after = block.end + 1;
    }
    return found;
  });
}

const eol = (line: string) => line.endsWith("\r");

/**
 * Result sort d'un `textarea` avec des `\n` seulement. Chaque ligne retrouve la fin de ligne qu'elle avait dans le
 * fichier d'origine (`original`, avec ses `\r\n`) : les lignes identiques se rangent dans l'ordre. Une ligne nouvelle
 * prend la fin de ligne la plus fréquente de l'original (CRLF à égalité). La dernière ligne n'a jamais de fin.
 */
export function restoreEndings(text: string, original: string): string {
  const source = original.split("\n");
  const known = new Map<string, boolean[]>();
  let crlf = 0;
  let lf = 0;
  source.slice(0, -1).forEach((raw) => {
    const isCrlf = eol(raw);
    if (isCrlf) crlf++;
    else lf++;
    const key = isCrlf ? raw.slice(0, -1) : raw;
    known.set(key, [...(known.get(key) ?? []), isCrlf]);
  });
  const dominant = crlf >= lf && crlf > 0;
  const lines = text.split("\n");
  return lines
    .map((line, i) => {
      if (i === lines.length - 1) return line;
      const isCrlf = known.get(line)?.shift() ?? dominant;
      return line + (isCrlf ? "\r\n" : "\n");
    })
    .join("");
}
