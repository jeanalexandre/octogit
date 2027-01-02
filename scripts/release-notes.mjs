// Assemble le corps de la release : changelog de la version, puis les étapes de
// premier lancement de chaque système.
// Usage : node scripts/release-notes.mjs --changelog <fichier du texte du changelog>
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const args = process.argv.slice(2);
const at = args.indexOf("--changelog");
if (at < 0 || !args[at + 1]) {
  console.error("Usage : node scripts/release-notes.mjs --changelog <fichier>");
  process.exit(1);
}

let changelog;
try {
  changelog = readFileSync(resolve(args[at + 1]), "utf8").trim();
} catch {
  console.error(`Changelog introuvable : ${args[at + 1]}.`);
  process.exit(1);
}
if (!changelog) {
  console.error("Le changelog est vide : pas de notes de release.");
  process.exit(1);
}

const body = `${changelog}

## macOS (puces Apple et Intel)

Deux installateurs \`.dmg\`, selon le Mac. Menu Pomme › **À propos de ce Mac** indique lequel prendre :

- « Puce » Apple (M1 ou plus récente) : \`Octogit_<version>_aarch64.dmg\`
- « Processeur » Intel : \`Octogit_<version>_x64.dmg\`

Ouvrir le \`.dmg\`, glisser \`Octogit.app\` dans \`Applications\`. L'application n'est pas notarisée ; au premier lancement :

- macOS 15 et plus récent : lancer l'application une première fois, puis Réglages Système › Confidentialité et sécurité › **Ouvrir quand même**.
- macOS 13 et 14 : clic droit sur \`Octogit.app\` › **Ouvrir**, puis confirmer.

## Windows (x64)

Installateur \`.exe\` : le lancer. SmartScreen demande une confirmation au premier lancement : cliquer sur **Plus d'infos**, puis **Exécuter quand même**.

## Ubuntu (x64)

Paquet \`.deb\` (Ubuntu 22.04 et plus récent) : \`sudo apt install ./<fichier>.deb\`, ou double-clic dans le gestionnaire de logiciels.
`;
process.stdout.write(body);
