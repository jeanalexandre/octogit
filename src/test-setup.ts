import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/svelte";
import { afterEach, beforeEach } from "vitest";
import { setOsForTests } from "./lib/modifier";

// jsdom se présente comme Linux : les tests tournent sous macOS (Cmd) sauf s'ils choisissent un autre système.
beforeEach(() => setOsForTests("macos"));
afterEach(() => cleanup());
