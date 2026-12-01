import { render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RefLabel from "./components/RefLabel.svelte";

const openEditMenu = vi.fn();
vi.mock("./bindings", () => ({ commands: { openEditMenu: () => openEditMenu() } }));

import { installContextMenu } from "./contextMenu";

let uninstall: () => void;

function rightClick(target: Element): MouseEvent {
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

function add<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  document.body.append(el);
  return el;
}

describe("clic droit racine (explorer-l-historique CA-53)", () => {
  beforeEach(() => {
    openEditMenu.mockReset();
    uninstall = installContextMenu();
  });
  afterEach(() => {
    uninstall();
    document.body.replaceChildren();
  });

  it("zone vide : menu natif supprimé, pas de menu d'édition", () => {
    const event = rightClick(add("div"));
    expect(event.defaultPrevented).toBe(true);
    expect(openEditMenu).not.toHaveBeenCalled();
  });

  it.each([
    ["input texte", () => add("input", { type: "text" })],
    ["input sans type", () => add("input")],
    ["input recherche", () => add("input", { type: "search" })],
    ["input mot de passe", () => add("input", { type: "password" })],
    ["textarea", () => add("textarea")],
    ["contenteditable", () => add("div", { contenteditable: "true" })],
  ])("%s : menu d'édition ouvert une fois", (_name, make) => {
    const event = rightClick(make());
    expect(event.defaultPrevented).toBe(true);
    expect(openEditMenu).toHaveBeenCalledTimes(1);
  });

  it("enfant d'un contenteditable : menu d'édition", () => {
    const host = add("div", { contenteditable: "true" });
    const child = document.createElement("span");
    host.append(child);
    rightClick(child);
    expect(openEditMenu).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["case à cocher", () => add("input", { type: "checkbox" })],
    ["bouton radio", () => add("input", { type: "radio" })],
    ["bouton input", () => add("input", { type: "button" })],
    ["bouton", () => add("button")],
  ])("%s : aucun menu", (_name, make) => {
    const event = rightClick(make());
    expect(event.defaultPrevented).toBe(true);
    expect(openEditMenu).not.toHaveBeenCalled();
  });

  it.each([
    ["readonly", { type: "text", readonly: "" }],
    ["disabled", { type: "text", disabled: "" }],
  ])("input %s : menu natif supprimé, pas de menu d'édition", (_name, attrs) => {
    const event = rightClick(add("input", attrs));
    expect(event.defaultPrevented).toBe(true);
    expect(openEditMenu).not.toHaveBeenCalled();
  });

  it("textarea readonly : pas de menu d'édition", () => {
    const event = rightClick(add("textarea", { readonly: "" }));
    expect(event.defaultPrevented).toBe(true);
    expect(openEditMenu).not.toHaveBeenCalled();
  });

  it("vrai composant RefLabel : son menu prévu s'ouvre, le menu d'édition non", async () => {
    const oncontextmenu = vi.fn((_name: string, event: MouseEvent) => event.preventDefault());
    render(RefLabel, { name: "v1", variant: "tag", oncontextmenu });
    const label = screen.getByText("v1").closest("[data-ref]") as HTMLElement;
    const event = rightClick(label);
    expect(oncontextmenu).toHaveBeenCalledWith("v1", expect.any(MouseEvent));
    expect(event.defaultPrevented).toBe(true);
    expect(openEditMenu).not.toHaveBeenCalled();
  });

  it("vrai composant RefLabel en saisie en ligne : menu d'édition ouvert", () => {
    render(RefLabel, {
      name: "",
      variant: "synced",
      input: {
        label: "Branch name",
        message: null,
        oninput: vi.fn(),
        onsubmit: vi.fn(),
        oncancel: vi.fn(),
      },
    });
    rightClick(screen.getByRole("textbox", { name: "Branch name" }));
    expect(openEditMenu).toHaveBeenCalledTimes(1);
  });

  it("menu prévu déjà ouvert (defaultPrevented) : pas de menu d'édition", () => {
    const el = add("input", { type: "text" });
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    rightClick(el);
    expect(openEditMenu).not.toHaveBeenCalled();
  });

  it("ne bloque pas la propagation", () => {
    const seen = vi.fn();
    const el = add("div");
    el.addEventListener("contextmenu", seen);
    rightClick(el);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it("désinstallé : plus d'écouteur", () => {
    uninstall();
    const event = rightClick(add("div"));
    expect(event.defaultPrevented).toBe(false);
  });
});
