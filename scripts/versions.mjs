// Outils communs aux scripts de release : tags vX.Y.Z, ordre des versions, sections de CHANGELOG.md.

// Comme en SemVer, aucun nombre n'a de zéro de tête : 0.03.0 est mal formée.
const TAG = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** [majeur, mineur, correctif] d'un tag vX.Y.Z, sinon undefined. */
export const parseTag = (tag) => TAG.exec(tag)?.slice(1).map(Number);

/** Ordre numérique de deux tags valides : 1.10.0 après 1.9.0. */
export function compareTags(a, b) {
  const [x, y] = [parseTag(a), parseTag(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** Le plus haut tag vX.Y.Z d'une liste, les autres tags étant ignorés ; undefined si aucun. */
export const highestTag = (tags) => tags.filter(parseTag).sort(compareTags).at(-1);

/** Découpe CHANGELOG.md : l'en-tête, puis chaque section `## <titre>` avec son contenu. */
export function parseChangelog(text) {
  const [head, ...rest] = text.split(/^(?=## )/m);
  const sections = rest.map((block) => {
    const [title, ...body] = block.split(/\r?\n/);
    return { title: title.slice(3).trim(), body: body.join("\n").trim() };
  });
  return { head, sections };
}
