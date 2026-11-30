use std::path::PathBuf;

use serde::Serialize;
use tauri::State;

use crate::config;
use crate::index;
use crate::model::*;
use crate::state::AppState;
use crate::workspace::Workspace;

#[derive(Serialize)]
pub struct AppInfo {
    name: &'static str,
    version: &'static str,
    os: &'static str,
    arch: &'static str,
}

#[tauri::command]
pub fn app_info() -> AppInfo {
    AppInfo {
        name: "OpenStudy",
        version: env!("CARGO_PKG_VERSION"),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    }
}

#[tauri::command]
pub fn workspace_info(state: State<'_, AppState>) -> Result<WorkspaceInfo, String> {
    state.workspace()?.scan()
}

#[tauri::command]
pub fn set_workspace(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> Result<WorkspaceInfo, String> {
    let path = path.trim().to_string();
    if path.is_empty() {
        return Err("Bitte einen Ordner auswählen.".to_string());
    }

    let workspace = Workspace::open(PathBuf::from(path))?;
    workspace.rebuild_index()?;
    config::save(&state.config_path, workspace.root())?;
    let watcher = crate::watcher::start(app, workspace.root().to_path_buf()).ok();
    let info = workspace.scan()?;
    state.replace_workspace(workspace, watcher)?;

    Ok(info)
}

#[tauri::command]
pub fn create_semester(
    state: State<'_, AppState>,
    title: String,
    start: Option<String>,
    end: Option<String>,
) -> Result<SemesterNode, String> {
    let workspace = state.workspace()?;
    let node = workspace.create_semester(&title, start, end)?;
    workspace.rebuild_index()?;
    Ok(node)
}

#[tauri::command]
pub fn create_course(
    state: State<'_, AppState>,
    semester_dir: String,
    title: String,
    lecturer: Option<String>,
) -> Result<CourseNode, String> {
    state
        .workspace()?
        .create_course(&semester_dir, &title, lecturer)
}

#[tauri::command]
pub fn create_lecture(
    state: State<'_, AppState>,
    course_dir: String,
    title: String,
) -> Result<Note, String> {
    state.workspace()?.create_lecture(&course_dir, &title)
}

#[tauri::command]
pub fn create_notebook(state: State<'_, AppState>, title: String) -> Result<NotebookNode, String> {
    state.workspace()?.create_notebook(&title)
}

#[tauri::command]
pub fn create_personal_note(
    state: State<'_, AppState>,
    notebook_dir: String,
    title: String,
) -> Result<Note, String> {
    state
        .workspace()?
        .create_personal_note(&notebook_dir, &title)
}

#[tauri::command]
pub fn create_daily_note(state: State<'_, AppState>, notebook_dir: String) -> Result<Note, String> {
    state.workspace()?.create_daily_note(&notebook_dir)
}

#[tauri::command]
pub fn read_note(state: State<'_, AppState>, path: String) -> Result<Note, String> {
    state.workspace()?.read_note(&path)
}

#[tauri::command]
pub fn save_note(
    state: State<'_, AppState>,
    path: String,
    title: String,
    body: String,
    tags: Vec<String>,
    expected_updated: Option<String>,
) -> Result<SaveOutcome, String> {
    state
        .workspace()?
        .save_note(&path, &title, &body, tags, expected_updated)
}

#[tauri::command]
pub fn delete_entry(state: State<'_, AppState>, path: String) -> Result<(), String> {
    state.workspace()?.delete_entry(&path)
}

#[tauri::command]
pub fn search_notes(
    state: State<'_, AppState>,
    query: String,
    limit: Option<u32>,
) -> Result<Vec<SearchHit>, String> {
    let workspace = state.workspace()?;
    index::search(&workspace.index_db(), &query, limit.unwrap_or(20) as usize)
}

#[tauri::command]
pub fn backlinks(state: State<'_, AppState>, path: String) -> Result<Vec<NoteRef>, String> {
    let workspace = state.workspace()?;
    index::backlinks(&workspace.index_db(), &path)
}

#[tauri::command]
pub fn rebuild_index(state: State<'_, AppState>) -> Result<usize, String> {
    state.workspace()?.rebuild_index()
}
