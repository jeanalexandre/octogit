import { waitFor } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, vi } from "vitest";
import type { SyntaxMessage, SyntaxRequest } from "./lib/syntax";
import { tokenizeDiff } from "./lib/syntaxGrammars";

/** Le Web Worker de la coloration, que jsdom n'a pas : `run` colore pour de vrai ce qui lui a été demandé. */
export class FakeWorker {
  static all: FakeWorker[] = [];
  onmessage: ((event: { data: SyntaxMessage }) => void) | null = null;
  onerror: (() => void) | null = null;
  request: SyntaxRequest | null = null;
  terminated = false;
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage(request: SyntaxRequest) {
    this.request = structuredClone(request);
  }
  terminate() {
    this.terminated = true;
  }
  async run() {
    const { language, lines } = this.request!;
    this.request = null;
    await tokenizeDiff(language, lines, (data) => this.onmessage?.({ data }));
    this.onmessage?.({ data: "done" });
    await tick();
  }
}

/** Le processus à qui un travail vient d'être donné. */
export async function worker(): Promise<FakeWorker> {
  await waitFor(() => expect(FakeWorker.all.some((w) => w.request && !w.terminated)).toBe(true));
  return FakeWorker.all.find((w) => w.request && !w.terminated)!;
}

/** À appeler en tête d'un fichier de tests : chaque test y a son `Worker`. */
export function useFakeWorker() {
  beforeEach(() => vi.stubGlobal("Worker", FakeWorker));
  afterEach(() => {
    // Un processus au repos resterait dans le module : ses erreurs l'arrêtent.
    for (const w of FakeWorker.all) w.onerror?.();
    FakeWorker.all = [];
    vi.unstubAllGlobals();
  });
}
