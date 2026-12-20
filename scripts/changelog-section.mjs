// Affiche la section `## X.Y.Z` de CHANGELOG.md pour un tag vX.Y.Z.
// Échoue si la section manque ou est vide. « Unreleased » n'est jamais une version.
// Usage : node scripts/changelog-section.mjs vX.Y.Z [--file <CHANGELOG.md>]
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const fileAt = args.indexOf("--file");
const file =
  fileAt >= 0
    ? resolve(args[fileAt + 1] ?? "")
    : join(dirname(fileURLToPath(import.meta.url)), "..", "CHANGELOG.md");
const tag = args.find((a, i) => a !== "--file" && args[i - 1] !== "--file") ?? "";

const match = /^v(\d+\.\d+\.\d+)$/.exec(tag);
if (!match) {
  console.error(`Tag refusé : ${JSON.stringify(tag)}. Forme attendue : vX.Y.Z (ex. v1.3.0).`);
  process.exit(1);
}
const version = match[1];

let text;
try {
  text = readFileSync(file, "utf8");
} catch {
  console.error(`CHANGELOG introuvable : ${file}.`);
  process.exit(1);
}

const lines = text.split(/\r?\n/);
const start = lines.findIndex((l) => l.trim() === `## ${version}`);
if (start < 0) {
  console.error(
    `CHANGELOG.md n'a pas de section « ## ${version} ». Renommer « Unreleased » en « ## ${version} » avant de poser le tag.`,
  );
  process.exit(1);
}
let end = lines.findIndex((l, i) => i > start && l.startsWith("## "));
if (end < 0) end = lines.length;
const body = lines
  .slice(start + 1, end)
  .join("\n")
  .trim();
if (!body) {
  console.error(`La section « ## ${version} » de CHANGELOG.md est vide.`);
  process.exit(1);
}
console.log(body);
