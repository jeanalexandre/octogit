import { describe, expect, it } from "vitest";
import { LANGUAGES, SYNTAX_KINDS, type Language, type Spans, type SyntaxLine } from "./syntax";
import { tokenizeDiff } from "./syntaxGrammars";

type Kind = "context" | "added" | "removed";
type Line = { kind: Kind; text: string };

async function tokenize(language: Language, lines: Line[]): Promise<SyntaxLine[]> {
  const out: SyntaxLine[] = [];
  await tokenizeDiff(language, lines, (chunk) => out.push(...chunk));
  return out;
}

/** « keyword:const » : les parties colorées d'une ligne, dans l'ordre. */
function colored(text: string, spans: Spans | null): string[] {
  const out: string[] = [];
  for (let i = 0; i < (spans ?? []).length; i += 3)
    out.push(`${SYNTAX_KINDS[spans![i + 2]]}:${text.slice(spans![i], spans![i + 1])}`);
  return out;
}

const added = (code: string): Line[] =>
  code.split("\n").map((text) => ({ kind: "added" as const, text }));

/** Un extrait par langage, et ce qui doit y être coloré. */
const SAMPLES: Record<Language, [code: string, expected: string[], ink: string[]]> = {
  typescript: [
    'const n: number = 42; // c\nreturn go("x") && new Map();',
    [
      "keyword:const",
      "type:number",
      "number:42",
      "comment:// c",
      "keyword:return",
      "function:go",
      'string:"x"',
      "keyword:new",
    ],
    ["=", "&&", "n"],
  ],
  javascript: [
    "function go(x) { return `a${x + 1}b`; } /* c */",
    [
      "keyword:function",
      "function:go",
      "keyword:return",
      "string:`a",
      "number:1",
      "string:b`",
      "comment:/* c */",
    ],
    ["x", "+", "${", "}"],
  ],
  tsx: [
    'const a = <div className="x">{go(1)}</div>;',
    ["keyword:const", "type:div", 'string:"x"', "function:go", "number:1"],
    ["className"],
  ],
  jsx: [
    'const a = <Foo id="x" onClick={() => go()} />;',
    ["keyword:const", "type:Foo", 'string:"x"', "function:go"],
    ["=>", "id"],
  ],
  svelte: [
    '<script lang="ts">\n  let x: string = $state(1); // c\n</script>\n{#if x}<p class="a">{x}</p>{/if}\n<style lang="scss">\n  $a: 1px;\n  // d\n</style>',
    [
      "type:script",
      "keyword:let",
      "type:string",
      "number:1",
      "comment:// c",
      "keyword:if",
      "type:p",
      'string:"a"',
      "number:1px",
      "comment:// d",
    ],
    ["x", "$a"],
  ],
  vue: [
    '<template><p v-if="ok">{{ go(1) }}</p></template>\n<script setup lang="ts">\nconst x = "s"; // c\n</script>\n<style lang="scss">\n$a: 1px; // d\n</style>',
    [
      "type:template",
      "type:p",
      "function:go",
      "number:1",
      "keyword:const",
      'string:"s"',
      "comment:// c",
      "number:1px",
      "comment:// d",
    ],
    ["ok", "$a"],
  ],
  html: [
    '<a href="x">T</a><script>let a = 1;</script><!-- c -->',
    ["type:a", 'string:"x"', "keyword:let", "number:1", "comment:<!-- c -->"],
    ["href", "T"],
  ],
  css: [
    '@media print { p { color: #fff; width: calc(10px); content: "x"; } } /* c */',
    [
      "keyword:@media",
      "type:p",
      "type:color",
      "number:#fff",
      "function:calc",
      "number:10px",
      'string:"x"',
      "comment:/* c */",
    ],
    ["{", ":"],
  ],
  scss: [
    "@mixin m($b) { color: red; width: 1px; } // c",
    ["keyword:@mixin", "function:m", "type:color", "number:red", "number:1px", "comment:// c"],
    ["$b"],
  ],
  rust: [
    'pub fn go(&self) -> Option<u32> { let x = "a"; print(1) } // c',
    [
      "keyword:pub",
      "keyword:fn",
      "function:go",
      "keyword:self",
      "type:Option",
      "type:u32",
      "keyword:let",
      'string:"a"',
      "number:1",
      "comment:// c",
    ],
    ["&", "->", "x"],
  ],
  python: [
    'def go(x: int = 1) -> str:\n    return f"a {x}" if x is not None else len(x)  # c',
    [
      "keyword:def",
      "function:go",
      "type:int",
      "number:1",
      "type:str",
      "keyword:return",
      "keyword:if",
      "keyword:not",
      "number:None",
      "function:len",
      "comment:# c",
    ],
    ["x", "->"],
  ],
  go: [
    'func Go(x string) error { return fmt.Errorf("a", 1, nil) } // c',
    [
      "keyword:func",
      "function:Go",
      "type:string",
      "type:error",
      "keyword:return",
      "function:Errorf",
      'string:"a"',
      "number:1",
      "number:nil",
      "comment:// c",
    ],
    ["x"],
  ],
  java: [
    'import java.util.List;\npublic class Foo { private int n = 1; String go() { return this.call("a", null); } } // c',
    [
      "keyword:import",
      "keyword:public",
      "keyword:class",
      "type:Foo",
      "type:int",
      "number:1",
      "type:String",
      "function:go",
      "keyword:this",
      "function:call",
      'string:"a"',
      "number:null",
      "comment:// c",
    ],
    ["java", "util", "n"],
  ],
  kotlin: [
    'fun go(x: String): Int { val s = "a ${x} b"; return 1 } // c',
    [
      "keyword:fun",
      "function:go",
      "type:String",
      "type:Int",
      "keyword:val",
      "keyword:return",
      "number:1",
      "comment:// c",
    ],
    ["${x}"],
  ],
  swift: [
    'func go(x: String) -> Bool { let s = "a"; return self.call(1) } // c',
    [
      "keyword:func",
      "function:go",
      "type:String",
      "type:Bool",
      "keyword:let",
      'string:"a"',
      "keyword:return",
      "function:call",
      "number:1",
      "comment:// c",
    ],
    ["->"],
  ],
  c: [
    '#include <stdio.h>\nstatic int main(void) { char *s = "a"; return 1; } /* c */',
    [
      "keyword:#include",
      "string:<stdio.h>",
      "keyword:static",
      "type:int",
      "function:main",
      "type:char",
      'string:"a"',
      "keyword:return",
      "number:1",
      "comment:/* c */",
    ],
    ["*", "="],
  ],
  cpp: [
    'class Foo : public Bar { int go() { return this->call("a", 1); } }; // c',
    [
      "keyword:class",
      "type:Foo",
      "keyword:public",
      "type:Bar",
      "type:int",
      "keyword:return",
      "keyword:this",
      "function:call",
      'string:"a"',
      "number:1",
      "comment:// c",
    ],
    ["->"],
  ],
  csharp: [
    'public class Foo { public string Go(int x) { return this.Call($"a {x}", 1); } } // c',
    [
      "keyword:public",
      "keyword:class",
      "type:Foo",
      "type:string",
      "function:Go",
      "type:int",
      "keyword:return",
      "keyword:this",
      "function:Call",
      "number:1",
      "comment:// c",
    ],
    ["x", "{x}"],
  ],
  php: [
    "<p>Don't</p>\n<?php\n#[Attr]\nclass Foo { public function go(int $x) { return strlen(\"a\") + 1; } } // c\n?>\n<b>isn't</b>",
    [
      "type:p",
      "keyword:class",
      "type:Foo",
      "keyword:public",
      "keyword:function",
      "function:go",
      "type:int",
      "keyword:return",
      "function:strlen",
      'string:"a"',
      "number:1",
      "comment:// c",
      "type:b",
    ],
    ["Don't", "isn't", "$x", "Attr"],
  ],
  ruby: [
    'class Foo\n  def go(x)\n    puts "a #{x + 1}" if x\n  end\nend # c',
    [
      "keyword:class",
      "type:Foo",
      "keyword:def",
      "function:go",
      "function:puts",
      "number:1",
      "keyword:if",
      "keyword:end",
      "comment:# c",
    ],
    ["x"],
  ],
  sql: [
    "SELECT COUNT(id) FROM t WHERE x = 'a' AND n > 1; -- c",
    [
      "keyword:SELECT",
      "function:COUNT",
      "keyword:FROM",
      "keyword:WHERE",
      "string:'a'",
      "keyword:AND",
      "number:1",
      "comment:-- c",
    ],
    ["=", ">"],
  ],
  shellscript: [
    'if [ -f a ]; then echo "a $HOME"; fi # c\nfunction go() { return 1; }',
    [
      "keyword:if",
      "keyword:then",
      "function:echo",
      "keyword:fi",
      "comment:# c",
      "keyword:function",
      "function:go",
      "keyword:return",
      "number:1",
    ],
    ["$HOME"],
  ],
  powershell: [
    'function Get-Foo { if ($x -eq 1) { Write-Host "a" } } # c',
    [
      "keyword:function",
      "function:Get-Foo",
      "keyword:if",
      "keyword:-eq",
      "number:1",
      "function:Write-Host",
      'string:"a"',
      "comment:# c",
    ],
    ["$x"],
  ],
  json: [
    '{ "a": "b", "n": 1.5, "t": true }',
    ['type:"a"', 'string:"b"', "number:1.5", "number:true"],
    ["{"],
  ],
  yaml: ["a: b # c\nk: 12", ["type:a", "string:b", "comment:# c", "type:k", "number:12"], [":"]],
  toml: [
    '[a] # c\nx = "y"\nn = 1',
    ["type:a", "comment:# c", "type:x", 'string:"y"', "number:1"],
    ["="],
  ],
  xml: [
    '<a b="c">text</a><!-- d -->',
    ["type:a", 'string:"c"', "comment:<!-- d -->"],
    ["b", "text"],
  ],
  markdown: [
    "# Title\n\nText `code` [l](http://x)\n\n<!-- c -->",
    ["type:# Title", "string:`code`", "string:http://x", "comment:<!-- c -->"],
    ["Text"],
  ],
  docker: [
    'FROM node:20 AS b\n# c\nRUN echo "a"',
    ["keyword:FROM", "keyword:AS", "comment:# c", "keyword:RUN", 'string:"a"'],
    ["node:20"],
  ],
};

describe("tokenizeDiff", () => {
  it.each(LANGUAGES)("explorer-l-historique CA-73, CA-74: colors %s", async (language) => {
    const [code, expected, ink] = SAMPLES[language];
    const lines = added(code);
    // Une grammaire compte parfois l'espace qui précède un commentaire avec lui : sans effet à l'écran.
    const parts = (await tokenize(language, lines))
      .flatMap((line, i) => colored(lines[i].text, line.after))
      .map((part) => part.replace(/: +/, ":").trim());
    for (const part of expected) expect(parts).toContain(part);
    // Le reste du code garde la couleur `ink` : aucune partie colorée n'est ce texte seul.
    const texts = parts.map((part) => part.slice(part.indexOf(":") + 1));
    for (const text of ink) expect(texts).not.toContain(text);
  });

  it("explorer-l-historique CA-73: a comment and a regular expression keep one color", async () => {
    const [doc, regexp] = await tokenize(
      "typescript",
      added("/** @param {string} x d */\nf(/a+[b]/g);"),
    );
    expect(doc.after).toEqual([0, 26, SYNTAX_KINDS.indexOf("comment")]);
    expect(colored("f(/a+[b]/g);", regexp.after)).toEqual(["function:f", "string:/a+[b]/g"]);
  });

  it("explorer-l-historique CA-75: every line of a comment or a string on several lines has its color", async () => {
    const code = "/* one\n   two\n*/\nconst a = `x\n  1 y\n`;";
    const lines = added(code);
    const out = await tokenize("typescript", lines);
    expect(out.map((line, i) => colored(lines[i].text, line.after))).toEqual([
      ["comment:/* one"],
      ["comment:   two"],
      ["comment:*/"],
      ["keyword:const", "string:`x"],
      ["string:  1 y"],
      ["string:`"],
    ]);
  });

  it("explorer-l-historique CA-75: a comment opened on one side only colors the lines of that side", async () => {
    const lines: Line[] = [
      { kind: "context", text: "let a;" },
      { kind: "removed", text: "let b;" },
      { kind: "added", text: "/* b" },
      { kind: "context", text: "let c;" },
      { kind: "removed", text: "let d;" },
      { kind: "added", text: "let d; */" },
      { kind: "context", text: "let e;" },
    ];
    const out = await tokenize("typescript", lines);
    const sides = out.map((line, i) => [
      line.before && colored(lines[i].text, line.before),
      line.after && colored(lines[i].text, line.after),
    ]);
    expect(sides).toEqual([
      [["keyword:let"], ["keyword:let"]],
      [["keyword:let"], null],
      [null, ["comment:/* b"]],
      // Inchangée, mais dans un commentaire de la nouvelle version seulement.
      [["keyword:let"], ["comment:let c;"]],
      [["keyword:let"], null],
      [null, ["comment:let d; */"]],
      [["keyword:let"], ["keyword:let"]],
    ]);
  });

  it("explorer-l-historique CA-75: a comment closed on one side only", async () => {
    const lines: Line[] = [
      { kind: "context", text: "/* a" },
      { kind: "removed", text: "b */" },
      { kind: "added", text: "b" },
      { kind: "context", text: "let c; /* */" },
    ];
    const out = await tokenize("typescript", lines);
    expect(colored(lines[1].text, out[1].before)).toEqual(["comment:b */"]);
    expect(colored(lines[2].text, out[2].after)).toEqual(["comment:b"]);
    expect(colored(lines[3].text, out[3].before)).toEqual(["keyword:let", "comment:/* */"]);
    expect(colored(lines[3].text, out[3].after)).toEqual(["comment:let c; /* */"]);
  });

  it("explorer-l-historique CA-81: a line of more than 1 000 characters has no color, the next ones are still right", async () => {
    const long = `let a = 1; ${"x".repeat(990)}`;
    const opens = `${" ".repeat(1000)}/* open`;
    const lines = added([long.slice(0, 1000), long, opens, "still a comment"].join("\n"));
    const out = await tokenize("typescript", lines);
    expect(lines.map((l) => l.text.length)).toEqual([1000, 1001, 1007, 15]);
    expect(colored(lines[0].text, out[0].after)).toContain("keyword:let");
    expect(out[1].after).toEqual([]);
    expect(out[2].after).toEqual([]);
    expect(colored(lines[3].text, out[3].after)).toEqual(["comment:still a comment"]);
  });

  it("explorer-l-historique CA-78: sends the lines as they come, in order and all of them", async () => {
    const chunks: number[] = [];
    await tokenizeDiff("typescript", added(Array(1001).fill("let a;").join("\n")), (lines) =>
      chunks.push(lines.length),
    );
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.reduce((a, b) => a + b)).toBe(1001);
  });
});
