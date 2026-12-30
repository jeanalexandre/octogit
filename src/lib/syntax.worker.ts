/** Web Worker de la coloration : lire une grammaire et découper un gros fichier prend trop de temps pour la page. */
import type { SyntaxMessage, SyntaxRequest } from "./syntax";
import { tokenizeDiff } from "./syntaxGrammars";

const send = (message: SyntaxMessage) => self.postMessage(message);

self.onmessage = async ({ data }: MessageEvent<SyntaxRequest>) => {
  try {
    await tokenizeDiff(data.language, data.lines, send);
    send("done");
  } catch {
    send("failed");
  }
};
