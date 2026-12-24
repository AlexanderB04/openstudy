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
pub fn create_program(
    state: State<'_, AppState>,
    title: String,
    degree: String,
    start: Option<i32>,
    color: Option<String>,
    area: Option<String>,
    school_type: Option<String>,
) -> Result<ProgramNode, String> {
    state.workspace()?.create_program_in(
        area.as_deref().unwrap_or("studium"),
        &title,
        &degree,
        start,
        color,
        school_type,
    )
}

#[tauri::command]
pub fn update_program(
    state: State<'_, AppState>,
    program_dir: String,
    title: String,
    degree: String,
    start: i32,
    color: Option<String>,
    school_type: Option<String>,
) -> Result<(), String> {
    state.workspace()?.update_program_with_type(
        &program_dir,
        &title,
        &degree,
        start,
        color,
        school_type,
    )
}

#[tauri::command]
pub fn update_semester(
    state: State<'_, AppState>,
    semester_dir: String,
    term: String,
    year: i32,
    number: Option<u32>,
) -> Result<(), String> {
    state
        .workspace()?
        .update_semester(&semester_dir, &term, year, number)
}

#[tauri::command]
pub fn create_semester(
    state: State<'_, AppState>,
    program_dir: String,
    term: String,
    year: i32,
    number: Option<u32>,
) -> Result<SemesterNode, String> {
    state
        .workspace()?
        .create_semester(&program_dir, &term, year, number)
}

#[tauri::command]
pub fn reorder_programs(state: State<'_, AppState>, dirs: Vec<String>) -> Result<(), String> {
    state.workspace()?.reorder_programs(dirs)
}

#[tauri::command]
pub fn reorder_semesters(
    state: State<'_, AppState>,
    program_dir: String,
    dirs: Vec<String>,
) -> Result<(), String> {
    state.workspace()?.reorder_semesters(&program_dir, dirs)
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn update_course(
    state: State<'_, AppState>,
    course_dir: String,
    title: String,
    lecturer: Option<String>,
    credits: Option<u32>,
    color: Option<String>,
    level: Option<String>,
    hours: Option<u32>,
) -> Result<(), String> {
    state.workspace()?.update_course_with_meta(
        &course_dir,
        &title,
        lecturer,
        credits,
        color,
        level,
        hours,
    )
}

#[tauri::command]
pub fn update_notebook(
    state: State<'_, AppState>,
    notebook_dir: String,
    title: String,
    color: Option<String>,
) -> Result<(), String> {
    state
        .workspace()?
        .update_notebook(&notebook_dir, &title, color)
}

#[tauri::command]
pub fn reorder_courses(
    state: State<'_, AppState>,
    semester_dir: String,
    dirs: Vec<String>,
) -> Result<(), String> {
    state.workspace()?.reorder_courses(&semester_dir, dirs)
}

#[tauri::command]
pub fn reorder_lectures(
    state: State<'_, AppState>,
    course_dir: String,
    dirs: Vec<String>,
) -> Result<(), String> {
    state.workspace()?.reorder_lectures(&course_dir, dirs)
}

#[tauri::command]
pub fn create_course(
    state: State<'_, AppState>,
    semester_dir: String,
    title: String,
    lecturer: Option<String>,
    level: Option<String>,
    hours: Option<u32>,
) -> Result<CourseNode, String> {
    state
        .workspace()?
        .create_course_with_meta(&semester_dir, &title, lecturer, level, hours)
}

#[tauri::command]
pub fn create_lecture(
    state: State<'_, AppState>,
    course_dir: String,
    title: String,
    template: Option<String>,
) -> Result<Note, String> {
    state
        .workspace()?
        .create_lecture_with_template(&course_dir, &title, template)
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
pub fn move_note(
    state: State<'_, AppState>,
    note_path: String,
    target_dir: String,
) -> Result<Note, String> {
    state.workspace()?.move_note(&note_path, &target_dir)
}

#[tauri::command]
pub fn delete_entry(state: State<'_, AppState>, path: String) -> Result<(), String> {
    state.workspace()?.delete_entry(&path)
}

#[tauri::command]
pub fn list_trash(state: State<'_, AppState>) -> Result<Vec<TrashItem>, String> {
    state.workspace()?.list_trash()
}

#[tauri::command]
pub fn restore_trash(state: State<'_, AppState>, id: String) -> Result<String, String> {
    state.workspace()?.restore_trash(&id)
}

#[tauri::command]
pub fn purge_trash(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.workspace()?.purge_trash(&id)
}

#[tauri::command]
pub fn empty_trash(state: State<'_, AppState>) -> Result<(), String> {
    state.workspace()?.empty_trash()
}

#[tauri::command]
pub fn list_backups(
    state: State<'_, AppState>,
    limit: Option<u32>,
) -> Result<Vec<BackupEntry>, String> {
    state
        .workspace()?
        .list_backups(limit.unwrap_or(50) as usize)
}

#[tauri::command]
pub fn restore_backup(state: State<'_, AppState>, id: String) -> Result<String, String> {
    state.workspace()?.restore_backup(&id)
}

#[tauri::command]
pub fn export_workspace(state: State<'_, AppState>, target: String) -> Result<String, String> {
    state.workspace()?.export_workspace(&target)
}

#[tauri::command]
pub fn restore_workspace(
    state: State<'_, AppState>,
    source: String,
    target: String,
) -> Result<String, String> {
    state.workspace()?.restore_workspace(&source, &target)
}

#[tauri::command]
pub fn search_notes(
    state: State<'_, AppState>,
    query: String,
    limit: Option<u32>,
    filters: Option<SearchFilters>,
) -> Result<Vec<SearchHit>, String> {
    let workspace = state.workspace()?;
    index::search(
        &workspace.index_db(),
        &query,
        limit.unwrap_or(20) as usize,
        &filters.unwrap_or_default(),
    )
}

#[tauri::command]
pub fn list_tags(state: State<'_, AppState>) -> Result<Vec<String>, String> {
    let workspace = state.workspace()?;
    index::list_tags(&workspace.index_db())
}

#[tauri::command]
pub fn backlinks(state: State<'_, AppState>, path: String) -> Result<Vec<NoteRef>, String> {
    let workspace = state.workspace()?;
    index::backlinks(&workspace.index_db(), &path)
}

#[tauri::command]
pub fn pdf_info(state: State<'_, AppState>, note_path: String) -> Result<Option<PdfInfo>, String> {
    state.workspace()?.pdf_info(&note_path)
}

#[tauri::command]
pub fn import_pdf(
    state: State<'_, AppState>,
    note_path: String,
    source: String,
) -> Result<PdfInfo, String> {
    state.workspace()?.import_pdf(&note_path, &source)
}

#[tauri::command]
pub fn read_annotations(
    state: State<'_, AppState>,
    note_path: String,
) -> Result<AnnotationFile, String> {
    state.workspace()?.read_annotations(&note_path)
}

#[tauri::command]
pub fn save_annotations(
    state: State<'_, AppState>,
    note_path: String,
    page_count: u32,
    highlights: Vec<Highlight>,
    ink: Vec<InkStroke>,
) -> Result<(), String> {
    state
        .workspace()?
        .save_annotations(&note_path, page_count, highlights, ink)
}

#[tauri::command]
pub fn create_card(
    state: State<'_, AppState>,
    note_path: String,
    front: String,
    back: String,
    source_text: Option<String>,
) -> Result<Flashcard, String> {
    state.workspace()?.create_card(
        &note_path,
        &front,
        &back,
        source_text.as_deref().unwrap_or(""),
    )
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn create_card_typed(
    state: State<'_, AppState>,
    note_path: String,
    kind: Option<String>,
    front: String,
    back: Option<String>,
    cloze: Option<String>,
    image: Option<String>,
    masks: Option<Vec<CardMask>>,
    reversed: Option<bool>,
    typed: Option<bool>,
    source_text: Option<String>,
) -> Result<Flashcard, String> {
    state.workspace()?.create_card_typed(
        &note_path,
        kind.as_deref().unwrap_or("basic"),
        &front,
        back.as_deref().unwrap_or(""),
        cloze.as_deref().unwrap_or(""),
        image.as_deref(),
        masks.unwrap_or_default(),
        reversed.unwrap_or(false),
        typed.unwrap_or(false),
        source_text.as_deref().unwrap_or(""),
    )
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn save_card_full(
    state: State<'_, AppState>,
    deck_dir: String,
    card_id: String,
    kind: String,
    front: String,
    back: String,
    cloze: Option<String>,
    image: Option<String>,
    masks: Option<Vec<CardMask>>,
    reversed: Option<bool>,
    typed: Option<bool>,
    suspended: Option<bool>,
    tags: Vec<String>,
) -> Result<Flashcard, String> {
    state.workspace()?.save_card_full(
        &deck_dir,
        &card_id,
        &kind,
        &front,
        &back,
        cloze.as_deref().unwrap_or(""),
        image.as_deref(),
        masks.unwrap_or_default(),
        reversed.unwrap_or(false),
        typed.unwrap_or(false),
        suspended.unwrap_or(false),
        tags,
    )
}

#[tauri::command]
pub fn move_card(
    state: State<'_, AppState>,
    deck_dir: String,
    card_id: String,
    target_deck: String,
) -> Result<Flashcard, String> {
    state
        .workspace()?
        .move_card(&deck_dir, &card_id, &target_deck)
}

#[tauri::command]
pub fn suspend_card(
    state: State<'_, AppState>,
    deck_dir: String,
    card_id: String,
    suspended: bool,
) -> Result<Flashcard, String> {
    state
        .workspace()?
        .suspend_card(&deck_dir, &card_id, suspended)
}

#[tauri::command]
pub fn undo_review(
    state: State<'_, AppState>,
    deck_dir: String,
    card_id: String,
) -> Result<Flashcard, String> {
    state.workspace()?.undo_review(&deck_dir, &card_id)
}

#[tauri::command]
pub fn card_stats(state: State<'_, AppState>, scope: Option<String>) -> Result<CardStats, String> {
    state.workspace()?.card_stats(scope.as_deref())
}

#[tauri::command]
pub fn read_deck(state: State<'_, AppState>, deck_dir: String) -> Result<FlashcardDeck, String> {
    state.workspace()?.read_deck(&deck_dir)
}

#[tauri::command]
pub fn list_decks(state: State<'_, AppState>) -> Result<Vec<DeckSummary>, String> {
    state.workspace()?.list_decks()
}

#[tauri::command]
pub fn save_card(
    state: State<'_, AppState>,
    deck_dir: String,
    card_id: String,
    front: String,
    back: String,
    tags: Vec<String>,
) -> Result<Flashcard, String> {
    state
        .workspace()?
        .save_card(&deck_dir, &card_id, &front, &back, tags)
}

#[tauri::command]
pub fn review_card(
    state: State<'_, AppState>,
    deck_dir: String,
    card_id: String,
    fsrs: serde_json::Value,
    reviewed_at: String,
) -> Result<Flashcard, String> {
    state
        .workspace()?
        .review_card(&deck_dir, &card_id, fsrs, &reviewed_at)
}

#[tauri::command]
pub fn delete_card(
    state: State<'_, AppState>,
    deck_dir: String,
    card_id: String,
) -> Result<(), String> {
    state.workspace()?.delete_card(&deck_dir, &card_id)
}

#[tauri::command]
pub fn suggest_cards(
    state: State<'_, AppState>,
    note_path: String,
) -> Result<Vec<CardSuggestion>, String> {
    state.workspace()?.suggest_cards(&note_path)
}

#[tauri::command]
pub fn export_note_markdown(
    state: State<'_, AppState>,
    note_path: String,
    target: String,
) -> Result<String, String> {
    state.workspace()?.export_note_markdown(&note_path, &target)
}

#[tauri::command]
pub fn export_package(
    state: State<'_, AppState>,
    note_path: String,
    target: String,
) -> Result<PackageResult, String> {
    state
        .workspace()?
        .export_package_for_note(&note_path, &target)
}

#[tauri::command]
pub fn import_package(state: State<'_, AppState>, source: String) -> Result<PackageResult, String> {
    state.workspace()?.import_package(&source)
}

#[tauri::command]
pub fn save_export_bytes(target: String, bytes: Vec<u8>) -> Result<(), String> {
    let path = std::path::PathBuf::from(target);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|error| format!("Zielordner konnte nicht angelegt werden: {error}"))?;
    }
    std::fs::write(&path, bytes)
        .map_err(|error| format!("Exportdatei konnte nicht geschrieben werden: {error}"))
}

#[tauri::command]
pub fn save_note_image(
    state: State<'_, AppState>,
    note_path: String,
    bytes: Vec<u8>,
    extension: String,
) -> Result<String, String> {
    state
        .workspace()?
        .save_note_image(&note_path, &bytes, &extension)
}

#[tauri::command]
pub fn read_note_image(
    state: State<'_, AppState>,
    note_path: String,
    src: String,
) -> Result<String, String> {
    let target = state.workspace()?.resolve_note_image(&note_path, &src)?;
    read_image_data_url(target.to_string_lossy().to_string())
}

#[tauri::command]
pub fn read_image_data_url(path: String) -> Result<String, String> {
    use base64::Engine;

    let source = std::path::PathBuf::from(&path);
    if !source.is_file() {
        return Err("Die Bilddatei wurde nicht gefunden.".to_string());
    }

    let size = std::fs::metadata(&source)
        .map_err(|error| format!("Bild konnte nicht gelesen werden: {error}"))?
        .len();
    if size > 8 * 1024 * 1024 {
        return Err("Das Bild ist größer als 8 MB.".to_string());
    }

    let extension = source
        .extension()
        .map(|value| value.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let mime = match extension.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        _ => return Err("Unterstützt werden PNG, JPG, GIF und WebP.".to_string()),
    };

    let bytes = std::fs::read(&source)
        .map_err(|error| format!("Bild konnte nicht gelesen werden: {error}"))?;
    let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);

    Ok(format!("data:{mime};base64,{encoded}"))
}

#[tauri::command]
pub fn list_tasks(state: State<'_, AppState>) -> Result<Vec<TaskItem>, String> {
    state.workspace()?.list_tasks()
}

#[tauri::command]
pub fn toggle_task(
    state: State<'_, AppState>,
    file_path: String,
    line: usize,
    done: bool,
) -> Result<(), String> {
    state.workspace()?.toggle_task(&file_path, line, done)
}

#[tauri::command]
pub fn add_task(
    state: State<'_, AppState>,
    deck_dir: String,
    title: String,
    due: Option<String>,
    priority: Option<String>,
    tags: Option<Vec<String>>,
    link: Option<String>,
) -> Result<TaskItem, String> {
    state.workspace()?.add_task_full(
        &deck_dir,
        &title,
        due,
        priority,
        tags.unwrap_or_default(),
        link,
    )
}

#[tauri::command]
pub fn list_bibliography(state: State<'_, AppState>) -> Result<Vec<BibliographyEntry>, String> {
    state.workspace()?.list_bibliography()
}

#[tauri::command]
pub fn add_bibliography_entry(
    state: State<'_, AppState>,
    title: String,
    author: String,
    year: String,
    url: String,
) -> Result<BibliographyEntry, String> {
    state
        .workspace()?
        .add_bibliography_entry(&title, &author, &year, &url)
}

#[tauri::command]
pub fn delete_bibliography_entry(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.workspace()?.delete_bibliography_entry(&id)
}

#[tauri::command]
pub fn import_bibtex(state: State<'_, AppState>, source: String) -> Result<usize, String> {
    state.workspace()?.import_bibtex(&source)
}

#[tauri::command]
pub fn course_progress(
    state: State<'_, AppState>,
    course_dir: String,
) -> Result<CourseProgress, String> {
    state.workspace()?.course_progress(&course_dir)
}

#[tauri::command]
pub fn generate_quiz(
    state: State<'_, AppState>,
    note_path: String,
) -> Result<Vec<QuizQuestion>, String> {
    state.workspace()?.generate_quiz(&note_path)
}

#[tauri::command]
pub fn import_vocab_csv(
    state: State<'_, AppState>,
    deck_dir: String,
    source: String,
) -> Result<usize, String> {
    state.workspace()?.import_vocab_csv(&deck_dir, &source)
}

#[tauri::command]
pub fn list_events(state: State<'_, AppState>) -> Result<Vec<AppEvent>, String> {
    state.workspace()?.list_events()
}

#[tauri::command]
pub fn add_event(
    state: State<'_, AppState>,
    title: String,
    date: String,
    kind: Option<String>,
    course: Option<String>,
) -> Result<AppEvent, String> {
    state.workspace()?.add_event(
        &title,
        &date,
        kind.as_deref().unwrap_or("sonstiges"),
        course.as_deref().unwrap_or(""),
    )
}

#[tauri::command]
pub fn update_event(
    state: State<'_, AppState>,
    id: String,
    title: String,
    date: String,
    kind: Option<String>,
    course: Option<String>,
) -> Result<AppEvent, String> {
    state.workspace()?.update_event(
        &id,
        &title,
        &date,
        kind.as_deref().unwrap_or("sonstiges"),
        course.as_deref().unwrap_or(""),
    )
}

#[tauri::command]
pub fn delete_event(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.workspace()?.delete_event(&id)
}

#[tauri::command]
pub fn today_overview(state: State<'_, AppState>) -> Result<TodayOverview, String> {
    state.workspace()?.today_overview()
}

#[tauri::command]
pub fn study_plan(state: State<'_, AppState>, event_id: String) -> Result<StudyPlan, String> {
    state.workspace()?.study_plan(&event_id)
}

#[tauri::command]
pub fn export_ics(state: State<'_, AppState>, target: String) -> Result<String, String> {
    state.workspace()?.export_ics(&target)
}

#[tauri::command]
pub fn import_ics(state: State<'_, AppState>, source: String) -> Result<usize, String> {
    state.workspace()?.import_ics(&source)
}

#[tauri::command]
pub fn list_slots(state: State<'_, AppState>) -> Result<Vec<TimetableSlot>, String> {
    state.workspace()?.list_slots()
}

#[tauri::command]
pub fn add_slot(
    state: State<'_, AppState>,
    day: u8,
    start: String,
    end: String,
    subject: String,
    teacher: Option<String>,
    room: Option<String>,
) -> Result<TimetableSlot, String> {
    state.workspace()?.add_slot(
        day,
        &start,
        &end,
        &subject,
        teacher.as_deref().unwrap_or(""),
        room.as_deref().unwrap_or(""),
    )
}

#[tauri::command]
pub fn delete_slot(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.workspace()?.delete_slot(&id)
}

#[tauri::command]
pub fn list_grades(state: State<'_, AppState>) -> Result<Vec<GradeEntry>, String> {
    state.workspace()?.list_grades()
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn add_grade(
    state: State<'_, AppState>,
    title: String,
    kind: Option<String>,
    grade: Option<f64>,
    points: Option<f64>,
    max_points: Option<f64>,
    weight: Option<f64>,
    date: Option<String>,
    course: Option<String>,
) -> Result<GradeEntry, String> {
    state.workspace()?.add_grade(
        &title,
        kind.as_deref().unwrap_or("sonstiges"),
        grade,
        points,
        max_points,
        weight.unwrap_or(1.0),
        date.as_deref().unwrap_or(""),
        course.as_deref().unwrap_or(""),
    )
}

#[tauri::command]
pub fn delete_grade(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.workspace()?.delete_grade(&id)
}

#[tauri::command]
pub fn grade_summary(state: State<'_, AppState>) -> Result<GradeSummary, String> {
    state.workspace()?.grade_summary()
}

#[tauri::command]
pub fn quick_capture(state: State<'_, AppState>, text: String) -> Result<Note, String> {
    state.workspace()?.quick_capture(&text)
}

#[tauri::command]
pub fn import_anki(
    state: State<'_, AppState>,
    deck_dir: String,
    source: String,
) -> Result<usize, String> {
    state.workspace()?.import_anki(&deck_dir, &source)
}

#[tauri::command]
pub fn import_markdown_folder(
    state: State<'_, AppState>,
    course_dir: String,
    source_dir: String,
) -> Result<usize, String> {
    state
        .workspace()?
        .import_markdown_folder(&course_dir, &source_dir)
}

#[tauri::command]
pub fn git_status(state: State<'_, AppState>) -> Result<GitStatus, String> {
    state.workspace()?.git_status()
}

#[tauri::command]
pub fn git_init(state: State<'_, AppState>) -> Result<GitStatus, String> {
    state.workspace()?.git_init()
}

#[tauri::command]
pub fn git_set_remote(state: State<'_, AppState>, url: String) -> Result<GitStatus, String> {
    state.workspace()?.git_set_remote(&url)
}

#[tauri::command]
pub fn git_commit(state: State<'_, AppState>, message: String) -> Result<GitStatus, String> {
    state.workspace()?.git_commit(&message)
}

#[tauri::command]
pub fn git_pull(state: State<'_, AppState>) -> Result<GitStatus, String> {
    state.workspace()?.git_pull()
}

#[tauri::command]
pub fn git_push(state: State<'_, AppState>) -> Result<GitStatus, String> {
    state.workspace()?.git_push()
}

#[tauri::command]
pub fn ai_suggest_cards(
    state: State<'_, AppState>,
    note_path: String,
    endpoint: String,
    model: String,
    count: Option<u8>,
) -> Result<Vec<CardSuggestion>, String> {
    state
        .workspace()?
        .ai_suggest_cards(&note_path, &endpoint, &model, count.unwrap_or(5))
}

#[tauri::command]
pub fn ocr_image(source: String) -> Result<String, String> {
    crate::ocr::recognize_text(&source)
}

#[tauri::command]
pub fn sync_status(
    state: State<'_, AppState>,
    url: String,
    username: Option<String>,
    password: Option<String>,
    passphrase: Option<String>,
) -> Result<SyncStatus, String> {
    state.workspace()?.sync_status(
        &url,
        username.as_deref().unwrap_or(""),
        password.as_deref().unwrap_or(""),
        passphrase.as_deref().unwrap_or(""),
    )
}

#[tauri::command]
pub fn sync_upload(
    state: State<'_, AppState>,
    url: String,
    username: Option<String>,
    password: Option<String>,
    passphrase: Option<String>,
) -> Result<SyncStatus, String> {
    state.workspace()?.sync_upload(
        &url,
        username.as_deref().unwrap_or(""),
        password.as_deref().unwrap_or(""),
        passphrase.as_deref().unwrap_or(""),
    )
}

#[tauri::command]
pub fn sync_download(
    state: State<'_, AppState>,
    url: String,
    username: Option<String>,
    password: Option<String>,
    passphrase: Option<String>,
    target: String,
) -> Result<String, String> {
    state.workspace()?.sync_download(
        &url,
        username.as_deref().unwrap_or(""),
        password.as_deref().unwrap_or(""),
        passphrase.as_deref().unwrap_or(""),
        &target,
    )
}

#[tauri::command]
pub fn rebuild_index(state: State<'_, AppState>) -> Result<usize, String> {
    state.workspace()?.rebuild_index()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_dir(name: &str) -> std::path::PathBuf {
        let dir =
            std::env::temp_dir().join(format!("openstudy-command-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("test directory");
        dir
    }

    #[test]
    fn writes_export_bytes_and_creates_parent() {
        let dir = test_dir("export");
        let target = dir.join("nested/ausgabe.bin");

        save_export_bytes(target.to_string_lossy().to_string(), vec![1, 2, 3, 4]).expect("export");

        assert_eq!(std::fs::read(&target).expect("read"), vec![1, 2, 3, 4]);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn reads_png_as_data_url() {
        let dir = test_dir("png");
        let file = dir.join("bild.png");
        std::fs::write(&file, [0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]).expect("image");

        let url = read_image_data_url(file.to_string_lossy().to_string()).expect("data url");

        assert!(url.starts_with("data:image/png;base64,"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn rejects_unsupported_image_extensions() {
        let dir = test_dir("text");
        let file = dir.join("notiz.txt");
        std::fs::write(&file, b"kein bild").expect("file");

        let error = read_image_data_url(file.to_string_lossy().to_string())
            .expect_err("unsupported extension");

        assert!(error.contains("PNG"));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
