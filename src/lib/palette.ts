/**
 * Palettes : Neon et Kraken lues dans `tokens.css`, palettes personnelles, leur côté (sombre ou clair) et les contrastes
 * exigés de toutes. `contrasts` est la seule liste de paires et de seuils : elle valide une palette personnelle avant
 * Save et teste Neon et Kraken (`src/lib/styles/contrast.test.ts`). Une paire ajoutée ici vaut donc pour toutes.
 */
import type { CustomPaletteView, Palettes } from "./bindings";
import css from "./styles/tokens.css?raw";
import { SYNTAX_KINDS } from "./syntax";

/** Une couleur `#rrggbb` par token de `docs/ux/tokens.md`, sans le `--` de sa variable CSS. */
export type Colors = Record<string, string>;
export type Mode = keyof Palettes;
type Rgb = [number, number, number];

/** Déclarations `--nom: #rrggbb` du bloc de `tokens.css` dont le sélecteur est `selector`. */
function declarations(selector: string): Colors {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...body.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})/g)].map(([, token, color]) => [
      token,
      color,
    ]),
  );
}

/** Neon et Kraken, une entrée par côté : en lecture seule, points de départ d'une palette personnelle. */
export const BUILT_IN: CustomPaletteView[] = [
  { id: "neon-dark", name: "Neon dark", colors: declarations(':root[data-theme="dark"]') },
  { id: "neon-light", name: "Neon light", colors: declarations(':root[data-theme="light"]') },
  {
    id: "kraken-dark",
    name: "Kraken dark",
    colors: declarations(':root[data-palette="kraken"][data-theme="dark"]'),
  },
  {
    id: "kraken-light",
    name: "Kraken light",
    colors: declarations(':root[data-palette="kraken"][data-theme="light"]'),
  },
];

export const SYNTAX_TOKENS = SYNTAX_KINDS.map((kind) => `syntax-${kind}`);
export const INTERFACE_TOKENS = Object.keys(BUILT_IN[0].colors).filter(
  (token) => !SYNTAX_TOKENS.includes(token),
);
export const TOKENS = [...INTERFACE_TOKENS, ...SYNTAX_TOKENS];

export const isHexColor = (text: string) => /^#[0-9a-f]{6}$/i.test(text);

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

/** `front` à `alpha` sur `back`. */
const mix = (front: Rgb, alpha: number, back: Rgb): Rgb =>
  front.map((c, i) => c * alpha + back[i] * (1 - alpha)) as Rgb;

/** Luminance relative WCAG 2. */
function luminance(color: Rgb): number {
  const [r, g, b] = color.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function ratio(a: Rgb, b: Rgb): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** Une palette est sombre quand le blanc contraste plus que le noir avec sa couleur `surface`. */
export function isDark(colors: Colors): boolean {
  const surface = rgb(colors.surface);
  return ratio([255, 255, 255], surface) > ratio([0, 0, 0], surface);
}

export const modeOf = (colors: Colors): Mode => (isDark(colors) ? "dark" : "light");

/** Variables CSS d'une palette, pour l'attribut `style` d'un élément. */
export const cssVariables = (colors: Colors) =>
  TOKENS.map((token) => `--${token}: ${colors[token]}`).join("; ");

/** Opacités des teintes dérivées, celles des composants (`docs/ux/tokens.md`, « Dérivés »). */
export const TINTS = {
  row: { dark: 0.14, light: 0.1 },
  hover: { dark: 0.24, light: 0.18 },
  match: 0.28,
  line: 0.18,
  word: 0.3,
  conflict: 0.18,
};

/** Contraste mesuré de la couleur `front` sur le fond `on`, et contraste requis. */
export type Contrast = { front: string; on: string; ratio: number; min: number };

const TEXT = 4.5;
const GRAPHIC = 3;
/** Icônes de statut de fichier (`FileStatusIcon`). */
const STATUSES = ["success", "warning", "danger", "link", "muted"];
const LANES = [1, 2, 3, 4, 5, 6].map((n) => `lane-${n}`);

/** Toutes les paires exigées d'une palette, mesurées sur `colors` (des `#rrggbb` valides). */
export function contrasts(colors: Colors): Contrast[] {
  const color = (token: string) => rgb(colors[token]);
  const list: Contrast[] = [];
  const add = (min: number, fronts: string[], on: string, back = color(on)) => {
    for (const front of fronts) list.push({ front, on, ratio: ratio(color(front), back), min });
  };
  const surface = color("surface");
  const raised = color("surface-raised");
  const mode = modeOf(colors);

  for (const on of ["surface", "surface-raised"]) {
    add(TEXT, ["ink", "muted", "link", "success", "warning", "danger", "rebase-squash"], on);
    add(TEXT, SYNTAX_TOKENS, on);
    add(GRAPHIC, [...LANES, "border-strong", "focus"], on);
  }
  add(GRAPHIC, ["brand"], "surface-raised");
  add(TEXT, ["ink", "muted", "link", "danger", "rebase-squash"], "selection");
  add(GRAPHIC, ["success", "warning", ...LANES, "border-strong", "focus"], "selection");
  add(TEXT, ["on-brand"], "brand");
  add(TEXT, ["on-label"], "danger");
  add(TEXT, ["ink", "success"], "matching identity banner", mix(color("success"), 0.12, raised));
  for (const lane of LANES) {
    add(TEXT, ["on-label"], lane);
    const row = mix(color(lane), TINTS.row[mode], surface);
    add(TEXT, ["ink", "muted", "danger"], `${lane} row`, row);
    add(GRAPHIC, [lane, "focus", "success", "warning", "link"], `${lane} row`, row);
    // Survol : Neon et Kraken n'y tiennent 4,5:1 que pour `ink` ; `muted` et `danger` n'y sont exigés qu'en icônes.
    const hovered = mix(color(lane), TINTS.hover[mode], surface);
    add(TEXT, ["ink"], `${lane} hovered row`, hovered);
    add(GRAPHIC, ["focus", ...STATUSES], `${lane} hovered row`, hovered);
    const block = mix(color(lane), TINTS.conflict, raised);
    add(TEXT, ["ink", ...SYNTAX_TOKENS], `${lane} conflict block`, block);
  }
  const match = mix(color("focus"), TINTS.match, surface);
  add(TEXT, ["ink"], "search result row", match);
  add(GRAPHIC, ["focus"], "search result row", match);
  for (const [kind, token] of [
    ["added", "success"],
    ["removed", "danger"],
  ]) {
    const line = mix(color(token), TINTS.line, surface);
    // Numéros de ligne en `muted` : Neon clair ne tient pas 4,5:1 sur une ligne supprimée, seule l'ajoutée est exigée.
    const numbers = kind === "added" ? ["muted"] : [];
    add(TEXT, ["ink", ...numbers, ...SYNTAX_TOKENS], `${kind} line`, line);
    add(GRAPHIC, ["focus"], `${kind} line`, line);
    // Un mot modifié s'écrit en `ink`, jamais dans une couleur de syntaxe.
    add(TEXT, ["ink"], `${kind} word`, mix(color(token), TINTS.word, line));
  }
  return list;
}

export const failures = (colors: Colors) => contrasts(colors).filter((c) => c.ratio < c.min);

/** Le contraste mesuré est arrondi vers le bas : 4,49 ne s'écrit jamais « 4.5:1, 4.5:1 required ». */
export const contrastText = ({ front, on, ratio, min }: Contrast) =>
  `${front} on ${on}: ${(Math.floor(ratio * 10) / 10).toFixed(1)}:1, ${min}:1 required`;

/** Nombre de contrastes insuffisants, en toutes lettres. */
export function lowText(count: number): string {
  if (count === 0) return "Every contrast is high enough.";
  return count === 1 ? "1 contrast is too low." : `${count} contrasts are too low.`;
}

/** Noms qu'une palette personnelle ne prend pas, comme dans `src-tauri/src/palettes.rs`. */
const RESERVED = ["neon", "kraken", ...BUILT_IN.map((p) => p.name.toLowerCase())];

/** `name` est pris par Neon, Kraken ou une des palettes `customs`, casse ignorée. */
const taken = (name: string, customs: CustomPaletteView[]) =>
  [...RESERVED, ...customs.map((p) => p.name.toLowerCase())].includes(name.toLowerCase());

/** `name`, ou le premier nom libre : « Ocean 2 », « Ocean 3 ». */
export function freeName(name: string, customs: CustomPaletteView[]): string {
  let free = name;
  for (let n = 2; taken(free, customs); n++) free = `${name} ${n}`;
  return free;
}

/** Raison, une seule, pour laquelle `draft` ne s'enregistre pas ; `null` : Save est possible. */
export function blocker(draft: CustomPaletteView, customs: CustomPaletteView[]): string | null {
  const name = draft.name.trim();
  if (name === "") return "Name is required.";
  const others = customs.filter((p) => p.id !== draft.id);
  if (taken(name, others)) return `A palette named “${name}” already exists.`;
  const invalid = TOKENS.find((token) => !isHexColor(draft.colors[token]));
  if (invalid !== undefined) return `${invalid} is not a valid #rrggbb color.`;
  const low = failures(draft.colors).length;
  return low === 0 ? null : lowText(low);
}

/** Palettes personnelles complètes, par ordre alphabétique : une palette illisible dans les données est ignorée. */
export const readable = (customs: CustomPaletteView[]) =>
  customs
    .filter(({ colors }) => TOKENS.every((token) => isHexColor(colors[token] ?? "")))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));

/** Palettes personnelles du côté `mode`. */
export const ofMode = (customs: CustomPaletteView[], mode: Mode) =>
  customs.filter(({ colors }) => modeOf(colors) === mode);

/** `chosen`, où une palette inconnue, supprimée ou passée de l'autre côté laisse la place à Neon. */
export function usable(chosen: Palettes, customs: CustomPaletteView[]): Palettes {
  const keep = (mode: Mode) =>
    chosen[mode] === "kraken" || ofMode(customs, mode).some((p) => p.id === chosen[mode])
      ? chosen[mode]
      : "neon";
  return { dark: keep("dark"), light: keep("light") };
}
