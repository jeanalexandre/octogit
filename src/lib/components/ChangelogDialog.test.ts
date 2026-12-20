import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  openChangelogLink: vi.fn<(url: string) => Promise<unknown>>(async () => ({
    status: "ok",
    data: null,
  })),
}));
vi.mock("../bindings", () => ({ commands: { openChangelogLink: mock.openChangelogLink } }));

import ChangelogDialog from "./ChangelogDialog.svelte";

const release = (version: string, notes: string) => ({
  version,
  url: `https://github.com/jeanalexandre/octogit/releases/tag/v${version}`,
  notes,
});

function open(releases = [release("1.3.0", "Faster graph.")], props: Record<string, unknown> = {}) {
  const onopen = vi.fn();
  const onclose = vi.fn();
  render(ChangelogDialog, { releases, onopen, onclose, ...props });
  return { onopen, onclose };
}

beforeEach(() => {
  mock.openChangelogLink.mockClear();
});

describe("ChangelogDialog", () => {
  it("distribuer-et-mettre-a-jour CA-4 : one version, its heading then its text, in a modal dialog", () => {
    open();
    const dialog = screen.getByRole("dialog", { name: "What's new" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(within(dialog).getByRole("heading", { name: "1.3.0" })).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Faster graph.");
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
  });

  it("distribuer-et-mettre-a-jour CA-12 : several versions, the newest first, as given", () => {
    open([release("1.3.0", "Three."), release("1.2.1", "Two one.")]);
    const headings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual(["1.3.0", "1.2.1"]);
    expect(screen.queryByText("1.2.0")).toBeNull();
    const text = screen.getByRole("dialog").textContent ?? "";
    expect(text.indexOf("Three.")).toBeLessThan(text.indexOf("Two one."));
  });

  it("distribuer-et-mettre-a-jour CA-4 : the Markdown body is rendered (heading, list, bold, link)", () => {
    open([release("1.3.0", "## Added\n\n- **Fast** graph\n- [Docs](https://example.com/docs)\n")]);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Added" })).toBeInTheDocument();
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(2);
    expect(dialog.querySelector("strong")?.textContent).toBe("Fast");
    expect(within(dialog).getByRole("link", { name: "Docs" })).toHaveAttribute(
      "href",
      "https://example.com/docs",
    );
  });

  it("distribuer-et-mettre-a-jour CA-4 : raw HTML in the body is shown as text, never interpreted", () => {
    open([
      release(
        "1.3.0",
        'Hi <script>window.__pwned = 1</script> <img src=x onerror="window.__pwned = 2"> <b>bold</b>',
      ),
    ]);
    const dialog = screen.getByRole("dialog");
    expect(dialog.querySelector("script")).toBeNull();
    expect(dialog.querySelector("img")).toBeNull();
    expect(dialog.querySelector("b")).toBeNull();
    expect(dialog).toHaveTextContent("<script>window.__pwned = 1</script>");
    expect(dialog).toHaveTextContent('<img src=x onerror="window.__pwned = 2">');
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
  });

  it("distribuer-et-mettre-a-jour CA-4 : a javascript: link is not rendered as a link", () => {
    open([release("1.3.0", "[evil](javascript:alert(1)) and [ok](https://example.com/)")]);
    const dialog = screen.getByRole("dialog");
    const hrefs = [...dialog.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["https://example.com/"]);
    expect(dialog).toHaveTextContent("[evil](javascript:alert(1))");
  });

  it("distribuer-et-mettre-a-jour CA-4 : a click on a link opens it by the command, the webview does not navigate", async () => {
    open([release("1.3.0", "[Docs](https://example.com/docs)")]);
    const link = screen.getByRole("link", { name: "Docs" });
    const notPrevented = await fireEvent.click(link);
    expect(notPrevented).toBe(false);
    expect(mock.openChangelogLink).toHaveBeenCalledExactlyOnceWith("https://example.com/docs");
    expect(link).not.toHaveAttribute("target");
  });

  it("distribuer-et-mettre-a-jour CA-4 : a refused link is reported to the parent", async () => {
    mock.openChangelogLink.mockResolvedValueOnce({
      status: "error",
      error: "Only https.",
    } as never);
    const onlinkerror = vi.fn();
    open([release("1.3.0", "[Docs](https://example.com/docs)")], { onlinkerror });
    await fireEvent.click(screen.getByRole("link", { name: "Docs" }));
    await vi.waitFor(() => expect(onlinkerror).toHaveBeenCalledExactlyOnceWith("Only https."));
  });

  it("distribuer-et-mettre-a-jour CA-12 : the content zone is a keyboard-reachable scroll area capped at 240 px", () => {
    open([release("1.3.0", "x\n\n".repeat(200))]);
    const zone = screen.getByRole("region", { name: "Changelog" });
    expect(zone).toHaveAttribute("tabindex", "0");
    expect(zone.classList.contains("content")).toBe(true);
    const source = import.meta.glob("./ChangelogDialog.svelte", {
      query: "?raw",
      import: "default",
      eager: true,
    });
    const text = Object.values(source)[0] as string;
    expect(text).toMatch(/\.content\s*\{[^}]*max-height:\s*240px/);
    expect(text).toMatch(/\.content\s*\{[^}]*overflow-y:\s*auto/);
  });

  it("distribuer-et-mettre-a-jour CA-11 : Open release page calls onopen, Close and Escape call onclose", async () => {
    const { onopen, onclose } = open();
    await fireEvent.click(screen.getByRole("button", { name: "Open release page" }));
    expect(onopen).toHaveBeenCalledOnce();
    expect(onclose).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onclose).toHaveBeenCalledTimes(2);
  });

  it("distribuer-et-mettre-a-jour CA-4 : Tab stays inside the dialog", async () => {
    open();
    const dialog = screen.getByRole("dialog");
    const close = screen.getByRole("button", { name: "Close" });
    expect(close).toHaveFocus();
    for (let i = 0; i < 6; i++) {
      await fireEvent.keyDown(document.activeElement ?? document.body, { key: "Tab" });
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    await fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Tab",
      shiftKey: true,
    });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });
});
