use std::fs::{self, File};
use std::io::Write;
use std::path::{Component, Path, PathBuf};

use chrono::{Local, SecondsFormat};
use serde::Serialize;
use serde::de::DeserializeOwned;

use crate::frontmatter;
use crate::index;
use crate::model::*;
use crate::slug;

pub struct Workspace {
    root: PathBuf,
}

impl Workspace {
    pub fn open(root: PathBuf) -> Result<Self, String> {
        fs::create_dir_all(&root)
            .map_err(|error| format!("Datenordner konnte nicht angelegt werden: {error}"))?;
        fs::create_dir_all(root.join(".openstudy/backups"))
            .map_err(|error| format!("Backup-Ordner konnte nicht angelegt werden: {error}"))?;
        fs::create_dir_all(root.join(".openstudy/trash"))
            .map_err(|error| format!("Papierkorb konnte nicht angelegt werden: {error}"))?;

        let root = fs::canonicalize(&root).unwrap_or(root);
        Ok(Self { root })
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    pub fn index_db(&self) -> PathBuf {
        self.root.join(".openstudy/index.sqlite")
    }

    pub fn rebuild_index(&self) -> Result<usize, String> {
        index::rebuild(&self.index_db(), &self.root)
    }

    pub fn scan(&self) -> Result<WorkspaceInfo, String> {
        let mut semesters = Vec::new();
        let mut note_count = 0;

        for semester_path in subdirs(&self.root)? {
            let folder_name = dir_name(&semester_path);
            if folder_name.starts_with('.') {
                continue;
            }

            let semester_meta: Option<SemesterMeta> = read_meta(&semester_path.join("semester.md"));
            let semester_slug = semester_meta
                .as_ref()
                .map(|meta| meta.slug.clone())
                .filter(|value| !value.is_empty())
                .unwrap_or_else(|| folder_name.clone());
            let semester_title = semester_meta
                .as_ref()
                .map(|meta| meta.title.clone())
                .unwrap_or_else(|| folder_name.clone());

            let mut courses = Vec::new();

            for course_path in subdirs(&semester_path)? {
                let course_folder = dir_name(&course_path);
                if course_folder.starts_with('.')
                    || course_folder == "vorlesungen"
                    || course_folder == "karten"
                {
                    continue;
                }

                let course_meta: Option<CourseMeta> = read_meta(&course_path.join("kurs.md"));
                let course_slug = course_meta
                    .as_ref()
                    .map(|meta| meta.slug.clone())
                    .filter(|value| !value.is_empty())
                    .unwrap_or_else(|| course_folder.clone());
                let course_title = course_meta
                    .as_ref()
                    .map(|meta| meta.title.clone())
                    .unwrap_or_else(|| course_folder.clone());

                let mut lectures = Vec::new();
                let lecture_root = course_path.join("vorlesungen");

                if lecture_root.is_dir() {
                    for lecture_path in subdirs(&lecture_root)? {
                        let lecture_folder = dir_name(&lecture_path);
                        if lecture_folder.starts_with('.') {
                            continue;
                        }

                        let note_file = lecture_path.join("notiz.md");
                        if !note_file.is_file() {
                            continue;
                        }

                        let note_meta: Option<NoteMeta> = read_meta(&note_file);
                        let lecture_title = note_meta
                            .as_ref()
                            .map(|meta| meta.title.clone())
                            .unwrap_or_else(|| lecture_folder.clone());
                        let lecture_slug = note_meta
                            .as_ref()
                            .map(|meta| meta.slug.clone())
                            .filter(|value| !value.is_empty())
                            .unwrap_or_else(|| lecture_folder.clone());
                        let updated = note_meta
                            .as_ref()
                            .map(|meta| meta.updated.clone())
                            .filter(|value| !value.is_empty());

                        lectures.push(LectureNode {
                            dir: self.relative(&lecture_path),
                            title: lecture_title,
                            slug: lecture_slug,
                            note_path: self.relative(&note_file),
                            updated,
                        });
                        note_count += 1;
                    }
                }

                courses.push(CourseNode {
                    dir: self.relative(&course_path),
                    title: course_title,
                    slug: course_slug,
                    lectures,
                });
            }

            semesters.push(SemesterNode {
                dir: self.relative(&semester_path),
                title: semester_title,
                slug: semester_slug,
                courses,
            });
        }

        Ok(WorkspaceInfo {
            path: self.root.to_string_lossy().to_string(),
            semesters,
            note_count,
        })
    }

    pub fn create_semester(
        &self,
        title: &str,
        start: Option<String>,
        end: Option<String>,
    ) -> Result<SemesterNode, String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel für das Semester angeben.".to_string());
        }

        let directory = unique_dir(&self.root, &slug::slugify(title));
        fs::create_dir_all(&directory)
            .map_err(|error| format!("Semesterordner konnte nicht angelegt werden: {error}"))?;

        let now = now_iso();
        let meta = SemesterMeta {
            schema: "openstudy/semester@1".to_string(),
            title: title.to_string(),
            slug: dir_name(&directory),
            start,
            end,
            created: now.clone(),
            updated: now,
        };

        let yaml = yaml_for(&meta)?;
        write_atomic(
            &directory.join("semester.md"),
            &frontmatter::join(&yaml, ""),
        )?;

        Ok(SemesterNode {
            dir: self.relative(&directory),
            title: meta.title,
            slug: meta.slug,
            courses: Vec::new(),
        })
    }

    pub fn create_course(
        &self,
        semester_dir: &str,
        title: &str,
        lecturer: Option<String>,
    ) -> Result<CourseNode, String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel für den Kurs angeben.".to_string());
        }

        let semester_path = self.abs(semester_dir)?;
        if !semester_path.is_dir() {
            return Err("Das Semester wurde nicht gefunden.".to_string());
        }

        let semester_meta: Option<SemesterMeta> = read_meta(&semester_path.join("semester.md"));
        let semester_slug = semester_meta
            .as_ref()
            .map(|meta| meta.slug.clone())
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| dir_name(&semester_path));

        let directory = unique_dir(&semester_path, &slug::slugify(title));
        fs::create_dir_all(&directory)
            .map_err(|error| format!("Kursordner konnte nicht angelegt werden: {error}"))?;

        let now = now_iso();
        let meta = CourseMeta {
            schema: "openstudy/course@1".to_string(),
            title: title.to_string(),
            slug: dir_name(&directory),
            semester: semester_slug,
            lecturer: lecturer.filter(|value| !value.trim().is_empty()),
            credits: None,
            color: None,
            created: now.clone(),
            updated: now,
        };

        let yaml = yaml_for(&meta)?;
        write_atomic(&directory.join("kurs.md"), &frontmatter::join(&yaml, ""))?;

        Ok(CourseNode {
            dir: self.relative(&directory),
            title: meta.title,
            slug: meta.slug,
            lectures: Vec::new(),
        })
    }

    pub fn create_lecture(&self, course_dir: &str, title: &str) -> Result<Note, String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel für die Vorlesung angeben.".to_string());
        }

        let course_path = self.abs(course_dir)?;
        if !course_path.is_dir() {
            return Err("Der Kurs wurde nicht gefunden.".to_string());
        }

        let course_meta: Option<CourseMeta> = read_meta(&course_path.join("kurs.md"));
        let semester_slug = course_meta
            .as_ref()
            .map(|meta| meta.semester.clone())
            .unwrap_or_default();
        let course_slug = course_meta
            .as_ref()
            .map(|meta| meta.slug.clone())
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| dir_name(&course_path));

        let lecture_root = course_path.join("vorlesungen");
        fs::create_dir_all(&lecture_root)
            .map_err(|error| format!("Vorlesungsordner konnte nicht angelegt werden: {error}"))?;

        let number = next_lecture_number(&lecture_root);
        let directory = unique_dir(
            &lecture_root,
            &format!("{number:02}-{}", slug::slugify(title)),
        );
        fs::create_dir_all(&directory)
            .map_err(|error| format!("Vorlesungsordner konnte nicht angelegt werden: {error}"))?;

        let now = now_iso();
        let meta = NoteMeta {
            schema: "openstudy/note@1".to_string(),
            title: title.to_string(),
            slug: dir_name(&directory),
            course: course_slug,
            semester: semester_slug,
            lecture: Some(number),
            tags: Vec::new(),
            created: now.clone(),
            updated: now,
        };
        let body = String::new();
        let yaml = yaml_for(&meta)?;

        let note_path = directory.join("notiz.md");
        write_atomic(&note_path, &frontmatter::join(&yaml, &body))?;

        let relative = self.relative(&note_path);
        index::upsert_note(&self.index_db(), &relative, &meta.title, &body)?;

        Ok(Note {
            path: relative,
            meta,
            body,
        })
    }

    pub fn read_note(&self, relative_path: &str) -> Result<Note, String> {
        let path = self.abs(relative_path)?;
        let content = fs::read_to_string(&path)
            .map_err(|error| format!("Notiz konnte nicht gelesen werden: {error}"))?;
        let (yaml, body) = frontmatter::split(&content)?;
        let meta: NoteMeta = serde_yaml_ng::from_str(&yaml)
            .map_err(|error| format!("Notiz-Metadaten sind ungültig: {error}"))?;

        Ok(Note {
            path: self.relative(&path),
            meta,
            body,
        })
    }

    pub fn save_note(
        &self,
        relative_path: &str,
        title: &str,
        body: &str,
        tags: Vec<String>,
        expected_updated: Option<String>,
    ) -> Result<SaveOutcome, String> {
        let path = self.abs(relative_path)?;
        let current = self.read_note(relative_path)?;

        if let Some(expected) = expected_updated {
            if !expected.is_empty() && expected != current.meta.updated {
                return Ok(SaveOutcome {
                    conflict: true,
                    note: None,
                });
            }
        }

        let mut meta = current.meta;
        if !title.trim().is_empty() {
            meta.title = title.trim().to_string();
        }
        meta.tags = tags
            .into_iter()
            .map(|tag| tag.trim().to_string())
            .filter(|tag| !tag.is_empty())
            .collect();
        meta.updated = now_iso();

        let yaml = yaml_for(&meta)?;
        let content = frontmatter::join(&yaml, body);

        self.backup(&path)?;
        write_atomic(&path, &content)?;

        let relative = self.relative(&path);
        index::upsert_note(&self.index_db(), &relative, &meta.title, body)?;

        Ok(SaveOutcome {
            conflict: false,
            note: Some(Note {
                path: relative,
                meta,
                body: body.to_string(),
            }),
        })
    }

    pub fn delete_entry(&self, relative_path: &str) -> Result<(), String> {
        let path = self.abs(relative_path)?;
        if path == self.root {
            return Err("Der Datenordner selbst kann nicht gelöscht werden.".to_string());
        }

        let trash = self.root.join(".openstudy/trash");
        let name = path
            .file_name()
            .map(|value| value.to_string_lossy().to_string())
            .unwrap_or_else(|| "eintrag".to_string());
        let stamp = Local::now().format("%Y%m%dT%H%M%S");
        let mut destination = trash.join(format!("{stamp}-{name}"));

        if destination.exists() {
            destination = trash.join(format!("{stamp}-{}-{name}", std::process::id()));
        }

        fs::rename(&path, &destination).map_err(|error| {
            format!("Eintrag konnte nicht in den Papierkorb verschoben werden: {error}")
        })?;

        self.rebuild_index()?;
        Ok(())
    }

    fn abs(&self, relative_path: &str) -> Result<PathBuf, String> {
        let relative = Path::new(relative_path);
        if relative_path.trim().is_empty() || relative.is_absolute() {
            return Err("Ungültiger Pfad.".to_string());
        }

        let mut first = true;
        for component in relative.components() {
            match component {
                Component::Normal(value) => {
                    if first && value == ".openstudy" {
                        return Err(
                            "Auf den internen Ordner kann nicht zugegriffen werden.".to_string()
                        );
                    }
                }
                _ => return Err("Ungültiger Pfad.".to_string()),
            }
            first = false;
        }

        let absolute = self.root.join(relative);
        if !absolute.starts_with(&self.root) {
            return Err("Pfad außerhalb des Datenordners.".to_string());
        }

        Ok(absolute)
    }

    fn relative(&self, path: &Path) -> String {
        path.strip_prefix(&self.root)
            .map(|value| value.to_string_lossy().replace('\\', "/"))
            .unwrap_or_else(|_| path.to_string_lossy().to_string())
    }

    fn backup(&self, path: &Path) -> Result<(), String> {
        if !path.is_file() {
            return Ok(());
        }

        let backups = self.root.join(".openstudy/backups");
        let name = path
            .file_name()
            .map(|value| value.to_string_lossy().to_string())
            .unwrap_or_else(|| "notiz.md".to_string());
        let stamp = Local::now().format("%Y%m%dT%H%M%S%.3f");
        let target = backups.join(format!("{name}.{stamp}.bak"));

        fs::copy(path, &target)
            .map_err(|error| format!("Sicherung konnte nicht angelegt werden: {error}"))?;

        let prefix = format!("{name}.");
        let mut files: Vec<PathBuf> = fs::read_dir(&backups)
            .map_err(|error| format!("Sicherungen konnten nicht gelesen werden: {error}"))?
            .filter_map(Result::ok)
            .map(|entry| entry.path())
            .filter(|entry| {
                entry
                    .file_name()
                    .map(|value| value.to_string_lossy().starts_with(&prefix))
                    .unwrap_or(false)
            })
            .collect();

        files.sort();
        while files.len() > 20 {
            if let Some(oldest) = files.first() {
                let _ = fs::remove_file(oldest);
            }
            files.remove(0);
        }

        Ok(())
    }
}

fn now_iso() -> String {
    Local::now().to_rfc3339_opts(SecondsFormat::Secs, false)
}

fn yaml_for<T: Serialize>(value: &T) -> Result<String, String> {
    serde_yaml_ng::to_string(value)
        .map_err(|error| format!("Metadaten konnten nicht geschrieben werden: {error}"))
}

fn read_meta<T: DeserializeOwned>(path: &Path) -> Option<T> {
    let content = fs::read_to_string(path).ok()?;
    let (yaml, _) = frontmatter::split(&content).ok()?;
    serde_yaml_ng::from_str(&yaml).ok()
}

fn subdirs(path: &Path) -> Result<Vec<PathBuf>, String> {
    let mut directories = Vec::new();

    for entry in fs::read_dir(path)
        .map_err(|error| format!("Ordner konnte nicht gelesen werden: {error}"))?
    {
        let entry =
            entry.map_err(|error| format!("Eintrag konnte nicht gelesen werden: {error}"))?;
        if entry
            .file_type()
            .map_err(|error| format!("Dateityp konnte nicht gelesen werden: {error}"))?
            .is_dir()
        {
            directories.push(entry.path());
        }
    }

    directories.sort();
    Ok(directories)
}

fn dir_name(path: &Path) -> String {
    path.file_name()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_default()
}

fn unique_dir(parent: &Path, base: &str) -> PathBuf {
    let mut candidate = parent.join(base);
    let mut counter = 2;

    while candidate.exists() {
        candidate = parent.join(format!("{base}-{counter}"));
        counter += 1;
    }

    candidate
}

fn next_lecture_number(lecture_root: &Path) -> u32 {
    let mut highest = 0;

    if let Ok(entries) = fs::read_dir(lecture_root) {
        for entry in entries.flatten() {
            if !entry.path().is_dir() {
                continue;
            }

            let name = dir_name(&entry.path());
            let number = name
                .split('-')
                .next()
                .and_then(|prefix| prefix.parse::<u32>().ok())
                .unwrap_or(0);
            highest = highest.max(number);
        }
    }

    highest + 1
}

fn write_atomic(path: &Path, content: &str) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| "Zielordner fehlt.".to_string())?;
    fs::create_dir_all(parent)
        .map_err(|error| format!("Zielordner konnte nicht angelegt werden: {error}"))?;

    let file_name = path
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_else(|| "datei".to_string());
    let temporary = parent.join(format!(".{file_name}.tmp"));

    {
        let mut file = File::create(&temporary)
            .map_err(|error| format!("Temporäre Datei konnte nicht angelegt werden: {error}"))?;
        file.write_all(content.as_bytes())
            .map_err(|error| format!("Inhalt konnte nicht geschrieben werden: {error}"))?;
        file.sync_all()
            .map_err(|error| format!("Inhalt konnte nicht gesichert werden: {error}"))?;
    }

    fs::rename(&temporary, path)
        .map_err(|error| format!("Datei konnte nicht ersetzt werden: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn setup() -> (tempfile::TempDir, Workspace) {
        let directory = tempdir().unwrap();
        let workspace = Workspace::open(directory.path().to_path_buf()).unwrap();
        (directory, workspace)
    }

    #[test]
    fn creates_course_and_lecture_and_finds_them() {
        let (_directory, workspace) = setup();

        let semester = workspace
            .create_semester("Wintersemester 2026/27", None, None)
            .unwrap();
        let course = workspace
            .create_course(
                &semester.dir,
                "Lineare Algebra I",
                Some("Prof. Beispiel".to_string()),
            )
            .unwrap();
        let note = workspace
            .create_lecture(&course.dir, "Vektoren und Räume")
            .unwrap();

        assert!(note.path.ends_with("01-vektoren-und-raeume/notiz.md"));
        assert!(note.body.is_empty());

        let info = workspace.scan().unwrap();
        assert_eq!(info.note_count, 1);
        assert_eq!(info.semesters[0].courses[0].lectures.len(), 1);
        assert_eq!(
            info.semesters[0].courses[0].lectures[0].title,
            "Vektoren und Räume"
        );
    }

    #[test]
    fn saves_with_conflict_detection_and_indexes() {
        let (_directory, workspace) = setup();
        let semester = workspace.create_semester("Test", None, None).unwrap();
        let course = workspace
            .create_course(&semester.dir, "Kurs", None)
            .unwrap();
        let note = workspace.create_lecture(&course.dir, "Notiz").unwrap();

        let saved = workspace
            .save_note(
                &note.path,
                "Neue Überschrift",
                "Ein Vektorraum ist eine Menge.",
                vec!["definition".to_string()],
                Some(note.meta.updated.clone()),
            )
            .unwrap();

        assert!(!saved.conflict);
        let saved_note = saved.note.unwrap();
        assert_eq!(saved_note.meta.title, "Neue Überschrift");
        assert_eq!(saved_note.meta.tags, vec!["definition"]);

        let conflict = workspace
            .save_note(
                &note.path,
                "X",
                "Y",
                Vec::new(),
                Some("veraltet".to_string()),
            )
            .unwrap();
        assert!(conflict.conflict);

        let hits = index::search(&workspace.index_db(), "Vektorraum", 10).unwrap();
        assert_eq!(hits.len(), 1);
    }

    #[test]
    fn numbers_lectures_and_deletes_to_trash() {
        let (_directory, workspace) = setup();
        let semester = workspace.create_semester("Test", None, None).unwrap();
        let course = workspace
            .create_course(&semester.dir, "Kurs", None)
            .unwrap();

        let first = workspace.create_lecture(&course.dir, "Erste").unwrap();
        let second = workspace.create_lecture(&course.dir, "Zweite").unwrap();
        assert!(first.path.contains("01-erste"));
        assert!(second.path.contains("02-zweite"));

        workspace.delete_entry(&course.dir).unwrap();

        let info = workspace.scan().unwrap();
        assert!(info.semesters[0].courses.is_empty());
        assert!(
            index::search(&workspace.index_db(), "Erste", 10)
                .unwrap()
                .is_empty()
        );

        let trash = workspace.root().join(".openstudy/trash");
        assert_eq!(fs::read_dir(trash).unwrap().count(), 1);
    }

    #[test]
    fn rejects_paths_outside_the_workspace() {
        let (_directory, workspace) = setup();
        assert!(workspace.read_note("../notiz.md").is_err());
        assert!(workspace.read_note("/etc/passwd").is_err());
        assert!(workspace.read_note(".openstudy/index.sqlite").is_err());
    }
}
