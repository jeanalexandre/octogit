//! Crate `app` : commandes et événements Tauri seulement ; la logique vit dans les autres crates
//! ou dans des modules testables sans runtime (`launch`).

pub mod about;
pub mod attach;
pub mod clone;
pub mod commands;
pub mod conflict;
pub mod data_check;
pub mod detail;
pub mod fetch;
pub mod launch;
pub mod open;
pub mod palettes;
pub mod preferences;
pub mod profiles;
pub mod propagate;
pub mod rebase_plan;
pub mod report_bug;
pub mod ssh_keys;
pub mod update;
pub mod working_tree;
pub mod worktree;

use std::path::PathBuf;

use octogit_platform::{KeychainStore, PassphraseStore};

use tauri_specta::{collect_commands, collect_events, Builder};

/// Dossier de données : `OCTOGIT_DATA_DIR`, sinon `.dev-data/` du repo en développement,
/// sinon le dossier `Octogit` de l'espace de données du système dans l'application livrée
/// (voir `octogit_platform::data_dir`).
pub fn data_dir() -> PathBuf {
    if let Some(dir) = std::env::var_os("OCTOGIT_DATA_DIR") {
        return PathBuf::from(dir);
    }
    if cfg!(debug_assertions) {
        return PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../.dev-data");
    }
    octogit_platform::data_dir()
}

/// Dossier personnel (`HOME`, `USERPROFILE` sous Windows) : `~` des règles Path et des clés SSH des profils.
pub fn home_dir() -> PathBuf {
    octogit_platform::home_dir()
}

/// Dossier SSH : `OCTOGIT_SSH_DIR` (tests et pont de test), sinon `.ssh` du dossier personnel.
pub fn ssh_dir() -> PathBuf {
    octogit_platform::ssh_dir()
}

/// Trousseau des passphrases SSH de l'application : toujours le trousseau du système. Aucune variable
/// ni option ne le remplace ; le faux trousseau du pont de test vit dans l'exemple `octogit-bridge`,
/// qui appelle `ssh_keys` avec son propre trousseau et n'est pas livré.
pub fn passphrase_store() -> Box<dyn PassphraseStore> {
    Box::new(KeychainStore)
}

/// Contrat entre Rust et TypeScript : commandes et événements exportés vers `src/lib/bindings.ts`.
pub fn builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new()
        .events(collect_events![
            working_tree::WorkingTreeChanged,
            about::AboutRequested,
            report_bug::ReportBugRequested,
            update::UpdateAvailable,
            working_tree::RepoConfigChanged,
            working_tree::RepositoryChanged,
            clone::CloneProgress
        ])
        .commands(collect_commands![
            commands::check_data_version,
            commands::quit_app,
            commands::get_launch_state,
            commands::install_command_line_tools,
            commands::copy_install_command,
            commands::open_git_install_page,
            commands::check_update,
            commands::open_release_page,
            commands::open_changelog_link,
            commands::copy_git_install_address,
            commands::get_system_description,
            commands::open_bug_report,
            commands::copy_bug_report_address,
            commands::open_edit_menu,
            commands::recheck_git,
            commands::list_recent_repositories,
            commands::open_repository,
            commands::open_worktree,
            commands::read_repository,
            commands::plan_delete_worktree,
            commands::delete_worktree,
            commands::locate_repository,
            commands::remove_recent_repository,
            commands::overwrite_identity,
            commands::import_local_config,
            commands::attach_repository,
            commands::choose_profile,
            commands::reset_to_rules,
            commands::has_manual_profile,
            commands::choose_folder,
            commands::get_last_clone_parent,
            commands::folder_not_empty,
            commands::clone_repository,
            commands::cancel_clone,
            commands::get_hidden_columns,
            commands::set_hidden_columns,
            commands::get_column_widths,
            commands::set_column_widths,
            commands::get_section_layout,
            commands::set_section_height,
            commands::set_section_collapsed,
            commands::get_panel_collapsed,
            commands::set_panel_collapsed,
            commands::get_collapsed_folders,
            commands::set_folder_collapsed,
            commands::get_graph_width,
            commands::set_graph_width,
            commands::get_commit_detail,
            commands::read_rebase_plan,
            commands::read_pushed_range,
            commands::read_range_length,
            commands::start_interactive_rebase,
            commands::commit_file_diff,
            commands::search_commit_messages,
            commands::get_working_tree,
            commands::get_graph,
            commands::stage_all,
            commands::unstage_all,
            commands::working_file_diff,
            commands::move_file,
            commands::move_lines,
            commands::discard_file,
            commands::discard_all,
            commands::commit,
            commands::stash_changes,
            commands::pop_stash,
            commands::apply_stash,
            commands::drop_stash,
            commands::reset_branch,
            commands::preview_reset_hard,
            commands::reset_hard,
            commands::cherry_pick,
            commands::merge_branch,
            commands::rebase_branch,
            commands::continue_operation,
            commands::abort_operation,
            commands::read_operation,
            commands::list_conflicts,
            commands::read_conflict_file,
            commands::resolve_conflict_file,
            commands::list_stash_conflicts,
            commands::resolve_stash_conflict_file,
            commands::resolve_unmergeable,
            commands::finish_stash_conflict,
            commands::abort_stash_conflict,
            commands::open_file_in_default_app,
            commands::revert,
            commands::amend_message,
            commands::get_commit_email,
            commands::get_identity_mismatch,
            commands::get_push_check,
            commands::watch_working_tree,
            commands::fetch_repository,
            commands::fetch_all_repository,
            commands::pull_repository,
            commands::checkout_repository,
            commands::check_branch_name,
            commands::create_branch_repository,
            commands::plan_delete_branch,
            commands::delete_branch_repository,
            commands::rename_branch_repository,
            commands::plan_delete_remote_branch,
            commands::delete_remote_branch_repository,
            commands::check_tag_name,
            commands::create_tag_repository,
            commands::tag_on_origin,
            commands::push_tag_repository,
            commands::delete_tag_repository,
            commands::push_repository,
            commands::list_push_remotes,
            commands::push_repository_to,
            commands::get_force_push_check,
            commands::force_push_repository,
            commands::fix_commit_identity,
            commands::get_sync_action,
            commands::set_sync_action,
            commands::get_diff_layout,
            commands::set_diff_layout,
            commands::get_theme,
            commands::set_theme,
            commands::get_palettes,
            commands::set_palettes,
            commands::list_custom_palettes,
            commands::save_custom_palette,
            commands::delete_custom_palette,
            commands::export_palette,
            commands::import_palette,
            commands::get_halo,
            commands::set_halo,
            commands::list_profiles,
            commands::save_profile,
            commands::list_profile_repositories,
            commands::delete_profile,
            commands::move_profile,
            commands::choose_ssh_key,
            commands::inspect_ssh_key,
            commands::unlock_ssh_key,
            commands::propose_ssh_key,
            commands::generate_ssh_key,
            commands::copy_public_key,
            commands::test_ssh_connection
        ])
}

pub fn run() {
    let builder = builder();
    let events = builder.clone();
    tauri::Builder::default()
        .manage(commands::WatchState::default())
        .manage(commands::CloneState::default())
        .setup(move |app| {
            octogit_platform::init_data_dir(app.handle())?;
            events.mount_events(app);
            octogit_platform::install_app_menu(app.handle())?;
            let handle = app.handle().clone();
            update::spawn_timer(
                app.package_info().version.to_string(),
                octogit_update::interval(),
                move |update| {
                    let _ = tauri_specta::Event::emit(&update::UpdateAvailable(update), &handle);
                },
            );
            Ok(())
        })
        .on_menu_event(|app, event| {
            if octogit_platform::is_about_menu_id(event.id().as_ref()) {
                let _ = tauri_specta::Event::emit(&about::AboutRequested, app);
            } else if octogit_platform::is_bug_report_menu_id(event.id().as_ref()) {
                let _ = tauri_specta::Event::emit(&report_bug::ReportBugRequested, app);
            }
        })
        .plugin(octogit_platform::dialog_plugin())
        .plugin(octogit_platform::clipboard_plugin())
        .plugin(octogit_platform::opener_plugin())
        .invoke_handler(builder.invoke_handler())
        .run(tauri::generate_context!())
        .expect("error while running Octogit");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_application_always_uses_the_keychain_of_its_system() {
        let name = |store: &dyn PassphraseStore| store.kind();
        assert_eq!(
            name(&*passphrase_store()),
            octogit_platform::keychain_kind(octogit_platform::Os::current())
        );
        #[cfg(target_os = "macos")]
        assert_eq!(name(&*passphrase_store()), "macos-keychain");
    }

    #[test]
    fn the_keychain_choice_reads_no_environment_variable() {
        // `passphrase_store()` n'a aucun paramètre et le source de production ne lit aucune variable
        // de trousseau : aucune variable, même celle du pont de test, ne change de trousseau.
        let lib = include_str!("lib.rs");
        let production = lib.split("#[cfg(test)]").next().unwrap();
        let body = production.split("pub fn passphrase_store").nth(1).unwrap();
        let body = body.split("\n}\n").next().unwrap();
        assert!(!body.contains("env::"));
        assert!(!production.contains("KEYCHAIN\""));
    }

    #[test]
    fn the_fake_file_keychain_exists_only_in_the_test_bridge() {
        let lib = include_str!("lib.rs");
        let commands = include_str!("commands.rs");
        let ssh_keys = include_str!("ssh_keys.rs");
        for source in [lib, commands, ssh_keys] {
            let production = source.split("#[cfg(test)]").next().unwrap();
            assert!(!production.contains("keychain-fake"));
        }
        let bridge = include_str!("../examples/octogit-bridge.rs");
        assert!(bridge.contains("keychain-fake"));
    }
}
