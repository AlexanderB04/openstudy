use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SemesterMeta {
    #[serde(default)]
    pub schema: String,
    pub title: String,
    #[serde(default)]
    pub slug: String,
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
pub struct CourseMeta {
    #[serde(default)]
    pub schema: String,
    pub title: String,
    #[serde(default)]
    pub slug: String,
    #[serde(default)]
    pub semester: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lecturer: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub credits: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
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
    pub course: String,
    #[serde(default)]
    pub semester: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lecture: Option<u32>,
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
    pub created: String,
    #[serde(default)]
    pub updated: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceInfo {
    pub path: String,
    pub semesters: Vec<SemesterNode>,
    pub notebooks: Vec<NotebookNode>,
    pub note_count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NotebookNode {
    pub dir: String,
    pub title: String,
    pub slug: String,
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
    pub courses: Vec<CourseNode>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CourseNode {
    pub dir: String,
    pub title: String,
    pub slug: String,
    pub lectures: Vec<LectureNode>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LectureNode {
    pub dir: String,
    pub title: String,
    pub slug: String,
    pub note_path: String,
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
}

#[derive(Debug, Clone, Serialize)]
pub struct NoteRef {
    pub path: String,
    pub title: String,
}
