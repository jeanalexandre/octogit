/**
 * Coloration syntaxique du diff (`DiffView`) et des conflits (`ConflictPane`), côté page : le langage d'un fichier,
 * la demande au Web Worker qui colore (`syntax.worker.ts`), et le découpage d'une ligne en parties à afficher. Aucun
 * import de Shiki ici : les grammaires ne vivent que dans le Worker.
 */
import type { DiffLineView_Serialize as DiffLineView } from "./bindings";
import type { Segment } from "./changedWords";

/** Ce qui se colore, chacun par son token `--syntax-…` ; tout le reste est en `ink`. */
export const SYNTAX_KINDS = ["keyword", "string", "number", "function", "type", "comment"] as const;
export type SyntaxKind = (typeof SYNTAX_KINDS)[number];

/** Parties colorées d'une ligne, à la suite, trois nombres chacune : début, fin, rang dans `SYNTAX_KINDS`. */
export type Spans = number[];

/** Une ligne colorée d'après chaque version du fichier ; `null` : elle n'est pas dans cette version. */
export type SyntaxLine = { before: Spans | null; after: Spans | null };

export type SyntaxRequest = { language: Language; lines: Pick<DiffLineView, "kind" | "text">[] };

/** Réponses du Worker : les lignes suivantes du diff, dans l'ordre, puis la fin ou l'échec. */
export type SyntaxMessage = SyntaxLine[] | "done" | "failed";

/** Extensions de chaque langage reconnu, sans le point. */
const EXTENSIONS = {
  typescript: ["ts", "mts", "cts"],
  javascript: ["js", "mjs", "cjs"],
  tsx: ["tsx"],
  jsx: ["jsx"],
  svelte: ["svelte"],
  vue: ["vue"],
  html: ["html", "htm"],
  css: ["css"],
  scss: ["scss"],
  rust: ["rs"],
  python: ["py", "pyi"],
  go: ["go"],
  java: ["java"],
  kotlin: ["kt", "kts"],
  swift: ["swift"],
  c: ["c"],
  // `.h` sert au C comme au C++, dont la grammaire lit aussi le C.
  cpp: ["cpp", "cc", "cxx", "hpp", "hh", "hxx", "h"],
  csharp: ["cs"],
  php: ["php"],
  ruby: ["rb", "rake", "gemspec"],
  sql: ["sql"],
  shellscript: ["sh", "bash", "zsh"],
  powershell: ["ps1", "psm1", "psd1"],
  json: ["json", "jsonc"],
  yaml: ["yaml", "yml"],
  toml: ["toml"],
  xml: ["xml", "svg", "xsd", "xsl", "plist", "csproj"],
  markdown: ["md", "markdown"],
  docker: ["dockerfile"],
};
export type Language = keyof typeof EXTENSIONS;
export const LANGUAGES = Object.keys(EXTENSIONS) as Language[];

const BY_EXTENSION = new Map(
  LANGUAGES.flatMap((language) => EXTENSIONS[language].map((extension) => [extension, language])),
);

/** Fichiers reconnus à leur nom entier, en minuscules. */
const BY_NAME = new Map<string, Language>([
  ["dockerfile", "docker"],
  ["containerfile", "docker"],
  ["gemfile", "ruby"],
  ["rakefile", "ruby"],
  ["cargo.lock", "toml"],
  [".bashrc", "shellscript"],
  [".bash_profile", "shellscript"],
  [".profile", "shellscript"],
  [".zshrc", "shellscript"],
]);

/** Le langage d'un fichier d'après son nom ; `null` : il s'affiche en texte uni. */
export function languageOf(path: string): Language | null {
  const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  const named = BY_NAME.get(name);
  if (named) return named;
  if (name.startsWith("dockerfile.")) return "docker";
  const dot = name.lastIndexOf(".");
  return dot > 0 ? (BY_EXTENSION.get(name.slice(dot + 1)) ?? null) : null;
}

/** Une partie d'une ligne à afficher : un mot modifié (jamais coloré), une partie colorée, ou du texte en `ink`. */
export type Part = Segment & { syntax: SyntaxKind | null };

/** Découpe une ligne d'après ses mots surlignés et ses couleurs ; bout à bout, les parties rendent son texte exact. */
export function lineParts(
  text: string,
  words: Segment[] = [{ text, changed: false }],
  spans: Spans = [],
): Part[] {
  const out: Part[] = [];
  let at = 0;
  let next = 0;
  for (const word of words) {
    const end = at + word.text.length;
    if (word.changed) {
      out.push({ ...word, syntax: null });
      at = end;
      continue;
    }
    while (at < end) {
      while (next < spans.length && spans[next + 1] <= at) next += 3;
      const inside = next < spans.length && spans[next] <= at;
      const stop = Math.min(end, inside ? spans[next + 1] : (spans[next] ?? end));
      const syntax = inside ? SYNTAX_KINDS[spans[next + 2]] : null;
      out.push({ text: text.slice(at, stop), changed: false, syntax });
      at = stop;
    }
  }
  return out;
}

/** Le Worker au repos, gardé pour le diff suivant avec les grammaires qu'il a déjà lues. */
let idle: Worker | null = null;

/**
 * Colore les lignes d'un diff sans bloquer la page. `onlines` reçoit les lignes suivantes, dans l'ordre, ou `null` si
 * la coloration échoue : tout redevient du texte uni. La fonction rendue abandonne le travail en cours.
 *
 * Un Worker ne sert qu'un diff à la fois, et un travail abandonné arrête le sien : rien d'un fichier quitté ne peut
 * arriver, et une grammaire qui s'emballe ne retient jamais le fichier suivant.
 */
export function colorize(
  language: Language,
  lines: SyntaxRequest["lines"],
  onlines: (lines: SyntaxLine[] | null) => void,
): () => void {
  let worker: Worker;
  try {
    worker = idle ?? new Worker(new URL("./syntax.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return () => {};
  }
  idle = null;
  let running = true;
  const stop = () => {
    running = false;
    worker.onmessage = null;
    if (idle === worker) idle = null;
    worker.terminate();
  };
  const fail = () => {
    stop();
    onlines(null);
  };
  worker.onerror = fail;
  worker.onmessage = ({ data }: MessageEvent<SyntaxMessage>) => {
    if (data === "failed") fail();
    else if (data === "done") {
      running = false;
      idle = worker;
    } else onlines(data);
  };
  worker.postMessage({ language, lines } satisfies SyntaxRequest);
  return () => {
    if (running) stop();
  };
}
