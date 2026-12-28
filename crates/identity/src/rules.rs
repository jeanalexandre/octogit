//! Règles de rattachement d'un dépôt à un profil : Path (`~`, `*`, `**`) et Remote owner
//! (`github.com/<owner>/*`, lu sur le remote `origin` seulement).

use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::Profile;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuleKind {
    Path,
    RemoteOwner,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MatchingRule {
    pub kind: RuleKind,
    pub pattern: String,
}

/// Règles des chemins d'un système. Sous `Windows`, `\` sépare les dossiers comme `/`, dans le chemin du
/// dépôt comme dans le motif ; sous `Unix`, seul `/` sépare et `\` est un caractère ordinaire d'un nom.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PathStyle {
    Unix,
    Windows,
}

impl PathStyle {
    /// Les règles du système qui exécute l'application.
    pub fn native() -> Self {
        if cfg!(windows) {
            PathStyle::Windows
        } else {
            PathStyle::Unix
        }
    }

    fn is_separator(self, c: char) -> bool {
        c == '/' || (self == PathStyle::Windows && c == '\\')
    }

    /// Chaque séparateur devient `/`, le seul que `glob` connaisse.
    fn normalize(self, path: &str) -> String {
        match self {
            PathStyle::Unix => path.to_string(),
            PathStyle::Windows => path.replace('\\', "/"),
        }
    }
}

impl MatchingRule {
    /// La règle correspond-elle au dépôt `repo` dont `origin` a l'URL `origin_url` (`None` : pas d'`origin`) ?
    /// `home` remplace `~` dans une règle Path. Les chemins suivent les règles du système qui exécute.
    pub fn matches(&self, repo: &Path, origin_url: Option<&str>, home: &Path) -> bool {
        self.matches_in(repo, origin_url, home, PathStyle::native())
    }

    /// Comme `matches`, avec les règles de chemins `style` : seules les règles Path en dépendent.
    pub fn matches_in(
        &self,
        repo: &Path,
        origin_url: Option<&str>,
        home: &Path,
        style: PathStyle,
    ) -> bool {
        match self.kind {
            RuleKind::Path => path_matches(&self.pattern, repo, home, style),
            RuleKind::RemoteOwner => origin_url
                .and_then(remote_location)
                .is_some_and(|location| {
                    glob(
                        &chars(&self.pattern.trim().to_lowercase()),
                        &chars(&location.to_lowercase()),
                    )
                }),
        }
    }
}

/// Profil dont une règle correspond au dépôt, seulement si les règles d'un seul profil correspondent ;
/// celles de plusieurs profils : aucun (« No profile »). L'ordre de la liste ne départage rien.
pub fn unique_matching_profile<'a>(
    profiles: &'a [Profile],
    repo: &Path,
    origin_url: Option<&str>,
    home: &Path,
) -> Option<&'a Profile> {
    unique_matching_rule(profiles, repo, origin_url, home).map(|(profile, _)| profile)
}

/// Comme `unique_matching_profile`, avec la première règle de ce profil qui correspond (l'origine du
/// rattachement). Plusieurs règles du même profil qui correspondent comptent pour une seule correspondance.
pub fn unique_matching_rule<'a>(
    profiles: &'a [Profile],
    repo: &Path,
    origin_url: Option<&str>,
    home: &Path,
) -> Option<(&'a Profile, &'a MatchingRule)> {
    let mut matches = profiles.iter().filter_map(|p| {
        p.rules
            .iter()
            .find(|r| r.matches(repo, origin_url, home))
            .map(|r| (p, r))
    });
    let first = matches.next()?;
    matches.next().is_none().then_some(first)
}

fn chars(text: &str) -> Vec<char> {
    text.chars().collect()
}

/// `~` ou `~/…` en début de chemin devient `home` ; sous Windows, `~\…` aussi.
pub fn expand_tilde(path: &str, home: &Path) -> String {
    expand_tilde_in(path, home, PathStyle::native())
}

/// Comme `expand_tilde`, avec les règles de chemins `style`.
pub fn expand_tilde_in(path: &str, home: &Path, style: PathStyle) -> String {
    match path.strip_prefix('~') {
        Some("") => home.to_string_lossy().into_owned(),
        Some(rest) if rest.starts_with(|c| style.is_separator(c)) => {
            format!("{}{rest}", home.to_string_lossy())
        }
        _ => path.to_string(),
    }
}

fn path_matches(pattern: &str, repo: &Path, home: &Path, style: PathStyle) -> bool {
    let pattern = style.normalize(&expand_tilde_in(pattern.trim(), home, style));
    if pattern.is_empty() {
        return false;
    }
    let repo = style.normalize(&repo.to_string_lossy());
    let repo = chars(repo.trim_end_matches('/'));
    // Sans joker, le motif désigne le dossier et tout ce qu'il contient.
    let pattern = if pattern.contains(['*', '?']) {
        pattern
    } else {
        format!("{}/**", pattern.trim_end_matches('/'))
    };
    if glob(&chars(&pattern), &repo) {
        return true;
    }
    // `dossier/**` correspond aussi à `dossier` lui-même.
    pattern
        .strip_suffix("/**")
        .is_some_and(|folder| glob(&chars(folder), &repo))
}

/// `*` : tout sauf `/` ; `**` : tout, `/` compris ; `?` : un caractère sauf `/`.
fn glob(pattern: &[char], text: &[char]) -> bool {
    match pattern.first() {
        None => text.is_empty(),
        Some('*') if pattern.get(1) == Some(&'*') => {
            let rest = &pattern[2..];
            (0..=text.len()).any(|i| glob(rest, &text[i..]))
        }
        Some('*') => {
            let rest = &pattern[1..];
            let mut i = 0;
            loop {
                if glob(rest, &text[i..]) {
                    return true;
                }
                if i < text.len() && text[i] != '/' {
                    i += 1;
                } else {
                    return false;
                }
            }
        }
        Some('?') => text.first().is_some_and(|c| *c != '/') && glob(&pattern[1..], &text[1..]),
        Some(c) => text.first() == Some(c) && glob(&pattern[1..], &text[1..]),
    }
}

/// `hôte/propriétaire/dépôt` d'une URL SSH (`git@github.com:owner/repo.git`, `ssh://git@github.com/owner/repo`)
/// ou HTTPS (`https://github.com/owner/repo.git`) ; `None` pour un chemin local ou une forme inconnue.
pub fn remote_location(url: &str) -> Option<String> {
    let url = url.trim();
    let (host, path) = if let Some(rest) = ["https://", "http://", "ssh://", "git://"]
        .iter()
        .find_map(|scheme| url.strip_prefix(scheme))
    {
        let (authority, path) = rest.split_once('/')?;
        let host = authority.rsplit('@').next()?;
        (host.split(':').next()?, path)
    } else {
        // Forme scp : `[utilisateur@]hôte:chemin`, sans `/` avant les deux-points.
        let (authority, path) = url.split_once(':')?;
        if authority.contains('/') {
            return None;
        }
        (authority.rsplit('@').next()?, path)
    };
    let path = path.trim_matches('/');
    let path = path.strip_suffix(".git").unwrap_or(path);
    let mut parts = path.split('/');
    let (owner, repo) = (parts.next()?, parts.next()?);
    if host.is_empty() || owner.is_empty() || repo.is_empty() || parts.next().is_some() {
        return None;
    }
    Some(format!("{host}/{owner}/{repo}"))
}
