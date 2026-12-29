// Rend le tag de la pre-release à passer en stable : la plus haute dont le tag est contenu dans
// `production`, si elle dépasse la dernière stable. Sinon ne rend rien.
// Usage : node scripts/release-to-promote.mjs <fichier des tags contenus> < releases.json
//   tags contenus : git tag --merged HEAD
//   releases.json : gh api --paginate --slurp repos/<repo>/releases
import { readFileSync } from "node:fs";
import { compareTags, highestTag, parseTag } from "./versions.mjs";

const [containedFile] = process.argv.slice(2);
if (!containedFile) {
  console.error("Usage : node scripts/release-to-promote.mjs <tags contenus> < releases.json");
  process.exit(1);
}
const contained = new Set(readFileSync(containedFile, "utf8").split(/\r?\n/));

let releases;
try {
  releases = JSON.parse(readFileSync(0, "utf8")).flat();
} catch {
  console.error("Liste des releases illisible.");
  process.exit(1);
}
const published = releases.filter((r) => !r.draft && parseTag(r.tag_name));
const tagsOf = (list) => list.map((r) => r.tag_name);
const stable = highestTag(tagsOf(published.filter((r) => !r.prerelease)));
const candidate = highestTag(
  tagsOf(published.filter((r) => r.prerelease)).filter((tag) => contained.has(tag)),
);

if (candidate && (!stable || compareTags(candidate, stable) > 0)) console.log(candidate);
else console.error(`Aucune pre-release à promouvoir (dernière stable : ${stable}).`);
