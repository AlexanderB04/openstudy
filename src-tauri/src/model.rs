use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SemesterMeta {
    #[serde(default)]
    pub schema: String,
    pub title: String,
    #[serde(default)]
    pub slug: String,
    #[serde(default)]
    pub program: String,
    #[serde(default)]
    pub term: String,
    #[serde(default)]
    pub year: i32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub number: Option<u32>,
    #[serde(default)]
    pub order: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end: Option<String>,
    #[serde(default)]
    pub created: String,
    #[serde(default)]
    pub updated: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProgramMeta {
    #[serde(default)]
    pub schema: String,
    pub title: String,
    #[serde(default)]
    pub slug: String,
    #[serde(default)]
    pub degree: String,
    #[serde(default = "default_area")]
    pub area: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub school_type: Option<String>,
    #[serde(default)]
    pub start: i32,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub order: i64,
    #[serde(default)]
    pub created: String,
    #[serde(default)]
    pub updated: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CourseMeta {
    #[serde(default)]
    pub schema: String,
    pub title: String,
    #[serde(default)]
    pub slug: String,
    #[serde(default)]
    pub semester: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub level: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hours: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lecturer: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub credits: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    #[serde(default)]
    pub order: i64,
    #[serde(default)]
    pub created: String,
    #[serde(default)]
    pub updated: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NoteMeta {
    #[serde(default)]
    pub schema: String,
    pub title: String,
    #[serde(default)]
    pub slug: String,
    #[serde(default = "default_area")]
    pub area: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notebook: Option<String>,
    #[serde(default)]
    pub program: String,
    #[serde(default)]
    pub course: String,
    #[serde(default)]
    pub semester: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lecture: Option<u32>,
    #[serde(default)]
    pub order: i64,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub created: String,
    #[serde(default)]
    pub updated: String,
}

fn default_area() -> String {
    "studium".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NotebookMeta {
    #[serde(default)]
    pub schema: String,
    pub title: String,
    #[serde(default)]
    pub slug: String,
    #[serde(default = "default_area")]
    pub area: String,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub order: i64,
    #[serde(default)]
    pub created: String,
    #[serde(default)]
    pub updated: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceInfo {
    pub path: String,
    pub programs: Vec<ProgramNode>,
    pub school: Vec<ProgramNode>,
    pub notebooks: Vec<NotebookNode>,
    pub note_count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProgramNode {
    pub dir: String,
    pub title: String,
    pub slug: String,
    pub degree: String,
    pub area: String,
    pub school_type: Option<String>,
    pub start: i32,
    pub color: String,
    pub order: i64,
    pub semesters: Vec<SemesterNode>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NotebookNode {
    pub dir: String,
    pub title: String,
    pub slug: String,
    pub color: String,
    pub order: i64,
    pub notes: Vec<NoteSummary>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteSummary {
    pub path: String,
    pub title: String,
    pub slug: String,
    pub updated: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SemesterNode {
    pub dir: String,
    pub title: String,
    pub slug: String,
    pub program: String,
    pub term: String,
    pub year: i32,
    pub number: Option<u32>,
    pub order: i64,
    pub courses: Vec<CourseNode>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CourseNode {
    pub dir: String,
    pub title: String,
    pub slug: String,
    pub area: String,
    pub level: Option<String>,
    pub hours: Option<u32>,
    pub lecturer: Option<String>,
    pub credits: Option<u32>,
    pub color: Option<String>,
    pub order: i64,
    pub lectures: Vec<LectureNode>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LectureNode {
    pub dir: String,
    pub title: String,
    pub slug: String,
    pub note_path: String,
    pub order: i64,
    pub updated: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Note {
    pub path: String,
    pub meta: NoteMeta,
    pub body: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct SaveOutcome {
    pub conflict: bool,
    pub note: Option<Note>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchHit {
    pub path: String,
    pub title: String,
    pub snippet: String,
    pub program: String,
    pub semester: String,
    pub course: String,
    pub tags: Vec<String>,
    pub updated: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SearchFilters {
    #[serde(default)]
    pub program: Option<String>,
    #[serde(default)]
    pub semester: Option<String>,
    #[serde(default)]
    pub course: Option<String>,
    #[serde(default)]
    pub tag: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct NoteRef {
    pub path: String,
    pub title: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfInfo {
    pub relative_path: String,
    pub absolute_path: String,
    pub name: String,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Highlight {
    pub id: String,
    pub page: u32,
    pub rects: Vec<Rect>,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub comment: String,
    #[serde(default)]
    pub created: String,
    #[serde(default)]
    pub updated: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InkPoint {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InkStroke {
    pub id: String,
    pub page: u32,
    #[serde(default)]
    pub color: String,
    #[serde(default = "default_ink_width")]
    pub width: f64,
    #[serde(default)]
    pub points: Vec<InkPoint>,
}

fn default_ink_width() -> f64 {
    2.0
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnnotationFile {
    #[serde(default)]
    pub schema: String,
    #[serde(default)]
    pub file: String,
    #[serde(default)]
    pub page_count: u32,
    #[serde(default)]
    pub highlights: Vec<Highlight>,
    #[serde(default)]
    pub ink: Vec<InkStroke>,
}

fn default_card_kind() -> String {
    "basic".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CardMask {
    #[serde(default)]
    pub id: String,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewEvent {
    pub at: String,
    pub rating: u32,
    #[serde(default)]
    pub fsrs_before: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Flashcard {
    pub id: String,
    #[serde(default = "default_card_kind")]
    pub kind: String,
    pub front: String,
    pub back: String,
    #[serde(default)]
    pub cloze: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image: Option<String>,
    #[serde(default)]
    pub masks: Vec<CardMask>,
    #[serde(default)]
    pub reversed: bool,
    #[serde(default)]
    pub typed: bool,
    #[serde(default)]
    pub suspended: bool,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub source_note: String,
    #[serde(default)]
    pub source_text: String,
    #[serde(default)]
    pub created: String,
    #[serde(default)]
    pub updated: String,
    #[serde(default)]
    pub reviews: u32,
    #[serde(default)]
    pub last_review: Option<String>,
    #[serde(default)]
    pub fsrs: serde_json::Value,
    #[serde(default)]
    pub history: Vec<ReviewEvent>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DayStat {
    pub date: String,
    pub reviews: u32,
    pub correct: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ForecastDay {
    pub date: String,
    pub due: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CardStats {
    pub total: u32,
    pub due: u32,
    pub new_cards: u32,
    pub suspended: u32,
    pub reviews: u32,
    pub correct: u32,
    pub accuracy: f64,
    pub streak_days: u32,
    pub history: Vec<DayStat>,
    pub forecast: Vec<ForecastDay>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlashcardDeck {
    #[serde(default)]
    pub schema: String,
    #[serde(default)]
    pub cards: Vec<Flashcard>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeckSummary {
    pub dir: String,
    pub title: String,
    pub area: String,
    pub total: usize,
    pub due: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct CardSuggestion {
    pub front: String,
    pub back: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackageManifest {
    pub schema: String,
    pub title: String,
    pub kind: String,
    pub area: String,
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub created: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PackageResult {
    pub path: String,
    pub title: String,
    pub kind: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskItem {
    pub id: String,
    pub file: String,
    pub line: usize,
    pub title: String,
    pub done: bool,
    pub due: Option<String>,
    #[serde(default = "default_priority")]
    pub priority: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub link: Option<String>,
    pub context: String,
    pub area: String,
}

fn default_priority() -> String {
    "normal".to_string()
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LearningObjective {
    pub text: String,
    pub note_path: String,
    pub note_title: String,
    pub card_count: u32,
    pub mastered_count: u32,
    pub due_count: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CourseProgress {
    pub total: u32,
    pub covered: u32,
    pub mastered: u32,
    pub objectives: Vec<LearningObjective>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuizQuestion {
    pub id: String,
    pub kind: String,
    pub prompt: String,
    pub answer: String,
    pub hint: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BibliographyEntry {
    pub id: String,
    #[serde(default)]
    pub key: String,
    pub title: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub year: String,
    #[serde(default)]
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct BibliographyFile {
    #[serde(default)]
    pub schema: String,
    #[serde(default)]
    pub entries: Vec<BibliographyEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrashItem {
    pub id: String,
    pub original_path: String,
    pub name: String,
    pub kind: String,
    pub deleted_at: String,
    #[serde(default)]
    pub legacy: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TrashIndex {
    #[serde(default)]
    pub schema: String,
    #[serde(default)]
    pub items: Vec<TrashItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupEntry {
    pub id: String,
    pub original_path: String,
    pub name: String,
    pub created_at: String,
    pub reason: String,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct BackupIndex {
    #[serde(default)]
    pub schema: String,
    #[serde(default)]
    pub entries: Vec<BackupEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppEvent {
    pub id: String,
    pub title: String,
    pub date: String,
    #[serde(default)]
    pub kind: String,
    #[serde(default)]
    pub course: String,
    #[serde(default)]
    pub created: String,
    #[serde(default)]
    pub updated: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EventsFile {
    #[serde(default)]
    pub schema: String,
    #[serde(default)]
    pub events: Vec<AppEvent>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentNote {
    pub path: String,
    pub title: String,
    pub updated: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TodayOverview {
    pub due_cards: usize,
    pub due_minutes: usize,
    pub tasks_today: usize,
    pub tasks_overdue: usize,
    pub upcoming_events: Vec<AppEvent>,
    pub recent_notes: Vec<RecentNote>,
    pub today_slots: Vec<TimetableSlot>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudyPlan {
    pub event_id: String,
    pub title: String,
    pub date: String,
    pub days_left: i64,
    pub total_cards: u32,
    pub due_cards: u32,
    pub cards_per_day: u32,
    pub minutes_per_day: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimetableSlot {
    pub id: String,
    pub day: u8,
    pub start: String,
    pub end: String,
    #[serde(default)]
    pub subject: String,
    #[serde(default)]
    pub teacher: String,
    #[serde(default)]
    pub room: String,
    #[serde(default)]
    pub created: String,
    #[serde(default)]
    pub updated: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimetableFile {
    #[serde(default)]
    pub schema: String,
    #[serde(default)]
    pub slots: Vec<TimetableSlot>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GradeEntry {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub kind: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub grade: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub points: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_points: Option<f64>,
    #[serde(default = "default_weight")]
    pub weight: f64,
    #[serde(default)]
    pub date: String,
    #[serde(default)]
    pub course: String,
    #[serde(default)]
    pub created: String,
    #[serde(default)]
    pub updated: String,
}

fn default_weight() -> f64 {
    1.0
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GradesFile {
    #[serde(default)]
    pub schema: String,
    #[serde(default)]
    pub entries: Vec<GradeEntry>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GradeSummary {
    pub average: Option<f64>,
    pub total_weight: f64,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitStatus {
    pub is_repo: bool,
    pub branch: String,
    pub remote: String,
    pub changes: Vec<String>,
    pub ahead: u32,
    pub behind: u32,
    pub last_commit: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncState {
    #[serde(default)]
    pub schema: String,
    #[serde(default)]
    pub last_synced_hash: String,
    #[serde(default)]
    pub last_sync_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncStatus {
    pub local_hash: String,
    pub remote_hash: String,
    pub last_synced_hash: String,
    pub local_changed: bool,
    pub remote_changed: bool,
    pub conflict: bool,
    pub remote_exists: bool,
    pub last_sync_at: String,
}
