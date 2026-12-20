// Écrit la version d'un tag vX.Y.Z dans src-tauri/tauri.conf.json et dans
// [workspace.package] du Cargo.toml racine. Le tag est la seule source de la version.
// Usage : node scripts/set-version.mjs vX.Y.Z [--root <dossier>]
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const rootAt = args.indexOf("--root");
const root =
  rootAt >= 0
    ? resolve(args[rootAt + 1] ?? "")
    : resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tag = args.find((a, i) => a !== "--root" && args[i - 1] !== "--root") ?? "";

const match = /^v(\d+\.\d+\.\d+)$/.exec(tag);
if (!match) {
  console.error(`Tag refusé : ${JSON.stringify(tag)}. Forme attendue : vX.Y.Z (ex. v1.3.0).`);
  process.exit(1);
}
const version = match[1];

const confPath = join(root, "src-tauri/tauri.conf.json");
const cargoPath = join(root, "Cargo.toml");
const conf = readFileSync(confPath, "utf8");
const cargo = readFileSync(cargoPath, "utf8");

const newConf = conf.replace(/^(\s*"version":\s*)"[^"]*"/m, `$1"${version}"`);
const newCargo = cargo.replace(/(\[workspace\.package\]\r?\nversion = )"[^"]*"/, `$1"${version}"`);
if (newConf === conf && !conf.includes(`"version": "${version}"`)) {
  console.error("Champ version introuvable dans src-tauri/tauri.conf.json.");
  process.exit(1);
}
if (newCargo === cargo && !cargo.includes(`version = "${version}"`)) {
  console.error("Champ version introuvable dans [workspace.package] de Cargo.toml.");
  process.exit(1);
}

writeFileSync(confPath, newConf);
writeFileSync(cargoPath, newCargo);
console.log(`Version ${version} écrite dans tauri.conf.json et Cargo.toml.`);
