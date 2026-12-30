import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BUG_REPORT_FORM,
  BUG_REPORT_MAX_LENGTH,
  bugReportAddress,
  bugReportReason,
  emptyBugDraft,
  type BugDraft,
} from "./bugReport";

const draft = (overrides: Partial<BugDraft> = {}): BugDraft => ({
  title: "Graph is empty",
  steps: "Open a repository",
  actual: "Nothing",
  expected: "Commits",
  ...overrides,
});

const params = (address: string) => new URL(address).searchParams;

describe("bugReportReason", () => {
  it("signaler-un-bug CA-4: the reason is the one of the first missing field, in the order of the form", () => {
    expect(bugReportReason(emptyBugDraft(), "1.2.0", "macOS 15.2")).toBe("Enter a title.");
    expect(bugReportReason(draft({ title: "   ", steps: "" }), "1.2.0", "macOS 15.2")).toBe(
      "Enter a title.",
    );
    expect(bugReportReason(draft({ steps: " \n\t" }), "1.2.0", "macOS 15.2")).toBe(
      "Enter the steps to reproduce.",
    );
    expect(bugReportReason(draft({ actual: "", expected: "" }), "1.2.0", "macOS 15.2")).toBe(
      "Enter what happened.",
    );
    expect(bugReportReason(draft({ expected: "  " }), "1.2.0", "macOS 15.2")).toBe(
      "Enter what was expected.",
    );
    expect(bugReportReason(draft(), "1.2.0", "macOS 15.2")).toBeNull();
  });

  it("signaler-un-bug CA-7: beyond 8,000 characters once encoded, the report is too long", () => {
    // `é` s'encode en 6 caractères (`%C3%A9`) : 1 400 suffisent à dépasser la limite.
    const long = draft({ actual: "é".repeat(1400) });
    expect(bugReportAddress(long, "1.2.0", "macOS 15.2").length).toBeGreaterThan(
      BUG_REPORT_MAX_LENGTH,
    );
    expect(bugReportReason(long, "1.2.0", "macOS 15.2")).toBe("The report is too long.");
  });

  it("signaler-un-bug CA-7: an address of exactly 8,000 characters is accepted", () => {
    const base = bugReportAddress(draft({ actual: "" }), "1.2.0", "macOS 15.2").length;
    const fits = draft({ actual: "a".repeat(BUG_REPORT_MAX_LENGTH - base) });
    expect(bugReportAddress(fits, "1.2.0", "macOS 15.2")).toHaveLength(BUG_REPORT_MAX_LENGTH);
    expect(bugReportReason(fits, "1.2.0", "macOS 15.2")).toBeNull();
    const over = draft({ actual: "a".repeat(BUG_REPORT_MAX_LENGTH - base + 1) });
    expect(bugReportReason(over, "1.2.0", "macOS 15.2")).toBe("The report is too long.");
  });
});

describe("bugReportAddress", () => {
  it("signaler-un-bug CA-5: opens the new issue page of jeanalexandre/octogit on the bug form, every field filled", () => {
    const address = bugReportAddress(draft(), "1.2.0", "macOS 15.2");
    const url = new URL(address);
    expect(`${url.origin}${url.pathname}`).toBe(
      "https://github.com/jeanalexandre/octogit/issues/new",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      template: BUG_REPORT_FORM,
      title: "Graph is empty",
      steps: "Open a repository",
      actual: "Nothing",
      expected: "Commits",
      version: "1.2.0",
      system: "macOS 15.2",
    });
  });

  it("signaler-un-bug CA-5: accents, line breaks, &, # and % are kept", () => {
    const text = "Étape 1 : ouvrir « dépôt »\nÉtape 2 : a & b #3 100%\r\n+ fin = ?";
    const address = bugReportAddress(
      draft({ title: "Crash & #12 à 50%", steps: text }),
      "1.2.0",
      "macOS 15.2",
    );
    expect(address).not.toContain("#");
    expect(address).not.toMatch(/[\s]/);
    expect(params(address).get("title")).toBe("Crash & #12 à 50%");
    expect(params(address).get("steps")).toBe(text);
    expect(new URL(address).hash).toBe("");
  });

  it("signaler-un-bug CA-6: the address holds only the title, the three texts, the version and the system", () => {
    const address = bugReportAddress(draft(), "1.2.0", "Ubuntu 22.04.4 LTS");
    expect([...params(address).keys()]).toEqual([
      "template",
      "title",
      "steps",
      "actual",
      "expected",
      "version",
      "system",
    ]);
    expect(address).not.toMatch(/labels|assignees|projects|milestone|body/);
  });

  it("signaler-un-bug CA-6: the texts are sent as typed, not trimmed nor completed", () => {
    const address = bugReportAddress(draft({ steps: "  1. Open\n" }), "1.2.0", "macOS 15.2");
    expect(params(address).get("steps")).toBe("  1. Open\n");
  });
});

/** Valeurs de la clé `key` (`key: valeur`, guillemets ôtés) dans le formulaire, dans l'ordre du fichier. */
function values(yaml: string, key: string): string[] {
  return [...yaml.matchAll(new RegExp(`^\\s*(?:- )?${key}:\\s*(.+?)\\s*$`, "gm"))].map((m) =>
    m[1].replace(/^["']|["']$/g, ""),
  );
}

describe("GitHub issue form", () => {
  const yaml = readFileSync(
    resolve(import.meta.dirname, "../../.github/ISSUE_TEMPLATE", BUG_REPORT_FORM),
    "utf8",
  );

  it("signaler-un-bug CA-10: every field filled by Octogit exists in the form", () => {
    const address = bugReportAddress(draft(), "1.2.0", "macOS 15.2");
    const filled = [...params(address).keys()].filter((k) => k !== "template" && k !== "title");
    expect(filled).toHaveLength(5);
    expect(values(yaml, "id")).toEqual(filled);
  });

  it("signaler-un-bug CA-10: the form is « Signaler un bug » and its labels are exactly bug and needs-decision", () => {
    expect(values(yaml, "name")).toEqual(["Signaler un bug"]);
    expect(values(yaml, "labels")).toEqual(["[bug, needs-decision]"]);
  });
});
