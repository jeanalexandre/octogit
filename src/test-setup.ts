import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/svelte";
import { afterEach, beforeEach } from "vitest";
import { setOsForTests } from "./lib/modifier";

// jsdom ne met rien en page et n'a pas d'`IntersectionObserver` : tout élément observé est visible.
globalThis.IntersectionObserver ??= class {
  constructor(
    private callback: (entries: { target: Element; isIntersecting: boolean }[]) => void,
  ) {}
  observe(target: Element) {
    this.callback([{ target, isIntersecting: true }]);
  }
  unobserve() {}
} as unknown as typeof IntersectionObserver;

// jsdom se présente comme Linux : les tests tournent sous macOS (Cmd) sauf s'ils choisissent un autre système.
beforeEach(() => setOsForTests("macos"));
afterEach(() => cleanup());

// jsdom ne dessine pas : un canevas qui mesure 10 px par caractère, pour les chemins coupés (`FilePath`).
// Un test en environnement `node` n'a pas de canevas.
if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = (() => ({
    measureText: (text: string) => ({ width: text.length * 10 }),
  })) as never;
}
