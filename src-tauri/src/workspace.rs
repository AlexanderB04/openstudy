use std::fs::{self, File};
use std::io::Write;
use std::path::{Component, Path, PathBuf};

use chrono::{Local, SecondsFormat};
use serde::Serialize;
use serde::de::DeserializeOwned;
use uuid::Uuid;
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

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
        let study = root.join("studium");
        let personal = root.join("persoenlich");

        fs::create_dir_all(&study)
            .map_err(|error| format!("Studienordner konnte nicht angelegt werden: {error}"))?;
        fs::create_dir_all(&personal).map_err(|error| {
            format!("Persönlicher Ordner konnte nicht angelegt werden: {error}")
        })?;

        // Move semesters from the old flat layout into `studium/`.
        if let Ok(entries) = fs::read_dir(&root) {
            for entry in entries.flatten() {
                let path = entry.path();
                if !path.is_dir() || !path.join("semester.md").is_file() {
                    continue;
                }

                let name = dir_name(&path);
                let destination = study.join(&name);
                if !destination.exists() {
                    fs::rename(&path, &destination).map_err(|error| {
                        format!("Semester konnte nicht migriert werden: {error}")
                    })?;
                }
            }
        }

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
        let mut notebooks = Vec::new();
        let mut note_count = 0;

        let study_root = self.root.join("studium");
        let study_entries = if study_root.is_dir() {
            subdirs(&study_root)?
        } else {
            Vec::new()
        };

        for semester_path in study_entries {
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

        let personal_root = self.root.join("persoenlich");
        if personal_root.is_dir() {
            for notebook_path in subdirs(&personal_root)? {
                let folder_name = dir_name(&notebook_path);
                if folder_name.starts_with('.') {
                    continue;
                }

                let notebook_meta: Option<NotebookMeta> =
                    read_meta(&notebook_path.join("notizbuch.md"));
                let notebook_title = notebook_meta
                    .as_ref()
                    .map(|meta| meta.title.clone())
                    .unwrap_or_else(|| folder_name.clone());
                let notebook_slug = notebook_meta
                    .as_ref()
                    .map(|meta| meta.slug.clone())
                    .filter(|value| !value.is_empty())
                    .unwrap_or_else(|| folder_name.clone());

                let mut notes = Vec::new();

                for entry in fs::read_dir(&notebook_path)
                    .map_err(|error| format!("Notizbuch konnte nicht gelesen werden: {error}"))?
                {
                    let entry = entry
                        .map_err(|error| format!("Eintrag konnte nicht gelesen werden: {error}"))?;
                    if !entry
                        .file_type()
                        .map_err(|error| format!("Dateityp konnte nicht gelesen werden: {error}"))?
                        .is_file()
                    {
                        continue;
                    }

                    let path = entry.path();
                    let file_name = dir_name(&path);
                    if file_name == "notizbuch.md" || !file_name.ends_with(".md") {
                        continue;
                    }

                    let note_meta: Option<NoteMeta> = read_meta(&path);
                    let fallback = file_name.trim_end_matches(".md").to_string();
                    let note_title = note_meta
                        .as_ref()
                        .map(|meta| meta.title.clone())
                        .unwrap_or_else(|| fallback.clone());
                    let note_slug = note_meta
                        .as_ref()
                        .map(|meta| meta.slug.clone())
                        .filter(|value| !value.is_empty())
                        .unwrap_or_else(|| fallback.clone());
                    let updated = note_meta
                        .as_ref()
                        .map(|meta| meta.updated.clone())
                        .filter(|value| !value.is_empty());

                    notes.push(NoteSummary {
                        path: self.relative(&path),
                        title: note_title,
                        slug: note_slug,
                        updated,
                    });
                    note_count += 1;
                }

                notes.sort_by(|left, right| {
                    left.title.to_lowercase().cmp(&right.title.to_lowercase())
                });

                notebooks.push(NotebookNode {
                    dir: self.relative(&notebook_path),
                    title: notebook_title,
                    slug: notebook_slug,
                    notes,
                });
            }
        }

        notebooks.sort_by(|left, right| left.title.to_lowercase().cmp(&right.title.to_lowercase()));

        Ok(WorkspaceInfo {
            path: self.root.to_string_lossy().to_string(),
            semesters,
            notebooks,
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

        let directory = unique_dir(&self.root.join("studium"), &slug::slugify(title));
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
            area: "studium".to_string(),
            notebook: None,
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

    pub fn create_notebook(&self, title: &str) -> Result<NotebookNode, String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel für das Notizbuch angeben.".to_string());
        }

        let personal_root = self.root.join("persoenlich");
        fs::create_dir_all(&personal_root)
            .map_err(|error| format!("Persönlicher Ordner fehlt: {error}"))?;

        let directory = unique_dir(&personal_root, &slug::slugify(title));
        fs::create_dir_all(&directory)
            .map_err(|error| format!("Notizbuch konnte nicht angelegt werden: {error}"))?;

        let now = now_iso();
        let meta = NotebookMeta {
            schema: "openstudy/notebook@1".to_string(),
            title: title.to_string(),
            slug: dir_name(&directory),
            area: "persoenlich".to_string(),
            created: now.clone(),
            updated: now,
        };

        let yaml = yaml_for(&meta)?;
        write_atomic(
            &directory.join("notizbuch.md"),
            &frontmatter::join(&yaml, ""),
        )?;

        Ok(NotebookNode {
            dir: self.relative(&directory),
            title: meta.title,
            slug: meta.slug,
            notes: Vec::new(),
        })
    }

    pub fn create_personal_note(&self, notebook_dir: &str, title: &str) -> Result<Note, String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel für die Notiz angeben.".to_string());
        }

        let (notebook_path, notebook_slug) = self.personal_notebook(notebook_dir)?;
        let file = unique_file(&notebook_path, &slug::slugify(title), "md");
        self.write_personal_note(&file, title, &notebook_slug)
    }

    pub fn create_daily_note(&self, notebook_dir: &str) -> Result<Note, String> {
        let (notebook_path, notebook_slug) = self.personal_notebook(notebook_dir)?;
        let date = Local::now().format("%Y-%m-%d").to_string();
        let file = notebook_path.join(format!("{date}.md"));

        if file.is_file() {
            return self.read_note(&self.relative(&file));
        }

        self.write_personal_note(&file, &date, &notebook_slug)
    }

    fn write_personal_note(
        &self,
        file: &Path,
        title: &str,
        notebook: &str,
    ) -> Result<Note, String> {
        let now = now_iso();
        let meta = NoteMeta {
            schema: "openstudy/note@1".to_string(),
            title: title.to_string(),
            slug: file
                .file_stem()
                .map(|value| value.to_string_lossy().to_string())
                .unwrap_or_else(|| slug::slugify(title)),
            area: "persoenlich".to_string(),
            notebook: Some(notebook.to_string()),
            course: String::new(),
            semester: String::new(),
            lecture: None,
            tags: Vec::new(),
            created: now.clone(),
            updated: now,
        };

        let yaml = yaml_for(&meta)?;
        write_atomic(file, &frontmatter::join(&yaml, ""))?;

        let path = self.relative(file);
        index::upsert_note(&self.index_db(), &path, &meta.title, "")?;

        Ok(Note {
            path,
            meta,
            body: String::new(),
        })
    }

    fn personal_notebook(&self, notebook_dir: &str) -> Result<(PathBuf, String), String> {
        let path = self.abs(notebook_dir)?;
        let personal_root = self.root.join("persoenlich");

        if !path.is_dir() || !path.starts_with(&personal_root) {
            return Err("Das Notizbuch wurde nicht gefunden.".to_string());
        }

        let meta: Option<NotebookMeta> = read_meta(&path.join("notizbuch.md"));
        let slug = meta
            .as_ref()
            .map(|value| value.slug.clone())
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| dir_name(&path));

        Ok((path, slug))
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

    pub fn pdf_info(&self, note_path: &str) -> Result<Option<PdfInfo>, String> {
        let directory = self.note_directory(note_path)?;
        Ok(self.find_pdf(&directory))
    }

    pub fn import_pdf(&self, note_path: &str, source: &str) -> Result<PdfInfo, String> {
        let directory = self.note_directory(note_path)?;
        let source_path = PathBuf::from(source);

        if !source_path.is_file() {
            return Err("Die PDF-Datei wurde nicht gefunden.".to_string());
        }
        if !source_path
            .extension()
            .map(|value| value.eq_ignore_ascii_case("pdf"))
            .unwrap_or(false)
        {
            return Err("Bitte eine PDF-Datei auswählen.".to_string());
        }

        let target = directory.join("skript.pdf");
        let same_file = target.is_file()
            && fs::canonicalize(&source_path).ok() == fs::canonicalize(&target).ok();

        if !same_file {
            self.backup(&target)?;
            fs::copy(&source_path, &target).map_err(|error| {
                format!("PDF konnte nicht in den Datenordner kopiert werden: {error}")
            })?;
        }

        self.find_pdf(&directory)
            .ok_or_else(|| "PDF konnte nicht gefunden werden.".to_string())
    }

    pub fn read_annotations(&self, note_path: &str) -> Result<AnnotationFile, String> {
        let directory = self.note_directory(note_path)?;
        let path = directory.join("annotationen.json");

        if path.is_file() {
            let raw = fs::read_to_string(&path)
                .map_err(|error| format!("Annotationen konnten nicht gelesen werden: {error}"))?;
            let mut file: AnnotationFile = serde_json::from_str(&raw)
                .map_err(|error| format!("Annotationen sind ungültig: {error}"))?;
            if file.schema.is_empty() {
                file.schema = "openstudy/annotations@1".to_string();
            }
            return Ok(file);
        }

        let pdf = self.find_pdf(&directory);
        Ok(AnnotationFile {
            schema: "openstudy/annotations@1".to_string(),
            file: pdf
                .map(|value| value.name)
                .unwrap_or_else(|| "skript.pdf".to_string()),
            page_count: 0,
            highlights: Vec::new(),
            ink: Vec::new(),
        })
    }

    pub fn save_annotations(
        &self,
        note_path: &str,
        page_count: u32,
        highlights: Vec<Highlight>,
        ink: Vec<InkStroke>,
    ) -> Result<(), String> {
        let directory = self.note_directory(note_path)?;
        let pdf = self.find_pdf(&directory);

        let file = AnnotationFile {
            schema: "openstudy/annotations@1".to_string(),
            file: pdf
                .map(|value| value.name)
                .unwrap_or_else(|| "skript.pdf".to_string()),
            page_count,
            highlights,
            ink,
        };

        let raw = serde_json::to_string_pretty(&file)
            .map_err(|error| format!("Annotationen konnten nicht geschrieben werden: {error}"))?;
        let path = directory.join("annotationen.json");

        self.backup(&path)?;
        write_atomic(&path, &format!("{raw}\n"))?;

        Ok(())
    }

    fn note_directory(&self, note_path: &str) -> Result<PathBuf, String> {
        self.read_note(note_path)?;
        let path = self.abs(note_path)?;
        path.parent()
            .map(|parent| parent.to_path_buf())
            .ok_or_else(|| "Der Notizordner wurde nicht gefunden.".to_string())
    }

    fn find_pdf(&self, directory: &Path) -> Option<PdfInfo> {
        let preferred = directory.join("skript.pdf");
        let mut candidates: Vec<PathBuf> = fs::read_dir(directory)
            .ok()?
            .filter_map(Result::ok)
            .map(|entry| entry.path())
            .filter(|path| {
                path.is_file()
                    && path
                        .extension()
                        .map(|value| value.eq_ignore_ascii_case("pdf"))
                        .unwrap_or(false)
            })
            .collect();

        candidates.sort_by_key(|path| if path == &preferred { 0 } else { 1 });
        let path = candidates.into_iter().next()?;
        let absolute = fs::canonicalize(&path).ok()?;
        let size = fs::metadata(&absolute).ok()?.len();

        Some(PdfInfo {
            relative_path: self.relative(&absolute),
            absolute_path: absolute.to_string_lossy().to_string(),
            name: dir_name(&absolute),
            size,
        })
    }

    pub fn save_card(
        &self,
        deck_dir: &str,
        card_id: &str,
        front: &str,
        back: &str,
        tags: Vec<String>,
    ) -> Result<Flashcard, String> {
        let deck = self.deck_path(deck_dir)?;
        let mut file = self.read_deck_file(&deck);

        let card = file
            .cards
            .iter_mut()
            .find(|card| card.id == card_id)
            .ok_or_else(|| "Die Karte wurde nicht gefunden.".to_string())?;

        if front.trim().is_empty() || back.trim().is_empty() {
            return Err("Vorder- und Rückseite dürfen nicht leer sein.".to_string());
        }

        card.front = front.trim().to_string();
        card.back = back.trim().to_string();
        card.tags = tags;
        card.updated = now_iso();
        let updated = card.clone();

        self.write_deck_file(&deck, &file)?;
        Ok(updated)
    }

    pub fn create_card(
        &self,
        note_path: &str,
        front: &str,
        back: &str,
        source_text: &str,
    ) -> Result<Flashcard, String> {
        if front.trim().is_empty() || back.trim().is_empty() {
            return Err("Vorder- und Rückseite dürfen nicht leer sein.".to_string());
        }

        let deck = self.deck_for_note(note_path)?;
        let mut file = self.read_deck_file(&deck);
        let now = now_iso();

        let card = Flashcard {
            id: Uuid::new_v4().to_string(),
            front: front.trim().to_string(),
            back: back.trim().to_string(),
            tags: Vec::new(),
            source_note: note_path.to_string(),
            source_text: source_text.trim().to_string(),
            created: now.clone(),
            updated: now,
            reviews: 0,
            last_review: None,
            fsrs: serde_json::json!({}),
        };

        file.cards.push(card.clone());
        self.write_deck_file(&deck, &file)?;

        Ok(card)
    }

    pub fn read_deck(&self, deck_dir: &str) -> Result<FlashcardDeck, String> {
        let deck = self.deck_path(deck_dir)?;
        Ok(self.read_deck_file(&deck))
    }

    pub fn list_decks(&self) -> Result<Vec<DeckSummary>, String> {
        let info = self.scan()?;
        let mut decks = Vec::new();
        let now = chrono::Utc::now();

        for semester in &info.semesters {
            for course in &semester.courses {
                let deck = self.abs(&course.dir)?;
                let file = self.read_deck_file(&deck);
                decks.push(DeckSummary {
                    dir: course.dir.clone(),
                    title: course.title.clone(),
                    area: "studium".to_string(),
                    total: file.cards.len(),
                    due: file
                        .cards
                        .iter()
                        .filter(|card| card_is_due(card, now))
                        .count(),
                });
            }
        }

        for notebook in &info.notebooks {
            let deck = self.abs(&notebook.dir)?;
            let file = self.read_deck_file(&deck);
            decks.push(DeckSummary {
                dir: notebook.dir.clone(),
                title: notebook.title.clone(),
                area: "persoenlich".to_string(),
                total: file.cards.len(),
                due: file
                    .cards
                    .iter()
                    .filter(|card| card_is_due(card, now))
                    .count(),
            });
        }

        decks.sort_by(|left, right| {
            left.area
                .cmp(&right.area)
                .then_with(|| left.title.to_lowercase().cmp(&right.title.to_lowercase()))
        });

        Ok(decks)
    }

    pub fn review_card(
        &self,
        deck_dir: &str,
        card_id: &str,
        fsrs: serde_json::Value,
        reviewed_at: &str,
    ) -> Result<Flashcard, String> {
        let deck = self.deck_path(deck_dir)?;
        let mut file = self.read_deck_file(&deck);

        let card = file
            .cards
            .iter_mut()
            .find(|card| card.id == card_id)
            .ok_or_else(|| "Die Karte wurde nicht gefunden.".to_string())?;

        card.fsrs = fsrs;
        card.reviews += 1;
        card.last_review = Some(reviewed_at.to_string());
        card.updated = now_iso();
        let updated = card.clone();

        self.write_deck_file(&deck, &file)?;
        Ok(updated)
    }

    pub fn delete_card(&self, deck_dir: &str, card_id: &str) -> Result<(), String> {
        let deck = self.deck_path(deck_dir)?;
        let mut file = self.read_deck_file(&deck);
        let before = file.cards.len();
        file.cards.retain(|card| card.id != card_id);

        if file.cards.len() == before {
            return Err("Die Karte wurde nicht gefunden.".to_string());
        }

        self.write_deck_file(&deck, &file)
    }

    pub fn suggest_cards(&self, note_path: &str) -> Result<Vec<CardSuggestion>, String> {
        let note = self.read_note(note_path)?;
        let lines: Vec<&str> = note.body.lines().collect();
        let mut suggestions = Vec::new();
        let mut seen = std::collections::HashSet::new();
        let mut index = 0;

        while index < lines.len() {
            let line = lines[index].trim();

            if line.starts_with("## ") || line.starts_with("### ") {
                let front = line.trim_start_matches('#').trim().to_string();
                let mut back = String::new();
                let mut next = index + 1;

                while next < lines.len() && !lines[next].trim_start().starts_with('#') {
                    let text = clean_markdown(lines[next]);
                    if !text.is_empty() {
                        if !back.is_empty() {
                            back.push(' ');
                        }
                        back.push_str(&text);
                    }
                    if back.chars().count() > 280 {
                        break;
                    }
                    next += 1;
                }

                if front.chars().count() >= 3 && !back.is_empty() && seen.insert(front.clone()) {
                    suggestions.push(CardSuggestion {
                        front,
                        back: truncate_text(back, 320),
                    });
                }

                index += 1;
                continue;
            }

            let mut rest = line;
            while let Some(start) = rest.find("**") {
                let after = &rest[start + 2..];
                let Some(end) = after.find("**") else {
                    break;
                };
                let front = after[..end].trim().to_string();
                let back = clean_markdown(line);

                if front.chars().count() >= 3 && !back.is_empty() && seen.insert(front.clone()) {
                    suggestions.push(CardSuggestion {
                        front,
                        back: truncate_text(back, 320),
                    });
                }

                rest = &after[end + 2..];
            }

            index += 1;
        }

        suggestions.truncate(12);
        Ok(suggestions)
    }

    fn deck_for_note(&self, note_path: &str) -> Result<PathBuf, String> {
        self.read_note(note_path)?;
        let parts: Vec<&str> = note_path.split('/').collect();

        let take = if parts.first() == Some(&"studium") {
            3
        } else if parts.first() == Some(&"persoenlich") {
            2
        } else {
            return Err("Für diese Notiz kann kein Kartenstapel angelegt werden.".to_string());
        };

        if parts.len() <= take {
            return Err("Der Kartenstapel konnte nicht bestimmt werden.".to_string());
        }

        let deck = self.abs(&parts[..take].join("/"))?;
        if !deck.is_dir() {
            return Err("Der Kartenstapel wurde nicht gefunden.".to_string());
        }

        Ok(deck)
    }

    fn deck_path(&self, deck_dir: &str) -> Result<PathBuf, String> {
        let deck = self.abs(deck_dir)?;
        if !deck.is_dir() {
            return Err("Der Kartenstapel wurde nicht gefunden.".to_string());
        }

        let relative = self.relative(&deck);
        let parts: Vec<&str> = relative.split('/').collect();
        let valid = (parts.first() == Some(&"studium") && parts.len() == 3)
            || (parts.first() == Some(&"persoenlich") && parts.len() == 2);

        if !valid {
            return Err("Ungültiger Kartenstapel.".to_string());
        }

        Ok(deck)
    }

    fn read_deck_file(&self, deck: &Path) -> FlashcardDeck {
        let path = deck.join("karten/karten.json");

        if !path.is_file() {
            return FlashcardDeck {
                schema: "openstudy/cards@1".to_string(),
                cards: Vec::new(),
            };
        }

        let Ok(raw) = fs::read_to_string(&path) else {
            return FlashcardDeck {
                schema: "openstudy/cards@1".to_string(),
                cards: Vec::new(),
            };
        };

        let mut file: FlashcardDeck = serde_json::from_str(&raw).unwrap_or(FlashcardDeck {
            schema: "openstudy/cards@1".to_string(),
            cards: Vec::new(),
        });

        if file.schema.is_empty() {
            file.schema = "openstudy/cards@1".to_string();
        }

        file
    }

    fn write_deck_file(&self, deck: &Path, file: &FlashcardDeck) -> Result<(), String> {
        let directory = deck.join("karten");
        fs::create_dir_all(&directory)
            .map_err(|error| format!("Kartenordner konnte nicht angelegt werden: {error}"))?;

        let path = directory.join("karten.json");
        let raw = serde_json::to_string_pretty(file)
            .map_err(|error| format!("Karten konnten nicht geschrieben werden: {error}"))?;

        self.backup(&path)?;
        write_atomic(&path, &format!("{raw}\n"))
    }

    pub fn export_note_markdown(&self, note_path: &str, target: &str) -> Result<String, String> {
        let note = self.read_note(note_path)?;
        let title = note.meta.title.clone();
        let body = note.body.trim_start();

        let content = if body.starts_with("# ") {
            body.to_string()
        } else {
            format!("# {title}\n\n{body}")
        };

        let target_path = PathBuf::from(target);
        if let Some(parent) = target_path.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| format!("Zielordner konnte nicht angelegt werden: {error}"))?;
        }

        fs::write(&target_path, format!("{}\n", content.trim_end()))
            .map_err(|error| format!("Markdown konnte nicht exportiert werden: {error}"))?;

        Ok(target_path.to_string_lossy().to_string())
    }

    pub fn export_package_for_note(
        &self,
        note_path: &str,
        target: &str,
    ) -> Result<PackageResult, String> {
        let entry = self.deck_for_note(note_path)?;
        self.export_package_dir(&entry, target)
    }

    fn export_package_dir(&self, entry: &Path, target: &str) -> Result<PackageResult, String> {
        let relative = self.relative(entry);
        let parts: Vec<&str> = relative.split('/').collect();

        let (kind, area) = if parts.first() == Some(&"studium") && parts.len() == 3 {
            ("course", "studium")
        } else if parts.first() == Some(&"persoenlich") && parts.len() == 2 {
            ("notebook", "persoenlich")
        } else {
            return Err("Dieser Eintrag kann nicht exportiert werden.".to_string());
        };

        let title = self.entry_title(entry);
        let manifest = PackageManifest {
            schema: "openstudy/package@1".to_string(),
            title: title.clone(),
            kind: kind.to_string(),
            area: area.to_string(),
            source: relative.clone(),
            created: now_iso(),
        };

        let manifest_raw = serde_json::to_string_pretty(&manifest)
            .map_err(|error| format!("Manifest konnte nicht geschrieben werden: {error}"))?;

        let target_path = PathBuf::from(target);
        if let Some(parent) = target_path.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| format!("Zielordner konnte nicht angelegt werden: {error}"))?;
        }

        let file = File::create(&target_path)
            .map_err(|error| format!("Paket konnte nicht angelegt werden: {error}"))?;
        let mut writer = ZipWriter::new(file);
        let options =
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

        writer
            .start_file("manifest.json", options)
            .map_err(|error| format!("Paket konnte nicht geschrieben werden: {error}"))?;
        writer
            .write_all(manifest_raw.as_bytes())
            .map_err(|error| format!("Paket konnte nicht geschrieben werden: {error}"))?;

        writer
            .start_file("README.md", options)
            .map_err(|error| format!("Paket konnte nicht geschrieben werden: {error}"))?;
        writer
            .write_all(
                format!(
                    "# {title}\n\nOpenStudy-Paket, erstellt am {}.\n",
                    Local::now().format("%d.%m.%Y")
                )
                .as_bytes(),
            )
            .map_err(|error| format!("Paket konnte nicht geschrieben werden: {error}"))?;

        for item in walkdir::WalkDir::new(entry)
            .follow_links(false)
            .into_iter()
            .filter_entry(|item| item.file_name() != ".openstudy")
            .filter_map(Result::ok)
        {
            if !item.file_type().is_file() {
                continue;
            }

            let path = item.path();
            let relative_file = path
                .strip_prefix(entry)
                .map(|value| value.to_string_lossy().replace('\\', "/"))
                .unwrap_or_default();

            if relative_file.is_empty() {
                continue;
            }

            let bytes = fs::read(path)
                .map_err(|error| format!("Datei konnte nicht gelesen werden: {error}"))?;

            writer
                .start_file(relative_file, options)
                .map_err(|error| format!("Paket konnte nicht geschrieben werden: {error}"))?;
            writer
                .write_all(&bytes)
                .map_err(|error| format!("Paket konnte nicht geschrieben werden: {error}"))?;
        }

        writer
            .finish()
            .map_err(|error| format!("Paket konnte nicht abgeschlossen werden: {error}"))?;

        Ok(PackageResult {
            path: target_path.to_string_lossy().to_string(),
            title,
            kind: kind.to_string(),
        })
    }

    pub fn import_package(&self, source: &str) -> Result<PackageResult, String> {
        let file = File::open(source)
            .map_err(|error| format!("Paket konnte nicht geöffnet werden: {error}"))?;
        let mut archive = ZipArchive::new(file)
            .map_err(|error| format!("Paket ist keine gültige ZIP-Datei: {error}"))?;

        let manifest: PackageManifest = {
            let mut entry = archive
                .by_name("manifest.json")
                .map_err(|_| "Im Paket fehlt die Datei manifest.json.".to_string())?;
            let mut raw = String::new();
            std::io::Read::read_to_string(&mut entry, &mut raw)
                .map_err(|error| format!("Manifest konnte nicht gelesen werden: {error}"))?;
            serde_json::from_str(&raw).map_err(|error| format!("Manifest ist ungültig: {error}"))?
        };

        let slug = slug::slugify(&manifest.title);

        let destination = if manifest.kind == "course" {
            let semester = manifest
                .source
                .split('/')
                .nth(1)
                .filter(|value| !value.is_empty())
                .unwrap_or("importe");
            let semester_dir = self.root.join("studium").join(semester);
            fs::create_dir_all(&semester_dir)
                .map_err(|error| format!("Semesterordner konnte nicht angelegt werden: {error}"))?;

            if !semester_dir.join("semester.md").is_file() {
                let now = now_iso();
                let meta = SemesterMeta {
                    schema: "openstudy/semester@1".to_string(),
                    title: semester.to_string(),
                    slug: semester.to_string(),
                    start: None,
                    end: None,
                    created: now.clone(),
                    updated: now,
                };
                let yaml = yaml_for(&meta)?;
                write_atomic(
                    &semester_dir.join("semester.md"),
                    &frontmatter::join(&yaml, ""),
                )?;
            }

            unique_dir(&semester_dir, &slug)
        } else {
            let personal = self.root.join("persoenlich");
            fs::create_dir_all(&personal)
                .map_err(|error| format!("Persönlicher Ordner fehlt: {error}"))?;
            unique_dir(&personal, &slug)
        };

        fs::create_dir_all(&destination)
            .map_err(|error| format!("Zielordner konnte nicht angelegt werden: {error}"))?;

        for index in 0..archive.len() {
            let mut entry = archive
                .by_index(index)
                .map_err(|error| format!("Paketeintrag konnte nicht gelesen werden: {error}"))?;

            let Some(relative) = entry.enclosed_name() else {
                continue;
            };
            let name = relative.to_string_lossy().replace('\\', "/");

            if name == "manifest.json" || name == "README.md" || name.is_empty() {
                continue;
            }

            let target = destination.join(&relative);
            if entry.is_dir() {
                fs::create_dir_all(&target)
                    .map_err(|error| format!("Ordner konnte nicht angelegt werden: {error}"))?;
                continue;
            }

            if let Some(parent) = target.parent() {
                fs::create_dir_all(parent)
                    .map_err(|error| format!("Ordner konnte nicht angelegt werden: {error}"))?;
            }

            let mut output = File::create(&target)
                .map_err(|error| format!("Datei konnte nicht angelegt werden: {error}"))?;
            std::io::copy(&mut entry, &mut output)
                .map_err(|error| format!("Datei konnte nicht geschrieben werden: {error}"))?;
        }

        self.rebuild_index()?;

        Ok(PackageResult {
            path: self.relative(&destination),
            title: manifest.title,
            kind: manifest.kind,
        })
    }

    fn entry_title(&self, entry: &Path) -> String {
        for name in ["kurs.md", "notizbuch.md"] {
            let path = entry.join(name);
            if let Ok(raw) = fs::read_to_string(&path) {
                if let Ok((yaml, _)) = frontmatter::split(&raw) {
                    if let Ok(value) = serde_yaml_ng::from_str::<serde_yaml_ng::Value>(&yaml) {
                        if let Some(title) = value.get("title").and_then(|item| item.as_str()) {
                            if !title.trim().is_empty() {
                                return title.to_string();
                            }
                        }
                    }
                }
            }
        }

        dir_name(entry)
    }

    pub fn list_tasks(&self) -> Result<Vec<TaskItem>, String> {
        let info = self.scan()?;
        let mut tasks = Vec::new();

        for semester in &info.semesters {
            for course in &semester.courses {
                self.collect_tasks(&course.dir, &course.title, "studium", &mut tasks)?;
            }
        }

        for notebook in &info.notebooks {
            self.collect_tasks(&notebook.dir, &notebook.title, "persoenlich", &mut tasks)?;
        }

        tasks.sort_by(|left, right| {
            left.done
                .cmp(&right.done)
                .then_with(|| match (&left.due, &right.due) {
                    (Some(left_due), Some(right_due)) => left_due.cmp(right_due),
                    (Some(_), None) => std::cmp::Ordering::Less,
                    (None, Some(_)) => std::cmp::Ordering::Greater,
                    (None, None) => std::cmp::Ordering::Equal,
                })
                .then_with(|| left.title.to_lowercase().cmp(&right.title.to_lowercase()))
        });

        Ok(tasks)
    }

    pub fn toggle_task(
        &self,
        file_path: &str,
        line_index: usize,
        done: bool,
    ) -> Result<(), String> {
        if !file_path.ends_with("aufgaben.md") {
            return Err("Ungültige Aufgabendatei.".to_string());
        }

        let path = self.abs(file_path)?;
        let mut lines: Vec<String> = fs::read_to_string(&path)
            .map_err(|error| format!("Aufgaben konnten nicht gelesen werden: {error}"))?
            .lines()
            .map(|line| line.to_string())
            .collect();

        let line = lines
            .get_mut(line_index)
            .ok_or_else(|| "Die Aufgabe wurde nicht gefunden.".to_string())?;

        let trimmed = line.trim_start();
        if !trimmed.starts_with("- [ ] ")
            && !trimmed.starts_with("- [x] ")
            && !trimmed.starts_with("- [X] ")
        {
            return Err("An dieser Stelle steht keine Aufgabe.".to_string());
        }

        let marker = if done { "[x]" } else { "[ ]" };
        *line = line.replacen(
            if trimmed.starts_with("- [X] ") {
                "- [X]"
            } else if trimmed.starts_with("- [x] ") {
                "- [x]"
            } else {
                "- [ ]"
            },
            &format!("- {marker}"),
            1,
        );

        self.backup(&path)?;
        write_atomic(&path, &format!("{}\n", lines.join("\n")))
    }

    pub fn add_task(
        &self,
        deck_dir: &str,
        title: &str,
        due: Option<String>,
    ) -> Result<TaskItem, String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel für die Aufgabe angeben.".to_string());
        }

        let deck = self.deck_path(deck_dir)?;
        let path = deck.join("aufgaben.md");

        if !path.is_file() {
            write_atomic(&path, "# Aufgaben\n\n")?;
        }

        let mut content = fs::read_to_string(&path)
            .map_err(|error| format!("Aufgaben konnten nicht gelesen werden: {error}"))?;

        if !content.ends_with('\n') {
            content.push('\n');
        }

        let due = due.filter(|value| !value.trim().is_empty());
        let line = match &due {
            Some(value) => format!("- [ ] {title} · {value}"),
            None => format!("- [ ] {title}"),
        };
        content.push_str(&line);
        content.push('\n');

        self.backup(&path)?;
        write_atomic(&path, &content)?;

        let relative = self.relative(&path);
        let line_index = content.lines().count().saturating_sub(1);

        Ok(TaskItem {
            id: format!("{relative}::{line_index}"),
            file: relative,
            line: line_index,
            title: title.to_string(),
            done: false,
            due,
            context: self.entry_title(&deck),
            area: if self.relative(&deck).starts_with("studium/") {
                "studium".to_string()
            } else {
                "persoenlich".to_string()
            },
        })
    }

    fn collect_tasks(
        &self,
        deck_dir: &str,
        context: &str,
        area: &str,
        tasks: &mut Vec<TaskItem>,
    ) -> Result<(), String> {
        let deck = self.abs(deck_dir)?;
        let path = deck.join("aufgaben.md");
        if !path.is_file() {
            return Ok(());
        }

        let relative = self.relative(&path);
        let content = fs::read_to_string(&path)
            .map_err(|error| format!("Aufgaben konnten nicht gelesen werden: {error}"))?;

        for (line_index, line) in content.lines().enumerate() {
            let trimmed = line.trim_start();
            let (done, rest) = if let Some(rest) = trimmed.strip_prefix("- [ ] ") {
                (false, rest)
            } else if let Some(rest) = trimmed.strip_prefix("- [x] ") {
                (true, rest)
            } else if let Some(rest) = trimmed.strip_prefix("- [X] ") {
                (true, rest)
            } else {
                continue;
            };

            let (title, due) = split_task_due(rest.trim());
            if title.is_empty() {
                continue;
            }

            tasks.push(TaskItem {
                id: format!("{relative}::{line_index}"),
                file: relative.clone(),
                line: line_index,
                title,
                done,
                due,
                context: context.to_string(),
                area: area.to_string(),
            });
        }

        Ok(())
    }

    pub fn list_bibliography(&self) -> Result<Vec<BibliographyEntry>, String> {
        Ok(self.read_bibliography_file()?.entries)
    }

    pub fn add_bibliography_entry(
        &self,
        title: &str,
        author: &str,
        year: &str,
        url: &str,
    ) -> Result<BibliographyEntry, String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel angeben.".to_string());
        }

        let mut file = self.read_bibliography_file()?;
        let entry = BibliographyEntry {
            id: Uuid::new_v4().to_string(),
            key: format!("{}{}", slug::slugify(author).replace('-', ""), year.trim()),
            title: title.to_string(),
            author: author.trim().to_string(),
            year: year.trim().to_string(),
            url: url.trim().to_string(),
        };

        file.entries.push(entry.clone());
        self.write_bibliography_file(&file)?;

        Ok(entry)
    }

    pub fn delete_bibliography_entry(&self, id: &str) -> Result<(), String> {
        let mut file = self.read_bibliography_file()?;
        let before = file.entries.len();
        file.entries.retain(|entry| entry.id != id);

        if file.entries.len() == before {
            return Err("Der Eintrag wurde nicht gefunden.".to_string());
        }

        self.write_bibliography_file(&file)
    }

    pub fn import_bibtex(&self, source: &str) -> Result<usize, String> {
        let raw = fs::read_to_string(source)
            .map_err(|error| format!("BibTeX-Datei konnte nicht gelesen werden: {error}"))?;
        let mut file = self.read_bibliography_file()?;
        let existing: std::collections::HashSet<String> = file
            .entries
            .iter()
            .map(|entry| entry.key.to_lowercase())
            .collect();

        let mut imported = 0;

        for mut entry in parse_bibtex(&raw) {
            if entry.title.trim().is_empty() {
                continue;
            }

            if existing.contains(&entry.key.to_lowercase()) {
                continue;
            }

            entry.id = Uuid::new_v4().to_string();
            file.entries.push(entry);
            imported += 1;
        }

        self.write_bibliography_file(&file)?;
        Ok(imported)
    }

    fn read_bibliography_file(&self) -> Result<BibliographyFile, String> {
        let path = self.root.join("literatur.json");

        if !path.is_file() {
            return Ok(BibliographyFile {
                schema: "openstudy/bibliography@1".to_string(),
                entries: Vec::new(),
            });
        }

        let raw = fs::read_to_string(&path)
            .map_err(|error| format!("Literatur konnte nicht gelesen werden: {error}"))?;
        let mut file: BibliographyFile = serde_json::from_str(&raw)
            .map_err(|error| format!("Literaturdatei ist ungültig: {error}"))?;

        if file.schema.is_empty() {
            file.schema = "openstudy/bibliography@1".to_string();
        }

        Ok(file)
    }

    fn write_bibliography_file(&self, file: &BibliographyFile) -> Result<(), String> {
        let path = self.root.join("literatur.json");
        let raw = serde_json::to_string_pretty(file)
            .map_err(|error| format!("Literatur konnte nicht geschrieben werden: {error}"))?;

        self.backup(&path)?;
        write_atomic(&path, &format!("{raw}\n"))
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

fn card_is_due(card: &Flashcard, now: chrono::DateTime<chrono::Utc>) -> bool {
    let Some(due) = card.fsrs.get("due").and_then(|value| value.as_str()) else {
        return true;
    };

    chrono::DateTime::parse_from_rfc3339(due)
        .map(|date| date <= now)
        .unwrap_or(true)
}

fn clean_markdown(text: &str) -> String {
    let mut cleaned = text.trim().to_string();

    for marker in ["- [ ] ", "- [x] ", "- ", "* ", "+ ", "> "] {
        if let Some(rest) = cleaned.strip_prefix(marker) {
            cleaned = rest.to_string();
            break;
        }
    }

    for marker in ["**", "__", "`", "*", "_"] {
        cleaned = cleaned.replace(marker, "");
    }

    cleaned.trim().to_string()
}

fn parse_bibtex(raw: &str) -> Vec<BibliographyEntry> {
    let mut entries = Vec::new();
    let mut rest = raw;

    while let Some(start) = rest.find('@') {
        let after = &rest[start + 1..];
        let Some(open) = after.find('{') else {
            break;
        };
        let body = &after[open + 1..];
        let Some(end) = matching_brace(body) else {
            break;
        };
        let entry = &body[..end];

        if let Some((key, fields)) = entry.split_once(',') {
            let title = bibtex_field(fields, "title");
            if !title.is_empty() {
                entries.push(BibliographyEntry {
                    id: String::new(),
                    key: key.trim().to_string(),
                    title,
                    author: bibtex_field(fields, "author"),
                    year: bibtex_field(fields, "year"),
                    url: bibtex_field(fields, "url"),
                });
            }
        }

        rest = &body[end + 1..];
    }

    entries
}

fn matching_brace(value: &str) -> Option<usize> {
    let mut depth = 1;

    for (index, character) in value.char_indices() {
        match character {
            '{' => depth += 1,
            '}' => {
                depth -= 1;
                if depth == 0 {
                    return Some(index);
                }
            }
            _ => {}
        }
    }

    None
}

fn bibtex_field(fields: &str, name: &str) -> String {
    let lower = fields.to_lowercase();
    let Some(position) = lower.find(&format!("{name}")) else {
        return String::new();
    };

    let after = &fields[position + name.len()..];
    let Some(equals) = after.find('=') else {
        return String::new();
    };
    let value = after[equals + 1..].trim_start();

    if let Some(inner) = value.strip_prefix('{') {
        if let Some(end) = matching_brace(inner) {
            return clean_bibtex(&inner[..end]);
        }
    } else if let Some(inner) = value.strip_prefix('"') {
        if let Some(end) = inner.find('"') {
            return clean_bibtex(&inner[..end]);
        }
    } else {
        let end = value.find(',').unwrap_or(value.len());
        return clean_bibtex(&value[..end]);
    }

    String::new()
}

fn clean_bibtex(value: &str) -> String {
    value
        .replace(['{', '}'], "")
        .replace("\\&", "&")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .trim()
        .to_string()
}

fn split_task_due(value: &str) -> (String, Option<String>) {
    if let Some((title, candidate)) = value.rsplit_once('·') {
        let candidate = candidate.trim();
        let valid = candidate.len() == 10
            && candidate.chars().enumerate().all(|(index, character)| {
                if index == 4 || index == 7 {
                    character == '-'
                } else {
                    character.is_ascii_digit()
                }
            });

        if valid {
            return (title.trim().to_string(), Some(candidate.to_string()));
        }
    }

    (value.trim().to_string(), None)
}

fn truncate_text(value: String, max: usize) -> String {
    if value.chars().count() <= max {
        return value;
    }

    let mut shortened: String = value.chars().take(max).collect();
    shortened.push('…');
    shortened
}

fn unique_file(parent: &Path, base: &str, extension: &str) -> PathBuf {
    let mut candidate = parent.join(format!("{base}.{extension}"));
    let mut counter = 2;

    while candidate.exists() {
        candidate = parent.join(format!("{base}-{counter}.{extension}"));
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
    fn creates_and_reviews_cards_and_suggests_from_markdown() {
        let (_directory, workspace) = setup();
        let semester = workspace.create_semester("Test", None, None).unwrap();
        let course = workspace
            .create_course(&semester.dir, "Lineare Algebra", None)
            .unwrap();
        let note = workspace.create_lecture(&course.dir, "Vektoren").unwrap();

        workspace
            .save_note(
                &note.path,
                "Vektoren",
                "## Definition\n\nEin **Vektorraum** ist eine Menge mit Addition.\n\n## Basis\n\nEine Basis ist ein Erzeugendensystem.",
                Vec::new(),
                None,
            )
            .unwrap();

        let suggestions = workspace.suggest_cards(&note.path).unwrap();
        assert!(suggestions.iter().any(|item| item.front == "Definition"));
        assert!(suggestions.iter().any(|item| item.front == "Basis"));
        assert!(suggestions.iter().any(|item| item.front == "Vektorraum"));

        let card = workspace
            .create_card(
                &note.path,
                "Was ist ein Vektorraum?",
                "Eine Menge mit Addition und Skalarmultiplikation.",
                "Ein Vektorraum ist eine Menge",
            )
            .unwrap();

        let decks = workspace.list_decks().unwrap();
        let deck = decks
            .iter()
            .find(|entry| entry.dir == course.dir)
            .expect("deck");
        assert_eq!(deck.total, 1);
        assert_eq!(deck.due, 1);

        let fsrs: serde_json::Value = serde_json::from_str(
            r#"{"due":"2099-12-01T08:00:00Z","stability":1.0,"difficulty":5.0}"#,
        )
        .unwrap();
        let reviewed = workspace
            .review_card(&course.dir, &card.id, fsrs, "2026-11-30T20:00:00+01:00")
            .unwrap();
        assert_eq!(reviewed.reviews, 1);
        assert!(reviewed.last_review.is_some());

        let decks = workspace.list_decks().unwrap();
        let deck = decks.iter().find(|entry| entry.dir == course.dir).unwrap();
        assert_eq!(deck.due, 0);

        workspace.delete_card(&course.dir, &card.id).unwrap();
        assert_eq!(workspace.read_deck(&course.dir).unwrap().cards.len(), 0);
    }

    #[test]
    fn exports_and_imports_packages() {
        let (directory, workspace) = setup();
        let semester = workspace.create_semester("Test", None, None).unwrap();
        let course = workspace
            .create_course(&semester.dir, "Lineare Algebra", None)
            .unwrap();
        let note = workspace.create_lecture(&course.dir, "Vektoren").unwrap();

        workspace
            .save_note(
                &note.path,
                "Vektoren",
                "Ein Vektorraum ist eine Menge.",
                Vec::new(),
                None,
            )
            .unwrap();

        let target = directory.path().join("lineare-algebra.openstudy.zip");
        let exported = workspace
            .export_package_for_note(&note.path, target.to_str().unwrap())
            .unwrap();
        assert_eq!(exported.kind, "course");
        assert!(target.is_file());

        let markdown = directory.path().join("notiz-export.md");
        workspace
            .export_note_markdown(&note.path, markdown.to_str().unwrap())
            .unwrap();
        assert!(
            fs::read_to_string(&markdown)
                .unwrap()
                .contains("Ein Vektorraum")
        );

        let target_directory = tempdir().unwrap();
        let target_workspace = Workspace::open(target_directory.path().to_path_buf()).unwrap();
        let imported = target_workspace
            .import_package(target.to_str().unwrap())
            .unwrap();

        assert!(imported.path.starts_with("studium/"));

        let info = target_workspace.scan().unwrap();
        assert_eq!(info.semesters.len(), 1);
        assert_eq!(info.semesters[0].courses.len(), 1);
        assert_eq!(info.semesters[0].courses[0].lectures.len(), 1);
    }

    #[test]
    fn adds_lists_and_toggles_tasks() {
        let (_directory, workspace) = setup();
        let semester = workspace.create_semester("Test", None, None).unwrap();
        let course = workspace
            .create_course(&semester.dir, "Kurs", None)
            .unwrap();

        workspace
            .add_task(&course.dir, "Übungsblatt 3", Some("2026-12-04".to_string()))
            .unwrap();
        workspace
            .add_task(&course.dir, "Nachbereiten", None)
            .unwrap();

        let tasks = workspace.list_tasks().unwrap();
        assert_eq!(tasks.len(), 2);
        let task = tasks
            .iter()
            .find(|entry| entry.title == "Übungsblatt 3")
            .unwrap();
        assert_eq!(task.due.as_deref(), Some("2026-12-04"));
        assert!(!task.done);
        assert_eq!(task.context, "Kurs");

        workspace.toggle_task(&task.file, task.line, true).unwrap();
        let tasks = workspace.list_tasks().unwrap();
        assert!(
            tasks
                .iter()
                .find(|entry| entry.title == "Übungsblatt 3")
                .unwrap()
                .done
        );

        let content = fs::read_to_string(
            workspace
                .abs(
                    &tasks
                        .iter()
                        .find(|entry| entry.title == "Übungsblatt 3")
                        .unwrap()
                        .file,
                )
                .unwrap(),
        )
        .unwrap();
        assert!(content.contains("- [x] Übungsblatt 3 · 2026-12-04"));
    }

    #[test]
    fn manages_bibliography_and_imports_bibtex() {
        let (directory, workspace) = setup();

        workspace
            .add_bibliography_entry(
                "Lineare Algebra",
                "Beispiel, A.",
                "2024",
                "https://example.org",
            )
            .unwrap();
        assert_eq!(workspace.list_bibliography().unwrap().len(), 1);

        let bib = directory.path().join("literatur.bib");
        fs::write(
            &bib,
            "@book{knuth1984,\n  title = {The TeXbook},\n  author = {Knuth, Donald E.},\n  year = {1984}\n}\n\n@article{lamport1994,\n  title = {LaTeX: A Document Preparation System},\n  author = {Lamport, Leslie},\n  year = {1994}\n}\n",
        )
        .unwrap();

        let imported = workspace.import_bibtex(bib.to_str().unwrap()).unwrap();
        assert_eq!(imported, 2);

        let entries = workspace.list_bibliography().unwrap();
        assert_eq!(entries.len(), 3);
        assert!(entries.iter().any(|entry| entry.title == "The TeXbook"));
        assert!(entries.iter().any(|entry| entry.key == "lamport1994"));

        let again = workspace.import_bibtex(bib.to_str().unwrap()).unwrap();
        assert_eq!(again, 0);

        let first = entries.first().unwrap();
        workspace.delete_bibliography_entry(&first.id).unwrap();
        assert_eq!(workspace.list_bibliography().unwrap().len(), 2);
    }

    #[test]
    fn rejects_paths_outside_the_workspace() {
        let (_directory, workspace) = setup();
        assert!(workspace.read_note("../notiz.md").is_err());
        assert!(workspace.read_note("/etc/passwd").is_err());
        assert!(workspace.read_note(".openstudy/index.sqlite").is_err());
    }

    #[test]
    fn migrates_flat_semesters_into_studium() {
        let directory = tempdir().unwrap();
        let legacy = directory.path().join("2025-WS");
        fs::create_dir_all(&legacy).unwrap();
        fs::write(
            legacy.join("semester.md"),
            "---\ntitle: Altes Semester\nslug: 2025-WS\n---\n",
        )
        .unwrap();

        let workspace = Workspace::open(directory.path().to_path_buf()).unwrap();
        assert!(
            workspace
                .root()
                .join("studium/2025-WS/semester.md")
                .is_file()
        );
        assert!(!legacy.exists());

        let info = workspace.scan().unwrap();
        assert_eq!(info.semesters.len(), 1);
        assert_eq!(info.semesters[0].title, "Altes Semester");
    }

    #[test]
    fn imports_pdfs_and_round_trips_annotations() {
        let (directory, workspace) = setup();
        let semester = workspace.create_semester("Test", None, None).unwrap();
        let course = workspace
            .create_course(&semester.dir, "Kurs", None)
            .unwrap();
        let note = workspace.create_lecture(&course.dir, "Vektoren").unwrap();

        let source = directory.path().join("source.pdf");
        fs::write(&source, b"%PDF-1.4\n%%EOF\n").unwrap();

        let info = workspace
            .import_pdf(&note.path, source.to_str().unwrap())
            .unwrap();
        assert!(info.absolute_path.ends_with("skript.pdf"));
        assert_eq!(info.name, "skript.pdf");
        assert!(info.size > 0);

        let empty = workspace.read_annotations(&note.path).unwrap();
        assert_eq!(empty.page_count, 0);
        assert!(empty.highlights.is_empty());

        let highlight = Highlight {
            id: "h1".to_string(),
            page: 2,
            rects: vec![Rect {
                x: 0.1,
                y: 0.2,
                w: 0.3,
                h: 0.02,
            }],
            color: "yellow".to_string(),
            text: "Ein Vektorraum".to_string(),
            comment: "Wichtig".to_string(),
            created: "2026-11-30T12:00:00+01:00".to_string(),
            updated: "2026-11-30T12:00:00+01:00".to_string(),
        };

        workspace
            .save_annotations(&note.path, 12, vec![highlight], Vec::new())
            .unwrap();

        let loaded = workspace.read_annotations(&note.path).unwrap();
        assert_eq!(loaded.page_count, 12);
        assert_eq!(loaded.highlights.len(), 1);
        assert_eq!(loaded.highlights[0].comment, "Wichtig");
        assert_eq!(loaded.file, "skript.pdf");
    }

    #[test]
    fn creates_personal_notebooks_notes_and_daily_notes() {
        let (_directory, workspace) = setup();
        let notebook = workspace.create_notebook("Alltag & Ideen").unwrap();
        assert!(notebook.dir.starts_with("persoenlich/"));

        let note = workspace
            .create_personal_note(&notebook.dir, "Einkaufsliste")
            .unwrap();
        assert_eq!(note.meta.area, "persoenlich");
        assert_eq!(note.meta.notebook.as_deref(), Some("alltag-ideen"));
        assert!(note.path.ends_with("einkaufsliste.md"));

        workspace
            .save_note(&note.path, "Einkaufsliste", "Milch, Brot", Vec::new(), None)
            .unwrap();

        let info = workspace.scan().unwrap();
        assert_eq!(info.note_count, 1);
        assert_eq!(info.notebooks[0].notes.len(), 1);
        assert_eq!(info.notebooks[0].notes[0].title, "Einkaufsliste");

        let hits = index::search(&workspace.index_db(), "Milch", 10).unwrap();
        assert_eq!(hits.len(), 1);

        let daily = workspace.create_daily_note(&notebook.dir).unwrap();
        assert!(daily.path.contains("persoenlich/alltag-ideen/"));
        let again = workspace.create_daily_note(&notebook.dir).unwrap();
        assert_eq!(daily.path, again.path);
    }
}
