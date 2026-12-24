mod ai;
mod commands;
mod config;
mod frontmatter;
mod index;
mod model;
mod ocr;
mod slug;
mod state;
mod sync;
mod templates;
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
            commands::create_program,
            commands::update_program,
            commands::update_semester,
            commands::create_semester,
            commands::create_course,
            commands::create_lecture,
            commands::create_notebook,
            commands::create_personal_note,
            commands::create_daily_note,
            commands::reorder_programs,
            commands::reorder_semesters,
            commands::update_course,
            commands::update_notebook,
            commands::reorder_courses,
            commands::reorder_lectures,
            commands::read_note,
            commands::save_note,
            commands::delete_entry,
            commands::move_note,
            commands::list_trash,
            commands::restore_trash,
            commands::purge_trash,
            commands::empty_trash,
            commands::list_backups,
            commands::restore_backup,
            commands::export_workspace,
            commands::restore_workspace,
            commands::search_notes,
            commands::list_tags,
            commands::backlinks,
            commands::pdf_info,
            commands::import_pdf,
            commands::read_annotations,
            commands::save_annotations,
            commands::create_card,
            commands::create_card_typed,
            commands::save_card_full,
            commands::move_card,
            commands::suspend_card,
            commands::undo_review,
            commands::card_stats,
            commands::read_deck,
            commands::list_decks,
            commands::save_card,
            commands::review_card,
            commands::delete_card,
            commands::suggest_cards,
            commands::export_note_markdown,
            commands::export_package,
            commands::import_package,
            commands::save_export_bytes,
            commands::read_image_data_url,
            commands::read_note_image,
            commands::save_note_image,
            commands::list_tasks,
            commands::toggle_task,
            commands::add_task,
            commands::list_bibliography,
            commands::add_bibliography_entry,
            commands::delete_bibliography_entry,
            commands::import_bibtex,
            commands::list_events,
            commands::add_event,
            commands::update_event,
            commands::delete_event,
            commands::today_overview,
            commands::study_plan,
            commands::export_ics,
            commands::import_ics,
            commands::course_progress,
            commands::generate_quiz,
            commands::import_vocab_csv,
            commands::list_slots,
            commands::add_slot,
            commands::delete_slot,
            commands::list_grades,
            commands::add_grade,
            commands::delete_grade,
            commands::grade_summary,
            commands::quick_capture,
            commands::import_anki,
            commands::import_markdown_folder,
            commands::git_status,
            commands::git_init,
            commands::git_set_remote,
            commands::git_commit,
            commands::git_pull,
            commands::git_push,
            commands::ai_suggest_cards,
            commands::ocr_image,
            commands::sync_status,
            commands::sync_upload,
            commands::sync_download,
            commands::rebuild_index,
        ])
        .run(tauri::generate_context!())
        .expect("error while running OpenStudy");
}
