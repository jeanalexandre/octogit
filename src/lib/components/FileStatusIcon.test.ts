import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import FileStatusIcon, { type FileStatus } from "./FileStatusIcon.svelte";

const NAMES: [FileStatus, string, string][] = [
  ["modified", "Modified", "pencil"],
  ["added", "Added", "plus"],
  ["deleted", "Deleted", "minus"],
  ["renamed", "Renamed", "arrow-right"],
  ["untracked", "Untracked", "circle-help"],
  ["conflicted", "Conflict", "triangle-alert"],
  ["resolved", "Resolved", "check"],
];

describe("FileStatusIcon", () => {
  for (const [status, name, icon] of NAMES) {
    it(`explorer-l-historique CA-24 / preparer-un-commit CA-3: ${status} is a 16 px ${icon} icon with the tooltip and accessible name ${name}, and no letter`, () => {
      render(FileStatusIcon, { status });
      const el = screen.getByRole("img", { name });
      expect(el).toHaveAttribute("title", name);
      expect(el.textContent?.trim()).toBe("");
      const svg = el.querySelector("svg")!;
      expect(svg.getAttribute("width")).toBe("16");
      expect(svg.getAttribute("height")).toBe("16");
      expect(svg.getAttribute("stroke-width")).toBe("1.8");
      expect(svg.getAttribute("fill")).toBe("none");
      expect(svg.classList.contains(`lucide-${icon}`)).toBe(true);
    });
  }
});
