// Prépare une version : calcule son numéro, réécrit CHANGELOG.md et ouvre la PR vers `main`.
// La fusion de cette PR publie la pre-release (.github/workflows/release.yml).
// Le commit est fait depuis origin/main sans checkout : la branche courante, l'index et les
// fichiers non commités ne bougent pas. Se lance en local, avec le compte `gh` de l'humain.
// Usage : pnpm release:prepare [X.Y.Z]
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compareTags, highestTag, parseChangelog, parseTag } from "./versions.mjs";

function run(command, args, { input, env } = {}) {
  const r = spawnSync(command, args, {
    input,
    encoding: "utf8",
    env: { ...process.env, ...env },
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error || r.status !== 0) {
    const detail = r.error?.message ?? r.stderr.trim();
    throw new Error(`${command} ${args[0]} a échoué : ${detail}`);
  }
  return r.stdout;
}
const git = (args, options) => run("git", args, options);

/** Tag suivant selon les Conventional Commits ; undefined sans rupture, feat ni fix. */
function nextTag(last, messages) {
  const [major, minor, patch] = parseTag(last);
  const header = (m) => /^(\w+)(?:\([^)]*\))?(!)?:/.exec(m);
  const breaking = messages.some((m) => header(m)?.[2] || /^BREAKING[ -]CHANGE:/m.test(m));
  const has = (type) => messages.some((m) => header(m)?.[1] === type);
  // En 0.x, une rupture reste un minor : 1.0.0 se demande à la main.
  if (breaking && major > 0) return `v${major + 1}.0.0`;
  if (breaking || has("feat")) return `v${major}.${minor + 1}.0`;
  if (has("fix")) return `v${major}.${minor}.${patch + 1}`;
  return undefined;
}

/** Réécrit le changelog ; les versions jamais passées en stable rejoignent la nouvelle. */
function rewrite(text, tag, stableTags) {
  const { head, sections } = parseChangelog(text);
  const [unreleased, ...versions] = sections;
  if (unreleased?.title !== "Unreleased") {
    throw new Error("CHANGELOG.md ne commence pas par une section « Unreleased ».");
  }
  if (!unreleased.body) throw new Error("La section « Unreleased » de CHANGELOG.md est vide.");
  const firstStable = versions.findIndex((s) => stableTags.has(`v${s.title}`));
  const folded = versions.slice(0, firstStable < 0 ? versions.length : firstStable);
  const kept = versions.slice(folded.length);
  const body = [unreleased, ...folded].map((s) => s.body).filter(Boolean);
  const section = (s) => `## ${s.title}\n\n${s.body}\n`;
  const next = { title: tag.slice(1), body: body.join("\n") };
  return {
    text: `${head}## Unreleased\n\n${[next, ...kept].map(section).join("\n")}`,
    folded: folded.map((s) => s.title),
  };
}

/** Commit de CHANGELOG.md seul par-dessus `base`, par un index temporaire. */
function commitChangelog(base, text, message) {
  const dir = mkdtempSync(join(tmpdir(), "octogit-release-"));
  try {
    const env = { GIT_INDEX_FILE: join(dir, "index") };
    const blob = git(["hash-object", "-w", "--stdin"], { input: text }).trim();
    git(["read-tree", base], { env });
    git(["update-index", "--cacheinfo", `100644,${blob},CHANGELOG.md`], { env });
    const tree = git(["write-tree"], { env }).trim();
    return git(["commit-tree", tree, "-p", base, "-F", "-"], { input: message }).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function main() {
  const [forced, ...extra] = process.argv.slice(2);
  if (extra.length > 0 || (forced !== undefined && !parseTag(`v${forced}`))) {
    throw new Error("Usage : pnpm release:prepare [X.Y.Z] (ex. 1.0.0).");
  }

  git(["fetch", "--quiet", "--tags", "origin", "+refs/heads/main:refs/remotes/origin/main"]);
  const base = git(["rev-parse", "refs/remotes/origin/main"]).trim();
  const last = highestTag(git(["tag", "--list"]).split(/\r?\n/));
  const changelog = git(["show", `${base}:CHANGELOG.md`]);

  const top = parseChangelog(changelog)
    .sections.map((s) => `v${s.title}`)
    .find(parseTag);
  if (top && (!last || compareTags(top, last) > 0)) {
    throw new Error(`${top} est déjà préparée sur main, mais pas encore publiée.`);
  }

  let tag;
  if (forced) {
    tag = `v${forced}`;
    if (last && compareTags(tag, last) <= 0) {
      throw new Error(`${tag} n'est pas plus haute que la dernière version publiée, ${last}.`);
    }
  } else {
    const range = last ? `${last}..${base}` : base;
    const messages = git(["log", "--no-merges", "-z", "--format=%B", range]).split("\0");
    tag = nextTag(last ?? "v0.0.0", messages);
    if (!tag) {
      throw new Error(`Ni rupture, ni feat, ni fix depuis ${last} : aucune version à préparer.`);
    }
  }

  const releases = JSON.parse(
    run("gh", ["release", "list", "--limit", "1000", "--json", "tagName,isDraft,isPrerelease"]),
  );
  const stable = new Set(
    releases.filter((r) => !r.isDraft && !r.isPrerelease).map((r) => r.tagName),
  );
  const { text, folded } = rewrite(changelog, tag, stable);

  const title = `chore(release): prepare ${tag}`;
  const commit = commitChangelog(base, text, `${title}\n`);
  const branch = `release/${tag}`;
  git(["push", "--quiet", "origin", `${commit}:refs/heads/${branch}`]);

  const body = [
    `Version ${tag}, depuis ${last ?? "le premier commit"}.`,
    ...(folded.length > 0
      ? [`Entrées reprises de versions jamais passées en stable : ${folded.join(", ")}.`]
      : []),
    "Fusionner cette PR construit les installateurs et publie la pre-release.",
  ].join("\n\n");
  const args = ["pr", "create", "--base", "main", "--head", branch, "--title", title];
  try {
    console.log(`${tag} : ${run("gh", [...args, "--body", body]).trim()}`);
  } catch (e) {
    throw new Error(`${e.message}\nLa branche ${branch} est poussée : ouvre sa PR à la main.`, {
      cause: e,
    });
  }
}

try {
  main();
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
