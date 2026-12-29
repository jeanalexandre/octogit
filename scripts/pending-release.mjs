// Rend le tag de la version à publier : la dernière de CHANGELOG.md, si elle est plus haute
// que tous les tags vX.Y.Z existants. Sinon ne rend rien : il n'y a rien à construire.
// Usage : git ls-remote --tags --refs origin | node scripts/pending-release.mjs [--file <CHANGELOG.md>]
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compareTags, highestTag, parseChangelog, parseTag } from "./versions.mjs";

const fileAt = process.argv.indexOf("--file");
const file =
  fileAt >= 0
    ? resolve(process.argv[fileAt + 1] ?? "")
    : join(dirname(fileURLToPath(import.meta.url)), "..", "CHANGELOG.md");

const tags = readFileSync(0, "utf8")
  .split(/\r?\n/)
  .map((line) => line.replace(/^.*refs\/tags\//, "").trim());
const last = highestTag(tags);
const candidate = parseChangelog(readFileSync(file, "utf8"))
  .sections.map((s) => `v${s.title}`)
  .find(parseTag);

if (candidate && (!last || compareTags(candidate, last) > 0)) console.log(candidate);
else console.error(`Rien à publier : dernière version du changelog ${candidate}, tag ${last}.`);
