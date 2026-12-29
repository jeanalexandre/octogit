//! Les commandes de lecture relues au retour dans la fenêtre et au clic sur un commit ne s'exécutent pas sur
//! le fil principal : une commande Tauri `pub fn` synchrone y tourne et fige la fenêtre. Elles sont
//! `pub async fn` et confient leur travail à `spawn_blocking` (directement ou par `off_main_thread`). Ce test lit `commands.rs`.

const OFF_MAIN_THREAD: [&str; 10] = [
    "open_repository",
    "open_worktree",
    "read_repository",
    "get_identity_mismatch",
    "get_commit_detail",
    "get_commit_email",
    "commit_file_diff",
    "working_file_diff",
    "get_working_tree",
    "get_graph",
];

#[test]
fn read_commands_do_not_run_on_the_main_thread() {
    let source = include_str!("../src/commands.rs");
    let helper = source
        .find("async fn off_main_thread")
        .map(|start| &source[start..start + source[start..].find("\n}\n").unwrap()])
        .expect("off_main_thread exists");
    assert!(helper.contains("spawn_blocking"));
    for name in OFF_MAIN_THREAD {
        let async_decl = format!("pub async fn {name}(");
        let start = source
            .find(&async_decl)
            .unwrap_or_else(|| panic!("{name} is not an async command"));
        let body = &source[start..];
        let end = body.find("\n}\n").unwrap();
        assert!(
            body[..end].contains("spawn_blocking") || body[..end].contains("off_main_thread("),
            "{name} does not hand its work to spawn_blocking"
        );
    }
}
