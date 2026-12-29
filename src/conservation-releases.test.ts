// S-113 : conservation des releases (script, workflow conservation.yml, docs/release.md).
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

type Rel = {
  id: number;
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  assets: { id: number; name: string }[];
};

const rel = (tag: string, extra: Partial<Rel> = {}): Rel => {
  const base = tag.replace(/\D/g, "") || "0";
  const id = Number(base.slice(0, 6) || 0);
  return {
    id,
    tag_name: tag,
    draft: false,
    prerelease: false,
    assets: ["dmg", "exe", "deb"].map((e, i) => ({ id: id * 10 + i, name: `Octogit_${tag}.${e}` })),
    ...extra,
  };
};

const run = (input: string, tag: string | null) =>
  spawnSync(
    "node",
    [join(root, "scripts/conservation-releases.mjs"), ...(tag === null ? [] : [tag])],
    {
      input,
      encoding: "utf8",
      env: { PATH: process.env.PATH },
    },
  );

type Out = { id: number; name: string; tag: string };
function purge(list: unknown, tag: string): Out[] {
  const r = run(JSON.stringify(list), tag);
  expect(r.status, r.stderr).toBe(0);
  return JSON.parse(r.stdout);
}
const tagsOf = (o: Out[]) => [...new Set(o.map((a) => a.tag))].sort();

describe("conservation : script", () => {
  it("6 stables : les assets des 2 plus anciennes sont rendus ; 4 stables : rien", () => {
    const six = ["v1.0.0", "v1.1.0", "v1.2.0", "v1.3.0", "v1.4.0", "v1.5.0"].map((t) => rel(t));
    const out = purge(six, "v1.5.0");
    expect(tagsOf(out)).toEqual(["v1.0.0", "v1.1.0"]);
    expect(out).toHaveLength(6);
    expect(purge(six.slice(2), "v1.5.0")).toEqual([]);
  });

  it("ordre par numéro : 1.10.0 après 1.9.0 ; seuls des assets sont rendus", () => {
    const list = ["v1.8.0", "v1.9.0", "v1.10.0", "v1.11.0", "v1.7.0", "v1.6.0"].map((t) => rel(t));
    const out = purge(list, "v1.11.0");
    expect(tagsOf(out)).toEqual(["v1.6.0", "v1.7.0"]);
    expect(out.some((a) => a.tag === "v1.10.0")).toBe(false);
    for (const a of out) expect(Object.keys(a).sort()).toEqual(["id", "name", "tag"]);
    const ids = new Set(list.map((r) => r.id));
    expect(out.every((a) => !ids.has(a.id))).toBe(true);
  });

  it("release promue qui n'est pas le plus grand numéro : gardée, comptée avec les 3 plus récentes des autres", () => {
    const list = ["v1.0.0", "v1.1.0", "v1.2.0", "v1.3.0", "v1.4.0"].map((t) => rel(t));
    const out = purge(list, "v1.1.0");
    expect(tagsOf(out)).toEqual(["v1.0.0"]);
    expect(out.some((a) => a.tag === "v1.1.0")).toBe(false);
    const out2 = purge([...list, rel("v1.5.0")], "v1.0.0");
    expect(tagsOf(out2)).toEqual(["v1.1.0", "v1.2.0"]);
  });

  it("pré-version, brouillon et tag non conforme : ni comptés ni touchés", () => {
    const list = [
      ...["v1.0.0", "v1.1.0", "v1.2.0", "v1.3.0", "v1.4.0"].map((t) => rel(t)),
      rel("v9.0.0", { prerelease: true }),
      rel("v9.1.0", { draft: true }),
      rel("v8.0.0-rc.1"),
      rel("nightly"),
      rel("1.9.0"),
    ];
    const out = purge(list, "v1.4.0");
    expect(tagsOf(out)).toEqual(["v1.0.0"]);
  });

  it("CA-15 : release repassée en pré-version ou retirée, les stables se comptent sans elle", () => {
    const base = ["v1.0.0", "v1.1.0", "v1.2.0", "v1.3.0", "v1.4.0"].map((t) => rel(t));
    const withIt = [...base, rel("v1.5.0")];
    // avec elle, 1.4.0 compte parmi les gardées et 1.1.0 est aussi purgée
    expect(tagsOf(purge(withIt, "v1.4.0"))).toEqual(["v1.0.0", "v1.1.0"]);
    const demoted = [...base, rel("v1.5.0", { prerelease: true })];
    expect(purge(demoted, "v1.4.0")).toHaveLength(3); // v1.0.0 seulement
    expect(tagsOf(purge(demoted, "v1.4.0"))).toEqual(["v1.0.0"]);
    // absente de la liste : même résultat
    expect(purge(base, "v1.4.0")).toEqual(purge(demoted, "v1.4.0"));
    // avec elle (stable) : 1.0.0 et 1.1.0 sont purgées si la promue est 1.5.0
    expect(tagsOf(purge(withIt, "v1.5.0"))).toEqual(["v1.0.0", "v1.1.0"]);
  });

  it("accepte la sortie paginée (tableau de pages)", () => {
    const six = ["v1.0.0", "v1.1.0", "v1.2.0", "v1.3.0", "v1.4.0", "v1.5.0"].map((t) => rel(t));
    expect(tagsOf(purge([six.slice(0, 3), six.slice(3)], "v1.5.0"))).toEqual(["v1.0.0", "v1.1.0"]);
  });

  it.each([
    ["liste vide", "[]", "v1.0.0"],
    ["JSON invalide", "{pas du json", "v1.0.0"],
    ["objet au lieu d'une liste", "{}", "v1.0.0"],
    [
      "aucune stable",
      JSON.stringify([rel("v1.0.0", { prerelease: true }), rel("v1.1.0", { draft: true })]),
      "v1.0.0",
    ],
    ["version courante absente", JSON.stringify([rel("v1.0.0")]), "v2.0.0"],
    [
      "version courante en pré-version",
      JSON.stringify([rel("v1.0.0"), rel("v1.1.0", { prerelease: true })]),
      "v1.1.0",
    ],
    ["tag courant invalide", JSON.stringify([rel("v1.0.0")]), "1.0.0"],
  ])("sécurité : %s, rien rendu, code d'erreur", (_n, input, tag) => {
    const r = run(input, tag);
    expect(r.status).not.toBe(0);
    expect(r.stdout).toBe("");
  });

  it("sans tag en argument : erreur", () => {
    expect(run("[]", null).status).not.toBe(0);
  });

  it("release sans asset : rien (idempotence)", () => {
    const list = ["v1.0.0", "v1.1.0", "v1.2.0", "v1.3.0", "v1.4.0"].map((t) =>
      rel(t, t === "v1.0.0" ? { assets: [] } : {}),
    );
    expect(purge(list, "v1.4.0")).toEqual([]);
  });
});

describe("conservation : workflow", () => {
  const wf = read(".github/workflows/conservation.yml");

  it("déclenché par release published et released, ou appelé avec un tag, rien d'autre", () => {
    const m = wf.match(/^on:\n {2}release:\n {4}types: \[([^\]]*)\]\n {2}workflow_call:\n/m);
    expect(m).not.toBeNull();
    const types = m![1]
      .split(",")
      .map((t) => t.trim())
      .sort();
    expect(types).toEqual(["published", "released"]);
    expect(wf).not.toMatch(/^ {2}(push|schedule|workflow_dispatch|pull_request):/m);
    expect(wf).not.toMatch(/tags:/);
    expect(wf).toContain("TAG: ${{ inputs.tag || github.event.release.tag_name }}");
  });

  it("garde qui écarte pré-version et brouillon", () => {
    expect(wf).toMatch(/if: .*!github\.event\.release\.prerelease/);
    expect(wf).toMatch(/if: .*!github\.event\.release\.draft/);
  });

  it("runs sérialisés : concurrency sans annulation", () => {
    expect(wf).toMatch(/^concurrency:\n {2}group: conservation\n {2}cancel-in-progress: false\n/m);
  });

  it("aucune autre permission que contents: write", () => {
    const perms = [...wf.matchAll(/^\s*permissions:\n((?:\s+\S+: \S+\n)+)/gm)].map((m) =>
      m[1].trim(),
    );
    expect(perms).toEqual(["contents: write"]);
  });

  it("aucune action tierce", () => {
    const uses = [...wf.matchAll(/uses: (\S+)/g)].map((m) => m[1]);
    expect(uses.length).toBeGreaterThan(0);
    for (const u of uses) expect(u).toMatch(/^actions\//);
  });

  it("ne supprime que des assets", () => {
    const deletes = [...wf.matchAll(/-X DELETE (\S+)/g)].map((m) => m[1]);
    expect(deletes).toHaveLength(1);
    expect(deletes[0]).toContain("/releases/assets/");
    expect(wf).not.toMatch(/gh release delete|git push|git tag|--cleanup-tag/);
    expect(wf).not.toMatch(/releases\/\$(\{)?(id|release)/);
  });

  it("release.yml ne contient aucune étape de purge", () => {
    const rl = read(".github/workflows/release.yml");
    expect(rl).not.toMatch(/DELETE|conservation|releases\/assets|gh release delete/);
  });
});

describe("conservation : docs/release.md", () => {
  const readme = read("docs/release.md");

  it("procédure de retrait, règle de conservation, purge à la promotion", () => {
    expect(readme).toMatch(/Withdrawing a faulty release/);
    expect(readme).toMatch(/Delete/);
    // Une version retirée en pre-release serait promue de nouveau : seule la suppression reste.
    const withdrawing = readme.split("## Withdrawing a faulty release")[1].split("\n## ")[0];
    expect(withdrawing).toMatch(/Keep the tag/);
    expect(withdrawing).toMatch(/Do not tick "Set as a pre-release"/);
    expect(readme).toMatch(/3 previous/);
    expect(readme).toMatch(/on promotion to stable/);
    expect(readme).toMatch(/conservation\.yml/);
    expect(readme).toMatch(/conservation-releases\.mjs/);
  });
});
