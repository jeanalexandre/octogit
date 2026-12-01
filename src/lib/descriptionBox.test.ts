import { afterEach, describe, expect, it, vi } from "vitest";
import { fitDescription } from "./descriptionBox";

describe("fitDescription (S-98)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("recalcule la hauteur quand la largeur du champ change, et se détache au destroy", () => {
    let callback: ResizeObserverCallback = () => {};
    const disconnect = vi.fn();
    class FakeObserver {
      constructor(cb: ResizeObserverCallback) {
        callback = cb;
      }
      observe() {}
      unobserve() {}
      disconnect = disconnect;
    }
    vi.stubGlobal("ResizeObserver", FakeObserver);

    let lines = 3;
    vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get").mockImplementation(
      () => lines * 20,
    );
    const node = document.createElement("textarea");
    document.body.append(node);

    const action = fitDescription(node, "x");
    expect(node.style.height).toBe("60px");

    // Le champ s'élargit : le texte tient sur 2 lignes.
    lines = 2;
    callback([], {} as ResizeObserver);
    expect(node.style.height).toBe("40px");

    action.destroy();
    expect(disconnect).toHaveBeenCalled();
  });
});
