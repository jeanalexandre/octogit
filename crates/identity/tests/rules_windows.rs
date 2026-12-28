//! Règles Path avec les règles des chemins Windows (`\` sépare les dossiers comme `/`). Ces tests tournent
//! sur les trois systèmes : le style des chemins est passé explicitement, la comparaison reste textuelle.

use std::path::Path;

use octogit_identity::rules::{expand_tilde_in, PathStyle};
use octogit_identity::{MatchingRule, RuleKind};

const HOME: &str = r"C:\Users\me";

fn windows_path_matches(pattern: &str, repo: &str) -> bool {
    MatchingRule {
        kind: RuleKind::Path,
        pattern: pattern.into(),
    }
    .matches_in(Path::new(repo), None, Path::new(HOME), PathStyle::Windows)
}

fn unix_path_matches(pattern: &str, repo: &str, home: &str) -> bool {
    MatchingRule {
        kind: RuleKind::Path,
        pattern: pattern.into(),
    }
    .matches_in(Path::new(repo), None, Path::new(home), PathStyle::Unix)
}

#[test]
fn a_tilde_double_star_rule_matches_the_folder_and_everything_below_it_on_windows() {
    let pattern = "~/Dev/Pro/**";
    assert!(windows_path_matches(pattern, r"C:\Users\me\Dev\Pro"));
    assert!(windows_path_matches(pattern, r"C:\Users\me\Dev\Pro\app"));
    assert!(windows_path_matches(pattern, r"C:\Users\me\Dev\Pro\a\b"));
    assert!(windows_path_matches(pattern, r"C:\Users\me\Dev\Pro\app\"));
    assert!(!windows_path_matches(pattern, r"C:\Users\me\Dev\Perso\app"));
    assert!(!windows_path_matches(
        pattern,
        r"C:\Users\me\Dev\Profile\app"
    ));
    assert!(!windows_path_matches(
        pattern,
        r"C:\Users\other\Dev\Pro\app"
    ));
}

#[test]
fn a_windows_pattern_may_be_written_with_slashes_or_backslashes() {
    assert!(windows_path_matches(
        r"~\Dev\Pro\**",
        r"C:\Users\me\Dev\Pro\app"
    ));
    assert!(!windows_path_matches(
        r"~\Dev\Pro\**",
        r"C:\Users\me\Dev\Perso\app"
    ));
    assert!(windows_path_matches(r"C:\Work\**", r"C:\Work\app"));
    assert!(windows_path_matches(r"C:\Work\**", r"C:\Work"));
    assert!(windows_path_matches("C:/Work/**", r"C:\Work\a\b"));
    assert!(!windows_path_matches("C:/Work/**", r"C:\Workshop\app"));
    // Sans joker : le dossier et tout ce qu'il contient.
    assert!(windows_path_matches(r"C:\Work", r"C:\Work"));
    assert!(windows_path_matches(r"C:\Work", r"C:\Work\app"));
    assert!(windows_path_matches(r"C:\Work\", r"C:\Work\a\b"));
    assert!(windows_path_matches("C:/Work", r"C:\Work\app"));
    assert!(!windows_path_matches(r"C:\Work", r"C:\Workshop"));
}

#[test]
fn star_and_question_mark_do_not_cross_a_backslash_on_windows() {
    assert!(windows_path_matches(r"C:\Work\*\app", r"C:\Work\x\app"));
    assert!(!windows_path_matches(r"C:\Work\*\app", r"C:\Work\x\y\app"));
    assert!(windows_path_matches(r"C:\Work\?\app", r"C:\Work\x\app"));
    assert!(!windows_path_matches(r"C:\Work\?\app", r"C:\Work\\app"));
    assert!(!windows_path_matches(r"C:\Work\x?y", r"C:\Work\x\y"));
}

#[test]
fn the_case_of_a_windows_path_still_counts() {
    assert!(!windows_path_matches(r"C:\Work\**", r"c:\work\app"));
}

#[test]
fn a_backslash_stays_an_ordinary_character_with_unix_paths() {
    assert!(unix_path_matches(
        r"/work/a\b/**",
        r"/work/a\b/app",
        "/home/me"
    ));
    assert!(!unix_path_matches(
        r"/work/a\b/**",
        "/work/a/b/app",
        "/home/me"
    ));
    assert!(unix_path_matches(r"/work/*", r"/work/x\y", "/home/me"));
    assert!(!unix_path_matches(
        r"~\Dev\**",
        "/home/me/Dev/app",
        "/home/me"
    ));
}

#[test]
fn the_tilde_is_followed_by_either_separator_on_windows_only() {
    assert_eq!(
        expand_tilde_in(r"~\.ssh\id_ed25519", Path::new(HOME), PathStyle::Windows),
        r"C:\Users\me\.ssh\id_ed25519"
    );
    assert_eq!(
        expand_tilde_in("~/.ssh/id_ed25519", Path::new(HOME), PathStyle::Windows),
        r"C:\Users\me/.ssh/id_ed25519"
    );
    assert_eq!(
        expand_tilde_in(r"~\.ssh\id_ed25519", Path::new("/home/me"), PathStyle::Unix),
        r"~\.ssh\id_ed25519"
    );
    assert_eq!(
        expand_tilde_in("~/.ssh/id_ed25519", Path::new("/home/me"), PathStyle::Unix),
        "/home/me/.ssh/id_ed25519"
    );
}
