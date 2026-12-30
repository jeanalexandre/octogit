/**
 * Découpe les lignes d'un diff en parties colorées, avec les grammaires de VS Code livrées par Shiki. Chargé par le
 * Web Worker seulement (`syntax.worker.ts`) : la page passe par `syntax.ts`.
 */
import { createHighlighterCore, type Grammar, type LanguageRegistration } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { tooLong } from "./changedWords";
import {
  SYNTAX_KINDS,
  type Language,
  type Spans,
  type SyntaxKind,
  type SyntaxLine,
  type SyntaxRequest,
} from "./syntax";

type Load = () => Promise<{ default: LanguageRegistration[] }>;

const scss: Load = () => import("shiki/langs/scss.mjs");

/**
 * Un fichier PHP : du HTML, et du PHP entre `<?php` et `?>`. La grammaire `php` de Shiki lit tout le fichier comme du
 * PHP, et une apostrophe du HTML y ouvre une chaîne ; celle de Blade lit le HTML, mais pas la syntaxe de PHP 8.
 */
const PHP_IN_HTML: LanguageRegistration = {
  name: "php-in-html",
  scopeName: "text.html.php",
  patterns: [{ include: "text.html.basic" }],
  repository: {},
  injections: {
    "L:text.html.php - meta.embedded.php": {
      patterns: [
        {
          name: "meta.embedded.php",
          contentName: "source.php",
          begin: "<\\?(?i:php\\b|=)?",
          end: "\\?>",
          patterns: [{ include: "source.php" }],
        },
      ],
    },
  },
};

/**
 * Grammaires de chaque langage, livrées avec l'application et lues à la demande. La dernière est celle du fichier ;
 * les autres servent à ce qu'il contient et que Shiki ne charge pas de lui-même (`<style lang="scss">`).
 */
const GRAMMARS: Record<Language, Load[]> = {
  typescript: [() => import("shiki/langs/typescript.mjs")],
  javascript: [() => import("shiki/langs/javascript.mjs")],
  tsx: [() => import("shiki/langs/tsx.mjs")],
  jsx: [() => import("shiki/langs/jsx.mjs")],
  svelte: [scss, () => import("shiki/langs/svelte.mjs")],
  vue: [scss, () => import("shiki/langs/vue.mjs")],
  html: [() => import("shiki/langs/html.mjs")],
  css: [() => import("shiki/langs/css.mjs")],
  scss: [scss],
  rust: [() => import("shiki/langs/rust.mjs")],
  python: [() => import("shiki/langs/python.mjs")],
  go: [() => import("shiki/langs/go.mjs")],
  java: [() => import("shiki/langs/java.mjs")],
  kotlin: [() => import("shiki/langs/kotlin.mjs")],
  swift: [() => import("shiki/langs/swift.mjs")],
  c: [() => import("shiki/langs/c.mjs")],
  cpp: [() => import("shiki/langs/cpp.mjs")],
  csharp: [() => import("shiki/langs/csharp.mjs")],
  php: [() => import("shiki/langs/php.mjs"), () => Promise.resolve({ default: [PHP_IN_HTML] })],
  ruby: [() => import("shiki/langs/ruby.mjs")],
  sql: [() => import("shiki/langs/sql.mjs")],
  shellscript: [() => import("shiki/langs/shellscript.mjs")],
  powershell: [() => import("shiki/langs/powershell.mjs")],
  json: [() => import("shiki/langs/json.mjs")],
  yaml: [() => import("shiki/langs/yaml.mjs")],
  toml: [() => import("shiki/langs/toml.mjs")],
  xml: [() => import("shiki/langs/xml.mjs")],
  markdown: [() => import("shiki/langs/markdown.mjs")],
  docker: [() => import("shiki/langs/docker.mjs")],
};

/**
 * Couleur d'une portée TextMate. Le préfixe le plus long gagne : `storage.type.primitive.java` se lit
 * `storage.type.primitive`. `ink` : du code sans couleur, même dans une chaîne (`${…}`).
 */
const SCOPES: Record<string, SyntaxKind | "ink"> = {
  comment: "comment",

  string: "string",
  "string.regexp": "string",
  "punctuation.definition.string": "string",
  "constant.character": "string",
  "constant.other.option": "string",
  "storage.type.string.python": "string",
  "markup.inline.raw": "string",
  "markup.underline.link": "string",

  constant: "number",
  "support.constant": "number",
  "keyword.other.unit": "number",

  keyword: "keyword",
  storage: "keyword",
  "variable.language": "keyword",
  "variable.parameter.function.language.special": "keyword",
  "storage.type.function.arrow": "ink",
  "storage.modifier.import": "ink",
  "storage.modifier.package": "ink",

  "entity.name.function": "function",
  "entity.name.command": "function",
  "support.function": "function",
  "storage.type.annotation": "function",

  "entity.name.type": "type",
  "entity.name.class": "type",
  "entity.name.tag": "type",
  "entity.name.section": "type",
  "entity.other.inherited-class": "type",
  "support.class": "type",
  "support.type": "type",
  "variable.other.key.toml": "type",
  "markup.heading": "type",
  "keyword.type": "type",
  "keyword.type.go": "keyword",
  "keyword.other.type.php": "type",
  "storage.type.java": "type",
  "storage.type.generic": "type",
  "storage.type.object": "type",
  "storage.type.primitive": "type",
  "storage.type.built-in": "type",
  "storage.type.numeric": "type",
  "storage.type.boolean.go": "type",
  "storage.type.byte.go": "type",
  "storage.type.error.go": "type",
  "storage.type.rune.go": "type",
  "storage.type.string.go": "type",
  "storage.type.uintptr.go": "type",
  "storage.type.sql": "type",

  variable: "ink",
  source: "ink",
  text: "ink",
  "meta.embedded": "ink",
  "meta.interpolation": "ink",
  "meta.template.expression": "ink",
};

/** Couleur de chaque portée déjà rencontrée : les mêmes reviennent des milliers de fois. */
const known = new Map<string, SyntaxKind | "ink" | null>();

function kindOfScope(scope: string): SyntaxKind | "ink" | null {
  let kind = known.get(scope);
  if (kind !== undefined) return kind;
  kind = null;
  for (let prefix = scope; prefix; prefix = prefix.slice(0, Math.max(prefix.lastIndexOf("."), 0)))
    if (Object.hasOwn(SCOPES, prefix)) {
      kind = SCOPES[prefix];
      break;
    }
  known.set(scope, kind);
  return kind;
}

const LETTER = /\p{L}/u;

/** Couleur d'un morceau de code d'après ses portées, de la plus large à la plus précise. */
function kindOf(scopes: string[], text: string): SyntaxKind | null {
  // Un commentaire et une expression régulière gardent une seule couleur, quoi qu'ils contiennent.
  for (const scope of scopes) {
    if (scope.startsWith("comment")) return "comment";
    if (scope.startsWith("string.regexp")) return "string";
  }
  for (let i = scopes.length - 1; i >= 0; i--) {
    const kind = kindOfScope(scopes[i]);
    if (kind === null) continue;
    // Les grammaires rangent `=` et `&&` avec `typeof` et `and` : seul un opérateur en lettres est un mot-clé.
    if (scopes[i].startsWith("keyword.operator") && !LETTER.test(text)) return null;
    return kind === "ink" ? null : kind;
  }
  return null;
}

/** Au-delà, une ligne n'est même pas lue : une seule peut occuper une grammaire plusieurs secondes. */
const READ_LIMIT = 20_000;

/** Lignes envoyées à la fois : la page se colore par petites étapes. */
const CHUNK = 200;

type State = Parameters<Grammar["tokenizeLine"]>[1];

function tokenizeLine(
  grammar: Grammar,
  text: string,
  state: State,
): { spans: Spans; state: State } {
  if (text.length > READ_LIMIT) return { spans: [], state };
  const { tokens, ruleStack } = grammar.tokenizeLine(text, state);
  const spans: Spans = [];
  // Une ligne trop longue n'est pas colorée, mais elle peut ouvrir ou fermer un commentaire : elle est lue.
  if (!tooLong(text))
    for (const token of tokens) {
      // La fin peut compter le saut de ligne que la grammaire ajoute.
      const end = Math.min(token.endIndex, text.length);
      if (end <= token.startIndex) continue;
      const kind = kindOf(token.scopes, text.slice(token.startIndex, end));
      if (!kind) continue;
      const rank = SYNTAX_KINDS.indexOf(kind);
      if (spans.at(-1) === rank && spans.at(-2) === token.startIndex) spans[spans.length - 2] = end;
      else spans.push(token.startIndex, end, rank);
    }
  return { spans, state: ruleStack };
}

const highlighter = createHighlighterCore({
  themes: [],
  langs: [],
  engine: createJavaScriptRegexEngine(),
});

async function grammarOf(language: Language): Promise<Grammar> {
  const modules = await Promise.all(GRAMMARS[language].map((load) => load()));
  const shiki = await highlighter;
  await shiki.loadLanguage(...modules.map((module) => module.default));
  return shiki.getLanguage(modules.at(-1)!.default.at(-1)!.name);
}

/**
 * Colore un diff qui contient tout le fichier : une ligne supprimée se lit dans l'ancienne version, une ligne ajoutée
 * dans la nouvelle, une ligne inchangée dans les deux (une seule lecture tant qu'elles en sont au même point).
 */
export async function tokenizeDiff(
  language: Language,
  lines: SyntaxRequest["lines"],
  send: (lines: SyntaxLine[]) => void,
): Promise<void> {
  const grammar = await grammarOf(language);
  let before: State = null;
  let after: State = null;
  for (let from = 0; from < lines.length; from += CHUNK) {
    const out = lines.slice(from, from + CHUNK).map(({ kind, text }): SyntaxLine => {
      const same = before === after || (before !== null && after !== null && before.equals(after));
      const read = kind === "added" ? null : tokenizeLine(grammar, text, before);
      if (read) before = read.state;
      if (kind === "removed") return { before: read!.spans, after: null };
      const next = read && same ? read : tokenizeLine(grammar, text, after);
      after = next.state;
      return { before: read && read.spans, after: next.spans };
    });
    send(out);
  }
}
