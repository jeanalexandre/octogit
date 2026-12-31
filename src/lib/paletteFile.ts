/**
 * Fichier JSON d'une palette, échangé entre deux postes par Export… et Import… de `PaletteSettings`. Le nom, le côté et
 * les contrastes sont jugés ensuite, par `palette.ts`, comme pour un brouillon.
 */
import type { CustomPaletteView } from "./bindings";
import { type Colors, INTERFACE_TOKENS, isHexColor, SYNTAX_TOKENS } from "./palette";

const FORMAT = "octogit-palette";
const VERSION = 1;

/** Place d'un token dans le fichier : `muted` est `interface.muted`, `syntax-keyword` est `syntax.keyword`. */
const PLACES = [
  ...INTERFACE_TOKENS.map((token) => ({ token, part: "interface", key: token })),
  ...SYNTAX_TOKENS.map((token) => ({ token, part: "syntax", key: token.replace("syntax-", "") })),
];

/** Nom de fichier proposé, sans les caractères interdits sous macOS, Windows ou Linux. */
export const fileName = (name: string) =>
  `${name.replace(/[\p{Cc}<>:"/\\|?*]/gu, "").trim() || "palette"}.json`;

export function exportText({ name, colors }: CustomPaletteView): string {
  const part = (part: string) =>
    Object.fromEntries(PLACES.filter((p) => p.part === part).map((p) => [p.key, colors[p.token]]));
  const file = {
    format: FORMAT,
    version: VERSION,
    name,
    interface: part("interface"),
    syntax: part("syntax"),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

const fields = (value: unknown) =>
  (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;

/** Nom et couleurs d'un fichier de palette ; rejette avec la première cause de refus. Un champ inconnu est ignoré. */
export function parseFile(text: string): { name: string; colors: Colors } {
  let file: Record<string, unknown>;
  try {
    file = fields(JSON.parse(text));
  } catch {
    throw "This file is not JSON.";
  }
  const { format, version, name } = file;
  if (format !== FORMAT || typeof version !== "number" || version < VERSION)
    throw "This file is not an Octogit palette.";
  if (version > VERSION) throw "This palette comes from a newer version of Octogit.";
  if (typeof name !== "string" || name.trim() === "") throw "This palette has no name.";
  const colors: Colors = {};
  for (const { token, part, key } of PLACES) {
    const color = fields(file[part])[key];
    if (color === undefined) throw `Missing color: ${part}.${key}.`;
    if (typeof color !== "string" || !isHexColor(color))
      throw `Invalid color: ${part}.${key} is not #rrggbb.`;
    colors[token] = color.toLowerCase();
  }
  return { name: name.trim(), colors };
}
