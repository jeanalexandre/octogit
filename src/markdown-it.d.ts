/**
 * Déclaration locale de `markdown-it` (pas de `@types/markdown-it`, décision S-115) : seulement les appels utilisés
 * par `ChangelogDialog`.
 */
declare module "markdown-it" {
  interface Options {
    /** Toujours `false` : le HTML brut du corps d'une release est échappé, jamais interprété. */
    html?: false;
  }

  export default class MarkdownIt {
    constructor(options?: Options);
    render(source: string): string;
  }
}
