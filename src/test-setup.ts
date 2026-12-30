import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/svelte";
import { afterEach, beforeEach } from "vitest";
import { setOsForTests } from "./lib/modifier";

// jsdom ne met rien en page et n'a pas d'`IntersectionObserver` : tout élément observé est visible.
globalThis.IntersectionObserver ??= class {
  constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
  observe() {
    this.callback([{ isIntersecting: true }]);
  }
  disconnect() {}
} as unknown as typeof IntersectionObserver;

// jsdom se présente comme Linux : les tests tournent sous macOS (Cmd) sauf s'ils choisissent un autre système.
beforeEach(() => setOsForTests("macos"));
afterEach(() => cleanup());
