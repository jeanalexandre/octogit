// Préparer une version, publier sa pre-release, la passer en stable : scripts et promotion.yml.
// `release:prepare` tourne sur un vrai dépôt temporaire, avec un faux `gh` : rien n'appelle GitHub.
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const work = mkdtempSync(join(tmpdir(), "octogit-flow-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));
let n = 0;

const bin = join(work, "bin");
mkdirSync(bin);
writeFileSync(
  join(bin, "gh"),
  `#!/bin/sh
if [ "$1" = release ]; then cat "$FAKE_RELEASES"; exit 0; fi
if [ "$1 $2" = "pr list" ]; then cat "$FAKE_PRS"; exit 0; fi
if [ "$1" = api ] || [ "$1 $2" = "pr merge" ]; then
  if [ -n "$FAKE_MERGE_FAILS" ]; then echo "merge refused" >&2; exit 1; fi
  echo "$*" >> "$FAKE_CALLS"; exit 0
fi
if [ -n "$FAKE_PR_FAILS" ]; then echo "pr refused" >&2; exit 1; fi
printf '%s\\n' "$@" > "$FAKE_PR"
echo https://example.test/pull/1
`,
);
chmodSync(join(bin, "gh"), 0o755);

const gitEnv = {
  PATH: `${bin}${delimiter}${process.env.PATH}`,
  HOME: work,
  TMPDIR: work,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.test",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.test",
};

function git(cwd: string, ...args: string[]): string {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnv });
  expect(r.status, `git ${args.join(" ")} : ${r.stderr}`).toBe(0);
  return r.stdout.trim();
}

const CHANGELOG = "# Changelog\n\nIntro.\n\n## Unreleased\n\n- nouveau\n\n## 0.2.0\n\n- ancien\n";

type Setup = {
  commits?: string[];
  tag?: string;
  changelog?: string;
  stable?: string[];
  prFails?: boolean;
  mergeFails?: boolean;
};

type OpenPr = { headRefName: string; isCrossRepository?: boolean };

/** Dépôt dont `main` porte `tag`, puis `commits` ; clone de travail sur une autre branche. */
function setup({
  commits = [],
  tag = "v0.2.0",
  changelog = CHANGELOG,
  stable = ["v0.2.0"],
  prFails = false,
  mergeFails = false,
}: Setup) {
  const dir = join(work, `flow-${n++}`);
  const origin = join(dir, "origin.git");
  const clone = join(dir, "clone");
  mkdirSync(clone, { recursive: true });
  git(dir, "init", "-q", "--bare", origin);
  git(clone, "init", "-q", "-b", "main");
  git(clone, "remote", "add", "origin", origin);
  writeFileSync(join(clone, "CHANGELOG.md"), changelog);
  writeFileSync(join(clone, "code.txt"), "code\n");
  git(clone, "add", ".");
  git(clone, "commit", "-qm", "chore: start");
  git(clone, "tag", tag);
  for (const message of commits) git(clone, "commit", "-q", "--allow-empty", "-m", message);
  git(clone, "push", "-q", "--tags", "origin", "main");
  git(clone, "switch", "-qc", "work");

  const releases = join(dir, "releases.json");
  const pr = join(dir, "pr.txt");
  writeFileSync(
    releases,
    JSON.stringify([
      ...stable.map((tagName) => ({ tagName, isDraft: false, isPrerelease: false })),
      { tagName: "v0.3.0", isDraft: false, isPrerelease: true },
    ]),
  );
  const prs = join(dir, "prs.json");
  const openPrs = (...list: OpenPr[]) =>
    writeFileSync(
      prs,
      JSON.stringify(
        list.map((p, i) => ({
          number: i + 7,
          url: `https://example.test/pull/${i + 7}`,
          isCrossRepository: false,
          ...p,
        })),
      ),
    );
  openPrs();
  const callsFile = join(dir, "calls.txt");
  writeFileSync(callsFile, "");
  const calls = () => readFileSync(callsFile, "utf8");
  /** Un commit de plus sur `main`, poussé par quelqu'un d'autre. */
  const advance = (message: string, text?: string) => {
    git(clone, "switch", "-q", "main");
    if (text !== undefined) writeFileSync(join(clone, "CHANGELOG.md"), text);
    git(clone, "commit", "-qa", "--allow-empty", "-m", message);
    git(clone, "push", "-q", "origin", "main");
    git(clone, "switch", "-q", "work");
  };
  const prepare = (...args: string[]) =>
    spawnSync("node", [join(root, "scripts/release-prepare.mjs"), ...args], {
      cwd: clone,
      encoding: "utf8",
      env: {
        ...gitEnv,
        FAKE_RELEASES: releases,
        FAKE_PR: pr,
        FAKE_PRS: prs,
        FAKE_CALLS: callsFile,
        ...(mergeFails ? { FAKE_MERGE_FAILS: "1" } : {}),
        ...(prFails ? { FAKE_PR_FAILS: "1" } : {}),
      },
    });
  const branches = () =>
    git(origin, "for-each-ref", "--format=%(refname:short)", "refs/heads/release").split("\n");
  return { origin, clone, pr, prepare, branches, openPrs, calls, advance };
}

// Windows ne lance pas le faux `gh` (script sh) et trouverait le vrai : ces tests y sont sautés.
const describePrepare = describe.skipIf(process.platform === "win32");

describePrepare("release:prepare : numéro de version", () => {
  it.each([
    ["v0.2.0", ["fix: a", "docs: b"], "v0.2.1"],
    ["v0.2.0", ["fix: a", "feat(ui): b", "chore: c"], "v0.3.0"],
    ["v0.2.0", ["feat!: a"], "v0.3.0"],
    ["v0.2.0", ["fix!: a"], "v0.3.0"],
    ["v0.2.0", ["refactor(git)!: a"], "v0.3.0"],
    ["v0.2.0", ["chore: a\n\nBREAKING CHANGE: b"], "v0.3.0"],
    ["v1.4.2", ["fix(git)!: a"], "v2.0.0"],
    ["v1.4.2", ["refactor: a\n\nBREAKING CHANGE: b"], "v2.0.0"],
    ["v1.9.0", ["feat: a"], "v1.10.0"],
  ])("CA-17 : depuis %s, %j donne %s", (tag, commits, expected) => {
    const repo = setup({ tag, commits, stable: ["v0.2.0"] });
    const r = repo.prepare();
    expect(r.status, r.stderr).toBe(0);
    expect(repo.branches()).toEqual([`release/${expected}`]);
  });

  it("CA-17 : sans rupture, feat ni fix, s'arrête et ne pousse rien", () => {
    const repo = setup({ commits: ["docs: feat: a", "chore: b"] });
    const r = repo.prepare();
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/aucune version à préparer/);
    expect(repo.branches()).toEqual([""]);
  });

  it("CA-17 : un argument force la version", () => {
    const repo = setup({ commits: ["docs: a"] });
    expect(repo.prepare("1.0.0").status).toBe(0);
    expect(repo.branches()).toEqual(["release/v1.0.0"]);
  });

  it.each(["0.2.0", "0.1.9", "1.0", "v1.0.0", "minor", "0.03.0", "01.0.0", "1.0.00"])(
    "CA-17 : refuse %s",
    (version) => {
      const repo = setup({ commits: ["feat: a"] });
      expect(repo.prepare(version).status).toBe(1);
      expect(repo.branches()).toEqual([""]);
    },
  );
});

describePrepare("release:prepare : changelog et PR", () => {
  it("CA-18 : renomme Unreleased, en rouvre une vide et ouvre la PR vers main", () => {
    const repo = setup({ commits: ["feat: a"] });
    expect(repo.prepare().status).toBe(0);
    expect(git(repo.origin, "show", "release/v0.3.0:CHANGELOG.md")).toBe(
      "# Changelog\n\nIntro.\n\n## Unreleased\n\n## 0.3.0\n\n- nouveau\n\n## 0.2.0\n\n- ancien",
    );
    expect(git(repo.origin, "diff", "--name-only", "main", "release/v0.3.0")).toBe("CHANGELOG.md");
    const args = readFileSync(repo.pr, "utf8");
    expect(args).toMatch(/--base\nmain\n--head\nrelease\/v0\.3\.0\n/);
  });

  it("CA-18 : refuse une section Unreleased vide", () => {
    const changelog = "# Changelog\n\n## Unreleased\n\n## 0.2.0\n\n- ancien\n";
    const repo = setup({ commits: ["feat: a"], changelog });
    const r = repo.prepare();
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/vide/);
    expect(repo.branches()).toEqual([""]);
  });

  it("CA-18 : reprend les entrées d'une version jamais passée en stable", () => {
    const changelog =
      "# Changelog\n\n## Unreleased\n\n- correctif\n\n## 0.3.0\n\n- nouveau\n\n## 0.2.0\n\n- ancien\n";
    const repo = setup({ commits: ["fix: a"], tag: "v0.3.0", changelog });
    expect(repo.prepare().status).toBe(0);
    expect(git(repo.origin, "show", "release/v0.3.1:CHANGELOG.md")).toBe(
      "# Changelog\n\n## Unreleased\n\n## 0.3.1\n\n- correctif\n- nouveau\n\n## 0.2.0\n\n- ancien",
    );
  });

  it("refuse tant que la version précédente, déjà sur main, n'est pas publiée", () => {
    const changelog = CHANGELOG.replace("## 0.2.0", "## 0.3.0\n\n- x\n\n## 0.2.0");
    const repo = setup({ commits: ["feat: a"], changelog });
    const r = repo.prepare();
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/v0\.3\.0 est déjà préparée/);
  });

  it("CA-19 : ne touche ni à la branche courante, ni à l'index, ni aux fichiers", () => {
    const repo = setup({ commits: ["feat: a"] });
    writeFileSync(join(repo.clone, "code.txt"), "en cours\n");
    writeFileSync(join(repo.clone, "CHANGELOG.md"), "brouillon\n");
    git(repo.clone, "add", "code.txt");
    const state = () => [
      git(repo.clone, "status", "--porcelain=v2", "--branch"),
      git(repo.clone, "diff"),
      git(repo.clone, "branch"),
    ];
    const before = state();
    expect(repo.prepare().status).toBe(0);
    expect(state()).toEqual(before);
  });

  it("CA-19 : part de origin/main à jour, même si le clone est en retard", () => {
    const repo = setup({ commits: ["fix: a"] });
    const other = join(repo.clone, "..", "other");
    git(work, "clone", "-q", "-b", "main", repo.origin, other);
    git(other, "commit", "-q", "--allow-empty", "-m", "feat: b");
    git(other, "push", "-q", "origin", "main");
    expect(repo.prepare().status).toBe(0);
    expect(repo.branches()).toEqual(["release/v0.3.0"]);
  });

  it("si la PR échoue, dit que la branche est déjà poussée", () => {
    const r = setup({ commits: ["feat: a"], prFails: true }).prepare();
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/pr refused[\s\S]*release\/v0\.3\.0 est poussée/);
  });
});

describePrepare("release:prepare : depuis GitHub Actions", () => {
  const changelogOf = (repo: ReturnType<typeof setup>) =>
    git(repo.origin, "show", "release/next:CHANGELOG.md");
  const subject = (repo: ReturnType<typeof setup>) =>
    git(repo.origin, "log", "-1", "--format=%s", "release/next");

  it("CA-33 : --auto ouvre la PR et active l'auto-merge sur elle seule", () => {
    const repo = setup({ commits: ["feat: a"] });
    const r = repo.prepare("--auto");
    expect(r.status, r.stderr).toBe(0);
    expect(repo.branches()).toEqual(["release/next"]);
    expect(readFileSync(repo.pr, "utf8")).toMatch(/--head\nrelease\/next\n/);
    expect(repo.calls()).toBe("pr merge --auto --merge https://example.test/pull/1\n");
  });

  it("CA-33 : --auto accepte une version forcée, et refuse une version invalide", () => {
    const repo = setup({ commits: ["docs: a"] });
    expect(repo.prepare("--auto", "1.0").status).toBe(1);
    expect(repo.prepare("--auto", "--update").status).toBe(1);
    expect(repo.branches()).toEqual([""]);
    expect(repo.prepare("--auto", "1.0.0").status).toBe(0);
    expect(subject(repo)).toBe("chore(release): prepare v1.0.0");
  });

  it("CA-33 : --auto remplace la branche laissée par une PR fermée", () => {
    const repo = setup({ commits: ["fix: a"] });
    expect(repo.prepare("--auto").status).toBe(0);
    repo.advance("feat: b");
    const r = repo.prepare("--auto");
    expect(r.status, r.stderr).toBe(0);
    expect(subject(repo)).toBe("chore(release): prepare v0.3.0");
  });

  it("CA-33 : si l'auto-merge échoue, dit que la PR est ouverte", () => {
    const r = setup({ commits: ["feat: a"], mergeFails: true }).prepare("--auto");
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/merge refused[\s\S]*https:\/\/example\.test\/pull\/1/);
  });

  it("CA-33 : en local, sans --auto, l'auto-merge reste inactif", () => {
    const repo = setup({ commits: ["feat: a"] });
    expect(repo.prepare().status).toBe(0);
    expect(repo.calls()).toBe("");
  });

  it.each([[["--auto"]], [[]]])("CA-35 : %j refuse si une PR de version est ouverte", (args) => {
    for (const headRefName of ["release/next", "release/v0.3.0"]) {
      const repo = setup({ commits: ["feat: a"] });
      repo.openPrs({ headRefName: "issue/1" }, { headRefName });
      const r = repo.prepare(...args);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("https://example.test/pull/8");
      expect(repo.branches()).toEqual([""]);
    }
  });

  it("CA-35 : une PR ordinaire ou venue d'un fork ne bloque pas", () => {
    const repo = setup({ commits: ["feat: a"] });
    repo.openPrs({ headRefName: "issue/1" }, { headRefName: "release/x", isCrossRepository: true });
    expect(repo.prepare("--auto").status).toBe(0);
  });

  it("CA-34 : --update refait la PR depuis main, entrées et numéro compris", () => {
    const repo = setup({ commits: ["fix: a"] });
    expect(repo.prepare("--auto").status).toBe(0);
    expect(subject(repo)).toBe("chore(release): prepare v0.2.1");
    repo.openPrs({ headRefName: "release/next" });
    repo.advance("feat: b", CHANGELOG.replace("- nouveau", "- arrivé après\n- nouveau"));

    const r = repo.prepare("--update");
    expect(r.status, r.stderr).toBe(0);
    expect(subject(repo)).toBe("chore(release): prepare v0.3.0");
    expect(changelogOf(repo)).toContain(
      "## Unreleased\n\n## 0.3.0\n\n- arrivé après\n- nouveau\n\n## 0.2.0",
    );
    expect(git(repo.origin, "rev-parse", "release/next^")).toBe(
      git(repo.origin, "rev-parse", "main"),
    );
    expect(repo.calls()).toMatch(/api --method PATCH \S+\/pulls\/7 .*prepare v0\.3\.0/);
  });

  it("CA-34 : --update garde une version forcée, même deux fois de suite", () => {
    const repo = setup({ commits: ["fix: a"] });
    expect(repo.prepare("--auto", "1.0.0").status).toBe(0);
    repo.openPrs({ headRefName: "release/next" });
    for (const message of ["feat: b", "feat: c"]) {
      repo.advance(message);
      expect(repo.prepare("--update").status).toBe(0);
      expect(subject(repo)).toBe("chore(release): prepare v1.0.0");
    }
  });

  it("CA-34 : --update ne fait rien sans PR de la branche, ou si elle est à jour", () => {
    const repo = setup({ commits: ["fix: a"] });
    repo.openPrs({ headRefName: "release/v0.2.1" });
    expect(repo.prepare("--update").status).toBe(0);
    expect(repo.branches()).toEqual([""]);

    repo.openPrs();
    expect(repo.prepare("--auto").status).toBe(0);
    repo.openPrs({ headRefName: "release/next" });
    const before = git(repo.origin, "rev-parse", "release/next");
    expect(repo.prepare("--update").status).toBe(0);
    expect(git(repo.origin, "rev-parse", "release/next")).toBe(before);
  });
});

describe("workflows de préparation", () => {
  const read = (name: string) => readFileSync(join(root, ".github/workflows", name), "utf8");
  const prepareYml = read("prepare-release.yml");
  const updateYml = read("update-release.yml");
  const trigger = (yml: string) =>
    yml.slice(yml.indexOf("\non:"), yml.indexOf("\npermissions:")).trim();

  it("CA-33 : prepare-release se lance à la main seulement, depuis main seulement", () => {
    expect(trigger(prepareYml)).toMatch(
      /^on:\n {2}workflow_dispatch:\n {4}inputs:\n {6}version:\n/,
    );
    expect(trigger(prepareYml)).not.toMatch(/^ {2}(?!workflow_dispatch)\S/m);
    expect(prepareYml).toMatch(/required: false/);
    expect(prepareYml).toMatch(/^ {4}if: github\.ref == 'refs\/heads\/main'$/m);
  });

  it("CA-33 : la version passe par une variable d'environnement, jamais dans le shell", () => {
    expect(prepareYml.match(/\$\{\{ inputs\.version \}\}/g)).toHaveLength(1);
    expect(prepareYml).toMatch(/^ {10}VERSION: \$\{\{ inputs\.version \}\}$/m);
    expect(prepareYml).toContain('--auto ${VERSION:+"$VERSION"}');
  });

  it("CA-34 : update-release se lance à chaque push sur main, et seulement là", () => {
    expect(trigger(updateYml)).toBe("on:\n  push:\n    branches: [main]");
    expect(updateYml).toContain("scripts/release-prepare.mjs --update");
  });

  it("CA-34 : update-release ne demande le jeton de l'App que si une PR est ouverte", () => {
    const steps = updateYml.split(/\n {6}- /).slice(1);
    const afterLookup = steps.slice(steps.findIndex((s) => s.includes("id: open")) + 1);
    expect(afterLookup.length).toBeGreaterThan(0);
    for (const step of afterLookup) expect(step).toContain("if: steps.open.outputs.pr != ''");
  });

  it.each([
    ["prepare-release.yml", prepareYml],
    ["update-release.yml", updateYml],
  ])("%s : droits, file commune, jeton de l'App, résumé, aucune action tierce", (_, yml) => {
    expect(yml).toMatch(/^permissions:\n {2}contents: read\n/m);
    expect(yml).not.toMatch(/^ *(contents|pull-requests): write/m);
    // File partagée : une mise à jour ne peut pas croiser une préparation, ni être annulée.
    expect(yml).toMatch(
      /^concurrency:\n {2}group: prepare-release\n {2}cancel-in-progress: false\n {2}queue: max\n/m,
    );
    for (const [, uses] of yml.matchAll(/uses: (\S+)/g)) expect(uses).toMatch(/^actions\//);
    expect(yml).toContain("persist-credentials: false");
    expect(yml).toContain("fetch-depth: 0");
    expect(yml).toMatch(/environment:\n {6}name: release\n {6}deployment: false/);
    expect(yml).toContain("permission-contents: write");
    expect(yml).toContain("permission-pull-requests: write");
    const run = yml.slice(yml.indexOf("GH_TOKEN: ${{ steps.app.outputs.token }}"));
    expect(run).not.toContain("GITHUB_TOKEN");
    expect(run).toContain('2>&1 | tee -a "$GITHUB_STEP_SUMMARY"');
    expect(yml).toMatch(/defaults:\n {2}run:\n {4}shell: bash/);
    // Aucune expression dans le corps d'un script : seulement dans env, with et if.
    for (const [, script] of yml.matchAll(/run: \|\n((?: {10}.*\n?)+)/g))
      expect(script).not.toContain("${{");
  });
});

describe("pending-release : version à publier", () => {
  const pending = (tags: string[], changelog = CHANGELOG) => {
    const file = join(work, `pending-${n++}.md`);
    writeFileSync(file, changelog);
    const input = tags.map((t) => `0123abc\trefs/tags/${t}\n`).join("");
    const r = spawnSync("node", [join(root, "scripts/pending-release.mjs"), "--file", file], {
      input,
      encoding: "utf8",
    });
    expect(r.status, r.stderr).toBe(0);
    return r.stdout.trim();
  };

  it("CA-20 : rend la dernière version du changelog si elle n'a pas de tag", () => {
    expect(pending(["ksm-archive", "v0.1.0"])).toBe("v0.2.0");
    expect(pending([])).toBe("v0.2.0");
  });

  it("CA-20 : ne rend rien si le tag existe, ou si un tag plus haut existe", () => {
    expect(pending(["v0.1.0", "v0.2.0"])).toBe("");
    expect(pending(["v0.10.0"])).toBe("");
    expect(pending([], "# Changelog\n\n## Unreleased\n\n- a\n")).toBe("");
  });
});

describe("release-to-promote : pre-release à passer en stable", () => {
  type Kind = "stable" | "pre" | "draft";
  const promote = (releases: Record<string, Kind>, contained: string[]) => {
    const file = join(work, `contained-${n++}.txt`);
    writeFileSync(file, contained.join("\n"));
    const pages = Object.entries(releases).map(([tag_name, kind]) => [
      { tag_name, draft: kind === "draft", prerelease: kind !== "stable" },
    ]);
    const r = spawnSync("node", [join(root, "scripts/release-to-promote.mjs"), file], {
      input: JSON.stringify(pages),
      encoding: "utf8",
    });
    expect(r.status, r.stderr).toBe(0);
    return r.stdout.trim();
  };

  it("CA-21 : la plus haute contenue dans production, par numéro", () => {
    const releases = { "v0.8.0": "stable", "v0.9.0": "pre", "v0.10.0": "pre" } as const;
    expect(promote(releases, ["v0.8.0", "v0.9.0", "v0.10.0"])).toBe("v0.10.0");
    expect(promote(releases, ["v0.8.0", "v0.9.0"])).toBe("v0.9.0");
  });

  it("CA-22 : rien si absente de production, inférieure à la stable, ou brouillon", () => {
    expect(promote({ "v0.2.0": "stable", "v0.3.0": "pre" }, ["v0.2.0"])).toBe("");
    expect(promote({ "v0.3.0": "stable", "v0.2.9": "pre" }, ["v0.2.9", "v0.3.0"])).toBe("");
    expect(promote({ "v0.2.0": "stable", "v0.3.0": "draft" }, ["v0.2.0", "v0.3.0"])).toBe("");
    expect(promote({}, [])).toBe("");
  });

  it("une liste illisible échoue au lieu de passer pour vide", () => {
    const file = join(work, "contained-invalid.txt");
    writeFileSync(file, "");
    const r = spawnSync("node", [join(root, "scripts/release-to-promote.mjs"), file], {
      input: "{oups",
      encoding: "utf8",
    });
    expect(r.status).toBe(1);
  });
});

describe("promotion : .github/workflows/promotion.yml", () => {
  const yml = readFileSync(join(root, ".github/workflows/promotion.yml"), "utf8");

  it("CA-21 : se déclenche par un push sur production seulement", () => {
    const on = yml.slice(yml.indexOf("\non:"), yml.indexOf("\npermissions:"));
    expect(on.trim()).toBe("on:\n  push:\n    branches: [production]");
  });

  it("CA-21 : passe la pre-release en stable et latest, sans rien construire", () => {
    expect(yml).toContain('gh release edit "$TAG" --prerelease=false --latest');
    expect(yml).not.toMatch(/tauri|gh release create|git push|upload/);
  });

  it("CA-21 : appelle la purge avec le tag promu, après la promotion", () => {
    const purge = yml.slice(yml.indexOf("\n  purge:"));
    expect(purge).toMatch(/needs: promote\n {4}if: needs\.promote\.outputs\.tag != ''/);
    expect(purge).toContain("uses: ./.github/workflows/conservation.yml");
    expect(purge).toContain("tag: ${{ needs.promote.outputs.tag }}");
  });

  it("CA-22 : sans pre-release, saute la promotion et le dit", () => {
    expect(yml).toMatch(/if: steps\.choice\.outputs\.tag != ''/);
    expect(yml).toMatch(/Aucune pre-release à promouvoir\.}" >> "\$GITHUB_STEP_SUMMARY"/);
  });

  it("lecture seule par défaut, un run à la fois, aucune action tierce, aucun jeton gardé", () => {
    expect(yml).toMatch(/^permissions:\n {2}contents: read\n/m);
    expect(yml).toMatch(/^concurrency:\n {2}group: promotion\n {2}cancel-in-progress: false\n/m);
    for (const [, uses] of yml.matchAll(/uses: (\S+)/g)) expect(uses).toMatch(/^(actions|\.)\//);
    expect(yml).toContain("persist-credentials: false");
  });
});
