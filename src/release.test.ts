// S-111 : workflow de release, scripts de version, de changelog et de notes.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const work = mkdtempSync(join(tmpdir(), "octogit-release-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));

const node = (script: string, args: string[]) =>
  spawnSync("node", [join(root, "scripts", script), ...args], {
    encoding: "utf8",
    env: { PATH: process.env.PATH },
  });

const read = (rel: string) => readFileSync(join(root, rel), "utf8");

let n = 0;
/** Copies temporaires de tauri.conf.json et Cargo.toml dans un faux repo. */
function fakeRepo(): string {
  const dir = join(work, `repo-${n++}`);
  mkdirSync(join(dir, "src-tauri"), { recursive: true });
  writeFileSync(join(dir, "src-tauri/tauri.conf.json"), read("src-tauri/tauri.conf.json"));
  writeFileSync(join(dir, "Cargo.toml"), read("Cargo.toml"));
  return dir;
}

describe("release : script de version", () => {
  it("v1.3.0 écrit 1.3.0 dans tauri.conf.json et dans [workspace.package]", () => {
    const dir = fakeRepo();
    const run = node("set-version.mjs", ["v1.3.0", "--root", dir]);
    expect(run.status).toBe(0);
    const conf = JSON.parse(readFileSync(join(dir, "src-tauri/tauri.conf.json"), "utf8"));
    expect(conf.version).toBe("1.3.0");
    const cargo = readFileSync(join(dir, "Cargo.toml"), "utf8");
    expect(cargo).toMatch(/\[workspace\.package\]\nversion = "1\.3\.0"/);
    // le reste des fichiers est intact
    expect(conf.productName).toBe("Octogit");
    expect(cargo).toContain('members = ["crates/git"');
  });

  it.each(["1.3", "v1.3.0-rc.1", "1.3.0", "", "v1.3.0.1", "vx.y.z"])(
    "refuse le tag %j sans rien écrire",
    (tag) => {
      const dir = fakeRepo();
      const run = node("set-version.mjs", [tag, "--root", dir]);
      expect(run.status).not.toBe(0);
      expect(run.stderr).toMatch(/vX\.Y\.Z/);
      expect(readFileSync(join(dir, "src-tauri/tauri.conf.json"), "utf8")).toBe(
        read("src-tauri/tauri.conf.json"),
      );
      expect(readFileSync(join(dir, "Cargo.toml"), "utf8")).toBe(read("Cargo.toml"));
    },
  );

  it("sans argument, refuse", () => {
    expect(node("set-version.mjs", []).status).not.toBe(0);
  });

  it("les deux fichiers du repo valent 0.0.0 sans tag", () => {
    expect(JSON.parse(read("src-tauri/tauri.conf.json")).version).toBe("0.0.0");
    expect(read("Cargo.toml")).toMatch(/\[workspace\.package\]\nversion = "0\.0\.0"/);
  });
});

const changelog = (body: string) => {
  const file = join(work, `changelog-${n++}.md`);
  writeFileSync(file, body);
  return file;
};

describe("release : extraction du changelog", () => {
  const full = [
    "# Changelog",
    "",
    "## Unreleased",
    "",
    "- en cours",
    "",
    "## 1.3.0",
    "",
    "- ajout A",
    "- ajout B",
    "",
    "## 1.2.0",
    "",
    "- ancien",
    "",
  ].join("\n");

  it("pour v1.3.0, renvoie la section 1.3.0 seulement", () => {
    const run = node("changelog-section.mjs", ["v1.3.0", "--file", changelog(full)]);
    expect(run.status).toBe(0);
    expect(run.stdout.trim()).toBe("- ajout A\n- ajout B");
  });

  it("section absente : échec avec message", () => {
    const run = node("changelog-section.mjs", ["v9.9.9", "--file", changelog(full)]);
    expect(run.status).not.toBe(0);
    expect(run.stderr).toMatch(/9\.9\.9/);
  });

  it("section vide : échec avec message", () => {
    const run = node("changelog-section.mjs", [
      "v1.3.0",
      "--file",
      changelog("## Unreleased\n\n- x\n\n## 1.3.0\n\n\n## 1.2.0\n\n- y\n"),
    ]);
    expect(run.status).not.toBe(0);
    expect(run.stderr).toMatch(/vide|empty/i);
  });

  it("seulement Unreleased : échec, Unreleased n'est jamais une version", () => {
    const run = node("changelog-section.mjs", [
      "v1.3.0",
      "--file",
      changelog("## Unreleased\n\n- 1.3.0 arrive\n"),
    ]);
    expect(run.status).not.toBe(0);
    expect(run.stderr).toMatch(/1\.3\.0/);
  });

  it("un tag mal formé ou un fichier manquant échoue", () => {
    expect(node("changelog-section.mjs", ["1.3.0", "--file", changelog(full)]).status).not.toBe(0);
    expect(
      node("changelog-section.mjs", ["v1.3.0", "--file", join(work, "absent.md")]).status,
    ).not.toBe(0);
  });
});

describe("release : notes de release", () => {
  const notes = (text: string | null) => {
    const file = join(work, `notes-${n++}.md`);
    if (text !== null) writeFileSync(file, text);
    return node("release-notes.mjs", ["--changelog", file]);
  };

  it("changelog puis une section par système avec ses étapes de premier lancement", () => {
    const run = notes("- ajout A\n- ajout B\n");
    expect(run.status).toBe(0);
    const body = run.stdout;
    const at = (s: string) => body.indexOf(s);
    expect(at("- ajout A")).toBeGreaterThanOrEqual(0);
    expect(at("## macOS")).toBeGreaterThan(at("- ajout B"));
    expect(at("## Windows")).toBeGreaterThan(at("## macOS"));
    expect(at("## Ubuntu")).toBeGreaterThan(at("## Windows"));
    const mac = body.slice(at("## macOS"), at("## Windows"));
    expect(mac).toMatch(/Ouvrir quand même/);
    expect(mac).toMatch(/macOS 15/);
    expect(mac).toMatch(/clic droit/i);
    expect(mac).toMatch(/macOS 13 et 14/);
    // CA-1 : lequel des deux .dmg prendre
    expect(mac).toMatch(/À propos de ce Mac/);
    expect(mac).toMatch(/Puce.*Apple.*aarch64\.dmg/);
    expect(mac).toMatch(/Processeur.*Intel.*x64\.dmg/);
    const win = body.slice(at("## Windows"), at("## Ubuntu"));
    expect(win).toMatch(/SmartScreen/);
    expect(win).toMatch(/Plus d'infos/);
    expect(win).toMatch(/Exécuter quand même/);
    const ubu = body.slice(at("## Ubuntu"));
    expect(ubu).toMatch(/sudo apt install \.\/<fichier>\.deb/);
    expect(ubu).toMatch(/double-clic/);
  });

  it("changelog vide ou manquant : échec", () => {
    expect(notes("  \n\n").status).not.toBe(0);
    expect(notes(null).status).not.toBe(0);
  });
});

describe("release : CHANGELOG.md du repo", () => {
  it("existe à la racine et commence par une section ## Unreleased", () => {
    const text = read("CHANGELOG.md");
    const first = text.split("\n").find((l) => l.startsWith("## "));
    expect(first).toBe("## Unreleased");
  });
});

/** Blocs des jobs : nom du job (clé indentée de 2) vers son texte. */
function jobBlocks(yml: string): Record<string, string> {
  const body = yml.slice(yml.indexOf("\njobs:") + 1);
  const heads = [...body.matchAll(/^ {2}([\w-]+):[ \t]*$/gm)];
  const out: Record<string, string> = {};
  heads.forEach((h, i) => {
    out[h[1]] = body.slice(h.index, heads[i + 1]?.index ?? body.length);
  });
  return out;
}

/** Tous les blocs `permissions:` d'un texte, à toute indentation. */
function permissionsIn(text: string): { inline: string; entries: Record<string, string> }[] {
  const lines = text.split("\n");
  const found: { inline: string; entries: Record<string, string> }[] = [];
  lines.forEach((line, i) => {
    const m = line.match(/^(\s*)permissions:[ \t]*(.*?)\s*$/);
    if (!m) return;
    const entries: Record<string, string> = {};
    for (const next of lines.slice(i + 1)) {
      const e = next.match(/^(\s+)([\w-]+):\s*(\S+)\s*$/);
      if (!e || e[1].length <= m[1].length) break;
      entries[e[2]] = e[3];
    }
    found.push({ inline: m[2], entries });
  });
  return found;
}

const BUILDS: Record<string, [string, string]> = {
  "build-macos": ["macos-15", "dmg"],
  "build-macos-intel": ["macos-15-intel", "app,dmg"],
  "build-windows": ["windows-latest", "nsis"],
  "build-linux": ["ubuntu-22.04", "deb"],
};

/** Les règles de forme du workflow qui protègent la release ; renvoie les codes violés. */
function workflowProblems(yml: string): string[] {
  const problems: string[] = [];
  const jobs = jobBlocks(yml);

  // droits : lecture seule au niveau du workflow, écriture sur le seul job publish
  const top = permissionsIn(yml.slice(0, yml.indexOf("\njobs:")));
  const topOk =
    top.length === 1 &&
    (top[0].inline === "{}" ||
      (top[0].inline === "" && JSON.stringify(top[0].entries) === '{"contents":"read"}'));
  if (!topOk) problems.push("permissions-workflow");
  for (const [name, block] of Object.entries(jobs)) {
    const perms = permissionsIn(block);
    if (name === "publish") {
      const ok =
        perms.length === 1 &&
        perms[0].inline === "" &&
        JSON.stringify(perms[0].entries) === '{"contents":"write"}';
      if (!ok) problems.push("permissions-publish");
    } else if (perms.length > 0) {
      problems.push(`permissions-${name}`);
    }
  }

  // un runner et un format par job de build
  for (const [name, [runner, bundle]] of Object.entries(BUILDS)) {
    const block = jobs[name] ?? "";
    if (!new RegExp(`^ {4}runs-on: ${runner.replace(".", "\\.")}\\s*$`, "m").test(block))
      problems.push(`runner-${name}`);
    if (!new RegExp(`pnpm tauri build --bundles ${bundle}\\s*$`, "m").test(block))
      problems.push(`bundle-${name}`);
  }

  // aucun jeton d'écriture laissé dans .git/config
  for (const [name, block] of Object.entries(jobs)) {
    const checkouts = block.match(/uses: actions\/checkout@/g)?.length ?? 0;
    const safe =
      block.match(
        /uses: actions\/checkout@[^\n]*\n\s+with:\n(?:\s+[\w-]+: [^\n]*\n)*?\s+persist-credentials: false\s*\n/g,
      )?.length ?? 0;
    if (checkouts !== safe) problems.push(`persist-credentials-${name}`);
  }

  // publication : dépend exactement du choix de la version et de tous les builds
  const publish = jobs.publish ?? "";
  const needs = publish.match(/^ {4}needs:\s*(?:\[([^\]]*)\]|(\S+))\s*$/m);
  const needed = needs
    ? (needs[1] ?? needs[2])
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  if (
    JSON.stringify([...needed].sort()) !==
    JSON.stringify(["changelog", ...Object.keys(BUILDS)].sort())
  )
    problems.push("publish-needs");

  // publication : les notes assemblées vont à la release
  const section = publish.match(/changelog-section\.mjs[^\n>]*>\s*(\S+)/);
  const notes = section
    ? publish.match(
        new RegExp(
          `release-notes\\.mjs\\s+--changelog\\s+${section[1].replace(".", "\\.")}[^\\n>]*>\\s*(\\S+)`,
        ),
      )
    : null;
  const create = publish.slice(Math.max(publish.indexOf("gh release create"), 0));
  const notesFile = create.match(/--notes-file\s+(\S+)/);
  if (
    !notes ||
    !notesFile ||
    notesFile[1] !== notes[1] ||
    publish.indexOf("release-notes.mjs") > publish.indexOf("gh release create") ||
    /--generate-notes|--notes(\s|=)|\s-n\s/.test(create)
  )
    problems.push("publish-notes");

  return problems;
}

describe("release : .github/workflows/release.yml", () => {
  const yml = read(".github/workflows/release.yml");
  const lines = yml.split("\n");

  it("respecte les règles de forme : droits, runners, jeton, needs, notes", () => {
    expect(workflowProblems(yml)).toEqual([]);
  });

  describe("chaque règle échoue sur une mutation du workflow", () => {
    const mutate = (from: string | RegExp, to: string) => {
      const mutated = yml.replace(from, to);
      expect(mutated).not.toBe(yml);
      return workflowProblems(mutated);
    };

    it("(a) build-linux sur ubuntu-24.04", () => {
      const at = yml.indexOf("\n  build-linux:");
      const mutated =
        yml.slice(0, at) + yml.slice(at).replace("runs-on: ubuntu-22.04", "runs-on: ubuntu-24.04");
      expect(mutated).not.toBe(yml);
      expect(workflowProblems(mutated)).toContain("runner-build-linux");
    });

    it("(a') build-macos sur macos-13 et build-windows sur windows-2019", () => {
      expect(mutate("runs-on: macos-15", "runs-on: macos-13")).toContain("runner-build-macos");
      expect(mutate("runs-on: windows-latest", "runs-on: windows-2019")).toContain(
        "runner-build-windows",
      );
      expect(mutate("runs-on: macos-15-intel", "runs-on: macos-15")).toContain(
        "runner-build-macos-intel",
      );
    });

    it("(a'') mauvais format dans un job de build", () => {
      expect(mutate("--bundles deb", "--bundles appimage")).toContain("bundle-build-linux");
    });

    it("(b) publish sans build-linux, sans build-macos-intel", () => {
      const needs =
        "needs: [changelog, build-macos, build-macos-intel, build-windows, build-linux]";
      for (const partial of [
        "needs: [changelog, build-macos, build-macos-intel, build-windows]",
        "needs: [changelog, build-macos, build-windows, build-linux]",
        "needs: build-macos",
      ])
        expect(mutate(needs, partial)).toContain("publish-needs");
    });

    it("(c) permissions: write-all dans publish", () => {
      expect(mutate("permissions:\n      contents: write", "permissions: write-all")).toContain(
        "permissions-publish",
      );
    });

    it("(c') droits trop larges : workflow en écriture, contents: write sur un build, autre droit", () => {
      expect(mutate("permissions:\n  contents: read", "permissions:\n  contents: write")).toContain(
        "permissions-workflow",
      );
      expect(mutate("permissions:\n  contents: read", "permissions: read-all")).toContain(
        "permissions-workflow",
      );
      expect(
        mutate(
          "    runs-on: macos-15\n",
          "    runs-on: macos-15\n    permissions:\n      contents: write\n",
        ),
      ).toContain("permissions-build-macos");
      expect(
        mutate(
          "permissions:\n      contents: write",
          "permissions:\n      contents: write\n      actions: write",
        ),
      ).toContain("permissions-publish");
    });

    it("(e) un checkout sans persist-credentials: false", () => {
      const at = yml.indexOf("\n  build-windows:");
      const mutated =
        yml.slice(0, at) +
        yml.slice(at).replace("        with:\n          persist-credentials: false\n", "");
      expect(mutated).not.toBe(yml);
      expect(workflowProblems(mutated)).toContain("persist-credentials-build-windows");
    });

    it("(d) notes remplacées par --generate-notes, release-notes.mjs jamais appelé", () => {
      expect(mutate("--notes-file release-notes.md", "--generate-notes")).toContain(
        "publish-notes",
      );
      expect(
        mutate(
          "node scripts/release-notes.mjs --changelog changelog-section.md > release-notes.md",
          "echo notes > release-notes.md",
        ),
      ).toContain("publish-notes");
    });

    it("(d') le changelog extrait n'est pas celui passé aux notes, ou notes ailleurs que dans --notes-file", () => {
      expect(mutate("--changelog changelog-section.md", "--changelog autre.md")).toContain(
        "publish-notes",
      );
      expect(mutate("--notes-file release-notes.md", "--notes-file autre.md")).toContain(
        "publish-notes",
      );
      expect(mutate("--notes-file release-notes.md", '--notes "texte"')).toContain("publish-notes");
    });
  });

  it("CA-20 : se déclenche par un push sur main seulement, jamais par un tag", () => {
    const on = yml.slice(yml.indexOf("\non:"), yml.indexOf("\npermissions:"));
    expect(on).toMatch(/^\non:\n {2}push:\n {4}branches: \[main\]\n/);
    expect(on).not.toMatch(/tags|pull_request|workflow_dispatch|schedule/);
  });

  it("CA-20 : un run à la fois, et rien à construire sans version à publier", () => {
    expect(yml).toMatch(/^concurrency:\n {2}group: release\n {2}cancel-in-progress: false\n/m);
    const jobs = jobBlocks(yml);
    expect(jobs.changelog).toMatch(/pending-release\.mjs/);
    for (const name of Object.keys(BUILDS))
      expect(jobs[name]).toMatch(/^ {4}if: needs\.changelog\.outputs\.tag != ''$/m);
  });

  it("CA-20 : le tag naît avec la release, sur le commit construit", () => {
    expect(jobBlocks(yml).publish).toMatch(/--target "\$GITHUB_SHA"/);
    expect(yml).not.toMatch(/git tag|git push|--verify-tag/);
  });

  it("construit dmg, nsis et deb, aucun autre format", () => {
    const bundles = [...yml.matchAll(/--bundles\s+(\S+)/g)].map((m) => m[1]);
    expect([...bundles].sort()).toEqual(["app,dmg", "deb", "dmg", "nsis"]);
    expect(yml).not.toMatch(/\.msi|\.AppImage|\.rpm|\.sig\b|\.app\.tar\.gz|appimage/i);
  });

  it("job de publication attache .dmg, .exe et .deb", () => {
    const job = jobBlocks(yml).publish;
    expect(job).toBeDefined();
    const create = job.slice(job.indexOf("gh release create"));
    expect(create).toMatch(/\.dmg/);
    expect(create).toMatch(/\.exe/);
    expect(create).toMatch(/\.deb/);
    // un seul job crée la release
    expect(yml.match(/gh release create/g)).toHaveLength(1);
  });

  it("CA-33 : teste, contrôle et lance la version Intel avant de la mettre à disposition", () => {
    const job = jobBlocks(yml)["build-macos-intel"];
    const steps = [
      "run: pnpm test",
      "set-version.mjs",
      "pnpm tauri build",
      "OCTOGIT_BUNDLE_ARCH=x86_64 scripts/check-bundle.sh",
      "sleep 20",
      'kill -0 "$pid"',
      "uses: actions/upload-artifact@",
    ].map((s) => job.indexOf(s));
    expect(steps).not.toContain(-1);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(job).not.toMatch(/continue-on-error/);
  });

  it("aucune étape e2e ni signature, des tests pour la seule version Intel, que la CI ne couvre pas", () => {
    expect(yml).not.toMatch(/e2e|playwright|signing|notariz|APPLE_|TAURI_SIGNING/i);
    for (const [name, block] of Object.entries(jobBlocks(yml)))
      if (name !== "build-macos-intel") expect(block).not.toMatch(/pnpm test/);
    const secrets = [...yml.matchAll(/secrets\.(\w+)/g)].map((m) => m[1]);
    expect(secrets.every((s) => s === "GITHUB_TOKEN")).toBe(true);
  });

  it("extrait le changelog avant les builds, release en pré-version", () => {
    const extract = yml.indexOf("changelog-section.mjs");
    const firstBuild = yml.indexOf("pnpm tauri build");
    expect(extract).toBeGreaterThan(0);
    expect(extract).toBeLessThan(firstBuild);
    const builds = yml.match(/needs: changelog/g) ?? [];
    expect(builds).toHaveLength(4);
    expect(yml).toMatch(/gh release create[^\n]*(\\\n[^\n]*)*--prerelease/);
  });

  it("écrit la version à publier avant chaque build", () => {
    expect(yml.match(/set-version\.mjs/g)).toHaveLength(4);
    expect(yml.match(/pnpm tauri build/g)).toHaveLength(4);
    expect(yml).not.toMatch(/--locked/);
  });

  it("aucune action hors actions/*", () => {
    const uses = lines.filter((l) => /^\s*(-\s*)?uses:/.test(l));
    expect(uses.length).toBeGreaterThan(0);
    for (const l of uses) expect(l).toMatch(/uses:\s*actions\//);
  });
});
