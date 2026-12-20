import { afterEach, describe, expect, it } from "vitest";
import {
  ariaShortcut,
  commandKey,
  detectOs,
  setOsForTests,
  shortcutLabel,
  submitLabel,
} from "./modifier";

afterEach(() => setOsForTests(null));

const key = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init);

describe("modifier", () => {
  it("distribuer-et-mettre-a-jour CA-3: detects the system from navigator", () => {
    expect(detectOs({ platform: "MacIntel", userAgent: "Mozilla/5.0 (Macintosh)" })).toBe("macos");
    expect(detectOs({ platform: "Win32", userAgent: "Mozilla/5.0 (Windows NT 10.0)" })).toBe(
      "windows",
    );
    expect(detectOs({ platform: "Linux x86_64", userAgent: "Mozilla/5.0 (X11; Linux)" })).toBe(
      "linux",
    );
    expect(detectOs({ platform: "", userAgent: "jsdom" })).toBe("macos");
    expect(detectOs(undefined)).toBe("macos");
  });

  it("distribuer-et-mettre-a-jour CA-3: macOS keeps ⌘ labels and Meta", () => {
    setOsForTests("macos");
    expect(shortcutLabel("F")).toBe("⌘F");
    expect(shortcutLabel("O")).toBe("⌘O");
    expect(shortcutLabel(",")).toBe("⌘,");
    expect(shortcutLabel("C", true)).toBe("⌘⇧C");
    expect(submitLabel()).toBe("⌘↵");
    expect(ariaShortcut("F")).toBe("Meta+F");
    expect(commandKey(key({ metaKey: true }))).toBe(true);
    expect(commandKey(key({ ctrlKey: true }))).toBe(false);
  });

  it.each(["windows", "linux"] as const)("distribuer-et-mettre-a-jour CA-3: %s uses Ctrl", (os) => {
    setOsForTests(os);
    expect(shortcutLabel("F")).toBe("Ctrl+F");
    expect(shortcutLabel("O")).toBe("Ctrl+O");
    expect(shortcutLabel(",")).toBe("Ctrl+,");
    expect(shortcutLabel("C", true)).toBe("Ctrl+Shift+C");
    expect(submitLabel()).toBe("Ctrl+↵");
    expect(ariaShortcut("F")).toBe("Control+F");
    expect(commandKey(key({ ctrlKey: true }))).toBe(true);
    expect(commandKey(key({ metaKey: true }))).toBe(false);
  });
});
