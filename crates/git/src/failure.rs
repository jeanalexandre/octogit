//! Contrat d'erreur d'un geste refusé par Git (S-53) : une chaîne `message d'une ligne`, un saut de ligne, puis la
//! sortie brute de Git telle quelle. L'interface affiche la première ligne et, s'il y a une suite, un lien « Details »
//! qui la montre. Une erreur sans saut de ligne (refus nommé, timeout, « Git could not run. ») n'a pas de « Details ».

/// Erreur d'un échec de Git : « <Geste> failed: <première ligne utile> » (ni vide, ni un « hint: ») en message,
/// puis `raw` inchangée. `fallback` est le libellé du geste (« Fetch failed. ») : sans sortie (`raw` vide), c'est le
/// message, seul : Git n'a rien dit à montrer.
pub fn failure_text(fallback: &str, raw: &str) -> String {
    let raw = raw.trim();
    let message = raw
        .lines()
        .map(str::trim)
        // Un rebase écrit sa progression (« Rebasing (1/2) ») sur la ligne de l'erreur : seule l'erreur est le message.
        .map(|line| match line.strip_prefix("Rebasing (") {
            Some(rest) => rest.find("error:").map_or(line, |at| &rest[at..]),
            None => line,
        })
        .find(|line| !line.is_empty() && !line.starts_with("hint:"));
    match message {
        Some(message) => {
            let gesture = fallback.trim_end_matches('.');
            format!("{gesture}: {message}\n{raw}")
        }
        None => fallback.to_string(),
    }
}

/// Phrases de `git` ou de `ssh` qui disent que la machine n'atteint pas l'hôte (réseau coupé). Partagées par fetch,
/// pull, push, force push et push de tag : aucune sonde réseau, seule la sortie de Git décide.
const OFFLINE_MARKERS: [&str; 6] = [
    "Could not resolve hostname",
    "Could not resolve host",
    "Network is unreachable",
    "No route to host",
    "Connection timed out",
    "Connection refused",
];

/// Vrai si la sortie brute de Git dit que l'hôte n'est pas atteignable. Un refus d'authentification
/// (« Permission denied (publickey) ») n'en est pas un : le réseau répond.
pub(crate) fn output_is_offline(output: &str) -> bool {
    OFFLINE_MARKERS.iter().any(|m| output.contains(m))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{FetchError, ForcePushError, PullError, PushError, TagError};

    const MARKERS: [&str; 6] = [
        "ssh: Could not resolve hostname github.com: nodename nor servname provided",
        "fatal: unable to access 'https://x/': Could not resolve host: x",
        "connect to host x port 22: Network is unreachable",
        "connect to host x port 22: No route to host",
        "connect to host x port 22: Connection timed out",
        "connect to host x port 22: Connection refused",
    ];

    /// Les cinq gestes réseau rendent la même réponse pour la même sortie.
    fn offline_for_all(output: &str) -> [bool; 5] {
        let o = || output.to_string();
        [
            FetchError::Failed { output: o() }.is_offline(),
            PullError::Failed { output: o() }.is_offline(),
            PushError::Failed { output: o() }.is_offline(),
            ForcePushError::Failed { output: o() }.is_offline(),
            TagError::Failed { output: o() }.is_offline(),
        ]
    }

    #[test]
    fn synchroniser_ca_20_each_marker_is_offline_for_fetch_pull_and_push() {
        for marker in MARKERS {
            assert_eq!(offline_for_all(marker), [true; 5], "{marker}");
        }
    }

    #[test]
    fn synchroniser_ca_20_a_refused_key_or_a_missing_ref_is_not_offline() {
        for output in [
            "git@github.com: Permission denied (publickey).",
            "fatal: couldn't find remote ref main",
        ] {
            assert_eq!(offline_for_all(output), [false; 5], "{output}");
        }
    }

    #[test]
    fn synchroniser_ca_20_a_timeout_is_offline_and_a_spawn_failure_is_not() {
        let o = || String::new();
        assert!(FetchError::TimedOut { output: o() }.is_offline());
        assert!(PullError::TimedOut { output: o() }.is_offline());
        assert!(PushError::TimedOut { output: o() }.is_offline());
        assert!(ForcePushError::TimedOut { output: o() }.is_offline());
        assert!(TagError::TimedOut { output: o() }.is_offline());
        assert!(!FetchError::Spawn("x".into()).is_offline());
        assert!(!PullError::Spawn("x".into()).is_offline());
        assert!(!PushError::Spawn("x".into()).is_offline());
        assert!(!ForcePushError::Spawn("x".into()).is_offline());
        assert!(!TagError::Spawn("x".into()).is_offline());
        assert!(!PullError::NotPublished.is_offline());
        assert!(!PushError::NoOrigin.is_offline());
    }

    #[test]
    fn the_first_useful_line_is_the_message_and_the_raw_output_follows_unchanged() {
        let raw = "git@github.com: Permission denied (publickey).\nfatal: Could not read from remote repository.\n";
        assert_eq!(
            failure_text("Fetch failed.", raw),
            "Fetch failed: git@github.com: Permission denied (publickey).\ngit@github.com: Permission denied (publickey).\nfatal: Could not read from remote repository."
        );
    }

    #[test]
    fn hints_and_blank_lines_are_not_the_message() {
        let raw = "\nhint: waiting for your editor\nerror: Committing is not possible.";
        assert!(failure_text("Continue failed.", raw)
            .starts_with("Continue failed: error: Committing is not possible.\n"));
    }

    #[test]
    fn no_output_gives_the_fallback_alone() {
        assert_eq!(failure_text("Push failed.", "  \n"), "Push failed.");
    }
}
