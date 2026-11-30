mod commands;
mod config;
mod frontmatter;
mod index;
mod model;
mod slug;
mod state;
mod watcher;
mod workspace;

use std::path::PathBuf;

use tauri::Manager;

use state::AppState;
use workspace::Workspace;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let config_dir = app.path().app_config_dir()?;
            std::fs::create_dir_all(&config_dir)?;

            let config_path = config_dir.join("settings.json");
            let settings = config::load(&config_path);

            let root = if settings.workspace.trim().is_empty() {
                app.path().document_dir()?.join("OpenStudy")
            } else {
                PathBuf::from(settings.workspace)
            };

            let workspace = Workspace::open(root).map_err(std::io::Error::other)?;
            let _ = workspace.rebuild_index();
            config::save(&config_path, workspace.root()).map_err(std::io::Error::other)?;
            let watcher = watcher::start(app.handle().clone(), workspace.root().to_path_buf()).ok();
            app.manage(AppState::new(workspace, config_path, watcher));

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::app_info,
            commands::workspace_info,
            commands::set_workspace,
            commands::create_semester,
            commands::create_course,
            commands::create_lecture,
            commands::create_notebook,
            commands::create_personal_note,
            commands::create_daily_note,
            commands::read_note,
            commands::save_note,
            commands::delete_entry,
            commands::search_notes,
            commands::backlinks,
            commands::rebuild_index,
        ])
        .run(tauri::generate_context!())
        .expect("error while running OpenStudy");
}
