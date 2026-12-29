//! Identité d'un profil dans le `.git/config` local d'un dépôt. Tout passe par le binaire `git` avec
//! `--local` : `~/.gitconfig` n'est jamais écrit, et n'est lu que pour la valeur effective de
//! `gpg.ssh.program` (voir `ensure_ssh_program`). `home` fixe le `HOME` des sous-processus.

use std::collections::BTreeMap;
use std::path::Path;

use crate::rules::expand_tilde;
use crate::ssh::{public_key_path, read_public_key_line};
use crate::Profile;

/// Les six clés qui définissent « conforme » : nom, email, `core.sshCommand`, et la signature
/// (`commit.gpgsign`, `gpg.format`, `user.signingkey`).
const KEYS: [&str; 6] = [
    "user.name",
    "user.email",
    "core.sshCommand",
    "commit.gpgsign",
    "gpg.format",
    "user.signingkey",
];

/// Un réglage = un groupe de clés comparées ensemble.
const GROUPS: [&[&str]; 4] = [
    &["user.name"],
    &["user.email"],
    &["core.sshCommand"],
    &["commit.gpgsign", "gpg.format", "user.signingkey"],
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ApplyOutcome {
    /// Le `.git/config` local avait déjà les quatre valeurs du profil : rien n'a été écrit.
    Conform,
    /// Les valeurs absentes ont été écrites.
    Written,
    /// Une valeur locale existe et diffère du profil : rien n'a été écrit (choix : S-11).
    Differs,
}

/// Valeurs voulues pour chaque clé : `Some(valeur)`, ou `None` (la clé ne doit pas exister).
pub type Expected = BTreeMap<&'static str, Option<String>>;

/// Valeurs présentes dans le `.git/config` local, pour les six clés.
pub type LocalValues = BTreeMap<&'static str, String>;

/// `ssh -F none -i <clé> -o IdentitiesOnly=yes -o IdentityAgent=none` : seule la clé du profil est présentée.
pub fn ssh_command(key_path: &str, home: &Path) -> String {
    let key = expand_tilde(key_path.trim(), home);
    let safe = key
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || "/._-+=@:,".contains(c));
    let key = if safe {
        key
    } else {
        format!("'{}'", key.replace('\'', "'\\''"))
    };
    format!("ssh -F none -i {key} -o IdentitiesOnly=yes -o IdentityAgent=none")
}

/// Valeurs voulues par `profile`. Signature cochée : lit la clé publique à côté de la clé privée.
pub fn expected_values(profile: &Profile, home: &Path) -> Result<Expected, String> {
    let mut values = Expected::new();
    values.insert("user.name", Some(profile.user_name.clone()));
    values.insert("user.email", Some(profile.user_email.clone()));
    values.insert(
        "core.sshCommand",
        Some(ssh_command(&profile.ssh_key_path, home)),
    );
    if profile.sign_commits {
        values.insert("commit.gpgsign", Some("true".into()));
        values.insert("gpg.format", Some("ssh".into()));
        values.insert("user.signingkey", Some(signing_key(profile, home)?));
    } else {
        values.insert("commit.gpgsign", Some("false".into()));
        values.insert("gpg.format", None);
        values.insert("user.signingkey", None);
    }
    Ok(values)
}

/// `user.signingkey` d'un profil qui signe : le chemin du `.pub`, lu pour vérifier qu'il existe et n'est pas vide.
/// Un chemin, et non le contenu de la clé publique : avec un contenu, Git demande la signature à `ssh-agent`
/// (`ssh-keygen -U`) et échoue si la clé n'y est pas chargée ; avec le chemin, `ssh-keygen` essaie l'agent puis
/// lit la clé privée à côté du `.pub`.
fn signing_key(profile: &Profile, home: &Path) -> Result<String, String> {
    let key = expand_tilde(profile.ssh_key_path.trim(), home);
    read_public_key_line(Path::new(&key))?;
    Ok(public_key_path(Path::new(&key))
        .to_string_lossy()
        .into_owned())
}

/// `local` où l'ancienne valeur de `user.signingkey` écrite par Octogit pour la clé de `profile` (le contenu de
/// sa clé publique) est remplacée par la valeur actuelle (le chemin du `.pub`) ; `None` si `local` ne porte pas
/// cette ancienne valeur (profil qui ne signe pas, autre clé, `.pub` illisible). Ne lit ni n'écrit rien d'autre
/// que le `.pub`. Les comparaisons traitent ainsi l'ancienne valeur comme celle du profil.
pub fn with_current_signing_key(
    profile: &Profile,
    home: &Path,
    local: &LocalValues,
) -> Option<LocalValues> {
    if !profile.sign_commits {
        return None;
    }
    let key = expand_tilde(profile.ssh_key_path.trim(), home);
    let former = read_public_key_line(Path::new(&key)).ok()?;
    if local.get("user.signingkey").map(|v| v.trim()) != Some(former.as_str()) {
        return None;
    }
    let mut updated = local.clone();
    updated.insert("user.signingkey", signing_key(profile, home).ok()?);
    Some(updated)
}

/// Comme `with_current_signing_key`, et écrit la valeur actuelle de `user.signingkey` dans le `.git/config`
/// local de `repo`, sans dialogue (seule cette clé change). Rend les valeurs locales après écriture, ou `local`
/// tel quel s'il ne porte pas l'ancienne valeur.
pub fn replace_former_signing_key(
    repo: &Path,
    profile: &Profile,
    home: &Path,
    local: LocalValues,
) -> Result<LocalValues, String> {
    let Some(updated) = with_current_signing_key(profile, home, &local) else {
        return Ok(local);
    };
    let value = &updated["user.signingkey"];
    let out = git(
        repo,
        home,
        &["config", "--local", "user.signingkey", value.as_str()],
    )?;
    if !out.status.success() {
        return Err(format!(
            "user.signingkey could not be written: {}",
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }
    Ok(updated)
}

fn git(repo: &Path, home: &Path, args: &[&str]) -> Result<std::process::Output, String> {
    crate::process::command("git")
        .arg("-C")
        .arg(repo)
        .args(args)
        .env("HOME", home)
        .stdin(std::process::Stdio::null())
        .output()
        .map_err(|e| format!("git could not be run: {e}"))
}

/// Programme de signature SSH écrit dans le `.git/config` local quand la valeur effective est vide : celui
/// que `git` prend par défaut.
const DEFAULT_SSH_PROGRAM: &str = "ssh-keygen";

/// Profil qui signe : si la valeur effective de `gpg.ssh.program` (toutes portées, `~/.gitconfig` compris)
/// est vide, `git` tente de lancer un programme vide et aucun commit signé n'aboutit ; `gpg.ssh.program` est
/// alors écrit dans le `.git/config` local avec `ssh-keygen`. Une valeur non vide (programme d'un gestionnaire
/// de mots de passe…) ou absente (défaut de `git`) est laissée telle quelle. Hors de `KEYS` : n'entre pas
/// dans la conformité. Profil sans signature : rien.
fn ensure_ssh_program(repo: &Path, profile: &Profile, home: &Path) -> Result<(), String> {
    if !profile.sign_commits {
        return Ok(());
    }
    let out = git(repo, home, &["config", "--get", "gpg.ssh.program"])?;
    // Code 1 : clé absente, `git` prend `ssh-keygen`.
    if !out.status.success() || !String::from_utf8_lossy(&out.stdout).trim().is_empty() {
        return Ok(());
    }
    let out = git(
        repo,
        home,
        &["config", "--local", "gpg.ssh.program", DEFAULT_SSH_PROGRAM],
    )?;
    if !out.status.success() {
        return Err(format!(
            "gpg.ssh.program could not be written: {}",
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }
    Ok(())
}

/// Toutes les entrées du `.git/config` local, lues par un seul `git config --local --null --list` (un
/// processus par clé coûte cher, une console par processus sous Windows). Mêmes valeurs que
/// `git config --local --get <clé>` : la dernière d'une clé à plusieurs valeurs, section et nom de la clé
/// sans casse, sous-section avec.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct LocalConfig {
    /// Entrées dans l'ordre du fichier : nom tel que rendu par `git` (section et nom en minuscules), valeur.
    entries: Vec<(String, String)>,
}

impl LocalConfig {
    pub fn read(repo: &Path, home: &Path) -> Result<Self, String> {
        let out = git(repo, home, &["config", "--local", "--null", "--list"])?;
        if !out.status.success() {
            return Err(format!(
                "git config could not be read: {}",
                String::from_utf8_lossy(&out.stderr).trim()
            ));
        }
        Ok(Self::parse(&String::from_utf8_lossy(&out.stdout)))
    }

    /// Sortie de `--null --list` : `clé\nvaleur\0` par entrée, `clé\0` pour une clé sans valeur.
    fn parse(text: &str) -> Self {
        let entries = text
            .split('\0')
            .filter(|record| !record.is_empty())
            .map(|record| match record.split_once('\n') {
                Some((key, value)) => (key.to_string(), value.to_string()),
                None => (record.to_string(), String::new()),
            })
            .collect();
        LocalConfig { entries }
    }

    /// Valeur de `key` comme `git config --get` la rend : la dernière ; `None` si absente.
    pub fn get(&self, key: &str) -> Option<&str> {
        self.entries
            .iter()
            .rev()
            .find(|(name, _)| same_key(name, key))
            .map(|(_, value)| value.as_str())
    }

    /// Valeurs des six clés de l'identité ; absentes : omises.
    pub fn identity(&self) -> LocalValues {
        KEYS.iter()
            .filter_map(|key| self.get(key).map(|value| (*key, value.to_string())))
            .collect()
    }

    /// URL du remote `origin` ; `None` sans `origin`.
    pub fn origin_url(&self) -> Option<String> {
        let url = self.get("remote.origin.url")?.trim().to_string();
        (!url.is_empty()).then_some(url)
    }
}

/// Même clé pour `git` : section et nom sans casse, sous-section (entre le premier et le dernier point) avec.
fn same_key(a: &str, b: &str) -> bool {
    fn split(key: &str) -> Option<(&str, &str, &str)> {
        let first = key.find('.')?;
        let last = key.rfind('.')?;
        let sub = if first == last {
            ""
        } else {
            &key[first + 1..last]
        };
        Some((&key[..first], sub, &key[last + 1..]))
    }
    match (split(a), split(b)) {
        (Some((sa, ua, na)), Some((sb, ub, nb))) => {
            sa.eq_ignore_ascii_case(sb) && ua == ub && na.eq_ignore_ascii_case(nb)
        }
        _ => false,
    }
}

/// Valeurs des six clés dans le `.git/config` local (`git config --local`) ; absentes : omises.
pub fn read_local(repo: &Path, home: &Path) -> Result<LocalValues, String> {
    Ok(LocalConfig::read(repo, home)?.identity())
}

/// URL du remote `origin` dans le `.git/config` local ; `None` sans `origin`.
pub fn read_origin_url(repo: &Path, home: &Path) -> Option<String> {
    LocalConfig::read(repo, home).ok()?.origin_url()
}

/// Comparaison pour S-11, S-12 et S-16 : `Conform` si les six clés valent exactement les valeurs voulues ;
/// `Differs` si une clé présente localement diffère (ou ne devrait pas exister) ; sinon `Written` signifie
/// ici « il ne manque que des valeurs » (rien n'est écrit par cette fonction).
pub fn compare(expected: &Expected, local: &LocalValues) -> ApplyOutcome {
    let wanted = |key: &str| expected.get(key).cloned().flatten();
    if KEYS.iter().all(|k| local.get(k).cloned() == wanted(k)) {
        return ApplyOutcome::Conform;
    }
    let differs = GROUPS.iter().any(|group| {
        group
            .iter()
            .any(|k| local.get(k).is_some_and(|v| Some(v.clone()) != wanted(k)))
    });
    if differs {
        ApplyOutcome::Differs
    } else {
        ApplyOutcome::Written
    }
}

/// Les trois clés dont la présence interdit toute écriture sans dialogue.
const IDENTITY_KEYS: [&str; 3] = ["user.name", "user.email", "core.sshCommand"];

fn has_local_identity(local: &LocalValues) -> bool {
    IDENTITY_KEYS.iter().any(|k| local.contains_key(k))
}

/// Comparaison du rattachement (ouverture, choix dans le menu, Reset to rules) : comme `compare`, mais dès que
/// `user.name`, `user.email` ou `core.sshCommand` existe localement, des valeurs absentes sont aussi un écart
/// (`Differs`) : rien n'est complété. `Written` : aucune de ces trois clés, les valeurs peuvent être écrites.
pub fn compare_for_attach(expected: &Expected, local: &LocalValues) -> ApplyOutcome {
    match compare(expected, local) {
        ApplyOutcome::Written if has_local_identity(local) => ApplyOutcome::Differs,
        outcome => outcome,
    }
}

/// Une ligne du tableau de `IdentityMismatch` : un des quatre réglages, côté profil et côté local.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SettingRow {
    /// `user.name`, `user.email`, `core.sshCommand` ou `signing`.
    pub setting: &'static str,
    pub profile: String,
    /// `None` : réglage absent du `.git/config` local.
    pub local: Option<String>,
    /// Une valeur locale présente diffère de celle du profil (mêmes règles que `compare`).
    pub differs: bool,
}

/// Les quatre réglages comparés, dans l'ordre du tableau. Ne lit ni n'écrit rien.
pub fn setting_rows(expected: &Expected, local: &LocalValues) -> Vec<SettingRow> {
    let wanted = |key: &str| expected.get(key).cloned().flatten();
    let differs = |group: &[&str]| {
        group
            .iter()
            .any(|k| local.get(k).is_some_and(|v| Some(v.clone()) != wanted(k)))
    };
    // Un écart dû seulement à des valeurs absentes (une des trois clés existe) : les lignes dont une valeur
    // manque portent l'écart, sinon le tableau n'a aucune ligne en évidence.
    let absent_only = has_local_identity(local) && !GROUPS.iter().any(|g| differs(g));
    let flagged = |group: &[&str]| {
        differs(group)
            || (absent_only
                && group
                    .iter()
                    .any(|k| wanted(k).is_some() && !local.contains_key(k)))
    };
    let single = |index: usize, setting: &'static str| {
        let key = GROUPS[index][0];
        SettingRow {
            setting,
            profile: wanted(key).unwrap_or_default(),
            local: local.get(key).cloned(),
            differs: flagged(GROUPS[index]),
        }
    };
    let signing_profile = if wanted("commit.gpgsign").as_deref() == Some("true") {
        "on (profile SSH key)"
    } else {
        "off"
    };
    let signing_local = {
        let mut parts = Vec::new();
        match local.get("commit.gpgsign").map(String::as_str) {
            Some("true") => parts.push("on".to_string()),
            Some(other) => parts.push(if other == "false" {
                "off".to_string()
            } else {
                format!("commit.gpgsign={other}")
            }),
            None => {}
        }
        if let Some(format) = local.get("gpg.format") {
            parts.push(format!("gpg.format={format}"));
        }
        if local.contains_key("user.signingkey") {
            parts.push("signing key set".to_string());
        }
        (!parts.is_empty()).then(|| parts.join(", "))
    };
    vec![
        single(1, "user.email"),
        single(0, "user.name"),
        single(2, "core.sshCommand"),
        SettingRow {
            setting: "signing",
            profile: signing_profile.to_string(),
            local: signing_local,
            differs: flagged(GROUPS[3]),
        },
    ]
}

/// Valeurs locales reprises dans un nouveau profil (Import local config into Octogit…).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ImportedConfig {
    pub user_name: String,
    pub user_email: String,
    /// Chemin de la clé de `-i <clé>` dans `core.sshCommand` ; vide sans `-i`.
    pub ssh_key_path: String,
    /// `commit.gpgsign=true`.
    pub sign_commits: bool,
}

pub fn imported_config(local: &LocalValues) -> ImportedConfig {
    let get = |key: &str| local.get(key).cloned().unwrap_or_default();
    let words = local
        .get("core.sshCommand")
        .map(|command| shell_words(command))
        .unwrap_or_default();
    let ssh_key_path = words
        .iter()
        .position(|w| w == "-i")
        .and_then(|i| words.get(i + 1))
        .cloned()
        .unwrap_or_default();
    ImportedConfig {
        user_name: get("user.name"),
        user_email: get("user.email"),
        ssh_key_path,
        sign_commits: local.get("commit.gpgsign").map(String::as_str) == Some("true"),
    }
}

/// Découpe une commande à la manière du shell : espaces, `'…'` et `\x`.
fn shell_words(text: &str) -> Vec<String> {
    let mut words = Vec::new();
    let mut current = String::new();
    let mut started = false;
    let mut quoted = false;
    let mut chars = text.chars();
    while let Some(c) = chars.next() {
        match c {
            '\'' => {
                quoted = !quoted;
                started = true;
            }
            '\\' if !quoted => {
                if let Some(next) = chars.next() {
                    current.push(next);
                    started = true;
                }
            }
            c if c.is_whitespace() && !quoted => {
                if started {
                    words.push(std::mem::take(&mut current));
                    started = false;
                }
            }
            c => {
                current.push(c);
                started = true;
            }
        }
    }
    if started {
        words.push(current);
    }
    words
}

/// Écrit toutes les valeurs de `profile` dans le `.git/config` local de `repo` (choix Overwrite de
/// `IdentityMismatch`) : `git config --local` clé par clé, une clé qui ne doit pas exister est retirée,
/// les autres sections ne sont pas touchées.
pub fn overwrite_profile(repo: &Path, profile: &Profile, home: &Path) -> Result<(), String> {
    let expected = expected_values(profile, home)?;
    let local = read_local(repo, home)?;
    for (key, value) in &expected {
        match value {
            Some(value) if local.get(key) == Some(value) => {}
            Some(value) => {
                let out = git(repo, home, &["config", "--local", key, value])?;
                if !out.status.success() {
                    return Err(format!(
                        "{key} could not be written: {}",
                        String::from_utf8_lossy(&out.stderr).trim()
                    ));
                }
            }
            None if local.contains_key(key) => {
                let out = git(repo, home, &["config", "--local", "--unset-all", key])?;
                if !out.status.success() {
                    return Err(format!(
                        "{key} could not be removed: {}",
                        String::from_utf8_lossy(&out.stderr).trim()
                    ));
                }
            }
            None => {}
        }
    }
    ensure_ssh_program(repo, profile, home)
}

/// Résultat de la propagation d'un profil modifié vers un dépôt (contrat interne).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Propagation {
    /// Les quatre valeurs locales étaient celles de l'ancien profil : celles du nouveau sont écrites.
    Rewritten,
    /// Une valeur locale diffère ou manque (alors qu'une autre est présente), ou les valeurs de l'ancien
    /// profil sont impossibles à calculer : rien n'est écrit, le dépôt est à lister.
    ChangedByHand,
    /// Aucune de `user.name`, `user.email`, `core.sshCommand` : dépôt non visé, rien n'est écrit ni listé.
    NotTargeted,
}

/// Modification d'un profil : écrit les valeurs de `new` seulement si les quatre valeurs locales de `repo`
/// sont toutes celles de `old` (une valeur absente est un écart). Sans aucune des trois clés d'identité, le
/// dépôt n'est pas visé. Dans tous les autres cas, ne touche à rien.
pub fn propagate_profile(
    repo: &Path,
    old: &Profile,
    new: &Profile,
    home: &Path,
) -> Result<Propagation, String> {
    let (Ok(expected_old), local) = (expected_values(old, home), read_local(repo, home)?) else {
        return Ok(Propagation::ChangedByHand);
    };
    // L'ancienne valeur de `user.signingkey` pour la clé de `old` vaut celle de `old` ; l'écriture de `new` la remplace.
    let local = with_current_signing_key(old, home, &local).unwrap_or(local);
    match compare_for_attach(&expected_old, &local) {
        ApplyOutcome::Written => Ok(Propagation::NotTargeted),
        ApplyOutcome::Differs => Ok(Propagation::ChangedByHand),
        ApplyOutcome::Conform => {
            overwrite_profile(repo, new, home)?;
            Ok(Propagation::Rewritten)
        }
    }
}

/// Écrit l'identité de `profile` dans le `.git/config` local de `repo`, sans dialogue, seulement si aucune de
/// `user.name`, `user.email`, `core.sshCommand` n'existe : les clés absentes, une à une par
/// `git config --local`, rien d'autre. Conforme : aucune écriture du profil. Une valeur locale qui diffère du profil, ou
/// une de ces trois clés présente sans que les quatre valeurs soient celles du profil (valeur absente
/// comprise) : `Differs`, aucune écriture non plus. Écrit ou conforme : `ensure_ssh_program` passe ensuite.
pub fn apply_profile(repo: &Path, profile: &Profile, home: &Path) -> Result<ApplyOutcome, String> {
    let local = replace_former_signing_key(repo, profile, home, read_local(repo, home)?)?;
    apply_profile_over(repo, profile, home, &local)
}

/// Comme `apply_profile`, avec les valeurs locales `local` déjà lues.
pub fn apply_profile_over(
    repo: &Path,
    profile: &Profile,
    home: &Path,
    local: &LocalValues,
) -> Result<ApplyOutcome, String> {
    let expected = expected_values(profile, home)?;
    let outcome = compare_for_attach(&expected, local);
    if outcome == ApplyOutcome::Conform {
        // Dépôt conforme écrit avant `ensure_ssh_program` : complété sans dialogue.
        ensure_ssh_program(repo, profile, home)?;
    }
    if outcome != ApplyOutcome::Written {
        return Ok(outcome);
    }
    for (key, value) in &expected {
        let Some(value) = value else { continue };
        if local.get(key) == Some(value) {
            continue;
        }
        let out = git(repo, home, &["config", "--local", key, value])?;
        if !out.status.success() {
            return Err(format!(
                "{key} could not be written: {}",
                String::from_utf8_lossy(&out.stderr).trim()
            ));
        }
    }
    ensure_ssh_program(repo, profile, home)?;
    Ok(ApplyOutcome::Written)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn last_value_wins_like_git_config_get() {
        let config = LocalConfig::parse("user.email\na@x\0user.email\nb@x\0");
        assert_eq!(config.get("user.email"), Some("b@x"));
    }

    #[test]
    fn section_and_name_ignore_case_but_not_subsection() {
        let config = LocalConfig::parse(
            "core.sshcommand\nssh -i k\0remote.origin.url\nu\0remote.Up.url\nv\0",
        );
        assert_eq!(config.get("core.sshCommand"), Some("ssh -i k"));
        assert_eq!(config.get("REMOTE.origin.URL"), Some("u"));
        assert_eq!(config.get("remote.up.url"), None);
        assert_eq!(config.get("remote.Up.url"), Some("v"));
    }

    #[test]
    fn values_keep_newlines_and_keys_without_value_are_empty() {
        let config = LocalConfig::parse("user.name\nA\nB\0commit.gpgsign\0");
        assert_eq!(config.get("user.name"), Some("A\nB"));
        assert_eq!(config.get("commit.gpgsign"), Some(""));
        assert_eq!(config.get("gpg.format"), None);
    }
}
