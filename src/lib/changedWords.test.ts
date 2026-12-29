import { describe, expect, it } from "vitest";
import { changedWords, pairLines, wordSegments, type Segment } from "./changedWords";
import type { DiffLineView_Serialize as DiffLineView } from "./bindings";

/** « [getUser](id) » : les parties surlignées entre crochets. */
const show = (segments: Segment[]) =>
  segments.map((s) => (s.changed ? `[${s.text}]` : s.text)).join("");

/** Les deux lignes, parties surlignées entre crochets ; `null` : aucun surlignage. */
function compare(before: string, after: string): [string, string] | null {
  const words = changedWords(before, after);
  if (!words) return null;
  // Le texte affiché est toujours exactement celui de la ligne.
  expect(words.before.map((s) => s.text).join("")).toBe(before);
  expect(words.after.map((s) => s.text).join("")).toBe(after);
  return [show(words.before), show(words.after)];
}

const del = (text: string): DiffLineView => ({
  kind: "removed",
  oldNumber: 1,
  newNumber: null,
  text,
});
const add = (text: string): DiffLineView => ({
  kind: "added",
  oldNumber: null,
  newNumber: 1,
  text,
});
const ctx = (text: string): DiffLineView => ({ kind: "context", oldNumber: 1, newNumber: 1, text });

describe("changedWords", () => {
  it("explorer-l-historique CA-57: marks the removed words and the added words", () => {
    expect(compare("the quick brown fox", "the slow brown fox")).toEqual([
      "the [quick] brown fox",
      "the [slow] brown fox",
    ]);
    expect(
      compare(
        "pub fn git_args(p: &Profile) -> Vec<String> {",
        "pub fn git_args(p: &Profile, repo: &Repo) -> Vec<String> {",
      ),
    ).toEqual([
      "pub fn git_args(p: &Profile) -> Vec<String> {",
      "pub fn git_args(p: &Profile[, repo: &Repo]) -> Vec<String> {",
    ]);
  });

  it("explorer-l-historique CA-58: a changed identifier is marked whole", () => {
    expect(compare("getUser(id)", "getUsers(id)")).toEqual(["[getUser](id)", "[getUsers](id)"]);
    expect(compare("getUser()", "getUsers()")).toEqual(["[getUser]()", "[getUsers]()"]);
    expect(compare("let user_name = 1;", "let user_id = 1;")).toEqual([
      "let [user_name] = 1;",
      "let [user_id] = 1;",
    ]);
    expect(compare("width: 10px;", "width: 12px;")).toEqual(["width: [10px];", "width: [12px];"]);
  });

  it("explorer-l-historique CA-58: a changed punctuation mark or space is marked alone, indentation included", () => {
    expect(compare("return a, b", "return a; b")).toEqual(["return a[,] b", "return a[;] b"]);
    expect(compare("call(a))", "call(a)")).toEqual(["call(a)[)]", "call(a)"]);
    expect(compare("a = b", "a  = b")).toEqual(["a = b", "a [ ]= b"]);
    expect(compare("  run()", "    run()")).toEqual(["  run()", "  [  ]run()"]);
    expect(compare("\trun()", "  run()")).toEqual(["[\t]run()", "[  ]run()"]);
    expect(compare("run() ", "run()")).toEqual(["run()[ ]", "run()"]);
  });

  it("explorer-l-historique CA-59: accented words and non-Latin characters are never cut", () => {
    expect(compare("un été chaud", "un étés chaud")).toEqual(["un [été] chaud", "un [étés] chaud"]);
    // Accents décomposés (e + U+0301) : même mot, jamais coupé avant l'accent.
    expect(compare("un éte chaud", "un été chaud")).toEqual(["un [éte] chaud", "un [été] chaud"]);
    expect(compare("имя: привет мир", "имя: приветы мир")).toEqual([
      "имя: [привет] мир",
      "имя: [приветы] мир",
    ]);
    expect(compare("title = 设置", "title = 设定")).toEqual(["title = [设置]", "title = [设定]"]);
    expect(compare("नाम = हिन्दी", "नाम = हिन्दू")).toEqual(["नाम = [हिन्दी]", "नाम = [हिन्दू]"]);
    // Paire de substitution, famille jointe par U+200D, teinte de peau, drapeau : un seul caractère affiché.
    expect(compare("say 😀 now", "say 😁 now")).toEqual(["say [😀] now", "say [😁] now"]);
    expect(compare("say 👨‍👩‍👧 now", "say 👨‍👩‍👦 now")).toEqual(["say [👨‍👩‍👧] now", "say [👨‍👩‍👦] now"]);
    expect(compare("say 👍🏻 now", "say 👍🏿 now")).toEqual(["say [👍🏻] now", "say [👍🏿] now"]);
    expect(compare("say 🇫🇷 now", "say 🇫🇮 now")).toEqual(["say [🇫🇷] now", "say [🇫🇮] now"]);
  });

  it("explorer-l-historique CA-60: a line almost entirely rewritten has no marked word", () => {
    expect(compare("two", "TWO")).toBeNull();
    expect(compare("String::new()", 'format!("ssh -i {}", p.ssh_key_path().display())')).toBeNull();
    expect(compare("const a = foo(b);", "return bar.baz(c);")).toBeNull();
    expect(compare("foo(a, b);", "bar(c, d);")).toBeNull();
    expect(compare("", "added text")).toBeNull();
    // Des espaces en commun ne rapprochent pas deux lignes.
    expect(compare("        alpha", "        beta")).toBeNull();
  });

  it("explorer-l-historique CA-60: a line of more than 1 000 characters has no marked word, on either side", () => {
    const long = (n: number) => "a ".repeat(n / 2 - 2) + "end";
    expect(compare(`${long(1000)}1`, `${long(1000)}2`)).not.toBeNull();
    expect(`${long(1000)}1`).toHaveLength(1000);
    expect(compare(`${long(1000)}1`, `${long(1000)}22`)).toBeNull();
    expect(compare(`${long(1000)}11`, `${long(1000)}2`)).toBeNull();
    // Un caractère hors du plan de base compte pour un seul.
    expect(compare(`${"😀".repeat(600)} a b`, `${"😀".repeat(600)} a c`)).not.toBeNull();
  });

  it("explorer-l-historique CA-57: a long line keeps its exact words, even around a long insertion", () => {
    const list = (from: number, to: number) =>
      Array.from({ length: to - from }, (_, i) => `v${from + i}`).join(",");
    // Deux mots aux deux bouts d'une longue ligne.
    expect(compare(`a,${list(0, 200)},b`, `c,${list(0, 200)},d`)).toEqual([
      `[a],${list(0, 200)},[b]`,
      `[c],${list(0, 200)},[d]`,
    ]);
    // Une insertion plus longue que ce qui l'entoure de peu, entre deux mots modifiés.
    expect(
      compare(`a,${list(0, 100)},b`, `c,${list(0, 50)},${list(500, 600)},${list(50, 100)},d`),
    ).toEqual([
      `[a],${list(0, 100)},[b]`,
      `[c],${list(0, 50)},[${list(500, 600)},]${list(50, 100)},[d]`,
    ]);
  });

  it("two identical texts (only the line ending changed) have no marked word", () => {
    expect(compare("same", "same")).toBeNull();
  });
});

describe("wordSegments", () => {
  it("explorer-l-historique CA-57: compares each removed line with the added line that replaces it, in order", () => {
    const lines = [
      ctx("top"),
      del("first one"),
      del("second one"),
      add("first two"),
      add("second two"),
      ctx("bottom"),
    ];
    const words = wordSegments(lines);
    expect(lines.map((l) => (words.has(l) ? show(words.get(l)!) : null))).toEqual([
      null,
      "first [one]",
      "second [one]",
      "first [two]",
      "second [two]",
      null,
    ]);
  });

  it("explorer-l-historique CA-60: a line only added or only removed has no marked word", () => {
    const lines = [
      del("keep this one"),
      add("keep that one"),
      add("keep that one too"),
      ctx("middle"),
      del("keep this one"),
      ctx("bottom"),
      add("keep that one"),
    ];
    expect([...wordSegments(lines).keys()]).toEqual([lines[0], lines[1]]);
  });

  /** Une ligne de `count` valeurs, chacune modifiée : `count` mots surlignés de chaque côté. */
  const scattered = (count: number) => {
    const row = (name: string) =>
      Array.from({ length: count }, (_, i) => `${name}${i}, same, same`).join("; ");
    return [del(row("old")), add(row("new"))];
  };
  const markedCount = (lines: DiffLineView[]) =>
    [...wordSegments(lines).values()].flat().filter((s) => s.changed).length;

  it("explorer-l-historique CA-63: up to 10 000 marked words in a diff, every line keeps its own", () => {
    const lines = Array.from({ length: 100 }, () => [...scattered(50), ctx("")]).flat();
    expect(markedCount(lines)).toBe(10_000);
  });

  it("explorer-l-historique CA-63: beyond, only the lines with at most two marked words keep them", () => {
    const one = [del("return getUser(id);"), add("return getUsers(id);")];
    const two = scattered(2);
    const three = scattered(3);
    const uneven = [del("call(a, b, c)"), add("call( a,  b,  c)")];
    const heavy = Array.from({ length: 100 }, () => [...scattered(50), ctx("")]).flat();
    const lines = [
      ...one,
      ctx(""),
      ...two,
      ctx(""),
      ...three,
      ctx(""),
      ...uneven,
      ctx(""),
      ...heavy,
    ];
    expect([...wordSegments([...three, ctx(""), ...uneven]).keys()]).toEqual([...three, ...uneven]);
    expect([...wordSegments(lines).keys()]).toEqual([...one, ...two]);
  });
});

describe("pairLines", () => {
  it("puts a removed block in front of the added block that replaces it, context on both sides", () => {
    const [a, b, c, d] = [ctx("a"), del("b"), add("c"), add("d")];
    expect(pairLines([a, b, c, d])).toEqual([
      { before: a, after: a },
      { before: b, after: c },
      { before: null, after: d },
    ]);
  });
});
