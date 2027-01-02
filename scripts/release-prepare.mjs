// Prépare une version : calcule son numéro, réécrit CHANGELOG.md et ouvre la PR vers `main`.
// La fusion de cette PR publie la pre-release (.github/workflows/release.yml).
// Le commit est fait depuis origin/main sans checkout : la branche courante, l'index et les
// fichiers non commités ne bougent pas. Se lance en local, avec le compte `gh` de l'humain,
// ou dans GitHub Actions, avec le jeton de la GitHub App de release.
// Usage : pnpm release:prepare [X.Y.Z]
//   --auto [X.Y.Z]  (prepare-release.yml) : branche `release/next`, auto-merge activé
//   --update        (update-release.yml) : refait la PR de `release/next` depuis `main`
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

/** Branche des PR préparées par GitHub Actions. Fixe, car le numéro peut changer en route. */
const AUTO_BRANCH = "release/next";
/** Ligne du commit qui retient une version forcée, pour la garder quand la PR est refaite. */
const FORCED = "Forced-Version";

/** PR de version ouvertes, sans celles des forks. */
function openReleasePrs() {
  const fields = "number,url,headRefName,isCrossRepository";
  const args = ["pr", "list", "--base", "main", "--state", "open", "--limit", "1000"];
  return JSON.parse(run("gh", [...args, "--json", fields])).filter(
    (pr) => !pr.isCrossRepository && pr.headRefName.startsWith("release/"),
  );
}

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

function fetchMain() {
  git(["fetch", "--quiet", "--tags", "origin", "+refs/heads/main:refs/remotes/origin/main"]);
  return git(["rev-parse", "refs/remotes/origin/main"]).trim();
}

/** Calcule la version depuis `base` et crée son commit, sans rien pousser. */
function build(base, forced) {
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
  const message = forced ? `${title}\n\n${FORCED}: ${forced}\n` : `${title}\n`;
  const body = [
    `Version ${tag}, depuis ${last ?? "le premier commit"}.`,
    ...(folded.length > 0
      ? [`Entrées reprises de versions jamais passées en stable : ${folded.join(", ")}.`]
      : []),
    "Fusionner cette PR construit les installateurs et publie la pre-release.",
  ].join("\n\n");
  return { tag, title, body, commit: commitChangelog(base, text, message) };
}

function prepare(forced, auto) {
  const [open] = openReleasePrs();
  if (open) {
    throw new Error(`Une PR de version est déjà ouverte : ${open.url}. Fusionne-la ou ferme-la.`);
  }
  const { tag, title, body, commit } = build(fetchMain(), forced);
  const branch = auto ? AUTO_BRANCH : `release/${tag}`;
  // Sans PR ouverte, `release/next` n'est qu'un reste d'une PR fermée ou fusionnée.
  const force = auto ? ["--force"] : [];
  git(["push", "--quiet", ...force, "origin", `${commit}:refs/heads/${branch}`]);

  const args = ["pr", "create", "--base", "main", "--head", branch, "--title", title];
  let url;
  try {
    url = run("gh", [...args, "--body", body]).trim();
  } catch (e) {
    throw new Error(`${e.message}\nLa branche ${branch} est poussée : ouvre sa PR à la main.`, {
      cause: e,
    });
  }
  if (auto) {
    try {
      run("gh", ["pr", "merge", "--auto", "--merge", url]);
    } catch (e) {
      throw new Error(`${e.message}\nLa PR est ouverte, sans auto-merge : ${url}`, { cause: e });
    }
  }
  console.log(`${tag} : ${url}`);
}

/** Refait la PR depuis `main` : une fusion de `main` créerait un conflit dans CHANGELOG.md. */
function update() {
  const pr = openReleasePrs().find((p) => p.headRefName === AUTO_BRANCH);
  if (!pr) {
    console.log("Aucune PR de version à mettre à jour.");
    return;
  }
  const base = fetchMain();
  const remote = `refs/remotes/origin/${AUTO_BRANCH}`;
  git(["fetch", "--quiet", "origin", `+refs/heads/${AUTO_BRANCH}:${remote}`]);
  if (git(["rev-parse", `${remote}^`]).trim() === base) {
    console.log(`PR de version déjà à jour : ${pr.url}`);
    return;
  }
  const trailer = `--format=%(trailers:key=${FORCED},valueonly)`;
  const forced = git(["log", "-1", trailer, remote]).trim();
  const { tag, title, body, commit } = build(base, forced);
  git(["push", "--quiet", "--force", "origin", `${commit}:refs/heads/${AUTO_BRANCH}`]);
  const path = `repos/{owner}/{repo}/pulls/${pr.number}`;
  run("gh", ["api", "--method", "PATCH", path, "-f", `title=${title}`, "-f", `body=${body}`]);
  console.log(`${tag}, refaite depuis main : ${pr.url}`);
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--update") return update();
  const auto = args[0] === "--auto";
  const [forced, ...extra] = auto ? args.slice(1) : args;
  if (extra.length > 0 || (forced !== undefined && !parseTag(`v${forced}`))) {
    throw new Error("Usage : pnpm release:prepare [X.Y.Z] (ex. 1.0.0).");
  }
  prepare(forced, auto);
}

try {
  main();
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
