//! Décision de lancement : ouvrir le dernier dépôt dans `History`, sinon `Welcome`.
//! Aucune dépendance au runtime Tauri : testable seule.

use std::path::Path;

use octogit_store::Store;
use serde::Serialize;
use specta::Type;

use crate::attach::{attach_profile, MismatchView, ProfileBadgeView};
use crate::worktree::{worktree_views, WorktreeView};

/// Nombre de commits lus pour le graphe (liste virtualisée : 10 000 commits tiennent).
///
/// Limite connue : une ref plus ancienne que ces 10 000 commits (du plus récent au plus ancien)
/// reste dans `refs`, donc dans `BranchSidebar`, mais n'a ni nœud ni `RefLabel` dans le graphe.
/// Rien ne plante ; la limite est consignée dans `docs/known-limits.md`.
pub const COMMIT_LIMIT: usize = 10_000;

#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CommitView {
    pub id: String,
    pub summary: String,
    pub author: String,
    /// Adresse de l'auteur, pour l'infobulle de son nom.
    pub author_email: String,
    /// Secondes depuis l'epoch.
    pub timestamp: f64,
    /// Colonne du nœud dans le graphe.
    pub lane: u32,
    /// Indice de couleur de lane, de 0 à 5 (`lane-1`…`lane-6`).
    pub color: u32,
    /// Tronçons de lignes à tracer dans la hauteur de la ligne.
    pub edges: Vec<EdgeView>,
    /// Vrai quand le commit a au moins deux parents : l'interface le dessine en point plein.
    /// Le commit d'un stash en a aussi ; `CommitGraph` lui garde son carré.
    pub merge: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum EdgeKindView {
    /// La lane `from` traverse la ligne de haut en bas.
    Through,
    /// De la lane `from`, en haut de la ligne, vers le nœud (lane `to`).
    In,
    /// Du nœud (lane `from`) vers la lane `to`, en bas de la ligne.
    Out,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct EdgeView {
    pub kind: EdgeKindView,
    pub from: u32,
    pub to: u32,
    pub color: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct RepositoryView {
    pub name: String,
    pub path: String,
    pub commits: Vec<CommitView>,
    /// Branches locales, `origin/…`, tags et stashes ; chacune désigne un commit de `commits`.
    pub refs: Vec<RefView>,
    /// Worktrees du dépôt : le principal d'abord (sauf dépôt bare), puis les liés.
    pub worktrees: Vec<WorktreeView>,
    /// Profil rattaché par les règles à l'ouverture ; `None` : aucune règle ne correspond (ou lecture seule,
    /// comme après un fetch : l'appelant garde alors le profil déjà connu).
    pub profile: Option<ProfileBadgeView>,
    /// Écart entre le `.git/config` local et le profil rattaché (`IdentityMismatch`, rien n'a été écrit) ;
    /// `None` aussi après un fetch.
    pub mismatch: Option<MismatchView>,
}

impl RepositoryView {
    /// Rattache le dépôt à son profil (voir `attach_profile`) : badge et écart éventuel.
    pub fn attach(&mut self, store: &Store, path: &Path, home: &Path) {
        let attachment = attach_profile(store, path, home);
        self.profile = attachment.as_ref().map(|a| a.badge.clone());
        self.mismatch = attachment.and_then(|a| a.mismatch);
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum RefKindView {
    Branch,
    Remote,
    Tag,
    Stash,
}

#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct RefView {
    /// Nom court : `main`, `origin/main`, `v1.0.0`, `stash@{0}`.
    pub name: String,
    pub kind: RefKindView,
    /// Identifiant du commit désigné.
    pub target: String,
    /// Branche locale courante.
    pub current: bool,
    /// Branche distante suivie, s'il y en a une.
    pub upstream: Option<String>,
    /// Commits en avance sur la branche distante suivie.
    pub ahead: u32,
    /// Commits en retard sur la branche distante suivie.
    pub behind: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(tag = "screen", rename_all = "camelCase")]
pub enum LaunchState {
    History {
        repository: Box<RepositoryView>,
    },
    Welcome,
    /// Le dernier dépôt ouvert a disparu du disque (ou n'est plus un dépôt Git) : « Repository not found: <chemin> ».
    RepositoryNotFound {
        path: String,
    },
    /// Git n'est pas installé : `Welcome` propose l'installation des Command Line Tools.
    GitMissing,
}

/// L'ouverture de la page de Git a été refusée (Windows, Linux) : message brut du système et adresse de la page.
#[derive(Debug, Clone, PartialEq, Serialize, Type)]
pub struct GitInstallRefusal {
    pub output: String,
    pub address: String,
}

impl From<octogit_platform::GitPageRefused> for GitInstallRefusal {
    fn from(refused: octogit_platform::GitPageRefused) -> Self {
        GitInstallRefusal {
            output: refused.output,
            address: refused.address,
        }
    }
}

/// Lit le dépôt `path` pour `History` ; `None` si ce n'est pas un dépôt Git lisible.
pub fn repository_view(path: &Path) -> Option<RepositoryView> {
    repository_view_with_limit(path, COMMIT_LIMIT)
}

/// Comme `repository_view`, avec au plus `limit` commits (voir `COMMIT_LIMIT` pour les refs au-delà).
fn repository_view_with_limit(path: &Path, limit: usize) -> Option<RepositoryView> {
    // Les refs d'abord : déplacée entre les deux lectures, une ref diffère de celles montrées, le watcher la rapporte.
    let refs = octogit_git::read_refs_shown(path).ok()?;
    let commits = octogit_git::read_commits(path, limit).ok()?;
    Some(RepositoryView {
        name: folder_name(path),
        path: path.to_string_lossy().into_owned(),
        commits: commit_views(commits, None),
        refs: refs
            .into_iter()
            .map(|r| RefView {
                name: r.name,
                kind: match r.kind {
                    octogit_git::RefKind::Branch => RefKindView::Branch,
                    octogit_git::RefKind::Remote => RefKindView::Remote,
                    octogit_git::RefKind::Tag => RefKindView::Tag,
                    octogit_git::RefKind::Stash => RefKindView::Stash,
                },
                target: r.target,
                current: r.current,
                upstream: r.upstream,
                ahead: r.ahead,
                behind: r.behind,
            })
            .collect(),
        worktrees: worktree_views(path),
        profile: None,
        mismatch: None,
    })
}

/// Les commits avec leur mise en page ; `wip_head` : id du commit que HEAD désigne quand la ligne WIP existe
/// (sa lane est alors réservée, voir `octogit_git::layout`).
fn commit_views(commits: Vec<octogit_git::CommitInfo>, wip_head: Option<&str>) -> Vec<CommitView> {
    let rows = octogit_git::layout(&commits, wip_head);
    commits
        .into_iter()
        .zip(rows)
        .map(|(c, row)| CommitView {
            merge: c.parents.len() >= 2,
            id: c.id,
            summary: c.summary,
            author: c.author,
            author_email: c.author_email,
            timestamp: c.timestamp as f64,
            lane: row.lane as u32,
            color: row.color as u32,
            edges: row
                .edges
                .into_iter()
                .map(|e| EdgeView {
                    kind: match e.kind {
                        octogit_git::EdgeKind::Through => EdgeKindView::Through,
                        octogit_git::EdgeKind::In => EdgeKindView::In,
                        octogit_git::EdgeKind::Out => EdgeKindView::Out,
                    },
                    from: e.from as u32,
                    to: e.to as u32,
                    color: e.color as u32,
                })
                .collect(),
        })
        .collect()
}

/// Mise en page du graphe de `path` avec ou sans la ligne WIP : recalculée par `History` quand la ligne WIP
/// apparaît ou disparaît (la lane de la courante, ou celle du commit d'une HEAD détachée, est réservée tant qu'elle
/// existe). Les mêmes commits que `repository_view`, même limite.
pub fn graph_view(path: &Path, wip: bool) -> Option<Vec<CommitView>> {
    let commits = octogit_git::read_commits(path, COMMIT_LIMIT).ok()?;
    let head = if wip {
        octogit_git::head_commit(path)
    } else {
        None
    };
    Some(commit_views(commits, head.as_deref()))
}

/// Nom du dossier (dernier élément du chemin).
pub fn folder_name(path: &Path) -> String {
    path.file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.to_string_lossy().into_owned())
}

/// Git absent (`git --version` échoue) : `GitMissing`, sans lire aucun dépôt. Sinon dernier dépôt mémorisé et
/// lisible : `History`, rattaché à son profil ; dossier absent ou plus un dépôt : `RepositoryNotFound` ; aucun
/// dépôt mémorisé : `Welcome`.
pub fn launch_state(store: &Store) -> LaunchState {
    launch_state_with_git(store, &crate::home_dir(), octogit_platform::git_available())
}

/// Comme `launch_state`, avec le résultat du contrôle de Git et `home` donnés.
pub fn launch_state_with_git(store: &Store, home: &Path, git_available: bool) -> LaunchState {
    if git_available {
        launch_state_in(store, home)
    } else {
        LaunchState::GitMissing
    }
}

/// Comme `launch_state`, avec `home` pour `~` et pour le `HOME` de `git`.
pub fn launch_state_in(store: &Store, home: &Path) -> LaunchState {
    let Some(path) = store.last_repository() else {
        return LaunchState::Welcome;
    };
    match repository_view(&path) {
        Some(mut view) => {
            view.attach(store, &path, home);
            LaunchState::History {
                repository: Box::new(view),
            }
        }
        None => LaunchState::RepositoryNotFound {
            path: path.to_string_lossy().into_owned(),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::{Path, PathBuf};
    use std::process::Command;

    struct Workspace(PathBuf);

    impl Workspace {
        fn new() -> Self {
            use std::sync::atomic::{AtomicU32, Ordering};
            static N: AtomicU32 = AtomicU32::new(0);
            let dir = std::env::temp_dir().join(format!(
                "octogit-app-test-{}-{}",
                std::process::id(),
                N.fetch_add(1, Ordering::SeqCst)
            ));
            std::fs::create_dir_all(&dir).unwrap();
            Workspace(dir)
        }

        fn repo(&self, script: &str) -> PathBuf {
            let scripts = Path::new(env!("CARGO_MANIFEST_DIR")).join("../fixtures");
            let path = self.0.join("my-repo");
            let status = Command::new(scripts.join(script))
                .arg(&path)
                .status()
                .unwrap();
            assert!(status.success());
            path
        }

        fn store(&self) -> Store {
            Store::new(self.0.join("data"))
        }
    }

    impl Drop for Workspace {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn info(id: &str, parents: &[&str]) -> octogit_git::CommitInfo {
        octogit_git::CommitInfo {
            id: id.to_string(),
            summary: id.to_string(),
            author: "Jean-Alexandre Gautreau".to_string(),
            author_email: "jag@example.com".to_string(),
            timestamp: 1,
            parents: parents.iter().map(|p| p.to_string()).collect(),
        }
    }

    #[test]
    fn explorer_l_historique_ca_55_merge_is_true_only_with_two_parents_or_more() {
        let views = commit_views(
            vec![
                info("m", &["a", "b"]),
                info("a", &["r"]),
                info("b", &["r"]),
                info("r", &[]),
            ],
            None,
        );
        let merge: Vec<(&str, bool)> = views.iter().map(|v| (v.id.as_str(), v.merge)).collect();
        assert_eq!(
            merge,
            [("m", true), ("a", false), ("b", false), ("r", false)]
        );
    }

    #[test]
    fn explorer_l_historique_ca_30_stash_commit_keeps_its_git_parents_so_merge_is_true() {
        // Le commit d'un stash a deux parents (ou plus) : `merge` le dit tel quel ;
        // c'est `CommitGraph` qui donne le carré du stash la priorité sur le point.
        let views = commit_views(vec![info("s", &["a", "i"]), info("a", &[])], None);
        assert!(views[0].merge);
        assert!(!views[1].merge);
    }

    #[test]
    fn remembered_repository_present_opens_history() {
        let ws = Workspace::new();
        let repo = ws.repo("simple.sh");
        let store = ws.store();
        store.record_opened(&repo, 1).unwrap();
        match launch_state(&store) {
            LaunchState::History { repository } => {
                assert_eq!(repository.name, "my-repo");
                assert_eq!(repository.path, repo.to_string_lossy());
                let summaries: Vec<&str> = repository
                    .commits
                    .iter()
                    .map(|c| c.summary.as_str())
                    .collect();
                assert_eq!(
                    summaries,
                    ["Fix parser bug", "Add parser", "Initial commit"]
                );
                assert_eq!(repository.commits[1].author, "Bob Durand");
            }
            other => panic!("expected History, got {other:?}"),
        }
    }

    #[test]
    fn repository_view_carries_the_lanes_of_each_commit() {
        let ws = Workspace::new();
        let repo = ws.repo("branches.sh");
        let view = repository_view(&repo).unwrap();
        let by = |summary: &str| view.commits.iter().find(|c| c.summary == summary).unwrap();
        let (main, feature) = (by("Main work"), by("Add profiles"));
        assert_eq!((main.lane, feature.lane), (0, 1));
        assert_ne!(main.color, feature.color);
        assert!(view.commits.iter().all(|c| c.color < 6));
        let merge = by("Merge feature/profiles");
        let out: Vec<(u32, u32)> = merge
            .edges
            .iter()
            .filter(|e| e.kind == EdgeKindView::Out)
            .map(|e| (e.from, e.to))
            .collect();
        assert_eq!(out, [(0, 0), (0, 1)]);
    }

    #[test]
    fn explorer_l_historique_ca_7_and_ca_10_repository_view_carries_the_refs_and_the_counters() {
        let ws = Workspace::new();
        let repo = ws.repo("refs.sh");
        let view = repository_view(&repo).unwrap();
        let by = |kind, name: &str| {
            view.refs
                .iter()
                .find(|r| r.kind == kind && r.name == name)
                .unwrap_or_else(|| panic!("no ref {name}"))
        };
        let develop = by(RefKindView::Branch, "develop");
        assert!(develop.current);
        assert_eq!(develop.upstream.as_deref(), Some("origin/develop"));
        assert_eq!((develop.ahead, develop.behind), (2, 3));
        by(RefKindView::Remote, "origin/spike/gix");
        by(RefKindView::Tag, "v1.1.0");
        let stash = by(RefKindView::Stash, "stash@{0}");
        assert!(view.commits.iter().any(|c| c.id == stash.target));
        assert!(view
            .refs
            .iter()
            .all(|r| view.commits.iter().any(|c| c.id == r.target)));
    }

    #[test]
    fn explorer_l_historique_ca_7_a_ref_beyond_the_commit_limit_stays_in_refs_without_a_node() {
        let ws = Workspace::new();
        let repo = ws.repo("refs.sh");
        let view = repository_view_with_limit(&repo, 3).unwrap();
        assert_eq!(view.commits.len(), 3);
        assert_eq!(view.refs.len(), 10);
        assert!(view
            .refs
            .iter()
            .any(|r| !view.commits.iter().any(|c| c.id == r.target)));
    }

    #[test]
    fn remembered_repository_without_commit_opens_empty_history() {
        let ws = Workspace::new();
        let repo = ws.repo("empty.sh");
        let store = ws.store();
        store.record_opened(&repo, 1).unwrap();
        match launch_state(&store) {
            LaunchState::History { repository } => assert!(repository.commits.is_empty()),
            other => panic!("expected History, got {other:?}"),
        }
    }

    #[test]
    fn demarrer_un_depot_ca_6_remembered_repository_missing_gives_the_not_found_state_with_its_path(
    ) {
        let ws = Workspace::new();
        let repo = ws.repo("simple.sh");
        let store = ws.store();
        store.record_opened(&repo, 1).unwrap();
        assert!(matches!(launch_state(&store), LaunchState::History { .. }));
        std::fs::remove_dir_all(&repo).unwrap();
        assert_eq!(
            launch_state(&store),
            LaunchState::RepositoryNotFound {
                path: repo.to_string_lossy().into_owned()
            }
        );
    }

    #[test]
    fn demarrer_un_depot_ca_6_remembered_folder_that_is_not_a_repository_gives_the_not_found_state()
    {
        let ws = Workspace::new();
        let repo = ws.repo("simple.sh");
        let store = ws.store();
        store.record_opened(&repo, 1).unwrap();
        assert!(matches!(launch_state(&store), LaunchState::History { .. }));
        std::fs::remove_dir_all(repo.join(".git")).unwrap();
        assert_eq!(
            launch_state(&store),
            LaunchState::RepositoryNotFound {
                path: repo.to_string_lossy().into_owned()
            }
        );
    }

    #[test]
    fn demarrer_un_depot_ca_20_without_git_the_launch_state_is_git_missing_even_with_a_last_repository(
    ) {
        let ws = Workspace::new();
        let repo = ws.repo("simple.sh");
        let store = ws.store();
        store.record_opened(&repo, 1).unwrap();
        let home = ws.0.join("home");
        assert_eq!(
            launch_state_with_git(&store, &home, false),
            LaunchState::GitMissing
        );
        // Dépôt introuvable ou aucun dépôt (CA-6, CA-1) : même état.
        std::fs::remove_dir_all(&repo).unwrap();
        assert_eq!(
            launch_state_with_git(&store, &home, false),
            LaunchState::GitMissing
        );
        let fresh = Store::new(ws.0.join("fresh-data"));
        assert_eq!(
            launch_state_with_git(&fresh, &home, false),
            LaunchState::GitMissing
        );
    }

    #[test]
    fn demarrer_un_depot_ca_23_once_git_answers_the_launch_state_is_the_normal_one() {
        let ws = Workspace::new();
        let repo = ws.repo("simple.sh");
        let store = ws.store();
        store.record_opened(&repo, 1).unwrap();
        let home = ws.0.join("home");
        assert!(matches!(
            launch_state_with_git(&store, &home, true),
            LaunchState::History { .. }
        ));
        std::fs::remove_dir_all(&repo).unwrap();
        assert_eq!(
            launch_state_with_git(&store, &home, true),
            LaunchState::RepositoryNotFound {
                path: repo.to_string_lossy().into_owned()
            }
        );
    }

    #[test]
    fn first_launch_opens_welcome() {
        let ws = Workspace::new();
        let repo = ws.repo("simple.sh");
        ws.store().record_opened(&repo, 1).unwrap();
        assert!(matches!(
            launch_state(&ws.store()),
            LaunchState::History { .. }
        ));
        let fresh = Store::new(ws.0.join("fresh-data"));
        assert_eq!(launch_state(&fresh), LaunchState::Welcome);
    }
}
