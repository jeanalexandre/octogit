// S-113 : conservation des releases. Rend les assets (jamais une release ni un tag) à
// supprimer : ceux des releases stables au-delà de la release promue et de ses 3 précédentes.
// Usage : gh api --paginate --slurp repos/<repo>/releases | node scripts/conservation-releases.mjs vX.Y.Z
// Sortie : tableau JSON [{ id, name, tag }]. Code non nul, rien rendu, au moindre doute.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const KEPT_PREVIOUS = 3;
const TAG = /^v(\d+)\.(\d+)\.(\d+)$/;

const version = (tag) => TAG.exec(tag)?.slice(1).map(Number);

function compare(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** Accepte une liste plate ou la sortie `--slurp` d'un appel paginé (tableau de pages). */
function flatten(releases) {
  if (!Array.isArray(releases)) throw new Error("la liste des releases n'est pas un tableau");
  return releases.flatMap((r) => (Array.isArray(r) ? r : [r]));
}

/**
 * @param {unknown} releases liste de l'API GitHub
 * @param {string} currentTag tag de la release promue
 * @returns {{ id: number, name: string, tag: string }[]}
 */
export function assetsToDelete(releases, currentTag) {
  const stable = flatten(releases).filter(
    (r) => r && !r.draft && !r.prerelease && typeof r.tag_name === "string" && version(r.tag_name),
  );
  if (stable.length === 0) throw new Error("aucune release stable dans la liste");
  const current = stable.find((r) => r.tag_name === currentTag);
  if (!current) {
    throw new Error(`${currentTag} n'est pas une release stable de la liste`);
  }
  const previous = stable
    .filter((r) => r !== current)
    .sort((a, b) => compare(version(b.tag_name), version(a.tag_name)));
  return previous
    .slice(KEPT_PREVIOUS)
    .flatMap((r) => (r.assets ?? []).map((a) => ({ id: a.id, name: a.name, tag: r.tag_name })));
}

function main() {
  const tag = process.argv[2];
  if (!tag || !TAG.test(tag))
    throw new Error("usage : conservation-releases.mjs vX.Y.Z < releases.json");
  let releases;
  try {
    releases = JSON.parse(readFileSync(0, "utf8"));
  } catch {
    throw new Error("JSON invalide");
  }
  process.stdout.write(`${JSON.stringify(assetsToDelete(releases, tag))}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    main();
  } catch (e) {
    process.stderr.write(`conservation-releases : ${e.message}\n`);
    process.exit(1);
  }
}
