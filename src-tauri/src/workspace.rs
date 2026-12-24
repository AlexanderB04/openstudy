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
        let school = root.join("schule");
        let personal = root.join("persoenlich");

        fs::create_dir_all(&study)
            .map_err(|error| format!("Studienordner konnte nicht angelegt werden: {error}"))?;
        fs::create_dir_all(&school)
            .map_err(|error| format!("Schulordner konnte nicht angelegt werden: {error}"))?;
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

        migrate_studium_layout(&root)?;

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
        let mut note_count = 0;
        let programs = self.scan_program_area("studium", "studium", &mut note_count)?;
        let school = self.scan_program_area("schule", "schule", &mut note_count)?;
        let mut notebooks = Vec::new();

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
                let notebook_color = notebook_meta
                    .as_ref()
                    .map(|meta| meta.color.clone())
                    .filter(|value| !value.is_empty())
                    .unwrap_or_else(|| "#206A4F".to_string());
                let notebook_order = notebook_meta.as_ref().map(|meta| meta.order).unwrap_or(0);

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
                    color: notebook_color,
                    order: notebook_order,
                    notes,
                });
            }
        }

        notebooks.sort_by(|left, right| {
            left.order
                .cmp(&right.order)
                .then_with(|| left.title.to_lowercase().cmp(&right.title.to_lowercase()))
        });

        Ok(WorkspaceInfo {
            path: self.root.to_string_lossy().to_string(),
            programs,
            school,
            notebooks,
            note_count,
        })
    }

    fn scan_program_area(
        &self,
        area: &str,
        folder: &str,
        note_count: &mut usize,
    ) -> Result<Vec<ProgramNode>, String> {
        let mut programs = Vec::new();
        let study_root = self.root.join(folder);
        if !study_root.is_dir() {
            return Ok(programs);
        }

        for program_path in subdirs(&study_root)? {
            let program_folder = dir_name(&program_path);
            if program_folder.starts_with('.') {
                continue;
            }

            // Legacy semesters are migrated on startup; skip anything that still looks like one.
            if program_path.join("semester.md").is_file() {
                continue;
            }

            let program_meta: Option<ProgramMeta> = read_meta(&program_path.join("studiengang.md"));
            let program_slug = program_meta
                .as_ref()
                .map(|meta| meta.slug.clone())
                .filter(|value| !value.is_empty())
                .unwrap_or_else(|| program_folder.clone());
            let program_title = program_meta
                .as_ref()
                .map(|meta| meta.title.clone())
                .unwrap_or_else(|| program_folder.clone());
            let program_degree = program_meta
                .as_ref()
                .map(|meta| meta.degree.clone())
                .unwrap_or_default();
            let program_area = program_meta
                .as_ref()
                .map(|meta| meta.area.clone())
                .filter(|value| !value.is_empty())
                .unwrap_or_else(|| area.to_string());
            let school_type = program_meta
                .as_ref()
                .and_then(|meta| meta.school_type.clone())
                .filter(|value| !value.is_empty());
            let program_start = program_meta.as_ref().map(|meta| meta.start).unwrap_or(0);
            let program_color = program_meta
                .as_ref()
                .map(|meta| meta.color.clone())
                .unwrap_or_default();
            let program_order = program_meta.as_ref().map(|meta| meta.order).unwrap_or(0);

            let mut semesters = Vec::new();

            for semester_path in subdirs(&program_path)? {
                if !semester_path.join("semester.md").is_file() {
                    continue;
                }

                let semester_folder = dir_name(&semester_path);
                if semester_folder.starts_with('.') {
                    continue;
                }

                let semester_meta: Option<SemesterMeta> =
                    read_meta(&semester_path.join("semester.md"));
                let semester_slug = semester_meta
                    .as_ref()
                    .map(|meta| meta.slug.clone())
                    .filter(|value| !value.is_empty())
                    .unwrap_or_else(|| semester_folder.clone());
                let semester_title = semester_meta
                    .as_ref()
                    .map(|meta| meta.title.clone())
                    .unwrap_or_else(|| semester_folder.clone());
                let (derived_term, derived_year) = derive_term_year(semester_meta.as_ref());
                let term = semester_meta
                    .as_ref()
                    .map(|meta| meta.term.clone())
                    .filter(|value| !value.is_empty())
                    .unwrap_or(derived_term);
                let year = semester_meta
                    .as_ref()
                    .map(|meta| meta.year)
                    .filter(|value| *value > 0)
                    .unwrap_or(derived_year);
                let number = semester_meta.as_ref().and_then(|meta| meta.number);
                let order = semester_meta.as_ref().map(|meta| meta.order).unwrap_or(0);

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
                    let course_order = course_meta.as_ref().map(|meta| meta.order).unwrap_or(0);
                    let course_lecturer =
                        course_meta.as_ref().and_then(|meta| meta.lecturer.clone());
                    let course_credits = course_meta.as_ref().and_then(|meta| meta.credits);
                    let course_color = course_meta.as_ref().and_then(|meta| meta.color.clone());
                    let course_level = course_meta.as_ref().and_then(|meta| meta.level.clone());
                    let course_hours = course_meta.as_ref().and_then(|meta| meta.hours);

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
                            let lecture_order =
                                note_meta.as_ref().map(|meta| meta.order).unwrap_or(0);

                            lectures.push(LectureNode {
                                dir: self.relative(&lecture_path),
                                title: lecture_title,
                                slug: lecture_slug,
                                note_path: self.relative(&note_file),
                                order: lecture_order,
                                updated,
                            });
                            *note_count += 1;
                        }
                    }

                    lectures.sort_by(|left, right| {
                        left.order
                            .cmp(&right.order)
                            .then_with(|| left.dir.cmp(&right.dir))
                    });

                    courses.push(CourseNode {
                        dir: self.relative(&course_path),
                        title: course_title,
                        slug: course_slug,
                        area: area.to_string(),
                        level: course_level,
                        hours: course_hours,
                        lecturer: course_lecturer,
                        credits: course_credits,
                        color: course_color,
                        order: course_order,
                        lectures,
                    });
                }

                courses.sort_by(|left, right| {
                    left.order
                        .cmp(&right.order)
                        .then_with(|| left.title.to_lowercase().cmp(&right.title.to_lowercase()))
                });

                semesters.push(SemesterNode {
                    dir: self.relative(&semester_path),
                    title: semester_title,
                    slug: semester_slug,
                    program: program_slug.clone(),
                    term,
                    year,
                    number,
                    order,
                    courses,
                });
            }

            semesters.sort_by(|left, right| {
                left.order
                    .cmp(&right.order)
                    .then_with(|| left.year.cmp(&right.year))
                    .then_with(|| term_rank(&left.term).cmp(&term_rank(&right.term)))
                    .then_with(|| left.title.to_lowercase().cmp(&right.title.to_lowercase()))
            });

            programs.push(ProgramNode {
                dir: self.relative(&program_path),
                title: program_title,
                slug: program_slug,
                degree: program_degree,
                area: program_area,
                school_type,
                start: program_start,
                color: program_color,
                order: program_order,
                semesters,
            });
        }

        programs.sort_by(|left, right| {
            left.order
                .cmp(&right.order)
                .then_with(|| left.title.to_lowercase().cmp(&right.title.to_lowercase()))
        });

        Ok(programs)
    }

    pub fn create_program(
        &self,
        title: &str,
        degree: &str,
        start: Option<i32>,
        color: Option<String>,
    ) -> Result<ProgramNode, String> {
        self.create_program_in("studium", title, degree, start, color, None)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn create_program_in(
        &self,
        area: &str,
        title: &str,
        degree: &str,
        start: Option<i32>,
        color: Option<String>,
        school_type: Option<String>,
    ) -> Result<ProgramNode, String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel angeben.".to_string());
        }

        let is_school = area == "schule";
        let area = if is_school { "schule" } else { "studium" };
        let program_root = self.root.join(area);
        fs::create_dir_all(&program_root)
            .map_err(|error| format!("Programmordner fehlt: {error}"))?;

        let directory = unique_dir(&program_root, &slug::slugify(title));
        fs::create_dir_all(&directory)
            .map_err(|error| format!("Eintrag konnte nicht angelegt werden: {error}"))?;

        let now = now_iso();
        let school_type = school_type
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty());
        let meta = ProgramMeta {
            schema: if is_school {
                "openstudy/program@2".to_string()
            } else {
                "openstudy/program@1".to_string()
            },
            title: title.to_string(),
            slug: dir_name(&directory),
            degree: degree.trim().to_string(),
            area: area.to_string(),
            school_type: school_type.clone(),
            start: start.unwrap_or_else(|| chrono::Datelike::year(&Local::now())),
            color: color
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| "#206A4F".to_string()),
            order: next_program_order(&program_root),
            created: now.clone(),
            updated: now,
        };

        let yaml = yaml_for(&meta)?;
        write_atomic(
            &directory.join("studiengang.md"),
            &frontmatter::join(&yaml, ""),
        )?;

        Ok(ProgramNode {
            dir: self.relative(&directory),
            title: meta.title,
            slug: meta.slug,
            degree: meta.degree,
            area: meta.area,
            school_type: meta.school_type,
            start: meta.start,
            color: meta.color,
            order: meta.order,
            semesters: Vec::new(),
        })
    }

    pub fn create_semester(
        &self,
        program_dir: &str,
        term: &str,
        year: i32,
        number: Option<u32>,
    ) -> Result<SemesterNode, String> {
        if !(1900..=2200).contains(&year) {
            return Err("Bitte ein gültiges Jahr angeben.".to_string());
        }

        let (program_path, program_slug) = self.program_path(program_dir)?;
        let is_school = self.relative(&program_path).starts_with("schule/");
        let term = normalize_term(term, is_school);
        let title = semester_title(&term, year);
        let slug = semester_slug(&term, year);
        let directory = unique_dir(&program_path, &slug);

        fs::create_dir_all(&directory)
            .map_err(|error| format!("Semesterordner konnte nicht angelegt werden: {error}"))?;

        let (start, end) = semester_dates(&term, year);
        let now = now_iso();
        let meta = SemesterMeta {
            schema: if is_school {
                "openstudy/semester@3".to_string()
            } else {
                "openstudy/semester@2".to_string()
            },
            title: title.clone(),
            slug: dir_name(&directory),
            program: program_slug,
            term,
            year,
            number,
            order: next_semester_order(&program_path),
            start: Some(start),
            end: Some(end),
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
            program: meta.program,
            term: meta.term,
            year: meta.year,
            number: meta.number,
            order: meta.order,
            courses: Vec::new(),
        })
    }

    pub fn reorder_programs(&self, dirs: Vec<String>) -> Result<(), String> {
        let study_root = self.root.join("studium");
        let school_root = self.root.join("schule");

        for (index, dir) in dirs.iter().enumerate() {
            let path = self.program_path(dir)?.0;
            if !path.starts_with(&study_root) && !path.starts_with(&school_root) {
                return Err("Ungültiges Programm.".to_string());
            }

            let area = if path.starts_with(&school_root) {
                "schule"
            } else {
                "studium"
            };
            let mut meta: ProgramMeta =
                read_meta(&path.join("studiengang.md")).unwrap_or_else(|| ProgramMeta {
                    schema: "openstudy/program@1".to_string(),
                    title: dir_name(&path),
                    slug: dir_name(&path),
                    degree: String::new(),
                    area: area.to_string(),
                    school_type: None,
                    start: 0,
                    color: "#206A4F".to_string(),
                    order: index as i64,
                    created: now_iso(),
                    updated: now_iso(),
                });
            meta.order = index as i64;
            meta.updated = now_iso();

            let yaml = yaml_for(&meta)?;
            write_atomic(&path.join("studiengang.md"), &frontmatter::join(&yaml, ""))?;
        }

        Ok(())
    }

    pub fn reorder_semesters(&self, program_dir: &str, dirs: Vec<String>) -> Result<(), String> {
        let (program_path, program_slug) = self.program_path(program_dir)?;

        for (index, dir) in dirs.iter().enumerate() {
            let path = self.abs(dir)?;
            if !path.starts_with(&program_path) || !path.join("semester.md").is_file() {
                return Err("Ungültiges Semester.".to_string());
            }

            let mut meta: SemesterMeta =
                read_meta(&path.join("semester.md")).unwrap_or_else(|| {
                    let (term, year) = derive_term_year(None);
                    SemesterMeta {
                        schema: "openstudy/semester@2".to_string(),
                        title: dir_name(&path),
                        slug: dir_name(&path),
                        program: program_slug.clone(),
                        term,
                        year,
                        number: None,
                        order: index as i64,
                        start: None,
                        end: None,
                        created: now_iso(),
                        updated: now_iso(),
                    }
                });
            meta.order = index as i64;
            meta.program = program_slug.clone();
            meta.updated = now_iso();

            let yaml = yaml_for(&meta)?;
            write_atomic(&path.join("semester.md"), &frontmatter::join(&yaml, ""))?;
        }

        Ok(())
    }

    pub fn update_course(
        &self,
        course_dir: &str,
        title: &str,
        lecturer: Option<String>,
        credits: Option<u32>,
        color: Option<String>,
    ) -> Result<(), String> {
        self.update_course_with_meta(course_dir, title, lecturer, credits, color, None, None)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn update_course_with_meta(
        &self,
        course_dir: &str,
        title: &str,
        lecturer: Option<String>,
        credits: Option<u32>,
        color: Option<String>,
        level: Option<String>,
        hours: Option<u32>,
    ) -> Result<(), String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel für den Kurs angeben.".to_string());
        }

        let path = self.abs(course_dir)?;
        let relative = self.relative(&path);
        let parts: Vec<&str> = relative.split('/').collect();
        if !matches!(parts.first(), Some(&"studium") | Some(&"schule"))
            || parts.len() != 4
            || !path.join("kurs.md").is_file()
        {
            return Err("Der Kurs wurde nicht gefunden.".to_string());
        }

        let mut meta: CourseMeta = read_meta(&path.join("kurs.md")).unwrap_or_else(|| CourseMeta {
            schema: "openstudy/course@1".to_string(),
            title: title.to_string(),
            slug: dir_name(&path),
            semester: parts.get(2).copied().unwrap_or_default().to_string(),
            level: None,
            hours: None,
            lecturer: None,
            credits: None,
            color: None,
            order: 0,
            created: now_iso(),
            updated: now_iso(),
        });

        meta.title = title.to_string();
        meta.lecturer = lecturer.filter(|value| !value.trim().is_empty());
        meta.credits = credits;
        meta.color = color.filter(|value| !value.trim().is_empty());
        meta.level = level.filter(|value| !value.trim().is_empty());
        meta.hours = hours;
        meta.updated = now_iso();

        let yaml = yaml_for(&meta)?;
        write_atomic(&path.join("kurs.md"), &frontmatter::join(&yaml, ""))
    }

    pub fn update_notebook(
        &self,
        notebook_dir: &str,
        title: &str,
        color: Option<String>,
    ) -> Result<(), String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel für das Notizbuch angeben.".to_string());
        }

        let path = self.abs(notebook_dir)?;
        let relative = self.relative(&path);
        let parts: Vec<&str> = relative.split('/').collect();
        if parts.first() != Some(&"persoenlich")
            || parts.len() != 2
            || !path.join("notizbuch.md").is_file()
        {
            return Err("Das Notizbuch wurde nicht gefunden.".to_string());
        }

        let mut meta: NotebookMeta =
            read_meta(&path.join("notizbuch.md")).unwrap_or_else(|| NotebookMeta {
                schema: "openstudy/notebook@1".to_string(),
                title: title.to_string(),
                slug: dir_name(&path),
                area: "persoenlich".to_string(),
                color: "#206A4F".to_string(),
                order: 0,
                created: now_iso(),
                updated: now_iso(),
            });

        meta.title = title.to_string();
        if let Some(color) = color.filter(|value| !value.trim().is_empty()) {
            meta.color = color;
        }
        meta.updated = now_iso();

        let yaml = yaml_for(&meta)?;
        write_atomic(&path.join("notizbuch.md"), &frontmatter::join(&yaml, ""))
    }

    pub fn reorder_courses(&self, semester_dir: &str, dirs: Vec<String>) -> Result<(), String> {
        let semester = self.abs(semester_dir)?;
        let relative = self.relative(&semester);
        let parts: Vec<&str> = relative.split('/').collect();
        if !matches!(parts.first(), Some(&"studium") | Some(&"schule")) || parts.len() != 3 {
            return Err("Ungültiges Semester.".to_string());
        }

        for (index, dir) in dirs.iter().enumerate() {
            let path = self.abs(dir)?;
            if !path.starts_with(&semester) || !path.join("kurs.md").is_file() {
                return Err("Ungültiger Kurs.".to_string());
            }

            let mut meta: CourseMeta =
                read_meta(&path.join("kurs.md")).unwrap_or_else(|| CourseMeta {
                    schema: "openstudy/course@1".to_string(),
                    title: dir_name(&path),
                    slug: dir_name(&path),
                    semester: parts.get(2).copied().unwrap_or_default().to_string(),
                    level: None,
                    hours: None,
                    lecturer: None,
                    credits: None,
                    color: None,
                    order: index as i64,
                    created: now_iso(),
                    updated: now_iso(),
                });
            meta.order = index as i64;
            meta.updated = now_iso();

            let yaml = yaml_for(&meta)?;
            write_atomic(&path.join("kurs.md"), &frontmatter::join(&yaml, ""))?;
        }

        Ok(())
    }

    pub fn reorder_lectures(&self, course_dir: &str, dirs: Vec<String>) -> Result<(), String> {
        let course = self.abs(course_dir)?;
        let relative = self.relative(&course);
        let parts: Vec<&str> = relative.split('/').collect();
        if !matches!(parts.first(), Some(&"studium") | Some(&"schule")) || parts.len() != 4 {
            return Err("Ungültiger Kurs.".to_string());
        }

        for (index, dir) in dirs.iter().enumerate() {
            let path = self.abs(dir)?;
            if !path.starts_with(course.join("vorlesungen")) || !path.join("notiz.md").is_file() {
                return Err("Ungültige Vorlesung.".to_string());
            }

            let note_path = path.join("notiz.md");
            let content = fs::read_to_string(&note_path)
                .map_err(|error| format!("Vorlesung konnte nicht gelesen werden: {error}"))?;
            let (yaml, body) = frontmatter::split(&content)?;
            let mut meta: NoteMeta = serde_yaml_ng::from_str(&yaml)
                .map_err(|error| format!("Notiz-Metadaten sind ungültig: {error}"))?;

            meta.order = index as i64;
            meta.updated = now_iso();
            let yaml = yaml_for(&meta)?;
            write_atomic(&note_path, &frontmatter::join(&yaml, &body))?;
        }

        self.rebuild_index()?;
        Ok(())
    }

    fn program_path(&self, program_dir: &str) -> Result<(PathBuf, String), String> {
        let path = self.abs(program_dir)?;
        let relative = self.relative(&path);
        let parts: Vec<&str> = relative.split('/').collect();

        if !matches!(parts.first(), Some(&"studium") | Some(&"schule"))
            || parts.len() != 2
            || !path.is_dir()
        {
            return Err("Das Programm wurde nicht gefunden.".to_string());
        }

        let meta: Option<ProgramMeta> = read_meta(&path.join("studiengang.md"));
        let slug = meta
            .as_ref()
            .map(|value| value.slug.clone())
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| dir_name(&path));

        Ok((path, slug))
    }

    pub fn update_program(
        &self,
        program_dir: &str,
        title: &str,
        degree: &str,
        start: i32,
        color: Option<String>,
    ) -> Result<(), String> {
        self.update_program_with_type(program_dir, title, degree, start, color, None)
    }

    pub fn update_program_with_type(
        &self,
        program_dir: &str,
        title: &str,
        degree: &str,
        start: i32,
        color: Option<String>,
        school_type: Option<String>,
    ) -> Result<(), String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel für den Studiengang angeben.".to_string());
        }

        let (path, slug) = self.program_path(program_dir)?;
        let area = if self.relative(&path).starts_with("schule/") {
            "schule"
        } else {
            "studium"
        };
        let mut meta: ProgramMeta =
            read_meta(&path.join("studiengang.md")).unwrap_or_else(|| ProgramMeta {
                schema: "openstudy/program@1".to_string(),
                title: title.to_string(),
                slug: slug.clone(),
                degree: degree.to_string(),
                area: area.to_string(),
                school_type: None,
                start,
                color: "#206A4F".to_string(),
                order: 0,
                created: now_iso(),
                updated: now_iso(),
            });

        meta.title = title.to_string();
        meta.degree = degree.trim().to_string();
        meta.area = area.to_string();
        if let Some(school_type) = school_type {
            meta.school_type = Some(school_type)
                .map(|value| value.trim().to_string())
                .filter(|value| !value.is_empty());
        }
        meta.start = start;
        if let Some(color) = color.filter(|value| !value.trim().is_empty()) {
            meta.color = color;
        }
        meta.updated = now_iso();

        let yaml = yaml_for(&meta)?;
        write_atomic(&path.join("studiengang.md"), &frontmatter::join(&yaml, ""))
    }

    pub fn update_semester(
        &self,
        semester_dir: &str,
        term: &str,
        year: i32,
        number: Option<u32>,
    ) -> Result<(), String> {
        if !(1900..=2200).contains(&year) {
            return Err("Bitte ein gültiges Jahr angeben.".to_string());
        }

        let path = self.abs(semester_dir)?;
        if !path.join("semester.md").is_file() {
            return Err("Das Semester wurde nicht gefunden.".to_string());
        }

        let relative = self.relative(&path);
        let parts: Vec<&str> = relative.split('/').collect();
        let is_school = parts.first() == Some(&"schule");
        if (!matches!(parts.first(), Some(&"studium") | Some(&"schule"))) || parts.len() != 3 {
            return Err("Ungültiges Semester.".to_string());
        }

        let program_path = path
            .parent()
            .ok_or_else(|| "Studiengang wurde nicht gefunden.".to_string())?;
        let program_meta: Option<ProgramMeta> = read_meta(&program_path.join("studiengang.md"));
        let program_slug = program_meta
            .as_ref()
            .map(|meta| meta.slug.clone())
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| dir_name(program_path));

        let term = normalize_term(term, is_school);
        let mut meta: SemesterMeta =
            read_meta(&path.join("semester.md")).unwrap_or_else(|| SemesterMeta {
                schema: "openstudy/semester@2".to_string(),
                title: semester_title(&term, year),
                slug: dir_name(&path),
                program: program_slug.clone(),
                term: term.clone(),
                year,
                number,
                order: 0,
                start: None,
                end: None,
                created: now_iso(),
                updated: now_iso(),
            });

        let (start, end) = semester_dates(&term, year);
        meta.title = semester_title(&term, year);
        meta.program = program_slug;
        meta.term = term;
        meta.year = year;
        meta.number = number;
        meta.start = Some(start);
        meta.end = Some(end);
        meta.updated = now_iso();

        let yaml = yaml_for(&meta)?;
        write_atomic(&path.join("semester.md"), &frontmatter::join(&yaml, ""))
    }

    pub fn create_course(
        &self,
        semester_dir: &str,
        title: &str,
        lecturer: Option<String>,
    ) -> Result<CourseNode, String> {
        self.create_course_with_meta(semester_dir, title, lecturer, None, None)
    }

    pub fn create_course_with_meta(
        &self,
        semester_dir: &str,
        title: &str,
        lecturer: Option<String>,
        level: Option<String>,
        hours: Option<u32>,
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

        let relative_semester = self.relative(&semester_path);
        let area = if relative_semester.starts_with("schule/") {
            "schule"
        } else {
            "studium"
        };
        let now = now_iso();
        let meta = CourseMeta {
            schema: if area == "schule" {
                "openstudy/course@2".to_string()
            } else {
                "openstudy/course@1".to_string()
            },
            title: title.to_string(),
            slug: dir_name(&directory),
            semester: semester_slug,
            level: level
                .map(|value| value.trim().to_string())
                .filter(|value| !value.is_empty()),
            hours,
            lecturer: lecturer.filter(|value| !value.trim().is_empty()),
            credits: None,
            color: None,
            order: next_course_order(&semester_path),
            created: now.clone(),
            updated: now,
        };

        let yaml = yaml_for(&meta)?;
        write_atomic(&directory.join("kurs.md"), &frontmatter::join(&yaml, ""))?;

        Ok(CourseNode {
            dir: self.relative(&directory),
            title: meta.title,
            slug: meta.slug,
            area: area.to_string(),
            level: meta.level,
            hours: meta.hours,
            lecturer: meta.lecturer,
            credits: meta.credits,
            color: meta.color,
            order: meta.order,
            lectures: Vec::new(),
        })
    }

    pub fn create_lecture(&self, course_dir: &str, title: &str) -> Result<Note, String> {
        self.create_lecture_with_template(course_dir, title, None)
    }

    pub fn create_lecture_with_template(
        &self,
        course_dir: &str,
        title: &str,
        template: Option<String>,
    ) -> Result<Note, String> {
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

        let semester_meta: Option<SemesterMeta> = course_path
            .parent()
            .and_then(|parent| read_meta(&parent.join("semester.md")));
        let program_slug = semester_meta
            .as_ref()
            .map(|meta| meta.program.clone())
            .unwrap_or_default();

        let area = if self.relative(&course_path).starts_with("schule/") {
            "schule"
        } else {
            "studium"
        };
        let now = now_iso();
        let meta = NoteMeta {
            schema: "openstudy/note@1".to_string(),
            title: title.to_string(),
            slug: dir_name(&directory),
            area: area.to_string(),
            notebook: None,
            program: program_slug,
            course: course_slug,
            semester: semester_slug,
            lecture: Some(number),
            order: number as i64,
            tags: crate::templates::template_tags(template.as_deref()),
            created: now.clone(),
            updated: now,
        };
        let body = crate::templates::template_body(template.as_deref());
        let yaml = yaml_for(&meta)?;

        let note_path = directory.join("notiz.md");
        write_atomic(&note_path, &frontmatter::join(&yaml, &body))?;

        let relative = self.relative(&note_path);
        index::upsert_note(
            &self.index_db(),
            &relative,
            &meta.title,
            &body,
            &meta.tags,
            &meta.program,
            &meta.semester,
            &meta.course,
            &meta.updated,
        )?;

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
            color: "#206A4F".to_string(),
            order: next_notebook_order(&personal_root),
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
            color: meta.color,
            order: meta.order,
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
            program: String::new(),
            course: String::new(),
            semester: String::new(),
            lecture: None,
            order: 0,
            tags: Vec::new(),
            created: now.clone(),
            updated: now,
        };

        let yaml = yaml_for(&meta)?;
        write_atomic(file, &frontmatter::join(&yaml, ""))?;

        let path = self.relative(file);
        index::upsert_note(
            &self.index_db(),
            &path,
            &meta.title,
            "",
            &meta.tags,
            &meta.program,
            &meta.semester,
            &meta.course,
            &meta.updated,
        )?;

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

    /// Stores an image next to a note under `bilder/` and returns its workspace path.
    pub fn save_note_image(
        &self,
        relative_note: &str,
        bytes: &[u8],
        extension: &str,
    ) -> Result<String, String> {
        if bytes.is_empty() {
            return Err("Das Bild ist leer.".to_string());
        }
        if bytes.len() > 10 * 1024 * 1024 {
            return Err("Das Bild ist größer als 10 MB.".to_string());
        }

        let extension = match extension.to_lowercase().as_str() {
            "png" => "png",
            "jpg" | "jpeg" => "jpg",
            "gif" => "gif",
            "webp" => "webp",
            _ => return Err("Unterstützt werden PNG, JPG, GIF und WebP.".to_string()),
        };

        let note = self.abs(relative_note)?;
        if note.extension().and_then(|value| value.to_str()) != Some("md") {
            return Err("Bilder können nur neben Notizen gespeichert werden.".to_string());
        }
        let directory = note
            .parent()
            .ok_or_else(|| "Notizordner nicht gefunden.".to_string())?
            .join("bilder");
        fs::create_dir_all(&directory)
            .map_err(|error| format!("Bilderordner konnte nicht angelegt werden: {error}"))?;

        let stem = note
            .file_stem()
            .and_then(|value| value.to_str())
            .map(slug::slugify)
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| "bild".to_string());
        let suffix = &Uuid::new_v4().simple().to_string()[..8];
        let name = format!(
            "{stem}-{}-{suffix}.{extension}",
            Local::now().format("%Y%m%d-%H%M%S")
        );
        let target = directory.join(name);

        fs::write(&target, bytes)
            .map_err(|error| format!("Bild konnte nicht gespeichert werden: {error}"))?;

        Ok(target
            .strip_prefix(self.root())
            .map_err(|_| "Bildpfad liegt außerhalb des Datenordners.".to_string())?
            .to_string_lossy()
            .replace('\\', "/"))
    }

    /// Resolves a relative image link from a note without leaving the workspace.
    pub fn resolve_note_image(&self, relative_note: &str, src: &str) -> Result<PathBuf, String> {
        let src = src.trim();
        if src.is_empty() || Path::new(src).is_absolute() {
            return Err("Ungültiger Bildpfad.".to_string());
        }

        let parent = Path::new(relative_note)
            .parent()
            .ok_or_else(|| "Notizordner nicht gefunden.".to_string())?;
        let mut parts: Vec<std::ffi::OsString> = parent
            .components()
            .filter_map(|component| match component {
                Component::Normal(value) => Some(value.to_os_string()),
                _ => None,
            })
            .collect();

        for component in Path::new(src).components() {
            match component {
                Component::Normal(value) => parts.push(value.to_os_string()),
                Component::CurDir => {}
                Component::ParentDir => {
                    if parts.pop().is_none() {
                        return Err("Ungültiger Bildpfad.".to_string());
                    }
                }
                _ => return Err("Ungültiger Bildpfad.".to_string()),
            }
        }

        let joined = parts
            .iter()
            .map(|part| part.to_string_lossy().to_string())
            .collect::<Vec<_>>()
            .join("/");
        self.abs(&joined)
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
        index::upsert_note(
            &self.index_db(),
            &relative,
            &meta.title,
            body,
            &meta.tags,
            &meta.program,
            &meta.semester,
            &meta.course,
            &meta.updated,
        )?;

        Ok(SaveOutcome {
            conflict: false,
            note: Some(Note {
                path: relative,
                meta,
                body: body.to_string(),
            }),
        })
    }

    /// Moves a lecture note to another course or a personal note to another
    /// notebook and rewrites all internal Markdown links.
    pub fn move_note(&self, relative_path: &str, target_dir: &str) -> Result<Note, String> {
        let note = self.read_note(relative_path)?;

        if note.meta.area == "persoenlich" {
            self.move_personal_note(note, target_dir)
        } else {
            self.move_lecture_note(note, target_dir)
        }
    }

    fn move_lecture_note(&self, note: Note, target_dir: &str) -> Result<Note, String> {
        let source = self.abs(&note.path)?;
        let source_dir = source
            .parent()
            .ok_or_else(|| "Vorlesungsordner nicht gefunden.".to_string())?;
        let lecture_root = source_dir
            .parent()
            .ok_or_else(|| "Vorlesungsordner nicht gefunden.".to_string())?;
        if lecture_root.file_name().and_then(|value| value.to_str()) != Some("vorlesungen") {
            return Err("Die Notiz liegt nicht in einem Kurs.".to_string());
        }

        let target = self.abs(target_dir)?;
        let target_rel = self.relative(&target);
        let target_area = if target_rel.starts_with("schule/") {
            "schule"
        } else if target_rel.starts_with("studium/") {
            "studium"
        } else {
            return Err("Der Zielkurs wurde nicht gefunden.".to_string());
        };
        let target_root = self.root.join(target_area);
        if !target.starts_with(&target_root)
            || !target.is_dir()
            || !target.join("kurs.md").is_file()
        {
            return Err("Der Zielkurs wurde nicht gefunden.".to_string());
        }
        if !source.starts_with(&target_root) {
            return Err("Die Notiz liegt nicht im passenden Bereich.".to_string());
        }
        if lecture_root
            .parent()
            .map(|value| value == target)
            .unwrap_or(false)
        {
            return Err("Die Notiz liegt bereits in diesem Kurs.".to_string());
        }

        let target_root = target.join("vorlesungen");
        fs::create_dir_all(&target_root)
            .map_err(|error| format!("Vorlesungsordner konnte nicht angelegt werden: {error}"))?;
        let number = next_lecture_number(&target_root);
        let destination = unique_dir(&target_root, &dir_name(source_dir));

        fs::rename(source_dir, &destination)
            .map_err(|error| format!("Notiz konnte nicht verschoben werden: {error}"))?;

        let semester_path = target
            .parent()
            .ok_or_else(|| "Semesterordner nicht gefunden.".to_string())?;
        let semester_meta: Option<SemesterMeta> = read_meta(&semester_path.join("semester.md"));
        let semester_slug = semester_meta
            .as_ref()
            .map(|meta| meta.slug.clone())
            .unwrap_or_default();
        let program_slug = semester_meta
            .as_ref()
            .map(|meta| meta.program.clone())
            .unwrap_or_default();
        let course_meta: Option<CourseMeta> = read_meta(&target.join("kurs.md"));
        let course_slug = course_meta
            .as_ref()
            .map(|meta| meta.slug.clone())
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| dir_name(&target));

        let mut meta = note.meta;
        meta.area = target_area.to_string();
        meta.notebook = None;
        meta.program = program_slug;
        meta.semester = semester_slug;
        meta.course = course_slug;
        meta.lecture = Some(number);
        meta.order = number as i64;
        meta.updated = now_iso();

        let new_path = destination.join("notiz.md");
        let yaml = yaml_for(&meta)?;
        self.backup(&new_path)?;
        write_atomic(&new_path, &frontmatter::join(&yaml, &note.body))?;

        let new_relative = self.relative(&new_path);
        let old_deck = lecture_root
            .parent()
            .ok_or_else(|| "Alter Kursordner nicht gefunden.".to_string())?;
        self.move_note_cards(&note.path, &new_relative, old_deck, &target)?;
        self.rewrite_links_after_move(&note.path, &new_relative, &note.body)?;
        self.rebuild_index()?;

        self.read_note(&new_relative)
    }

    fn move_personal_note(&self, note: Note, target_dir: &str) -> Result<Note, String> {
        let source = self.abs(&note.path)?;
        let target = self.abs(target_dir)?;
        if !target.is_dir() || !target.join("notizbuch.md").is_file() {
            return Err("Das Zielnotizbuch wurde nicht gefunden.".to_string());
        }
        if source
            .parent()
            .map(|value| value == target)
            .unwrap_or(false)
        {
            return Err("Die Notiz liegt bereits in diesem Notizbuch.".to_string());
        }

        let (_, notebook_slug) = self.personal_notebook(target_dir)?;
        let stem = source
            .file_stem()
            .map(|value| value.to_string_lossy().to_string())
            .unwrap_or_else(|| "notiz".to_string());
        let new_path = unique_file(&target, &stem, "md");
        let new_relative = self.relative(&new_path);

        let body = self.copy_personal_images(&note.body, &note.path, &new_relative)?;

        fs::rename(&source, &new_path)
            .map_err(|error| format!("Notiz konnte nicht verschoben werden: {error}"))?;

        let mut meta = note.meta;
        meta.area = "persoenlich".to_string();
        meta.notebook = Some(notebook_slug);
        meta.program = String::new();
        meta.course = String::new();
        meta.semester = String::new();
        meta.lecture = None;
        meta.order = 0;
        meta.updated = now_iso();
        meta.slug = new_path
            .file_stem()
            .map(|value| value.to_string_lossy().to_string())
            .unwrap_or(meta.slug);

        let yaml = yaml_for(&meta)?;
        self.backup(&new_path)?;
        write_atomic(&new_path, &frontmatter::join(&yaml, &body))?;

        let old_deck = source
            .parent()
            .ok_or_else(|| "Altes Notizbuch nicht gefunden.".to_string())?;
        self.move_note_cards(&note.path, &new_relative, old_deck, &target)?;
        self.rewrite_links_after_move(&note.path, &new_relative, &body)?;
        self.rebuild_index()?;

        self.read_note(&new_relative)
    }

    fn move_note_cards(
        &self,
        old_note: &str,
        new_note: &str,
        old_deck: &Path,
        new_deck: &Path,
    ) -> Result<(), String> {
        let mut source = self.read_deck_file(old_deck);
        let mut moved = Vec::new();
        source.cards.retain(|card| {
            if card.source_note == old_note {
                moved.push(card.clone());
                false
            } else {
                true
            }
        });

        if moved.is_empty() {
            return Ok(());
        }

        for mut card in moved {
            card.source_note = new_note.to_string();
            if old_deck == new_deck {
                source.cards.push(card);
            } else {
                let mut target = self.read_deck_file(new_deck);
                target.cards.push(card);
                self.write_deck_file(new_deck, &target)?;
            }
        }

        self.write_deck_file(old_deck, &source)?;
        Ok(())
    }

    fn copy_personal_images(
        &self,
        body: &str,
        old_note: &str,
        new_note: &str,
    ) -> Result<String, String> {
        let new_path = self.abs(new_note)?;
        let image_root = new_path
            .parent()
            .ok_or_else(|| "Zielordner nicht gefunden.".to_string())?
            .join("bilder");
        let mut error: Option<String> = None;

        let updated = map_link_destinations(body, |src| {
            if error.is_some() {
                return None;
            }
            let base = src.split('#').next().unwrap_or(src);
            if base.contains("://") || base.starts_with("data:") || base.starts_with('/') {
                return None;
            }
            let extension = Path::new(base)
                .extension()
                .and_then(|value| value.to_str())
                .unwrap_or_default()
                .to_lowercase();
            if !matches!(extension.as_str(), "png" | "jpg" | "jpeg" | "gif" | "webp") {
                return None;
            }

            let source = match self.resolve_note_image(old_note, base) {
                Ok(value) => value,
                Err(_) => return None,
            };
            if !source.is_file() {
                return None;
            }
            if let Err(cause) = fs::create_dir_all(&image_root) {
                error = Some(format!(
                    "Bilderordner konnte nicht angelegt werden: {cause}"
                ));
                return None;
            }

            let stem = source
                .file_stem()
                .map(|value| value.to_string_lossy().to_string())
                .unwrap_or_else(|| "bild".to_string());
            let target = unique_file(&image_root, &stem, &extension);
            if let Err(cause) = fs::copy(&source, &target) {
                error = Some(format!("Bild konnte nicht verschoben werden: {cause}"));
                return None;
            }

            Some(format!(
                "bilder/{}",
                target
                    .file_name()
                    .map(|value| value.to_string_lossy().to_string())
                    .unwrap_or_default()
            ))
        });

        if let Some(cause) = error {
            return Err(cause);
        }
        Ok(updated)
    }

    fn rewrite_links_after_move(
        &self,
        old_path: &str,
        new_path: &str,
        moved_body: &str,
    ) -> Result<(), String> {
        for file in self.note_files()? {
            let relative = self.relative(&file);
            let content = fs::read_to_string(&file)
                .map_err(|error| format!("Notiz konnte nicht gelesen werden: {error}"))?;
            let (yaml, body) = frontmatter::split(&content)?;
            let is_moved = relative == new_path;
            let source_old = if is_moved {
                old_path
            } else {
                relative.as_str()
            };
            let source_new = if is_moved {
                new_path
            } else {
                relative.as_str()
            };
            let input = if is_moved { moved_body } else { body.as_str() };

            let updated = map_link_destinations(input, |href| {
                let anchor = href.find('#').map(|index| &href[index..]).unwrap_or("");
                let base = &href[..href.len() - anchor.len()];
                let target = note_link_target(source_old, base)?;

                if is_moved {
                    Some(format!(
                        "{}{}",
                        relative_note_link(source_new, &target),
                        anchor
                    ))
                } else if target == old_path {
                    Some(format!(
                        "{}{}",
                        relative_note_link(source_new, new_path),
                        anchor
                    ))
                } else {
                    None
                }
            });

            if updated != input {
                self.backup(&file)?;
                write_atomic(&file, &frontmatter::join(&yaml, &updated))?;
            }
        }

        Ok(())
    }

    fn note_files(&self) -> Result<Vec<PathBuf>, String> {
        let mut files = Vec::new();

        for entry in walkdir::WalkDir::new(&self.root)
            .into_iter()
            .filter_entry(|entry| entry.file_name() != ".openstudy")
        {
            let entry =
                entry.map_err(|error| format!("Notizen konnten nicht gelesen werden: {error}"))?;
            if !entry.file_type().is_file()
                || entry.path().extension().and_then(|value| value.to_str()) != Some("md")
            {
                continue;
            }

            let content = match fs::read_to_string(entry.path()) {
                Ok(value) => value,
                Err(_) => continue,
            };
            let (yaml, _) = match frontmatter::split(&content) {
                Ok(value) => value,
                Err(_) => continue,
            };
            let meta: NoteMeta = match serde_yaml_ng::from_str(&yaml) {
                Ok(value) => value,
                Err(_) => continue,
            };
            if meta.schema == "openstudy/note@1" {
                files.push(entry.path().to_path_buf());
            }
        }

        Ok(files)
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
        let existing = self
            .read_deck_file(&deck)
            .cards
            .into_iter()
            .find(|card| card.id == card_id)
            .ok_or_else(|| "Die Karte wurde nicht gefunden.".to_string())?;

        self.save_card_full(
            deck_dir,
            card_id,
            &existing.kind,
            front,
            back,
            &existing.cloze,
            existing.image.as_deref(),
            existing.masks,
            existing.reversed,
            existing.typed,
            existing.suspended,
            tags,
        )
    }

    #[allow(clippy::too_many_arguments)]
    pub fn save_card_full(
        &self,
        deck_dir: &str,
        card_id: &str,
        kind: &str,
        front: &str,
        back: &str,
        cloze: &str,
        image: Option<&str>,
        masks: Vec<CardMask>,
        reversed: bool,
        typed: bool,
        suspended: bool,
        tags: Vec<String>,
    ) -> Result<Flashcard, String> {
        validate_card_fields(kind, front, back, cloze, image, &masks)?;

        let deck = self.deck_path(deck_dir)?;
        let mut file = self.read_deck_file(&deck);

        let card = file
            .cards
            .iter_mut()
            .find(|card| card.id == card_id)
            .ok_or_else(|| "Die Karte wurde nicht gefunden.".to_string())?;

        card.kind = kind.to_string();
        card.front = front.trim().to_string();
        card.back = back.trim().to_string();
        card.cloze = cloze.trim().to_string();
        card.image = image
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty());
        card.masks = masks;
        card.reversed = reversed;
        card.typed = typed;
        card.suspended = suspended;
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
        self.create_card_typed(
            note_path,
            "basic",
            front,
            back,
            "",
            None,
            Vec::new(),
            false,
            false,
            source_text,
        )
    }

    #[allow(clippy::too_many_arguments)]
    pub fn create_card_typed(
        &self,
        note_path: &str,
        kind: &str,
        front: &str,
        back: &str,
        cloze: &str,
        image: Option<&str>,
        masks: Vec<CardMask>,
        reversed: bool,
        typed: bool,
        source_text: &str,
    ) -> Result<Flashcard, String> {
        validate_card_fields(kind, front, back, cloze, image, &masks)?;

        let deck = self.deck_for_note(note_path)?;
        let mut file = self.read_deck_file(&deck);
        let now = now_iso();

        let card = Flashcard {
            id: Uuid::new_v4().to_string(),
            kind: kind.to_string(),
            front: front.trim().to_string(),
            back: back.trim().to_string(),
            cloze: cloze.trim().to_string(),
            image: image
                .map(|value| value.trim().to_string())
                .filter(|value| !value.is_empty()),
            masks,
            reversed,
            typed,
            suspended: false,
            tags: Vec::new(),
            source_note: note_path.to_string(),
            source_text: source_text.trim().to_string(),
            created: now.clone(),
            updated: now,
            reviews: 0,
            last_review: None,
            fsrs: serde_json::json!({}),
            history: Vec::new(),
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

        for program in &info.programs {
            for semester in &program.semesters {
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
                            .filter(|card| !card.suspended && card_is_due(card, now))
                            .count(),
                    });
                }
            }
        }

        for program in &info.school {
            for semester in &program.semesters {
                for course in &semester.courses {
                    let deck = self.abs(&course.dir)?;
                    let file = self.read_deck_file(&deck);
                    decks.push(DeckSummary {
                        dir: course.dir.clone(),
                        title: course.title.clone(),
                        area: "schule".to_string(),
                        total: file.cards.len(),
                        due: file
                            .cards
                            .iter()
                            .filter(|card| !card.suspended && card_is_due(card, now))
                            .count(),
                    });
                }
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
                    .filter(|card| !card.suspended && card_is_due(card, now))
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

        let previous = card.fsrs.clone();
        let rating = fsrs
            .get("rating")
            .and_then(|value| value.as_u64())
            .unwrap_or(0) as u32;
        card.history.push(ReviewEvent {
            at: reviewed_at.to_string(),
            rating,
            fsrs_before: previous,
        });
        if card.history.len() > 200 {
            let overflow = card.history.len() - 200;
            card.history.drain(0..overflow);
        }
        card.fsrs = fsrs;
        card.reviews += 1;
        card.last_review = Some(reviewed_at.to_string());
        card.updated = now_iso();
        let updated = card.clone();

        self.write_deck_file(&deck, &file)?;
        Ok(updated)
    }

    pub fn undo_review(&self, deck_dir: &str, card_id: &str) -> Result<Flashcard, String> {
        let deck = self.deck_path(deck_dir)?;
        let mut file = self.read_deck_file(&deck);

        let card = file
            .cards
            .iter_mut()
            .find(|card| card.id == card_id)
            .ok_or_else(|| "Die Karte wurde nicht gefunden.".to_string())?;

        let Some(previous) = card.history.pop() else {
            return Err(
                "Für diese Karte gibt es keine Bewertung zum Rückgängigmachen.".to_string(),
            );
        };
        card.fsrs = previous.fsrs_before;
        card.reviews = card.reviews.saturating_sub(1);
        card.last_review = card.history.last().map(|event| event.at.clone());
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

    pub fn move_card(
        &self,
        deck_dir: &str,
        card_id: &str,
        target_deck: &str,
    ) -> Result<Flashcard, String> {
        let source_path = self.deck_path(deck_dir)?;
        let target_path = self.deck_path(target_deck)?;
        if source_path == target_path {
            return Err("Die Karte liegt bereits in diesem Stapel.".to_string());
        }

        let mut source = self.read_deck_file(&source_path);
        let position = source
            .cards
            .iter()
            .position(|card| card.id == card_id)
            .ok_or_else(|| "Die Karte wurde nicht gefunden.".to_string())?;
        let mut card = source.cards.remove(position);
        card.updated = now_iso();

        let mut target = self.read_deck_file(&target_path);
        target.cards.push(card.clone());

        self.write_deck_file(&source_path, &source)?;
        self.write_deck_file(&target_path, &target)?;
        Ok(card)
    }

    pub fn suspend_card(
        &self,
        deck_dir: &str,
        card_id: &str,
        suspended: bool,
    ) -> Result<Flashcard, String> {
        let deck = self.deck_path(deck_dir)?;
        let mut file = self.read_deck_file(&deck);
        let card = file
            .cards
            .iter_mut()
            .find(|card| card.id == card_id)
            .ok_or_else(|| "Die Karte wurde nicht gefunden.".to_string())?;
        card.suspended = suspended;
        card.updated = now_iso();
        let updated = card.clone();
        self.write_deck_file(&deck, &file)?;
        Ok(updated)
    }

    pub fn import_vocab_csv(&self, deck_dir: &str, source: &str) -> Result<usize, String> {
        let deck = self.deck_path(deck_dir)?;
        let raw = fs::read_to_string(source)
            .map_err(|error| format!("Vokabeldatei konnte nicht gelesen werden: {error}"))?;
        let mut file = self.read_deck_file(&deck);
        let existing: std::collections::HashSet<String> = file
            .cards
            .iter()
            .map(|card| card.front.trim().to_lowercase())
            .collect();
        let now = now_iso();
        let mut added = 0usize;

        for line in raw.lines() {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            let delimiter = if line.contains(';') {
                ';'
            } else if line.contains('\t') {
                '\t'
            } else {
                ','
            };
            let fields: Vec<String> = line
                .split(delimiter)
                .map(|field| field.trim().trim_matches('"').to_string())
                .collect();
            if fields.len() < 2 {
                continue;
            }
            let front = fields[0].trim().to_string();
            let meaning = fields[1].trim().to_string();
            if front.is_empty()
                || meaning.is_empty()
                || front.eq_ignore_ascii_case("wort")
                || front.eq_ignore_ascii_case("word")
            {
                continue;
            }
            if existing.contains(&front.to_lowercase()) {
                continue;
            }
            let example = fields.get(2).map(|value| value.trim()).unwrap_or("");
            let back = if example.is_empty() {
                meaning
            } else {
                format!("{meaning}\nBeispiel: {example}")
            };
            file.cards.push(Flashcard {
                id: Uuid::new_v4().to_string(),
                kind: "basic".to_string(),
                front,
                back,
                cloze: String::new(),
                image: None,
                masks: Vec::new(),
                reversed: true,
                typed: true,
                suspended: false,
                tags: vec!["vokabel".to_string()],
                source_note: String::new(),
                source_text: String::new(),
                created: now.clone(),
                updated: now.clone(),
                reviews: 0,
                last_review: None,
                fsrs: serde_json::json!({}),
                history: Vec::new(),
            });
            added += 1;
        }

        if added > 0 {
            self.write_deck_file(&deck, &file)?;
        }
        Ok(added)
    }

    pub fn card_stats(&self, scope: Option<&str>) -> Result<CardStats, String> {
        let decks: Vec<PathBuf> =
            if let Some(scope) = scope.filter(|value| !value.trim().is_empty()) {
                vec![self.deck_path(scope)?]
            } else {
                let info = self.scan()?;
                let mut dirs = Vec::new();
                for program in info.programs.iter().chain(info.school.iter()) {
                    for semester in &program.semesters {
                        for course in &semester.courses {
                            dirs.push(self.abs(&course.dir)?);
                        }
                    }
                }
                for notebook in &info.notebooks {
                    dirs.push(self.abs(&notebook.dir)?);
                }
                dirs
            };

        let now = chrono::Utc::now();
        let today_date = chrono::Local::now().date_naive();
        let mut total = 0u32;
        let mut due = 0u32;
        let mut new_cards = 0u32;
        let mut suspended = 0u32;
        let mut reviews = 0u32;
        let mut correct = 0u32;
        let mut day_map: std::collections::BTreeMap<String, (u32, u32)> =
            std::collections::BTreeMap::new();
        let mut forecast_map: std::collections::BTreeMap<String, u32> =
            std::collections::BTreeMap::new();
        for offset in 0..7 {
            let date = today_date + chrono::Duration::days(offset);
            forecast_map.insert(date.format("%Y-%m-%d").to_string(), 0);
        }
        for deck in decks {
            for card in self.read_deck_file(&deck).cards {
                total += 1;
                if card.suspended {
                    suspended += 1;
                    continue;
                }
                if card.reviews == 0 {
                    new_cards += 1;
                }
                if card_is_due(&card, now) {
                    due += 1;
                }
                reviews += card.reviews;
                for event in &card.history {
                    let date = event.at.get(0..10).unwrap_or("").to_string();
                    let entry = day_map.entry(date).or_insert((0, 0));
                    entry.0 += 1;
                    if event.rating >= 3 {
                        entry.1 += 1;
                    }
                }
                let due_date = card
                    .fsrs
                    .get("due")
                    .and_then(|value| value.as_str())
                    .and_then(|value| chrono::DateTime::parse_from_rfc3339(value).ok())
                    .map(|value| value.with_timezone(&chrono::Local).date_naive())
                    .unwrap_or(today_date);
                let clamped = if due_date < today_date {
                    today_date
                } else {
                    due_date
                };
                let key = clamped.format("%Y-%m-%d").to_string();
                if let Some(count) = forecast_map.get_mut(&key) {
                    *count += 1;
                }
            }
        }

        for (_, (day_reviews, day_correct)) in &day_map {
            let _ = day_reviews;
            correct += *day_correct;
        }
        let history: Vec<DayStat> = day_map
            .iter()
            .rev()
            .take(30)
            .rev()
            .map(|(date, (day_reviews, day_correct))| DayStat {
                date: date.clone(),
                reviews: *day_reviews,
                correct: *day_correct,
            })
            .collect();
        let forecast: Vec<ForecastDay> = forecast_map
            .iter()
            .map(|(date, count)| ForecastDay {
                date: date.clone(),
                due: *count,
            })
            .collect();

        let streak_days = {
            let mut streak = 0u32;
            let mut cursor = if day_map.contains_key(&today_date.format("%Y-%m-%d").to_string()) {
                today_date
            } else {
                today_date - chrono::Duration::days(1)
            };
            loop {
                let key = cursor.format("%Y-%m-%d").to_string();
                match day_map.get(&key) {
                    Some((count, _)) if *count > 0 => {
                        streak += 1;
                        cursor -= chrono::Duration::days(1);
                    }
                    _ => break,
                }
            }
            streak
        };

        Ok(CardStats {
            total,
            due,
            new_cards,
            suspended,
            reviews,
            correct,
            accuracy: if reviews > 0 {
                correct as f64 / reviews as f64
            } else {
                0.0
            },
            streak_days,
            history,
            forecast,
        })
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

        // Markdown tables: first column is the prompt, second column the answer.
        for i in 0..lines.len() {
            let line = lines[i].trim();
            if !line.starts_with('|') {
                continue;
            }
            let next = lines.get(i + 1).map(|value| value.trim()).unwrap_or("");
            if line.contains("---") || next.contains("---") {
                continue;
            }
            let cells: Vec<&str> = line
                .trim_matches('|')
                .split('|')
                .map(|cell| cell.trim())
                .collect();
            if cells.len() < 2 {
                continue;
            }
            let front = clean_markdown(cells[0]);
            let back = clean_markdown(cells[1]);
            if front.chars().count() >= 3
                && back.chars().count() >= 2
                && !front.eq_ignore_ascii_case("begriff")
                && !front.eq_ignore_ascii_case("term")
                && seen.insert(front.clone())
            {
                suggestions.push(CardSuggestion {
                    front,
                    back: truncate_text(back, 320),
                });
            }
        }

        // List items of the form "Begriff: Erklärung" or "Begriff – Erklärung".
        for line in &lines {
            let trimmed = line.trim();
            let Some(rest) = trimmed
                .strip_prefix("- ")
                .or_else(|| trimmed.strip_prefix("* "))
            else {
                continue;
            };
            let cleaned = clean_markdown(rest);
            let pair = cleaned
                .split_once(": ")
                .or_else(|| cleaned.split_once(" – "))
                .or_else(|| cleaned.split_once(" - "));
            let Some((front, back)) = pair else {
                continue;
            };
            let front = front.trim().to_string();
            let back = back.trim().to_string();
            if front.chars().count() >= 3
                && front.chars().count() <= 80
                && back.chars().count() >= 3
                && seen.insert(front.clone())
            {
                suggestions.push(CardSuggestion {
                    front,
                    back: truncate_text(back, 320),
                });
            }
        }

        // Display formulas in $$ ... $$ blocks with the preceding heading as prompt.
        let mut line_index = 0usize;
        while line_index < lines.len() {
            if lines[line_index].trim() == "$$" {
                let mut formula_lines = Vec::new();
                let mut cursor = line_index + 1;
                while cursor < lines.len() && lines[cursor].trim() != "$$" {
                    if !lines[cursor].trim().is_empty() {
                        formula_lines.push(lines[cursor].trim().to_string());
                    }
                    cursor += 1;
                }
                if cursor < lines.len() {
                    let mut heading = String::new();
                    for previous in (0..line_index).rev() {
                        let line = lines[previous].trim();
                        if line.starts_with('#') {
                            heading = line.trim_start_matches('#').trim().to_string();
                            break;
                        }
                    }
                    let back = formula_lines.join(" ");
                    let front = if heading.is_empty() {
                        "Formel".to_string()
                    } else {
                        format!("Formel: {heading}")
                    };
                    if !back.is_empty() && seen.insert(front.clone()) {
                        suggestions.push(CardSuggestion {
                            front,
                            back: truncate_text(back, 320),
                        });
                    }
                    line_index = cursor + 1;
                    continue;
                }
            }
            line_index += 1;
        }

        // Do not propose cards that already exist in the deck.
        if let Ok(deck) = self.deck_for_note(note_path) {
            let existing: std::collections::HashSet<String> = self
                .read_deck_file(&deck)
                .cards
                .into_iter()
                .map(|card| card.front.trim().to_lowercase())
                .collect();
            suggestions.retain(|item| !existing.contains(&item.front.trim().to_lowercase()));
        }

        suggestions.truncate(24);
        Ok(suggestions)
    }

    fn deck_for_note(&self, note_path: &str) -> Result<PathBuf, String> {
        self.read_note(note_path)?;
        let parts: Vec<&str> = note_path.split('/').collect();

        let take = if matches!(parts.first(), Some(&"studium") | Some(&"schule")) {
            4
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
        let valid = (matches!(parts.first(), Some(&"studium") | Some(&"schule"))
            && parts.len() == 4)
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
                schema: "openstudy/cards@2".to_string(),
                cards: Vec::new(),
            };
        }

        let Ok(raw) = fs::read_to_string(&path) else {
            return FlashcardDeck {
                schema: "openstudy/cards@2".to_string(),
                cards: Vec::new(),
            };
        };

        let mut file: FlashcardDeck = serde_json::from_str(&raw).unwrap_or(FlashcardDeck {
            schema: "openstudy/cards@2".to_string(),
            cards: Vec::new(),
        });

        if file.schema.is_empty() {
            file.schema = "openstudy/cards@2".to_string();
        }

        file
    }

    fn write_deck_file(&self, deck: &Path, file: &FlashcardDeck) -> Result<(), String> {
        let directory = deck.join("karten");
        fs::create_dir_all(&directory)
            .map_err(|error| format!("Kartenordner konnte nicht angelegt werden: {error}"))?;

        let path = directory.join("karten.json");
        let mut file = file.clone();
        file.schema = "openstudy/cards@2".to_string();
        let raw = serde_json::to_string_pretty(&file)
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

        let (kind, area) =
            if matches!(parts.first(), Some(&"studium") | Some(&"schule")) && parts.len() == 4 {
                (
                    "course",
                    if parts.first() == Some(&"schule") {
                        "schule"
                    } else {
                        "studium"
                    },
                )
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
            let parts: Vec<&str> = manifest.source.split('/').collect();
            let source_area = if parts.first() == Some(&"schule") || manifest.area == "schule" {
                "schule"
            } else {
                "studium"
            };
            let is_school = source_area == "schule";
            let (program_slug, semester_slug) = if parts.len() >= 4
                && matches!(parts.first(), Some(&"studium") | Some(&"schule"))
            {
                (parts[1], parts[2])
            } else if is_school {
                ("meine-schule", parts.get(1).copied().unwrap_or("importe"))
            } else {
                ("mein-studium", parts.get(1).copied().unwrap_or("importe"))
            };

            let area_root = self.root.join(source_area);
            let program_dir = area_root.join(program_slug);
            fs::create_dir_all(&program_dir)
                .map_err(|error| format!("Programmordner konnte nicht angelegt werden: {error}"))?;

            if !program_dir.join("studiengang.md").is_file() {
                let now = now_iso();
                let default_title = if is_school {
                    "Meine Schule"
                } else {
                    "Mein Studium"
                };
                let program_meta = ProgramMeta {
                    schema: if is_school {
                        "openstudy/program@2".to_string()
                    } else {
                        "openstudy/program@1".to_string()
                    },
                    title: if program_slug == "mein-studium" || program_slug == "meine-schule" {
                        default_title.to_string()
                    } else {
                        program_slug.to_string()
                    },
                    slug: program_slug.to_string(),
                    degree: "other".to_string(),
                    area: source_area.to_string(),
                    school_type: None,
                    start: 0,
                    color: "#206A4F".to_string(),
                    order: next_program_order(&area_root),
                    created: now.clone(),
                    updated: now,
                };
                let yaml = yaml_for(&program_meta)?;
                write_atomic(
                    &program_dir.join("studiengang.md"),
                    &frontmatter::join(&yaml, ""),
                )?;
            }

            let semester_dir = program_dir.join(semester_slug);
            fs::create_dir_all(&semester_dir)
                .map_err(|error| format!("Semesterordner konnte nicht angelegt werden: {error}"))?;

            if !semester_dir.join("semester.md").is_file() {
                let (raw_term, year) = derive_term_year_from_text(semester_slug);
                let term = normalize_term(&raw_term, is_school);
                let now = now_iso();
                let (start, end) = semester_dates(&term, year);
                let meta = SemesterMeta {
                    schema: if is_school {
                        "openstudy/semester@3".to_string()
                    } else {
                        "openstudy/semester@2".to_string()
                    },
                    title: semester_title(&term, year),
                    slug: semester_slug.to_string(),
                    program: program_slug.to_string(),
                    term: term.clone(),
                    year,
                    number: None,
                    order: next_semester_order(&semester_dir.parent().unwrap_or(&program_dir)),
                    start: Some(start),
                    end: Some(end),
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

        for program in &info.programs {
            for semester in &program.semesters {
                for course in &semester.courses {
                    self.collect_tasks(&course.dir, &course.title, "studium", &mut tasks)?;
                }
            }
        }

        for program in &info.school {
            for semester in &program.semesters {
                for course in &semester.courses {
                    self.collect_tasks(&course.dir, &course.title, "schule", &mut tasks)?;
                }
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
        self.add_task_full(deck_dir, title, due, None, Vec::new(), None)
    }

    pub fn add_task_full(
        &self,
        deck_dir: &str,
        title: &str,
        due: Option<String>,
        priority: Option<String>,
        tags: Vec<String>,
        link: Option<String>,
    ) -> Result<TaskItem, String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel für die Aufgabe angeben.".to_string());
        }

        let deck = self.deck_path(deck_dir)?;
        let priority = normalize_priority(priority.as_deref().unwrap_or("normal"));
        let tags: Vec<String> = tags
            .into_iter()
            .map(|tag| tag.trim().trim_start_matches('#').to_string())
            .filter(|tag| !tag.is_empty())
            .collect();
        let link = link
            .map(|value| {
                value
                    .trim()
                    .trim_matches(|c| c == '[' || c == ']')
                    .to_string()
            })
            .filter(|value| !value.is_empty());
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
        let mut line = format!("- [ ] {title}");
        if let Some(value) = &due {
            line.push_str(&format!(" · {value}"));
        }
        if priority != "normal" {
            line.push_str(&format!(" · !{priority}"));
        }
        for tag in &tags {
            line.push_str(&format!(" · #{tag}"));
        }
        if let Some(link) = &link {
            line.push_str(&format!(" · [[{link}]]"));
        }
        content.push_str(&line);
        content.push('\n');

        self.backup(&path)?;
        write_atomic(&path, &content)?;

        let relative = self.relative(&path);
        let line_index = content.lines().count().saturating_sub(1);
        let relative_deck = self.relative(&deck);
        let area = if relative_deck.starts_with("studium/") {
            "studium"
        } else if relative_deck.starts_with("schule/") {
            "schule"
        } else {
            "persoenlich"
        };

        Ok(TaskItem {
            id: format!("{relative}::{line_index}"),
            file: relative,
            line: line_index,
            title: title.to_string(),
            done: false,
            due,
            priority,
            tags,
            link,
            context: self.entry_title(&deck),
            area: area.to_string(),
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

            let parsed = parse_task_line(rest.trim());
            if parsed.title.is_empty() {
                continue;
            }

            tasks.push(TaskItem {
                id: format!("{relative}::{line_index}"),
                file: relative.clone(),
                line: line_index,
                title: parsed.title,
                done,
                due: parsed.due,
                priority: parsed.priority,
                tags: parsed.tags,
                link: parsed.link,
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

    pub fn export_workspace(&self, target: &str) -> Result<String, String> {
        let target_path = PathBuf::from(target);
        if let Some(parent) = target_path.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| format!("Zielordner konnte nicht angelegt werden: {error}"))?;
        }

        let file = File::create(&target_path)
            .map_err(|error| format!("Workspace-Backup konnte nicht angelegt werden: {error}"))?;
        let mut writer = ZipWriter::new(file);
        let options =
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

        let manifest = serde_json::json!({
            "schema": "openstudy/workspace-export@1",
            "version": env!("CARGO_PKG_VERSION"),
            "exportedAt": now_iso(),
        });

        writer
            .start_file("openstudy-export.json", options)
            .map_err(|error| {
                format!("Workspace-Backup konnte nicht geschrieben werden: {error}")
            })?;
        writer
            .write_all(
                serde_json::to_string_pretty(&manifest)
                    .unwrap_or_default()
                    .as_bytes(),
            )
            .map_err(|error| {
                format!("Workspace-Backup konnte nicht geschrieben werden: {error}")
            })?;

        let target_canonical = fs::canonicalize(&target_path).ok();

        for item in walkdir::WalkDir::new(&self.root)
            .follow_links(false)
            .into_iter()
            .filter_entry(|entry| entry.file_name() != ".openstudy")
            .filter_map(Result::ok)
        {
            if !item.file_type().is_file() {
                continue;
            }

            let path = item.path();
            if item.file_name() == ".DS_Store" {
                continue;
            }
            if target_canonical.is_some() && fs::canonicalize(path).ok() == target_canonical {
                continue;
            }

            let relative = path
                .strip_prefix(&self.root)
                .map(|value| value.to_string_lossy().replace('\\', "/"))
                .unwrap_or_default();

            if relative.is_empty() {
                continue;
            }

            let bytes = fs::read(path)
                .map_err(|error| format!("Datei konnte nicht gelesen werden: {error}"))?;

            writer.start_file(relative, options).map_err(|error| {
                format!("Workspace-Backup konnte nicht geschrieben werden: {error}")
            })?;
            writer.write_all(&bytes).map_err(|error| {
                format!("Workspace-Backup konnte nicht geschrieben werden: {error}")
            })?;
        }

        writer.finish().map_err(|error| {
            format!("Workspace-Backup konnte nicht abgeschlossen werden: {error}")
        })?;

        Ok(target_path.to_string_lossy().to_string())
    }

    pub fn restore_workspace(&self, source: &str, target: &str) -> Result<String, String> {
        let target_path = PathBuf::from(target);

        if target_path.exists() {
            let empty = fs::read_dir(&target_path)
                .map(|mut entries| entries.next().is_none())
                .unwrap_or(false);
            if !empty {
                return Err(
                    "Der Zielordner ist nicht leer. Bitte einen neuen Ordner wählen.".to_string(),
                );
            }
        }

        fs::create_dir_all(&target_path)
            .map_err(|error| format!("Zielordner konnte nicht angelegt werden: {error}"))?;

        let file = File::open(source)
            .map_err(|error| format!("Workspace-Backup konnte nicht geöffnet werden: {error}"))?;
        let mut archive = ZipArchive::new(file)
            .map_err(|error| format!("Workspace-Backup ist keine gültige ZIP-Datei: {error}"))?;

        for index in 0..archive.len() {
            let mut entry = archive
                .by_index(index)
                .map_err(|error| format!("Backup-Eintrag konnte nicht gelesen werden: {error}"))?;

            let Some(relative) = entry.enclosed_name() else {
                continue;
            };
            let name = relative.to_string_lossy().replace('\\', "/");

            if name == "openstudy-export.json" || name.starts_with(".openstudy") || name.is_empty()
            {
                continue;
            }

            let destination = target_path.join(&relative);

            if entry.is_dir() {
                fs::create_dir_all(&destination)
                    .map_err(|error| format!("Ordner konnte nicht angelegt werden: {error}"))?;
                continue;
            }

            if let Some(parent) = destination.parent() {
                fs::create_dir_all(parent)
                    .map_err(|error| format!("Ordner konnte nicht angelegt werden: {error}"))?;
            }

            let mut output = File::create(&destination)
                .map_err(|error| format!("Datei konnte nicht angelegt werden: {error}"))?;
            std::io::copy(&mut entry, &mut output)
                .map_err(|error| format!("Datei konnte nicht geschrieben werden: {error}"))?;
        }

        let target_workspace = Workspace::open(target_path.clone())?;
        let _ = target_workspace.rebuild_index();

        Ok(target_path.to_string_lossy().to_string())
    }

    pub fn delete_entry(&self, relative_path: &str) -> Result<(), String> {
        let path = self.abs(relative_path)?;
        if path == self.root {
            return Err("Der Datenordner selbst kann nicht gelöscht werden.".to_string());
        }

        let name = path
            .file_name()
            .map(|value| value.to_string_lossy().to_string())
            .unwrap_or_else(|| "eintrag".to_string());
        let stamp = Local::now().format("%Y%m%dT%H%M%S");
        let mut id = format!("{stamp}-{name}");

        if self.root.join(".openstudy/trash").join(&id).exists() {
            id = format!("{stamp}-{}-{name}", std::process::id());
        }

        let item = TrashItem {
            id: id.clone(),
            original_path: self.relative(&path),
            name: name.clone(),
            kind: self.entry_kind(&path).to_string(),
            deleted_at: now_iso(),
            legacy: false,
        };

        let mut index = self.read_trash_index()?;
        index.items.push(item);
        self.write_trash_index(&index)?;

        let destination = self.root.join(".openstudy/trash").join(&id);
        if let Err(error) = fs::rename(&path, &destination) {
            index.items.retain(|entry| entry.id != id);
            let _ = self.write_trash_index(&index);
            return Err(format!(
                "Eintrag konnte nicht in den Papierkorb verschoben werden: {error}"
            ));
        }

        self.rebuild_index()?;
        Ok(())
    }

    pub fn list_trash(&self) -> Result<Vec<TrashItem>, String> {
        let index = self.read_trash_index()?;
        let trash = self.root.join(".openstudy/trash");
        let mut items: Vec<TrashItem> = index
            .items
            .into_iter()
            .filter(|item| trash.join(&item.id).exists())
            .collect();

        let known: std::collections::HashSet<String> =
            items.iter().map(|item| item.id.clone()).collect();

        if let Ok(entries) = fs::read_dir(&trash) {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if name == "index.json" || known.contains(&name) {
                    continue;
                }

                let path = entry.path();
                items.push(TrashItem {
                    id: name.clone(),
                    original_path: String::new(),
                    name,
                    kind: if path.is_dir() {
                        "ordner".to_string()
                    } else {
                        "datei".to_string()
                    },
                    deleted_at: String::new(),
                    legacy: true,
                });
            }
        }

        items.sort_by(|left, right| right.deleted_at.cmp(&left.deleted_at));
        Ok(items)
    }

    pub fn restore_trash(&self, id: &str) -> Result<String, String> {
        let mut index = self.read_trash_index()?;
        let item = index
            .items
            .iter()
            .find(|entry| entry.id == id)
            .cloned()
            .ok_or_else(|| "Der Papierkorb-Eintrag wurde nicht gefunden.".to_string())?;

        if item.legacy || item.original_path.is_empty() {
            return Err(
                "Dieser alte Eintrag kann nicht automatisch wiederhergestellt werden.".to_string(),
            );
        }

        let source = self.root.join(".openstudy/trash").join(id);
        if !source.exists() {
            return Err("Die Dateien im Papierkorb fehlen.".to_string());
        }

        let target = self.abs(&item.original_path)?;
        let parent = target
            .parent()
            .ok_or_else(|| "Der ursprüngliche Ordner fehlt.".to_string())?;
        if !parent.is_dir() {
            return Err("Der ursprüngliche Ordner existiert nicht mehr.".to_string());
        }

        let destination = if target.exists() {
            if source.is_dir() {
                unique_dir(parent, &item.name)
            } else {
                let stem = Path::new(&item.name)
                    .file_stem()
                    .map(|value| value.to_string_lossy().to_string())
                    .unwrap_or_else(|| item.name.clone());
                let extension = Path::new(&item.name)
                    .extension()
                    .map(|value| value.to_string_lossy().to_string())
                    .unwrap_or_default();
                unique_file(parent, &stem, &extension)
            }
        } else {
            target
        };

        fs::rename(&source, &destination)
            .map_err(|error| format!("Eintrag konnte nicht wiederhergestellt werden: {error}"))?;

        index.items.retain(|entry| entry.id != id);
        self.write_trash_index(&index)?;
        self.rebuild_index()?;

        Ok(self.relative(&destination))
    }

    pub fn purge_trash(&self, id: &str) -> Result<(), String> {
        let mut index = self.read_trash_index()?;
        let path = self.root.join(".openstudy/trash").join(id);

        if path.is_dir() {
            fs::remove_dir_all(&path)
                .map_err(|error| format!("Eintrag konnte nicht gelöscht werden: {error}"))?;
        } else if path.is_file() {
            fs::remove_file(&path)
                .map_err(|error| format!("Eintrag konnte nicht gelöscht werden: {error}"))?;
        } else {
            return Err("Der Eintrag wurde nicht gefunden.".to_string());
        }

        index.items.retain(|entry| entry.id != id);
        self.write_trash_index(&index)
    }

    pub fn empty_trash(&self) -> Result<(), String> {
        let trash = self.root.join(".openstudy/trash");

        if let Ok(entries) = fs::read_dir(&trash) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.file_name().map(|name| name == "index.json") == Some(true) {
                    continue;
                }

                if path.is_dir() {
                    fs::remove_dir_all(&path).map_err(|error| {
                        format!("Papierkorb konnte nicht geleert werden: {error}")
                    })?;
                } else if path.is_file() {
                    fs::remove_file(&path).map_err(|error| {
                        format!("Papierkorb konnte nicht geleert werden: {error}")
                    })?;
                }
            }
        }

        self.write_trash_index(&TrashIndex {
            schema: "openstudy/trash@1".to_string(),
            items: Vec::new(),
        })
    }

    fn trash_index_path(&self) -> PathBuf {
        self.root.join(".openstudy/trash/index.json")
    }

    fn read_trash_index(&self) -> Result<TrashIndex, String> {
        let path = self.trash_index_path();
        if !path.is_file() {
            return Ok(TrashIndex {
                schema: "openstudy/trash@1".to_string(),
                items: Vec::new(),
            });
        }

        let raw = fs::read_to_string(&path)
            .map_err(|error| format!("Papierkorb-Index konnte nicht gelesen werden: {error}"))?;
        let mut index: TrashIndex = serde_json::from_str(&raw)
            .map_err(|error| format!("Papierkorb-Index ist ungültig: {error}"))?;

        if index.schema.is_empty() {
            index.schema = "openstudy/trash@1".to_string();
        }

        Ok(index)
    }

    fn write_trash_index(&self, index: &TrashIndex) -> Result<(), String> {
        let path = self.trash_index_path();
        let raw = serde_json::to_string_pretty(index).map_err(|error| {
            format!("Papierkorb-Index konnte nicht geschrieben werden: {error}")
        })?;
        write_atomic(&path, &format!("{raw}\n"))
    }

    fn events_path(&self) -> PathBuf {
        self.root.join("termine.json")
    }

    fn read_events_file(&self) -> EventsFile {
        let path = self.events_path();
        let Ok(raw) = fs::read_to_string(&path) else {
            return EventsFile {
                schema: "openstudy/events@1".to_string(),
                events: Vec::new(),
            };
        };
        let mut file: EventsFile = serde_json::from_str(&raw).unwrap_or(EventsFile {
            schema: "openstudy/events@1".to_string(),
            events: Vec::new(),
        });
        if file.schema.is_empty() {
            file.schema = "openstudy/events@1".to_string();
        }
        file
    }

    fn write_events_file(&self, file: &EventsFile) -> Result<(), String> {
        let path = self.events_path();
        let raw = serde_json::to_string_pretty(file)
            .map_err(|error| format!("Termine konnten nicht geschrieben werden: {error}"))?;
        self.backup(&path)?;
        write_atomic(&path, &format!("{raw}\n"))
    }

    fn validate_event_date(date: &str) -> Result<String, String> {
        let date = date.trim();
        chrono::NaiveDate::parse_from_str(date, "%Y-%m-%d")
            .map_err(|_| "Bitte ein gültiges Datum (JJJJ-MM-TT) angeben.".to_string())?;
        Ok(date.to_string())
    }

    fn normalize_event_kind(kind: &str) -> String {
        match kind.trim() {
            "klausur" => "klausur",
            "test" => "test",
            "abgabe" => "abgabe",
            _ => "sonstiges",
        }
        .to_string()
    }

    pub fn list_events(&self) -> Result<Vec<AppEvent>, String> {
        let mut events = self.read_events_file().events;
        events.sort_by(|left, right| {
            left.date
                .cmp(&right.date)
                .then_with(|| left.title.to_lowercase().cmp(&right.title.to_lowercase()))
        });
        Ok(events)
    }

    pub fn add_event(
        &self,
        title: &str,
        date: &str,
        kind: &str,
        course: &str,
    ) -> Result<AppEvent, String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel für den Termin angeben.".to_string());
        }
        let date = Self::validate_event_date(date)?;
        let mut file = self.read_events_file();
        let now = now_iso();
        let event = AppEvent {
            id: Uuid::new_v4().to_string(),
            title: title.to_string(),
            date,
            kind: Self::normalize_event_kind(kind),
            course: course.trim().to_string(),
            created: now.clone(),
            updated: now,
        };
        file.events.push(event.clone());
        self.write_events_file(&file)?;
        Ok(event)
    }

    pub fn update_event(
        &self,
        id: &str,
        title: &str,
        date: &str,
        kind: &str,
        course: &str,
    ) -> Result<AppEvent, String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel für den Termin angeben.".to_string());
        }
        let date = Self::validate_event_date(date)?;
        let mut file = self.read_events_file();
        let event = file
            .events
            .iter_mut()
            .find(|event| event.id == id)
            .ok_or_else(|| "Der Termin wurde nicht gefunden.".to_string())?;
        event.title = title.to_string();
        event.date = date;
        event.kind = Self::normalize_event_kind(kind);
        event.course = course.trim().to_string();
        event.updated = now_iso();
        let updated = event.clone();
        self.write_events_file(&file)?;
        Ok(updated)
    }

    pub fn delete_event(&self, id: &str) -> Result<(), String> {
        let mut file = self.read_events_file();
        let before = file.events.len();
        file.events.retain(|event| event.id != id);
        if file.events.len() == before {
            return Err("Der Termin wurde nicht gefunden.".to_string());
        }
        self.write_events_file(&file)
    }

    pub fn today_overview(&self) -> Result<TodayOverview, String> {
        let decks = self.list_decks()?;
        let due_cards: usize = decks.iter().map(|deck| deck.due).sum();
        let today = Local::now().date_naive().format("%Y-%m-%d").to_string();
        let tasks = self.list_tasks()?;
        let tasks_today = tasks
            .iter()
            .filter(|task| !task.done && task.due.as_deref() == Some(today.as_str()))
            .count();
        let tasks_overdue = tasks
            .iter()
            .filter(|task| {
                !task.done
                    && task
                        .due
                        .as_deref()
                        .map(|due| due < today.as_str())
                        .unwrap_or(false)
            })
            .count();

        let upcoming_events: Vec<AppEvent> = self
            .list_events()?
            .into_iter()
            .filter(|event| event.date.as_str() >= today.as_str())
            .take(5)
            .collect();

        let info = self.scan()?;
        let mut recent: Vec<RecentNote> = Vec::new();
        for program in info.programs.iter().chain(info.school.iter()) {
            for semester in &program.semesters {
                for course in &semester.courses {
                    for lecture in &course.lectures {
                        recent.push(RecentNote {
                            path: lecture.note_path.clone(),
                            title: lecture.title.clone(),
                            updated: lecture.updated.clone(),
                        });
                    }
                }
            }
        }
        for notebook in &info.notebooks {
            for note in &notebook.notes {
                recent.push(RecentNote {
                    path: note.path.clone(),
                    title: note.title.clone(),
                    updated: note.updated.clone(),
                });
            }
        }
        recent.sort_by(|left, right| right.updated.cmp(&left.updated));
        recent.truncate(5);

        let weekday = Local::now()
            .format("%u")
            .to_string()
            .parse::<u32>()
            .unwrap_or(0);
        let today_slots: Vec<TimetableSlot> = self
            .list_slots()?
            .into_iter()
            .filter(|slot| slot.day as u32 == weekday)
            .collect();

        Ok(TodayOverview {
            due_cards,
            due_minutes: ((due_cards as f64) * 1.5).ceil() as usize,
            tasks_today,
            tasks_overdue,
            upcoming_events,
            recent_notes: recent,
            today_slots,
        })
    }

    pub fn study_plan(&self, event_id: &str) -> Result<StudyPlan, String> {
        let event = self
            .read_events_file()
            .events
            .into_iter()
            .find(|event| event.id == event_id)
            .ok_or_else(|| "Der Termin wurde nicht gefunden.".to_string())?;
        let today = Local::now().date_naive();
        let target = chrono::NaiveDate::parse_from_str(&event.date, "%Y-%m-%d")
            .map_err(|_| "Der Termin hat kein gültiges Datum.".to_string())?;
        let days_left = (target - today).num_days().max(0) + 1;

        let decks = self.list_decks()?;
        let scoped: Vec<&DeckSummary> = if !event.course.trim().is_empty() {
            let filtered: Vec<&DeckSummary> = decks
                .iter()
                .filter(|deck| deck.dir == event.course.trim())
                .collect();
            if filtered.is_empty() {
                decks.iter().collect()
            } else {
                filtered
            }
        } else {
            decks.iter().collect()
        };

        let mut total_cards = 0u32;
        let mut due_cards = 0u32;
        for deck in scoped {
            let file = self.read_deck_file(&self.abs(&deck.dir)?);
            for card in file.cards {
                if card.suspended {
                    continue;
                }
                total_cards += 1;
                if card_is_due(&card, chrono::Utc::now()) {
                    due_cards += 1;
                }
            }
        }
        let days = days_left.max(1) as u32;
        let cards_per_day = if total_cards == 0 {
            0
        } else {
            ((total_cards + days - 1) / days).max(1)
        };
        let minutes_per_day = ((cards_per_day as f64) * 1.5).ceil() as u32;

        Ok(StudyPlan {
            event_id: event.id,
            title: event.title,
            date: event.date,
            days_left,
            total_cards,
            due_cards,
            cards_per_day,
            minutes_per_day,
        })
    }

    pub fn export_ics(&self, target: &str) -> Result<String, String> {
        let events = self.list_events()?;
        let mut lines = vec![
            "BEGIN:VCALENDAR".to_string(),
            "VERSION:2.0".to_string(),
            "PRODID:-//OpenStudy//OpenStudy//DE".to_string(),
            "CALSCALE:GREGORIAN".to_string(),
        ];
        for event in events {
            let Ok(date) = chrono::NaiveDate::parse_from_str(&event.date, "%Y-%m-%d") else {
                continue;
            };
            let next = date + chrono::Duration::days(1);
            lines.push("BEGIN:VEVENT".to_string());
            lines.push(format!("UID:{}@openstudy", event.id));
            lines.push(format!("DTSTART;VALUE=DATE:{}", date.format("%Y%m%d")));
            lines.push(format!("DTEND;VALUE=DATE:{}", next.format("%Y%m%d")));
            lines.push(format!("SUMMARY:{}", ics_escape(&event.title)));
            let description = if event.course.trim().is_empty() {
                event.kind.clone()
            } else {
                format!("{} · {}", event.kind, event.course)
            };
            lines.push(format!("DESCRIPTION:{}", ics_escape(&description)));
            lines.push("END:VEVENT".to_string());
        }
        lines.push("END:VCALENDAR".to_string());
        let content = lines.join("\r\n") + "\r\n";

        let target_path = PathBuf::from(target);
        if let Some(parent) = target_path.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| format!("Zielordner konnte nicht angelegt werden: {error}"))?;
        }
        fs::write(&target_path, content)
            .map_err(|error| format!("Kalender konnte nicht geschrieben werden: {error}"))?;
        Ok(target.to_string())
    }

    pub fn import_ics(&self, source: &str) -> Result<usize, String> {
        let raw = fs::read_to_string(source)
            .map_err(|error| format!("Kalender konnte nicht gelesen werden: {error}"))?;
        let unfolded = raw
            .replace("\r\n ", "")
            .replace("\n ", "")
            .replace("\r\n\t", "");
        let mut events = self.read_events_file();
        let mut added = 0usize;

        let mut in_event = false;
        let mut summary = String::new();
        let mut date = String::new();
        let mut description = String::new();
        for line in unfolded.lines() {
            let line = line.trim_end_matches('\r');
            if line == "BEGIN:VEVENT" {
                in_event = true;
                summary.clear();
                date.clear();
                description.clear();
                continue;
            }
            if line == "END:VEVENT" {
                in_event = false;
                if !summary.trim().is_empty() && !date.is_empty() {
                    let exists = events.events.iter().any(|event| {
                        event.title.eq_ignore_ascii_case(summary.trim()) && event.date == date
                    });
                    if !exists {
                        let now = now_iso();
                        let kind = Self::normalize_event_kind(description.trim());
                        events.events.push(AppEvent {
                            id: Uuid::new_v4().to_string(),
                            title: summary.trim().to_string(),
                            date: date.clone(),
                            kind,
                            course: String::new(),
                            created: now.clone(),
                            updated: now,
                        });
                        added += 1;
                    }
                }
                continue;
            }
            if !in_event {
                continue;
            }
            if let Some(value) = line.strip_prefix("SUMMARY:") {
                summary = value
                    .replace("\\,", ",")
                    .replace("\\;", ";")
                    .replace("\\n", " ");
            } else if let Some(value) = line
                .strip_prefix("DTSTART;VALUE=DATE:")
                .or_else(|| line.strip_prefix("DTSTART:"))
            {
                let digits: String = value
                    .chars()
                    .filter(|character| character.is_ascii_digit())
                    .take(8)
                    .collect();
                if digits.len() == 8 {
                    date = format!("{}-{}-{}", &digits[0..4], &digits[4..6], &digits[6..8]);
                }
            } else if let Some(value) = line.strip_prefix("DESCRIPTION:") {
                description = value.replace("\\,", ",").replace("\\;", ";");
            }
        }

        if added > 0 {
            self.write_events_file(&events)?;
        }
        Ok(added)
    }

    pub fn course_progress(&self, course_dir: &str) -> Result<CourseProgress, String> {
        let deck = self.deck_path(course_dir)?;
        let cards = self.read_deck_file(&deck).cards;
        let now = chrono::Utc::now();
        let mut objectives = Vec::new();
        let lecture_root = deck.join("vorlesungen");

        if lecture_root.is_dir() {
            for lecture_path in subdirs(&lecture_root)? {
                let note_file = lecture_path.join("notiz.md");
                if !note_file.is_file() {
                    continue;
                }
                let relative = self.relative(&note_file);
                let content = fs::read_to_string(&note_file).unwrap_or_default();
                let (_yaml, body) = frontmatter::split(&content).unwrap_or_default();
                let note_title = read_meta::<NoteMeta>(&note_file)
                    .map(|meta| meta.title)
                    .unwrap_or_else(|| dir_name(&lecture_path));

                let objective_texts = parse_learning_objectives(&body);
                let single = objective_texts.len() == 1;
                let note_cards: Vec<&Flashcard> = cards
                    .iter()
                    .filter(|card| card.source_note == relative)
                    .collect();
                for text in objective_texts {
                    let related: Vec<&Flashcard> = if single {
                        note_cards.clone()
                    } else {
                        note_cards
                            .iter()
                            .copied()
                            .filter(|card| objective_matches_card(&text, card))
                            .collect()
                    };
                    let card_count = related.len() as u32;
                    let mastered_count = related
                        .iter()
                        .filter(|card| {
                            card.fsrs
                                .get("stability")
                                .and_then(|value| value.as_f64())
                                .unwrap_or(0.0)
                                >= 7.0
                        })
                        .count() as u32;
                    let due_count = related
                        .iter()
                        .filter(|card| !card.suspended && card_is_due(card, now))
                        .count() as u32;
                    objectives.push(LearningObjective {
                        text,
                        note_path: relative.clone(),
                        note_title: note_title.clone(),
                        card_count,
                        mastered_count,
                        due_count,
                    });
                }
            }
        }

        let total = objectives.len() as u32;
        let covered = objectives
            .iter()
            .filter(|entry| entry.card_count > 0)
            .count() as u32;
        let mastered = objectives
            .iter()
            .filter(|entry| entry.mastered_count > 0)
            .count() as u32;

        Ok(CourseProgress {
            total,
            covered,
            mastered,
            objectives,
        })
    }

    pub fn generate_quiz(&self, note_path: &str) -> Result<Vec<QuizQuestion>, String> {
        let note = self.read_note(note_path)?;
        Ok(build_quiz(&note.body))
    }

    fn timetable_path(&self) -> PathBuf {
        self.root.join("stundenplan.json")
    }

    fn read_timetable_file(&self) -> TimetableFile {
        let Ok(raw) = fs::read_to_string(self.timetable_path()) else {
            return TimetableFile {
                schema: "openstudy/timetable@1".to_string(),
                slots: Vec::new(),
            };
        };
        let mut file: TimetableFile = serde_json::from_str(&raw).unwrap_or(TimetableFile {
            schema: "openstudy/timetable@1".to_string(),
            slots: Vec::new(),
        });
        if file.schema.is_empty() {
            file.schema = "openstudy/timetable@1".to_string();
        }
        file
    }

    fn write_timetable_file(&self, file: &TimetableFile) -> Result<(), String> {
        let raw = serde_json::to_string_pretty(file)
            .map_err(|error| format!("Stundenplan konnte nicht geschrieben werden: {error}"))?;
        self.backup(&self.timetable_path())?;
        write_atomic(&self.timetable_path(), &format!("{raw}\n"))
    }

    fn validate_time(value: &str) -> Result<String, String> {
        let value = value.trim();
        let mut parts = value.split(':');
        let hour = parts
            .next()
            .and_then(|part| part.parse::<u32>().ok())
            .ok_or_else(|| "Bitte eine Uhrzeit wie 08:00 angeben.".to_string())?;
        let minute = parts
            .next()
            .and_then(|part| part.parse::<u32>().ok())
            .ok_or_else(|| "Bitte eine Uhrzeit wie 08:00 angeben.".to_string())?;
        if parts.next().is_some() || hour > 23 || minute > 59 {
            return Err("Bitte eine Uhrzeit wie 08:00 angeben.".to_string());
        }
        Ok(format!("{hour:02}:{minute:02}"))
    }

    pub fn list_slots(&self) -> Result<Vec<TimetableSlot>, String> {
        let mut slots = self.read_timetable_file().slots;
        slots.sort_by(|left, right| {
            left.day
                .cmp(&right.day)
                .then_with(|| left.start.cmp(&right.start))
                .then_with(|| {
                    left.subject
                        .to_lowercase()
                        .cmp(&right.subject.to_lowercase())
                })
        });
        Ok(slots)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn add_slot(
        &self,
        day: u8,
        start: &str,
        end: &str,
        subject: &str,
        teacher: &str,
        room: &str,
    ) -> Result<TimetableSlot, String> {
        if !(1..=7).contains(&day) {
            return Err("Bitte einen Wochentag zwischen Montag und Sonntag angeben.".to_string());
        }
        let subject = subject.trim();
        if subject.is_empty() {
            return Err("Bitte ein Fach für die Stunde angeben.".to_string());
        }
        let start = Self::validate_time(start)?;
        let end = Self::validate_time(end)?;
        if end <= start {
            return Err("Die Endzeit muss nach der Startzeit liegen.".to_string());
        }
        let mut file = self.read_timetable_file();
        let now = now_iso();
        let slot = TimetableSlot {
            id: Uuid::new_v4().to_string(),
            day,
            start,
            end,
            subject: subject.to_string(),
            teacher: teacher.trim().to_string(),
            room: room.trim().to_string(),
            created: now.clone(),
            updated: now,
        };
        file.slots.push(slot.clone());
        self.write_timetable_file(&file)?;
        Ok(slot)
    }

    pub fn delete_slot(&self, id: &str) -> Result<(), String> {
        let mut file = self.read_timetable_file();
        let before = file.slots.len();
        file.slots.retain(|slot| slot.id != id);
        if file.slots.len() == before {
            return Err("Die Stunde wurde nicht gefunden.".to_string());
        }
        self.write_timetable_file(&file)
    }

    fn grades_path(&self) -> PathBuf {
        self.root.join("noten.json")
    }

    fn read_grades_file(&self) -> GradesFile {
        let Ok(raw) = fs::read_to_string(self.grades_path()) else {
            return GradesFile {
                schema: "openstudy/grades@1".to_string(),
                entries: Vec::new(),
            };
        };
        let mut file: GradesFile = serde_json::from_str(&raw).unwrap_or(GradesFile {
            schema: "openstudy/grades@1".to_string(),
            entries: Vec::new(),
        });
        if file.schema.is_empty() {
            file.schema = "openstudy/grades@1".to_string();
        }
        file
    }

    fn write_grades_file(&self, file: &GradesFile) -> Result<(), String> {
        let raw = serde_json::to_string_pretty(file)
            .map_err(|error| format!("Noten konnten nicht geschrieben werden: {error}"))?;
        self.backup(&self.grades_path())?;
        write_atomic(&self.grades_path(), &format!("{raw}\n"))
    }

    fn effective_grade(entry: &GradeEntry) -> Option<f64> {
        if let Some(grade) = entry.grade {
            return Some(grade);
        }
        let points = entry.points?;
        let max_points = entry.max_points?;
        if max_points <= 0.0 {
            return None;
        }
        let percent = points / max_points * 100.0;
        Some(if percent >= 87.0 {
            1.0
        } else if percent >= 75.0 {
            2.0
        } else if percent >= 63.0 {
            3.0
        } else if percent >= 50.0 {
            4.0
        } else if percent >= 30.0 {
            5.0
        } else {
            6.0
        })
    }

    pub fn list_grades(&self) -> Result<Vec<GradeEntry>, String> {
        let mut entries = self.read_grades_file().entries;
        entries.sort_by(|left, right| right.date.cmp(&left.date));
        Ok(entries)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn add_grade(
        &self,
        title: &str,
        kind: &str,
        grade: Option<f64>,
        points: Option<f64>,
        max_points: Option<f64>,
        weight: f64,
        date: &str,
        course: &str,
    ) -> Result<GradeEntry, String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Bitte einen Titel für die Note angeben.".to_string());
        }
        if let Some(grade) = grade {
            if !(1.0..=6.0).contains(&grade) {
                return Err("Die Note muss zwischen 1,0 und 6,0 liegen.".to_string());
            }
        }
        if grade.is_none() && (points.is_none() || max_points.is_none()) {
            return Err("Bitte eine Note oder Punkte mit Maximalpunktzahl angeben.".to_string());
        }
        if let (Some(points), Some(max_points)) = (points, max_points) {
            if max_points <= 0.0 || points < 0.0 || points > max_points {
                return Err("Punkte müssen zwischen 0 und der Maximalpunktzahl liegen.".to_string());
            }
        }
        if !weight.is_finite() || weight <= 0.0 {
            return Err("Das Gewicht muss größer als 0 sein.".to_string());
        }
        let date = if date.trim().is_empty() {
            Local::now().date_naive().format("%Y-%m-%d").to_string()
        } else {
            Self::validate_event_date(date)?
        };
        let kind = match kind.trim() {
            "klausur" => "klausur",
            "test" => "test",
            "muendlich" => "muendlich",
            "hausaufgabe" => "hausaufgabe",
            _ => "sonstiges",
        }
        .to_string();
        let mut file = self.read_grades_file();
        let now = now_iso();
        let entry = GradeEntry {
            id: Uuid::new_v4().to_string(),
            title: title.to_string(),
            kind,
            grade,
            points,
            max_points,
            weight,
            date,
            course: course.trim().to_string(),
            created: now.clone(),
            updated: now,
        };
        file.entries.push(entry.clone());
        self.write_grades_file(&file)?;
        Ok(entry)
    }

    pub fn delete_grade(&self, id: &str) -> Result<(), String> {
        let mut file = self.read_grades_file();
        let before = file.entries.len();
        file.entries.retain(|entry| entry.id != id);
        if file.entries.len() == before {
            return Err("Die Note wurde nicht gefunden.".to_string());
        }
        self.write_grades_file(&file)
    }

    pub fn grade_summary(&self) -> Result<GradeSummary, String> {
        let entries = self.read_grades_file().entries;
        let mut weighted_sum = 0.0;
        let mut total_weight = 0.0;
        let mut count = 0usize;
        for entry in &entries {
            if let Some(grade) = Self::effective_grade(entry) {
                weighted_sum += grade * entry.weight;
                total_weight += entry.weight;
                count += 1;
            }
        }
        Ok(GradeSummary {
            average: if total_weight > 0.0 {
                Some(weighted_sum / total_weight)
            } else {
                None
            },
            total_weight,
            count,
        })
    }

    pub fn quick_capture(&self, text: &str) -> Result<Note, String> {
        let text = text.trim();
        if text.is_empty() {
            return Err("Bitte einen Text für die Schnellerfassung angeben.".to_string());
        }
        let personal_root = self.root.join("persoenlich");
        fs::create_dir_all(&personal_root)
            .map_err(|error| format!("Persönlicher Ordner fehlt: {error}"))?;
        let mut notebook_dir: Option<PathBuf> = None;
        for path in subdirs(&personal_root)? {
            let meta: Option<NotebookMeta> = read_meta(&path.join("notizbuch.md"));
            if meta.as_ref().map(|value| value.slug.as_str()) == Some("schnellerfassung")
                || meta.as_ref().map(|value| value.title.as_str()) == Some("Schnellerfassung")
            {
                notebook_dir = Some(path);
                break;
            }
        }
        let notebook = if let Some(path) = notebook_dir {
            NotebookNode {
                dir: self.relative(&path),
                title: "Schnellerfassung".to_string(),
                slug: "schnellerfassung".to_string(),
                color: "#206A4F".to_string(),
                order: 0,
                notes: Vec::new(),
            }
        } else {
            self.create_notebook("Schnellerfassung")?
        };

        let existing = self.read_personal_note(&notebook.dir).ok();
        if let Some(note) = existing {
            let body = if note.body.trim().is_empty() {
                text.to_string()
            } else {
                format!("{}\n\n{text}", note.body.trim_end())
            };
            let outcome = self.save_note(
                &note.path,
                &note.meta.title,
                &body,
                note.meta.tags.clone(),
                Some(note.meta.updated.clone()),
            )?;
            return outcome
                .note
                .ok_or_else(|| "Schnellerfassung konnte nicht gespeichert werden.".to_string());
        }

        let created = self.create_personal_note(&notebook.dir, "Schnellerfassung")?;
        let outcome = self.save_note(
            &created.path,
            &created.meta.title,
            text,
            Vec::new(),
            Some(created.meta.updated.clone()),
        )?;
        outcome
            .note
            .ok_or_else(|| "Schnellerfassung konnte nicht gespeichert werden.".to_string())
    }

    fn read_personal_note(&self, notebook_dir: &str) -> Result<Note, String> {
        let path = self.abs(&format!("{notebook_dir}/schnellerfassung.md"))?;
        if !path.is_file() {
            return Err("Noch keine Schnellerfassung.".to_string());
        }
        self.read_note(&format!("{notebook_dir}/schnellerfassung.md"))
    }

    pub fn import_anki(&self, deck_dir: &str, source: &str) -> Result<usize, String> {
        let deck = self.deck_path(deck_dir)?;
        let file = File::open(source)
            .map_err(|error| format!("Anki-Datei konnte nicht geöffnet werden: {error}"))?;
        let mut archive = ZipArchive::new(file)
            .map_err(|error| format!("Anki-Datei ist keine gültige APKG-Datei: {error}"))?;
        let entry_name = if archive.by_name("collection.anki21").is_ok() {
            "collection.anki21"
        } else {
            "collection.anki2"
        };
        let tmp_path = self
            .root
            .join(".openstudy")
            .join(format!("tmp-anki-{}.sqlite", Uuid::new_v4()));
        let result = (|| -> Result<usize, String> {
            {
                let mut entry = archive
                    .by_name(entry_name)
                    .map_err(|_| "In der APKG-Datei fehlt die Anki-Sammlung.".to_string())?;
                let mut out = File::create(&tmp_path).map_err(|error| {
                    format!("Temporäre Datei konnte nicht angelegt werden: {error}")
                })?;
                std::io::copy(&mut entry, &mut out).map_err(|error| {
                    format!("Anki-Sammlung konnte nicht entpackt werden: {error}")
                })?;
            }
            let connection = rusqlite::Connection::open_with_flags(
                &tmp_path,
                rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
            )
            .map_err(|error| format!("Anki-Sammlung konnte nicht geöffnet werden: {error}"))?;
            let mut statement = connection
                .prepare("SELECT flds FROM notes")
                .map_err(|error| format!("Anki-Notizen konnten nicht gelesen werden: {error}"))?;
            let rows = statement
                .query_map([], |row| row.get::<_, String>(0))
                .map_err(|error| format!("Anki-Notizen konnten nicht gelesen werden: {error}"))?;

            let mut deck_file = self.read_deck_file(&deck);
            let existing: std::collections::HashSet<String> = deck_file
                .cards
                .iter()
                .map(|card| card.front.trim().to_lowercase())
                .collect();
            let now = now_iso();
            let mut added = 0usize;
            for row in rows.flatten() {
                let fields: Vec<&str> = row.split('\u{1f}').collect();
                let front = strip_html(fields.first().copied().unwrap_or(""));
                let back = strip_html(fields.get(1).copied().unwrap_or(""));
                if front.is_empty() || back.is_empty() || existing.contains(&front.to_lowercase()) {
                    continue;
                }
                deck_file.cards.push(Flashcard {
                    id: Uuid::new_v4().to_string(),
                    kind: "basic".to_string(),
                    front,
                    back,
                    cloze: String::new(),
                    image: None,
                    masks: Vec::new(),
                    reversed: false,
                    typed: false,
                    suspended: false,
                    tags: vec!["anki".to_string()],
                    source_note: String::new(),
                    source_text: String::new(),
                    created: now.clone(),
                    updated: now.clone(),
                    reviews: 0,
                    last_review: None,
                    fsrs: serde_json::json!({}),
                    history: Vec::new(),
                });
                added += 1;
            }
            if added > 0 {
                self.write_deck_file(&deck, &deck_file)?;
            }
            Ok(added)
        })();
        let _ = fs::remove_file(&tmp_path);
        result
    }

    pub fn import_markdown_folder(
        &self,
        course_dir: &str,
        source_dir: &str,
    ) -> Result<usize, String> {
        let course_path = self.abs(course_dir)?;
        if !course_path.join("kurs.md").is_file() {
            return Err("Der Zielkurs wurde nicht gefunden.".to_string());
        }
        let source = PathBuf::from(source_dir);
        if !source.is_dir() {
            return Err("Der Quellordner wurde nicht gefunden.".to_string());
        }
        let mut added = 0usize;
        for entry in walkdir::WalkDir::new(&source)
            .follow_links(false)
            .into_iter()
            .filter_entry(|entry| !entry.file_name().to_string_lossy().starts_with('.'))
            .filter_map(Result::ok)
        {
            if !entry.file_type().is_file() || added >= 200 {
                continue;
            }
            let path = entry.path();
            if path.extension().and_then(|value| value.to_str()) != Some("md") {
                continue;
            }
            let raw = fs::read_to_string(path).unwrap_or_default();
            let (yaml, body) = frontmatter::split(&raw).unwrap_or_default();
            let title = serde_yaml_ng::from_str::<serde_yaml_ng::Value>(&yaml)
                .ok()
                .and_then(|value| {
                    value
                        .get("title")
                        .and_then(|title| title.as_str())
                        .map(|title| title.to_string())
                })
                .filter(|title| !title.trim().is_empty())
                .unwrap_or_else(|| {
                    path.file_stem()
                        .map(|value| value.to_string_lossy().to_string())
                        .unwrap_or_else(|| "Notiz".to_string())
                });
            let cleaned = body.trim();
            if cleaned.is_empty() {
                continue;
            }
            let note = self.create_lecture(course_dir, &title)?;
            let outcome = self.save_note(
                &note.path,
                &note.meta.title,
                cleaned,
                Vec::new(),
                Some(note.meta.updated.clone()),
            )?;
            if outcome.note.is_some() {
                added += 1;
            }
        }
        Ok(added)
    }

    fn run_git(&self, args: &[&str]) -> Result<std::process::Output, String> {
        std::process::Command::new("git")
            .args(args)
            .current_dir(&self.root)
            .output()
            .map_err(|error| format!("Git konnte nicht ausgeführt werden: {error}"))
    }

    pub fn ai_suggest_cards(
        &self,
        note_path: &str,
        endpoint: &str,
        model: &str,
        count: u8,
    ) -> Result<Vec<CardSuggestion>, String> {
        let note = self.read_note(note_path)?;
        crate::ai::suggest_cards(endpoint, model, &note.body, count)
    }

    fn sync_state_path(&self) -> PathBuf {
        self.root.join(".openstudy/sync-state.json")
    }

    fn read_sync_state(&self) -> SyncState {
        let path = self.sync_state_path();
        let state = fs::read_to_string(&path)
            .ok()
            .and_then(|raw| serde_json::from_str::<SyncState>(&raw).ok())
            .unwrap_or(SyncState {
                schema: "openstudy/sync-state@1".to_string(),
                last_synced_hash: String::new(),
                last_sync_at: String::new(),
            });
        state
    }

    fn write_sync_state(&self, state: &SyncState) -> Result<(), String> {
        let path = self.sync_state_path();
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| format!("Sync-Ordner konnte nicht angelegt werden: {error}"))?;
        }
        write_atomic(
            &path,
            &format!(
                "{}\n",
                serde_json::to_string_pretty(state).unwrap_or_default()
            ),
        )
    }

    fn build_local_snapshot(&self, directory: &Path) -> Result<(PathBuf, String), String> {
        fs::create_dir_all(directory).map_err(|error| {
            format!("Temporärer Sync-Ordner konnte nicht angelegt werden: {error}")
        })?;
        let zip_path = directory.join("workspace.zip");
        self.export_workspace(&zip_path.to_string_lossy())?;
        let bytes = fs::read(&zip_path)
            .map_err(|error| format!("Sync-Paket konnte nicht gelesen werden: {error}"))?;
        Ok((zip_path, crate::sync::fnv1a_hex(&bytes)))
    }

    fn download_remote_snapshot(
        &self,
        url: &str,
        username: &str,
        password: &str,
        passphrase: &str,
        directory: &Path,
    ) -> Result<Option<(PathBuf, String)>, String> {
        fs::create_dir_all(directory).map_err(|error| {
            format!("Temporärer Sync-Ordner konnte nicht angelegt werden: {error}")
        })?;
        let payload = directory.join("remote.osync");
        let exists = crate::sync::remote_get(url, username, password, &payload)?;
        if !exists {
            return Ok(None);
        }
        let zip_path = directory.join("remote.zip");
        crate::sync::decrypt_file(
            &payload.to_string_lossy(),
            &zip_path.to_string_lossy(),
            passphrase,
        )?;
        let bytes = fs::read(&zip_path)
            .map_err(|error| format!("Remote-Paket konnte nicht gelesen werden: {error}"))?;
        Ok(Some((zip_path, crate::sync::fnv1a_hex(&bytes))))
    }

    pub fn sync_status(
        &self,
        url: &str,
        username: &str,
        password: &str,
        passphrase: &str,
    ) -> Result<SyncStatus, String> {
        let url = crate::sync::validate_url(url)?;
        let directory = self
            .root
            .join(".openstudy")
            .join(format!("tmp-sync-{}", Uuid::new_v4()));
        let result = (|| -> Result<SyncStatus, String> {
            let (_zip_path, local_hash) = self.build_local_snapshot(&directory)?;
            let state = self.read_sync_state();
            let last = state.last_synced_hash.clone();
            let remote =
                self.download_remote_snapshot(&url, username, password, passphrase, &directory)?;
            let (remote_exists, remote_hash) = match remote {
                Some((_, hash)) => (true, hash),
                None => (false, String::new()),
            };
            let local_changed = last.is_empty() || local_hash != last;
            let remote_changed = remote_exists && (last.is_empty() || remote_hash != last);
            let conflict =
                remote_exists && local_changed && remote_changed && local_hash != remote_hash;
            Ok(SyncStatus {
                local_hash,
                remote_hash,
                last_synced_hash: last,
                local_changed,
                remote_changed,
                conflict,
                remote_exists,
                last_sync_at: state.last_sync_at,
            })
        })();
        let _ = fs::remove_dir_all(&directory);
        result
    }

    pub fn sync_upload(
        &self,
        url: &str,
        username: &str,
        password: &str,
        passphrase: &str,
    ) -> Result<SyncStatus, String> {
        let url = crate::sync::validate_url(url)?;
        let directory = self
            .root
            .join(".openstudy")
            .join(format!("tmp-sync-{}", Uuid::new_v4()));
        let result = (|| -> Result<SyncStatus, String> {
            let (zip_path, local_hash) = self.build_local_snapshot(&directory)?;
            let payload = directory.join("payload.osync");
            crate::sync::encrypt_file(
                &zip_path.to_string_lossy(),
                &payload.to_string_lossy(),
                passphrase,
            )?;
            crate::sync::remote_put(&url, username, password, &payload)?;
            let now = now_iso();
            let state = SyncState {
                schema: "openstudy/sync-state@1".to_string(),
                last_synced_hash: local_hash.clone(),
                last_sync_at: now.clone(),
            };
            self.write_sync_state(&state)?;
            Ok(SyncStatus {
                local_hash: local_hash.clone(),
                remote_hash: local_hash,
                last_synced_hash: state.last_synced_hash,
                local_changed: false,
                remote_changed: false,
                conflict: false,
                remote_exists: true,
                last_sync_at: now,
            })
        })();
        let _ = fs::remove_dir_all(&directory);
        result
    }

    pub fn sync_download(
        &self,
        url: &str,
        username: &str,
        password: &str,
        passphrase: &str,
        target: &str,
    ) -> Result<String, String> {
        let url = crate::sync::validate_url(url)?;
        let directory = self
            .root
            .join(".openstudy")
            .join(format!("tmp-sync-{}", Uuid::new_v4()));
        let result = (|| -> Result<String, String> {
            let remote =
                self.download_remote_snapshot(&url, username, password, passphrase, &directory)?;
            let Some((zip_path, remote_hash)) = remote else {
                return Err(
                    "Auf dem WebDAV-Server wurde noch kein Sync-Paket gefunden.".to_string()
                );
            };
            let restored = self.restore_workspace(&zip_path.to_string_lossy(), target)?;
            let now = now_iso();
            let state = SyncState {
                schema: "openstudy/sync-state@1".to_string(),
                last_synced_hash: remote_hash,
                last_sync_at: now,
            };
            let _ = self.write_sync_state(&state);
            let restored_state_path = Path::new(&restored).join(".openstudy/sync-state.json");
            if let Some(parent) = restored_state_path.parent() {
                let _ = fs::create_dir_all(parent);
                let _ = fs::write(
                    &restored_state_path,
                    format!(
                        "{}\n",
                        serde_json::to_string_pretty(&state).unwrap_or_default()
                    ),
                );
            }
            Ok(restored)
        })();
        let _ = fs::remove_dir_all(&directory);
        result
    }

    pub fn git_status(&self) -> Result<GitStatus, String> {
        let is_repo = self
            .run_git(&["rev-parse", "--is-inside-work-tree"])
            .map(|output| output.status.success())
            .unwrap_or(false);
        if !is_repo {
            return Ok(GitStatus {
                is_repo: false,
                branch: String::new(),
                remote: String::new(),
                changes: Vec::new(),
                ahead: 0,
                behind: 0,
                last_commit: String::new(),
            });
        }

        let branch = self
            .run_git(&["rev-parse", "--abbrev-ref", "HEAD"])
            .ok()
            .filter(|output| output.status.success())
            .map(|output| String::from_utf8_lossy(&output.stdout).trim().to_string())
            .unwrap_or_default();
        let remote = self
            .run_git(&["remote", "get-url", "origin"])
            .ok()
            .filter(|output| output.status.success())
            .map(|output| String::from_utf8_lossy(&output.stdout).trim().to_string())
            .unwrap_or_default();
        let changes = self
            .run_git(&["status", "--porcelain"])
            .ok()
            .filter(|output| output.status.success())
            .map(|output| {
                String::from_utf8_lossy(&output.stdout)
                    .lines()
                    .map(|line| line.trim_end().to_string())
                    .filter(|line| !line.is_empty())
                    .collect()
            })
            .unwrap_or_default();
        let last_commit = self
            .run_git(&["log", "-1", "--format=%h %s"])
            .ok()
            .filter(|output| output.status.success())
            .map(|output| String::from_utf8_lossy(&output.stdout).trim().to_string())
            .unwrap_or_default();
        let mut ahead = 0;
        let mut behind = 0;
        if !remote.is_empty() {
            if let Ok(output) =
                self.run_git(&["rev-list", "--left-right", "--count", "HEAD...@{u}"])
            {
                if output.status.success() {
                    let raw = String::from_utf8_lossy(&output.stdout);
                    let mut parts = raw.split_whitespace();
                    ahead = parts
                        .next()
                        .and_then(|value| value.parse().ok())
                        .unwrap_or(0);
                    behind = parts
                        .next()
                        .and_then(|value| value.parse().ok())
                        .unwrap_or(0);
                }
            }
        }

        Ok(GitStatus {
            is_repo: true,
            branch,
            remote,
            changes,
            ahead,
            behind,
            last_commit,
        })
    }

    pub fn git_init(&self) -> Result<GitStatus, String> {
        if !self.git_status()?.is_repo {
            let output = self.run_git(&["init"])?;
            if !output.status.success() {
                return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
            }
        }
        let exclude = self.root.join(".git/info/exclude");
        if let Some(parent) = exclude.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let mut raw = fs::read_to_string(&exclude).unwrap_or_default();
        if !raw.lines().any(|line| line.trim() == ".openstudy/") {
            if !raw.is_empty() && !raw.ends_with('\n') {
                raw.push('\n');
            }
            raw.push_str(".openstudy/\n");
            let _ = fs::write(&exclude, raw);
        }
        self.git_status()
    }

    pub fn git_set_remote(&self, url: &str) -> Result<GitStatus, String> {
        let url = url.trim();
        if url.is_empty()
            || url.starts_with('-')
            || url.chars().any(|character| character.is_whitespace())
        {
            return Err("Bitte eine gültige Git-Remote-URL angeben.".to_string());
        }
        if !self.git_status()?.is_repo {
            return Err("Bitte zuerst ein Git-Repository initialisieren.".to_string());
        }
        let has_origin = self
            .run_git(&["remote", "get-url", "origin"])
            .map(|output| output.status.success())
            .unwrap_or(false);
        let output = if has_origin {
            self.run_git(&["remote", "set-url", "origin", url])?
        } else {
            self.run_git(&["remote", "add", "origin", url])?
        };
        if !output.status.success() {
            return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
        }
        self.git_status()
    }

    pub fn git_commit(&self, message: &str) -> Result<GitStatus, String> {
        let message = message.trim();
        if message.is_empty() {
            return Err("Bitte eine Commit-Nachricht angeben.".to_string());
        }
        if !self.git_status()?.is_repo {
            return Err("Bitte zuerst ein Git-Repository initialisieren.".to_string());
        }
        let add = self.run_git(&["add", "-A"])?;
        if !add.status.success() {
            return Err(String::from_utf8_lossy(&add.stderr).trim().to_string());
        }
        let commit = self.run_git(&["commit", "-m", message])?;
        if !commit.status.success() {
            let stderr = String::from_utf8_lossy(&commit.stderr).to_string();
            if !stderr.contains("nothing to commit") && !stderr.contains("nichts zu committen") {
                return Err(stderr.trim().to_string());
            }
        }
        self.git_status()
    }

    pub fn git_pull(&self) -> Result<GitStatus, String> {
        let output = self.run_git(&["pull", "--ff-only"])?;
        if !output.status.success() {
            return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
        }
        self.git_status()
    }

    pub fn git_push(&self) -> Result<GitStatus, String> {
        let output = self.run_git(&["push", "-u", "origin", "HEAD"])?;
        if !output.status.success() {
            return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
        }
        self.git_status()
    }

    fn entry_kind(&self, path: &Path) -> &'static str {
        if path.is_file() {
            return "note";
        }

        let relative = self.relative(path);
        let parts: Vec<&str> = relative.split('/').collect();

        match parts.as_slice() {
            ["studium" | "schule", _] => "program",
            ["studium" | "schule", _, _] => "semester",
            ["studium" | "schule", _, _, _] => "course",
            ["studium" | "schule", _, _, _, "vorlesungen", _] => "lecture",
            ["persoenlich", _] => "notebook",
            _ => "entry",
        }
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
        self.backup_with_reason(path, "save")
    }

    fn backup_with_reason(&self, path: &Path, reason: &str) -> Result<(), String> {
        if !path.is_file() {
            return Ok(());
        }

        let backups = self.root.join(".openstudy/backups");
        let entries_dir = backups.join("entries");
        fs::create_dir_all(&entries_dir)
            .map_err(|error| format!("Sicherungsordner konnte nicht angelegt werden: {error}"))?;

        let mut index = self.read_backup_index()?;
        let id = Uuid::new_v4().to_string();
        let target = entries_dir.join(format!("{id}.bak"));

        if let Err(error) = fs::copy(path, &target) {
            return Err(format!("Sicherung konnte nicht angelegt werden: {error}"));
        }

        let size = fs::metadata(&target).map(|value| value.len()).unwrap_or(0);
        index.entries.push(BackupEntry {
            id: id.clone(),
            original_path: self.relative(path),
            name: path
                .file_name()
                .map(|value| value.to_string_lossy().to_string())
                .unwrap_or_default(),
            created_at: now_iso_precise(),
            reason: reason.to_string(),
            size,
        });

        index
            .entries
            .sort_by(|left, right| right.created_at.cmp(&left.created_at));

        let mut counts: std::collections::HashMap<String, usize> = std::collections::HashMap::new();
        let mut keep = Vec::new();

        for entry in index.entries.drain(..) {
            let count = counts.entry(entry.original_path.clone()).or_insert(0);
            if *count < 20 {
                *count += 1;
                keep.push(entry);
            } else {
                let _ = fs::remove_file(entries_dir.join(format!("{}.bak", entry.id)));
            }
        }

        index.entries = keep;

        if let Err(error) = self.write_backup_index(&index) {
            let _ = fs::remove_file(entries_dir.join(format!("{id}.bak")));
            return Err(error);
        }

        Ok(())
    }

    pub fn list_backups(&self, limit: usize) -> Result<Vec<BackupEntry>, String> {
        let entries_dir = self.root.join(".openstudy/backups/entries");
        let mut entries = self.read_backup_index()?.entries;

        entries.retain(|entry| entries_dir.join(format!("{}.bak", entry.id)).is_file());
        entries.sort_by(|left, right| right.created_at.cmp(&left.created_at));
        entries.truncate(limit.clamp(1, 200));

        Ok(entries)
    }

    pub fn restore_backup(&self, id: &str) -> Result<String, String> {
        let index = self.read_backup_index()?;
        let entry = index
            .entries
            .iter()
            .find(|entry| entry.id == id)
            .cloned()
            .ok_or_else(|| "Die Sicherung wurde nicht gefunden.".to_string())?;

        let source = self
            .root
            .join(".openstudy/backups/entries")
            .join(format!("{}.bak", entry.id));
        if !source.is_file() {
            return Err("Die Sicherungsdatei fehlt.".to_string());
        }

        let target = self.abs(&entry.original_path)?;
        let parent = target
            .parent()
            .ok_or_else(|| "Der ursprüngliche Ordner fehlt.".to_string())?;
        if !parent.is_dir() {
            return Err("Der ursprüngliche Ordner existiert nicht mehr.".to_string());
        }

        if target.exists() {
            self.backup_with_reason(&target, "restore")?;
        }

        fs::copy(&source, &target)
            .map_err(|error| format!("Sicherung konnte nicht wiederhergestellt werden: {error}"))?;

        self.rebuild_index()?;
        Ok(self.relative(&target))
    }

    fn read_backup_index(&self) -> Result<BackupIndex, String> {
        let path = self.root.join(".openstudy/backups/index.json");
        if !path.is_file() {
            return Ok(BackupIndex {
                schema: "openstudy/backups@1".to_string(),
                entries: Vec::new(),
            });
        }

        let raw = fs::read_to_string(&path)
            .map_err(|error| format!("Sicherungsindex konnte nicht gelesen werden: {error}"))?;
        let mut index: BackupIndex = serde_json::from_str(&raw)
            .map_err(|error| format!("Sicherungsindex ist ungültig: {error}"))?;

        if index.schema.is_empty() {
            index.schema = "openstudy/backups@1".to_string();
        }

        Ok(index)
    }

    fn write_backup_index(&self, index: &BackupIndex) -> Result<(), String> {
        let path = self.root.join(".openstudy/backups/index.json");
        let raw = serde_json::to_string_pretty(index)
            .map_err(|error| format!("Sicherungsindex konnte nicht geschrieben werden: {error}"))?;
        write_atomic(&path, &format!("{raw}\n"))
    }
}

fn now_iso() -> String {
    Local::now().to_rfc3339_opts(SecondsFormat::Secs, false)
}

fn now_iso_precise() -> String {
    Local::now().to_rfc3339_opts(SecondsFormat::Millis, false)
}

/// Resolves a relative Markdown link to a workspace note path.
fn note_link_target(from_path: &str, href: &str) -> Option<String> {
    if href.is_empty()
        || href.starts_with('/')
        || href.starts_with('#')
        || href.contains("://")
        || href.starts_with("mailto:")
        || href.starts_with("data:")
        || !href.ends_with(".md")
    {
        return None;
    }

    let mut parts: Vec<String> = Path::new(from_path)
        .parent()?
        .components()
        .filter_map(|component| match component {
            Component::Normal(value) => Some(value.to_string_lossy().to_string()),
            _ => None,
        })
        .collect();

    for component in Path::new(href).components() {
        match component {
            Component::Normal(value) => parts.push(value.to_string_lossy().to_string()),
            Component::CurDir => {}
            Component::ParentDir => {
                parts.pop()?;
            }
            _ => return None,
        }
    }

    Some(parts.join("/"))
}

/// Builds a relative link from one note file to another.
fn relative_note_link(from_file: &str, to_file: &str) -> String {
    let from: Vec<&str> = from_file
        .split('/')
        .filter(|part| !part.is_empty())
        .collect();
    let to: Vec<&str> = to_file.split('/').filter(|part| !part.is_empty()).collect();
    if from.is_empty() || to.is_empty() {
        return to_file.to_string();
    }

    let from_dir = &from[..from.len() - 1];
    let to_dir = &to[..to.len() - 1];
    let mut common = 0;
    while common < from_dir.len() && common < to_dir.len() && from_dir[common] == to_dir[common] {
        common += 1;
    }

    let mut parts: Vec<String> = vec!["..".to_string(); from_dir.len() - common];
    parts.extend(to_dir[common..].iter().map(|part| part.to_string()));
    parts.push(to[to.len() - 1].to_string());
    parts.join("/")
}

/// Replaces the destination of every Markdown link for which the callback
/// returns a value. Images and note links share the same syntax.
fn map_link_destinations<F>(content: &str, mut replace: F) -> String
where
    F: FnMut(&str) -> Option<String>,
{
    let mut edits: Vec<(usize, usize, String)> = Vec::new();
    let mut cursor = 0;

    while let Some(found) = content[cursor..].find("](") {
        let open = cursor + found + 2;
        let Some(close_offset) = content[open..].find(')') else {
            break;
        };
        let close = open + close_offset;
        let destination = &content[open..close];
        let trimmed = destination.trim_start();
        let leading = destination.len() - trimmed.len();
        let mut start = open + leading;

        if content[start..close].starts_with('<') {
            start += 1;
            if let Some(end_offset) = content[start..close].find('>') {
                let end = start + end_offset;
                if end > start {
                    if let Some(value) = replace(&content[start..end]) {
                        edits.push((start, end, value));
                    }
                }
            }
        } else {
            let end = content[start..close]
                .find(char::is_whitespace)
                .map(|value| start + value)
                .unwrap_or(close);
            if end > start {
                if let Some(value) = replace(&content[start..end]) {
                    edits.push((start, end, value));
                }
            }
        }

        cursor = close + 1;
    }

    let mut updated = content.to_string();
    for (start, end, value) in edits.into_iter().rev() {
        updated.replace_range(start..end, &value);
    }
    updated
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

fn normalize_term(term: &str, is_school: bool) -> String {
    if is_school {
        if term == "hj2" {
            "hj2".to_string()
        } else {
            "hj1".to_string()
        }
    } else if term == "sose" {
        "sose".to_string()
    } else {
        "wise".to_string()
    }
}

fn semester_title(term: &str, year: i32) -> String {
    let next = (year + 1).rem_euclid(100);
    match term {
        "wise" => format!("WiSe {year}/{next:02}"),
        "sose" => format!("SoSe {year}"),
        "hj1" => format!("1. Halbjahr {year}/{next:02}"),
        "hj2" => format!("2. Halbjahr {year}/{next:02}"),
        _ => format!("SoSe {year}"),
    }
}

fn semester_slug(term: &str, year: i32) -> String {
    let next = (year + 1).rem_euclid(100);
    match term {
        "wise" => format!("wise-{year}-{next:02}"),
        "sose" => format!("sose-{year}"),
        "hj1" => format!("hj1-{year}-{next:02}"),
        "hj2" => format!("hj2-{year}-{next:02}"),
        _ => format!("sose-{year}"),
    }
}

fn semester_dates(term: &str, year: i32) -> (String, String) {
    match term {
        "wise" => (format!("{year}-10-01"), format!("{}-03-31", year + 1)),
        "sose" => (format!("{year}-04-01"), format!("{year}-09-30")),
        "hj1" => (format!("{year}-08-01"), format!("{}-01-31", year + 1)),
        "hj2" => (format!("{}-02-01", year + 1), format!("{}-07-31", year + 1)),
        _ => (format!("{year}-04-01"), format!("{year}-09-30")),
    }
}

fn term_rank(term: &str) -> u8 {
    match term {
        "sose" => 0,
        "wise" => 1,
        "hj1" => 2,
        "hj2" => 3,
        _ => 4,
    }
}

fn derive_term_year(meta: Option<&SemesterMeta>) -> (String, i32) {
    let text = meta
        .map(|value| format!("{} {}", value.slug, value.title))
        .unwrap_or_default();
    let (mut term, mut year) = derive_term_year_from_text(&text);

    if let Some(meta) = meta {
        if !meta.term.is_empty() {
            term = meta.term.clone();
        }
        if meta.year > 0 {
            year = meta.year;
        }
        if year == 0 {
            if let Some(start) = meta.start.as_deref() {
                if let Ok(parsed) = chrono::NaiveDate::parse_from_str(start, "%Y-%m-%d") {
                    year = chrono::Datelike::year(&parsed);
                }
            }
        }
    }

    (term, year)
}

fn derive_term_year_from_text(text: &str) -> (String, i32) {
    let lower = text.to_lowercase();
    let term = if lower.contains("wise")
        || lower.contains("winter")
        || lower.contains("ws-")
        || lower.contains("ws ")
    {
        "wise"
    } else if lower.contains("sose")
        || lower.contains("sommer")
        || lower.contains("ss-")
        || lower.contains("ss ")
    {
        "sose"
    } else {
        let month = chrono::Datelike::month(&Local::now());
        if (4..=9).contains(&month) {
            "sose"
        } else {
            "wise"
        }
    };

    let year = find_year(text).unwrap_or_else(|| chrono::Datelike::year(&Local::now()));

    (term.to_string(), year)
}

fn find_year(text: &str) -> Option<i32> {
    let characters: Vec<char> = text.chars().collect();

    for index in 0..characters.len().saturating_sub(3) {
        if characters[index..index + 4]
            .iter()
            .all(|character| character.is_ascii_digit())
        {
            let value: String = characters[index..index + 4].iter().collect();
            if let Ok(year) = value.parse::<i32>() {
                if (1900..=2200).contains(&year) {
                    return Some(year);
                }
            }
        }
    }

    None
}

fn next_program_order(study_root: &Path) -> i64 {
    subdirs(study_root)
        .unwrap_or_default()
        .iter()
        .filter_map(|path| {
            read_meta::<ProgramMeta>(&path.join("studiengang.md")).map(|meta| meta.order)
        })
        .max()
        .unwrap_or(-1)
        + 1
}

fn next_semester_order(program_path: &Path) -> i64 {
    subdirs(program_path)
        .unwrap_or_default()
        .iter()
        .filter_map(|path| {
            read_meta::<SemesterMeta>(&path.join("semester.md")).map(|meta| meta.order)
        })
        .max()
        .unwrap_or(-1)
        + 1
}

fn next_course_order(semester_path: &Path) -> i64 {
    subdirs(semester_path)
        .unwrap_or_default()
        .iter()
        .filter_map(|path| read_meta::<CourseMeta>(&path.join("kurs.md")).map(|meta| meta.order))
        .max()
        .unwrap_or(-1)
        + 1
}

fn next_notebook_order(personal_root: &Path) -> i64 {
    subdirs(personal_root)
        .unwrap_or_default()
        .iter()
        .filter_map(|path| {
            read_meta::<NotebookMeta>(&path.join("notizbuch.md")).map(|meta| meta.order)
        })
        .max()
        .unwrap_or(-1)
        + 1
}

fn migrate_studium_layout(root: &Path) -> Result<(), String> {
    let study_root = root.join("studium");
    if !study_root.is_dir() {
        return Ok(());
    }

    let mut legacy: Vec<PathBuf> = subdirs(&study_root)?
        .into_iter()
        .filter(|path| path.join("semester.md").is_file())
        .collect();

    if legacy.is_empty() {
        return Ok(());
    }

    legacy.sort_by_key(|path| {
        read_meta::<SemesterMeta>(&path.join("semester.md"))
            .and_then(|meta| meta.start)
            .unwrap_or_default()
    });

    let default_dir = study_root.join("mein-studium");
    fs::create_dir_all(&default_dir)
        .map_err(|error| format!("Studiengang konnte nicht angelegt werden: {error}"))?;

    if !default_dir.join("studiengang.md").is_file() {
        let now = now_iso();
        let meta = ProgramMeta {
            schema: "openstudy/program@1".to_string(),
            title: "Mein Studium".to_string(),
            slug: "mein-studium".to_string(),
            degree: "other".to_string(),
            area: "studium".to_string(),
            school_type: None,
            start: 0,
            color: "#206A4F".to_string(),
            order: next_program_order(&study_root),
            created: now.clone(),
            updated: now,
        };
        let yaml = yaml_for(&meta)?;
        write_atomic(
            &default_dir.join("studiengang.md"),
            &frontmatter::join(&yaml, ""),
        )?;
    }

    let mut moved: Vec<(PathBuf, PathBuf)> = Vec::new();

    for (index, source) in legacy.iter().enumerate() {
        let mut meta: SemesterMeta = read_meta(&source.join("semester.md")).unwrap_or_else(|| {
            let (term, year) = derive_term_year_from_text(&dir_name(source));
            SemesterMeta {
                schema: "openstudy/semester@2".to_string(),
                title: dir_name(source),
                slug: dir_name(source),
                program: "mein-studium".to_string(),
                term,
                year,
                number: None,
                order: index as i64,
                start: None,
                end: None,
                created: now_iso(),
                updated: now_iso(),
            }
        });

        let (term, year) = derive_term_year(Some(&meta));
        meta.schema = "openstudy/semester@2".to_string();
        meta.program = "mein-studium".to_string();
        meta.slug = dir_name(source);
        meta.term = term;
        meta.year = year;
        meta.order = index as i64;
        meta.updated = now_iso();

        if meta.start.is_none() || meta.end.is_none() {
            let (start, end) = semester_dates(&meta.term, meta.year);
            meta.start = Some(start);
            meta.end = Some(end);
        }

        let destination = unique_dir(&default_dir, &dir_name(source));

        if let Err(error) = fs::rename(source, &destination) {
            for (from, to) in moved.iter().rev() {
                let _ = fs::rename(to, from);
            }
            return Err(format!("Semester konnte nicht migriert werden: {error}"));
        }
        moved.push((source.clone(), destination.clone()));

        let yaml = yaml_for(&meta)?;
        if let Err(error) = write_atomic(
            &destination.join("semester.md"),
            &frontmatter::join(&yaml, ""),
        ) {
            for (from, to) in moved.iter().rev() {
                let _ = fs::rename(to, from);
            }
            return Err(error);
        }
    }

    let marker = root.join(".openstudy/migration-study-v2.json");
    let payload = serde_json::json!({
        "schema": "openstudy/migration@1",
        "moved": moved
            .iter()
            .map(|(source, destination)| {
                serde_json::json!({
                    "from": source.to_string_lossy(),
                    "to": destination.to_string_lossy(),
                })
            })
            .collect::<Vec<_>>(),
    });

    if let Ok(raw) = serde_json::to_string_pretty(&payload) {
        let _ = fs::write(marker, format!("{raw}\n"));
    }

    Ok(())
}

fn validate_card_fields(
    kind: &str,
    front: &str,
    back: &str,
    cloze: &str,
    image: Option<&str>,
    masks: &[CardMask],
) -> Result<(), String> {
    match kind {
        "cloze" => {
            let text = if cloze.trim().is_empty() {
                front
            } else {
                cloze
            };
            if !text.contains("{{") || !text.contains("::") || !text.contains("}}") {
                return Err(
                    "Ein Lückentext braucht mindestens eine Lücke wie {{c1::Antwort}}.".to_string(),
                );
            }
        }
        "image-occlusion" => {
            if image.map(|value| value.trim().is_empty()).unwrap_or(true) {
                return Err("Für eine Bildverdeckung wird ein Bild benötigt.".to_string());
            }
            if masks.is_empty() {
                return Err("Markiere mindestens einen Bereich im Bild.".to_string());
            }
        }
        _ => {
            if front.trim().is_empty() || back.trim().is_empty() {
                return Err("Vorder- und Rückseite dürfen nicht leer sein.".to_string());
            }
        }
    }
    Ok(())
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

fn objective_matches_card(objective: &str, card: &Flashcard) -> bool {
    let lower = objective.to_lowercase();
    if !card.source_text.trim().is_empty() && card.source_text.to_lowercase().contains(&lower) {
        return true;
    }
    let haystack = format!("{} {} {}", card.front, card.back, card.cloze).to_lowercase();
    lower
        .split(|character: char| !character.is_alphanumeric())
        .filter(|word| word.chars().count() >= 5)
        .any(|word| haystack.contains(word))
}

fn parse_learning_objectives(body: &str) -> Vec<String> {
    let mut objectives = Vec::new();
    let mut in_section = false;
    for line in body.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('#') {
            let heading = trimmed.trim_start_matches('#').trim().to_lowercase();
            in_section = heading == "lernziele" || heading == "learning objectives";
            continue;
        }
        if !in_section {
            continue;
        }
        let item = trimmed
            .strip_prefix("- [ ] ")
            .or_else(|| trimmed.strip_prefix("- [x] "))
            .or_else(|| trimmed.strip_prefix("- [X] "))
            .or_else(|| trimmed.strip_prefix("* [ ] "));
        if let Some(text) = item {
            let text = text.trim();
            if !text.is_empty() {
                objectives.push(text.to_string());
            }
        }
    }
    objectives
}

fn build_quiz(body: &str) -> Vec<QuizQuestion> {
    let lines: Vec<&str> = body.lines().collect();
    let mut questions = Vec::new();
    let mut seen = std::collections::HashSet::new();

    for raw in &lines {
        let line = raw.trim();
        if line.starts_with('#') || line.is_empty() || line.contains("---") {
            continue;
        }
        let mut rest = line;
        while let Some(start) = rest.find("**") {
            let after = &rest[start + 2..];
            let Some(end) = after.find("**") else {
                break;
            };
            let term = after[..end].trim();
            if term.chars().count() >= 2
                && term.chars().count() <= 80
                && !term.contains(':')
                && seen.insert(term.to_lowercase())
            {
                let prompt = line
                    .replace(&format!("**{term}**"), "_____")
                    .replace("**", "")
                    .replace('`', "")
                    .trim()
                    .to_string();
                if prompt.contains("_____") {
                    questions.push(QuizQuestion {
                        id: format!("q{}", questions.len() + 1),
                        kind: "cloze".to_string(),
                        prompt,
                        answer: term.to_string(),
                        hint: None,
                    });
                }
            }
            rest = &after[end + 2..];
        }
    }

    let mut index = 0usize;
    while index < lines.len() {
        let line = lines[index].trim();
        if line.starts_with("## ") || line.starts_with("### ") {
            let heading = line.trim_start_matches('#').trim().to_string();
            let lower = heading.to_lowercase();
            let mut collected = String::new();
            let mut cursor = index + 1;
            while cursor < lines.len() && !lines[cursor].trim_start().starts_with('#') {
                let text = clean_markdown(lines[cursor]);
                if !text.is_empty() {
                    if !collected.is_empty() {
                        collected.push(' ');
                    }
                    collected.push_str(&text);
                }
                if collected.chars().count() > 320 {
                    break;
                }
                cursor += 1;
            }
            if !heading.is_empty()
                && lower != "lernziele"
                && lower != "learning objectives"
                && !collected.is_empty()
                && seen.insert(format!("heading:{}", heading.to_lowercase()))
            {
                questions.push(QuizQuestion {
                    id: format!("q{}", questions.len() + 1),
                    kind: "short".to_string(),
                    prompt: format!("Erkläre: {heading}"),
                    answer: truncate_text(collected, 320),
                    hint: None,
                });
            }
        }
        index += 1;
    }

    questions.truncate(24);
    questions
}

struct ParsedTask {
    title: String,
    due: Option<String>,
    priority: String,
    tags: Vec<String>,
    link: Option<String>,
}

fn normalize_priority(value: &str) -> String {
    match value.trim().trim_start_matches('!').to_lowercase().as_str() {
        "hoch" | "high" => "hoch".to_string(),
        "niedrig" | "low" => "niedrig".to_string(),
        _ => "normal".to_string(),
    }
}

fn is_iso_date(value: &str) -> bool {
    value.len() == 10
        && value.chars().enumerate().all(|(index, character)| {
            if index == 4 || index == 7 {
                character == '-'
            } else {
                character.is_ascii_digit()
            }
        })
}

fn parse_task_line(value: &str) -> ParsedTask {
    let mut segments = value.split('·').map(|segment| segment.trim());
    let title = segments.next().unwrap_or("").trim().to_string();
    let mut due = None;
    let mut priority = "normal".to_string();
    let mut tags = Vec::new();
    let mut link = None;
    for segment in segments {
        if segment.is_empty() {
            continue;
        }
        if is_iso_date(segment) && due.is_none() {
            due = Some(segment.to_string());
        } else if let Some(tag) = segment.strip_prefix('#') {
            let tag = tag.trim();
            if !tag.is_empty() {
                tags.push(tag.to_string());
            }
        } else if let Some(candidate) = segment.strip_prefix('!') {
            priority = normalize_priority(candidate);
        } else if segment.starts_with("[[") && segment.ends_with("]]") && segment.len() > 4 {
            link = Some(segment[2..segment.len() - 2].trim().to_string());
        }
    }
    ParsedTask {
        title,
        due,
        priority,
        tags,
        link,
    }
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

        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, Some(1))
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
        assert_eq!(info.programs[0].semesters[0].courses[0].lectures.len(), 1);
        assert_eq!(
            info.programs[0].semesters[0].courses[0].lectures[0].title,
            "Vektoren und Räume"
        );
    }

    #[test]
    fn saves_with_conflict_detection_and_indexes() {
        let (_directory, workspace) = setup();
        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, Some(3))
            .unwrap();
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

        let hits = index::search(
            &workspace.index_db(),
            "Vektorraum",
            10,
            &SearchFilters::default(),
        )
        .unwrap();
        assert_eq!(hits.len(), 1);
    }

    #[test]
    fn numbers_lectures_and_deletes_to_trash() {
        let (_directory, workspace) = setup();
        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, Some(3))
            .unwrap();
        let course = workspace
            .create_course(&semester.dir, "Kurs", None)
            .unwrap();

        let first = workspace.create_lecture(&course.dir, "Erste").unwrap();
        let second = workspace.create_lecture(&course.dir, "Zweite").unwrap();
        assert!(first.path.contains("01-erste"));
        assert!(second.path.contains("02-zweite"));

        workspace.delete_entry(&course.dir).unwrap();

        let info = workspace.scan().unwrap();
        assert!(info.programs[0].semesters[0].courses.is_empty());
        assert!(
            index::search(
                &workspace.index_db(),
                "Erste",
                10,
                &SearchFilters::default(),
            )
            .unwrap()
            .is_empty()
        );

        let trash = workspace.root().join(".openstudy/trash");
        let items = workspace.list_trash().unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].kind, "course");
        assert!(trash.join(&items[0].id).exists());
    }

    #[test]
    fn creates_and_reviews_cards_and_suggests_from_markdown() {
        let (_directory, workspace) = setup();
        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, Some(3))
            .unwrap();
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
        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, Some(3))
            .unwrap();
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
        assert_eq!(info.programs.len(), 1);
        assert_eq!(info.programs[0].semesters.len(), 1);
        assert_eq!(info.programs[0].semesters[0].courses.len(), 1);
        assert_eq!(info.programs[0].semesters[0].courses[0].lectures.len(), 1);
    }

    #[test]
    fn adds_lists_and_toggles_tasks() {
        let (_directory, workspace) = setup();
        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, Some(3))
            .unwrap();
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
    fn creates_programs_and_semesters_with_sorting() {
        let (_directory, workspace) = setup();
        let program = workspace
            .create_program(
                "B.Sc. Informatik",
                "bachelor",
                Some(2026),
                Some("#123456".to_string()),
            )
            .unwrap();
        let other = workspace
            .create_program("M.Sc. Data Science", "master", Some(2027), None)
            .unwrap();

        assert!(program.dir.starts_with("studium/"));
        assert_eq!(program.order, 0);
        assert_eq!(other.order, 1);

        let wise = workspace
            .create_semester(&program.dir, "wise", 2026, Some(3))
            .unwrap();
        let sose = workspace
            .create_semester(&program.dir, "sose", 2027, None)
            .unwrap();

        assert_eq!(wise.title, "WiSe 2026/27");
        assert_eq!(wise.slug, "wise-2026-27");
        assert_eq!(wise.number, Some(3));
        assert_eq!(wise.order, 0);
        assert_eq!(sose.title, "SoSe 2027");
        assert_eq!(sose.slug, "sose-2027");
        assert_eq!(sose.order, 1);

        let meta: SemesterMeta =
            read_meta(&workspace.abs(&wise.dir).unwrap().join("semester.md")).unwrap();
        assert_eq!(meta.start.as_deref(), Some("2026-10-01"));
        assert_eq!(meta.end.as_deref(), Some("2027-03-31"));
        assert_eq!(meta.program, program.slug);

        let info = workspace.scan().unwrap();
        assert_eq!(info.programs.len(), 2);
        let found = info
            .programs
            .iter()
            .find(|entry| entry.dir == program.dir)
            .unwrap();
        assert_eq!(found.semesters.len(), 2);
        assert_eq!(found.semesters[0].title, "WiSe 2026/27");

        workspace
            .reorder_semesters(&program.dir, vec![sose.dir.clone(), wise.dir.clone()])
            .unwrap();
        let info = workspace.scan().unwrap();
        let found = info
            .programs
            .iter()
            .find(|entry| entry.dir == program.dir)
            .unwrap();
        assert_eq!(found.semesters[0].title, "SoSe 2027");
        assert_eq!(found.semesters[0].order, 0);

        workspace
            .reorder_programs(vec![other.dir.clone(), program.dir.clone()])
            .unwrap();
        let info = workspace.scan().unwrap();
        assert_eq!(info.programs[0].title, "M.Sc. Data Science");
        assert_eq!(info.programs[1].title, "B.Sc. Informatik");
    }

    #[test]
    fn updates_programmes_and_semesters() {
        let (_directory, workspace) = setup();
        let program = workspace
            .create_program("B.Sc. Informatik", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, Some(3))
            .unwrap();

        workspace
            .update_program(&program.dir, "M.Sc. Informatik", "master", 2027, None)
            .unwrap();
        workspace
            .update_semester(&semester.dir, "sose", 2027, Some(4))
            .unwrap();

        let info = workspace.scan().unwrap();
        let program = &info.programs[0];
        assert_eq!(program.title, "M.Sc. Informatik");
        assert_eq!(program.degree, "master");
        assert_eq!(program.semesters[0].title, "SoSe 2027");
        assert_eq!(program.semesters[0].term, "sose");
        assert_eq!(program.semesters[0].year, 2027);
        assert_eq!(program.semesters[0].number, Some(4));

        workspace.delete_entry(&program.dir).unwrap();
        assert!(workspace.scan().unwrap().programs.is_empty());
    }

    #[test]
    fn restores_and_purges_trash_items() {
        let (_directory, workspace) = setup();
        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, None)
            .unwrap();
        let course = workspace
            .create_course(&semester.dir, "Kurs", None)
            .unwrap();
        let note = workspace.create_lecture(&course.dir, "Notiz").unwrap();

        workspace.delete_entry(&course.dir).unwrap();
        assert!(!workspace.abs(&course.dir).unwrap().exists());

        let items = workspace.list_trash().unwrap();
        assert_eq!(items.len(), 1);
        workspace.restore_trash(&items[0].id).unwrap();
        assert!(workspace.abs(&note.path).unwrap().is_file());
        assert!(workspace.list_trash().unwrap().is_empty());

        workspace.delete_entry(&course.dir).unwrap();
        let items = workspace.list_trash().unwrap();
        workspace.purge_trash(&items[0].id).unwrap();
        assert!(workspace.list_trash().unwrap().is_empty());
        assert!(!workspace.abs(&course.dir).unwrap().exists());
    }

    #[test]
    fn lists_and_restores_backups() {
        let (_directory, workspace) = setup();
        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, None)
            .unwrap();
        let course = workspace
            .create_course(&semester.dir, "Kurs", None)
            .unwrap();
        let note = workspace.create_lecture(&course.dir, "Notiz").unwrap();

        workspace
            .save_note(&note.path, "Notiz", "Version eins", Vec::new(), None)
            .unwrap();
        workspace
            .save_note(&note.path, "Notiz", "Version zwei", Vec::new(), None)
            .unwrap();

        let backups = workspace.list_backups(20).unwrap();
        let backup = backups
            .iter()
            .find(|entry| entry.original_path == note.path)
            .expect("backup for note");
        assert!(backup.size > 0);

        workspace.restore_backup(&backup.id).unwrap();
        let restored = workspace.read_note(&note.path).unwrap();
        assert_eq!(restored.body.trim_end(), "Version eins");
    }

    #[test]
    fn exports_and_restores_the_whole_workspace() {
        let (directory, workspace) = setup();
        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, None)
            .unwrap();
        let course = workspace
            .create_course(&semester.dir, "Kurs", None)
            .unwrap();
        let note = workspace.create_lecture(&course.dir, "Notiz").unwrap();
        workspace
            .save_note(&note.path, "Notiz", "Inhalt", Vec::new(), None)
            .unwrap();

        let archive = directory.path().join("workspace.openstudy.zip");
        workspace
            .export_workspace(archive.to_str().unwrap())
            .unwrap();
        assert!(archive.is_file());

        let target_root = tempdir().unwrap();
        let target = target_root.path().join("restored");
        workspace
            .restore_workspace(archive.to_str().unwrap(), target.to_str().unwrap())
            .unwrap();

        let restored = Workspace::open(target).unwrap();
        let info = restored.scan().unwrap();
        assert_eq!(info.note_count, 1);
        assert_eq!(info.programs.len(), 1);
        assert_eq!(info.programs[0].semesters.len(), 1);
        assert_eq!(info.programs[0].semesters[0].courses.len(), 1);
    }

    #[test]
    fn updates_and_orders_courses_and_notebooks() {
        let (_directory, workspace) = setup();
        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, None)
            .unwrap();
        let first = workspace
            .create_course(&semester.dir, "Erster Kurs", None)
            .unwrap();
        let second = workspace
            .create_course(&semester.dir, "Zweiter Kurs", None)
            .unwrap();

        workspace
            .update_course(
                &first.dir,
                "Umbenannt",
                Some("Prof. Test".to_string()),
                Some(6),
                Some("#123456".to_string()),
            )
            .unwrap();

        workspace
            .reorder_courses(&semester.dir, vec![second.dir.clone(), first.dir.clone()])
            .unwrap();

        let info = workspace.scan().unwrap();
        let courses = &info.programs[0].semesters[0].courses;
        assert_eq!(courses[0].title, "Zweiter Kurs");
        assert_eq!(courses[1].title, "Umbenannt");
        assert_eq!(courses[1].order, 1);

        let notebook = workspace.create_notebook("Alltag").unwrap();
        workspace
            .update_notebook(&notebook.dir, "Alltag & Ideen", None)
            .unwrap();
        let info = workspace.scan().unwrap();
        assert_eq!(info.notebooks[0].title, "Alltag & Ideen");

        let lecture_a = workspace
            .create_lecture(&first.dir, "Erste Vorlesung")
            .unwrap();
        let lecture_b = workspace
            .create_lecture(&first.dir, "Zweite Vorlesung")
            .unwrap();
        let lecture_b_dir = Path::new(&lecture_b.path)
            .parent()
            .unwrap()
            .to_string_lossy()
            .to_string();
        let lecture_a_dir = Path::new(&lecture_a.path)
            .parent()
            .unwrap()
            .to_string_lossy()
            .to_string();

        workspace
            .reorder_lectures(&first.dir, vec![lecture_b_dir, lecture_a_dir])
            .unwrap();

        let info = workspace.scan().unwrap();
        let course = info.programs[0].semesters[0]
            .courses
            .iter()
            .find(|course| course.dir == first.dir)
            .unwrap();
        assert_eq!(course.lectures[0].title, "Zweite Vorlesung");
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
                .join("studium/mein-studium/2025-WS/semester.md")
                .is_file()
        );
        assert!(!legacy.exists());

        let info = workspace.scan().unwrap();
        assert_eq!(info.programs[0].semesters.len(), 1);
        assert_eq!(info.programs[0].semesters[0].title, "Altes Semester");
    }

    #[test]
    fn imports_pdfs_and_round_trips_annotations() {
        let (directory, workspace) = setup();
        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, Some(3))
            .unwrap();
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

        let hits = index::search(
            &workspace.index_db(),
            "Milch",
            10,
            &SearchFilters::default(),
        )
        .unwrap();
        assert_eq!(hits.len(), 1);

        let daily = workspace.create_daily_note(&notebook.dir).unwrap();
        assert!(daily.path.contains("persoenlich/alltag-ideen/"));
        let again = workspace.create_daily_note(&notebook.dir).unwrap();
        assert_eq!(daily.path, again.path);
    }

    #[test]
    fn stores_images_next_to_a_note_and_resolves_them() {
        let (_directory, workspace) = setup();
        let notebook = workspace.create_notebook("Alltag").unwrap();
        let note = workspace
            .create_personal_note(&notebook.dir, "Skizzen")
            .unwrap();

        let relative = workspace
            .save_note_image(&note.path, &[0x89, b'P', b'N', b'G'], "png")
            .unwrap();

        assert!(relative.contains("/bilder/"));
        assert!(relative.ends_with(".png"));
        let stored = relative
            .rsplit_once('/')
            .map(|(_, name)| format!("bilder/{name}"))
            .unwrap();
        let absolute = workspace.resolve_note_image(&note.path, &stored).unwrap();
        assert!(absolute.is_file());
    }

    #[test]
    fn moves_lectures_and_rewrites_links() {
        let (_directory, workspace) = setup();
        let program = workspace
            .create_program("Informatik", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, Some(1))
            .unwrap();
        let source_course = workspace
            .create_course(&semester.dir, "Lineare Algebra", None)
            .unwrap();
        let target_course = workspace
            .create_course(&semester.dir, "Analysis", None)
            .unwrap();
        let source = workspace
            .create_lecture(&source_course.dir, "Vektoren")
            .unwrap();
        let target = workspace
            .create_lecture(&target_course.dir, "Folgen")
            .unwrap();

        let source_link = relative_note_link(&source.path, &target.path);
        workspace
            .save_note(
                &source.path,
                "Vektoren",
                &format!("Siehe [Folgen]({source_link})."),
                Vec::new(),
                None,
            )
            .unwrap();
        let target_link = relative_note_link(&target.path, &source.path);
        workspace
            .save_note(
                &target.path,
                "Folgen",
                &format!("Zurück zu [Vektoren]({target_link})."),
                Vec::new(),
                None,
            )
            .unwrap();

        workspace
            .create_card(
                &source.path,
                "Was ist eine Basis?",
                "Linear unabhängig.",
                "",
            )
            .unwrap();

        let moved = workspace
            .move_note(&source.path, &target_course.dir)
            .unwrap();

        assert!(
            moved
                .path
                .starts_with(&format!("{}/vorlesungen/", target_course.dir))
        );
        assert_eq!(moved.meta.course, target_course.slug);
        assert_eq!(moved.meta.lecture, Some(2));
        assert_eq!(moved.meta.slug, source.meta.slug);

        let expected = relative_note_link(&moved.path, &target.path);
        assert!(moved.body.contains(&format!("]({expected})")));

        let updated_target = workspace.read_note(&target.path).unwrap();
        let expected_back = relative_note_link(&target.path, &moved.path);
        assert!(updated_target.body.contains(&format!("]({expected_back})")));
        assert!(!updated_target.body.contains(&source_link));

        let info = workspace.scan().unwrap();
        let courses = &info.programs[0].semesters[0].courses;
        let analysis = courses
            .iter()
            .find(|course| course.slug == target_course.slug)
            .unwrap();
        assert_eq!(analysis.lectures.len(), 2);

        let hits = index::search(
            &workspace.index_db(),
            "Folgen",
            10,
            &SearchFilters::default(),
        )
        .unwrap();
        assert!(hits.iter().any(|hit| hit.path == moved.path));

        let old_deck = workspace.read_deck(&source_course.dir).unwrap();
        assert!(old_deck.cards.is_empty());
        let new_deck = workspace.read_deck(&target_course.dir).unwrap();
        assert_eq!(new_deck.cards.len(), 1);
        assert_eq!(new_deck.cards[0].source_note, moved.path);
    }

    #[test]
    fn moves_personal_notes_with_images_and_updates_metadata() {
        let (_directory, workspace) = setup();
        let source = workspace.create_notebook("Alltag").unwrap();
        let target = workspace.create_notebook("Projekte").unwrap();
        let note = workspace
            .create_personal_note(&source.dir, "Skizzen")
            .unwrap();

        workspace
            .save_note_image(&note.path, &[0x89, b'P', b'N', b'G'], "png")
            .unwrap();
        workspace
            .save_note(
                &note.path,
                "Skizzen",
                "![Bild](bilder/skizze.png)",
                Vec::new(),
                None,
            )
            .unwrap();
        // Store the referenced image under the expected sibling path.
        let image_dir = workspace
            .root()
            .join(&note.path)
            .parent()
            .unwrap()
            .join("bilder");
        std::fs::create_dir_all(&image_dir).unwrap();
        std::fs::write(image_dir.join("skizze.png"), [0x89, b'P', b'N', b'G']).unwrap();

        let moved = workspace.move_note(&note.path, &target.dir).unwrap();

        assert!(moved.path.starts_with(&format!("{}/", target.dir)));
        assert!(!moved.path.contains(&format!("{}/", source.dir)));
        assert_eq!(moved.meta.notebook.as_deref(), Some(target.slug.as_str()));
        assert_eq!(moved.meta.area, "persoenlich");
        assert!(moved.body.contains("](bilder/"));

        let image_name = moved
            .body
            .split("](bilder/")
            .nth(1)
            .unwrap()
            .split(')')
            .next()
            .unwrap();
        let copied = workspace
            .root()
            .join(&target.dir)
            .join("bilder")
            .join(image_name);
        assert!(copied.is_file());
    }

    #[test]
    fn rejects_image_paths_outside_the_note_folder() {
        let (_directory, workspace) = setup();
        let notebook = workspace.create_notebook("Alltag").unwrap();
        let note = workspace
            .create_personal_note(&notebook.dir, "Skizzen")
            .unwrap();

        let error = workspace
            .resolve_note_image(&note.path, "../../../../etc/passwd.png")
            .unwrap_err();
        assert!(error.contains("Ungültiger Bildpfad"));
    }
    #[test]
    fn manages_school_programs_with_half_years_and_templates() {
        let (_directory, workspace) = setup();
        let school = workspace
            .create_program_in(
                "schule",
                "Gymnasium Musterstadt",
                "abitur",
                Some(2026),
                None,
                Some("gymnasium".to_string()),
            )
            .unwrap();
        assert!(school.dir.starts_with("schule/"));
        assert_eq!(school.area, "schule");
        assert_eq!(school.school_type.as_deref(), Some("gymnasium"));
        let raw =
            std::fs::read_to_string(workspace.root().join(&school.dir).join("studiengang.md"))
                .unwrap();
        assert!(raw.contains("schema: openstudy/program@2"));
        assert!(raw.contains("area: schule"));
        assert!(raw.contains("school_type: gymnasium"));

        let half = workspace
            .create_semester(&school.dir, "hj1", 2026, Some(11))
            .unwrap();
        assert_eq!(half.term, "hj1");
        assert_eq!(half.title, "1. Halbjahr 2026/27");
        assert_eq!(half.number, Some(11));
        assert!(half.dir.contains("hj1-2026-27"));

        let subject = workspace
            .create_course_with_meta(
                &half.dir,
                "Mathematik",
                Some("Frau Muster".to_string()),
                Some("lk".to_string()),
                Some(5),
            )
            .unwrap();
        assert_eq!(subject.area, "schule");
        assert_eq!(subject.level.as_deref(), Some("lk"));
        assert_eq!(subject.hours, Some(5));

        let lesson = workspace
            .create_lecture_with_template(&subject.dir, "Trigonometrie", Some("math".to_string()))
            .unwrap();
        assert_eq!(lesson.meta.area, "schule");
        assert!(lesson.body.contains("## Formel"));
        assert!(lesson.meta.tags.contains(&"formel".to_string()));
        workspace
            .create_card(&lesson.path, "sin² + cos² = ?", "1", "")
            .unwrap();

        let info = workspace.scan().unwrap();
        assert!(info.programs.is_empty());
        assert_eq!(info.school.len(), 1);
        assert_eq!(info.school[0].semesters[0].courses[0].title, "Mathematik");
        assert_eq!(info.school[0].semesters[0].courses[0].area, "schule");
        assert_eq!(info.note_count, 1);

        let decks = workspace.list_decks().unwrap();
        assert!(
            decks
                .iter()
                .any(|deck| deck.area == "schule" && deck.due == 1)
        );

        workspace
            .add_task(
                &subject.dir,
                "Aufgabenblatt 1",
                Some("2026-09-01".to_string()),
            )
            .unwrap();
        let tasks = workspace.list_tasks().unwrap();
        assert_eq!(tasks.len(), 1);
        assert_eq!(tasks[0].area, "schule");

        // Notes in the school area can be moved to another school subject.
        let second = workspace.create_course(&half.dir, "Physik", None).unwrap();
        let moved = workspace.move_note(&lesson.path, &second.dir).unwrap();
        assert_eq!(moved.meta.area, "schule");
        assert!(moved.path.starts_with(&format!("{}/", second.dir)));

        // The school package keeps its area on export and import.
        let bundle = _directory.path().join("schule.zip");
        let exported = workspace
            .export_package_for_note(&moved.path, bundle.to_str().unwrap())
            .unwrap();
        assert_eq!(exported.kind, "course");
        let other_dir = tempfile::tempdir().unwrap();
        let other = Workspace::open(other_dir.path().to_path_buf()).unwrap();
        let imported = other.import_package(bundle.to_str().unwrap()).unwrap();
        assert!(imported.path.starts_with("schule/"));
        let other_info = other.scan().unwrap();
        assert_eq!(other_info.school.len(), 1);
        assert_eq!(other_info.school[0].semesters.len(), 1);
    }
    #[test]
    fn supports_card_types_history_stats_and_moving() {
        let (_directory, workspace) = setup();
        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, Some(1))
            .unwrap();
        let course = workspace
            .create_course(&semester.dir, "Biologie", None)
            .unwrap();
        let other = workspace
            .create_course(&semester.dir, "Chemie", None)
            .unwrap();
        let note = workspace.create_lecture(&course.dir, "Zelle").unwrap();
        workspace
            .save_note(
                &note.path,
                "Zelle",
                "## Aufbau\n\n| Begriff | Bedeutung |\n| --- | --- |\n| Zellkern | Steuert die Zelle |\n\n- Mitochondrium: Kraftwerk der Zelle\n",
                Vec::new(),
                None,
            )
            .unwrap();

        let suggestions = workspace.suggest_cards(&note.path).unwrap();
        assert!(suggestions.iter().any(|item| item.front == "Zellkern"));
        assert!(suggestions.iter().any(|item| item.front == "Mitochondrium"));

        let cloze = workspace
            .create_card_typed(
                &note.path,
                "cloze",
                "Die {{c1::Zelle}} ist die kleinste Einheit.",
                "",
                "Die {{c1::Zelle}} ist die kleinste Einheit.",
                None,
                Vec::new(),
                false,
                false,
                "",
            )
            .unwrap();
        assert_eq!(cloze.kind, "cloze");
        let occlusion = workspace
            .create_card_typed(
                &note.path,
                "image-occlusion",
                "Beschrifte die Zelle",
                "Zellkern",
                "",
                Some("bilder/zelle.png"),
                vec![CardMask {
                    id: "m1".to_string(),
                    x: 0.1,
                    y: 0.1,
                    w: 0.2,
                    h: 0.2,
                }],
                false,
                false,
                "",
            )
            .unwrap();
        assert_eq!(occlusion.masks.len(), 1);
        let typed = workspace
            .create_card_typed(
                &note.path,
                "basic",
                "Hauptstadt von Frankreich?",
                "Paris",
                "",
                None,
                Vec::new(),
                true,
                true,
                "",
            )
            .unwrap();
        assert!(typed.typed && typed.reversed);

        let invalid = workspace.create_card_typed(
            &note.path,
            "cloze",
            "Ohne Lücke",
            "",
            "",
            None,
            Vec::new(),
            false,
            false,
            "",
        );
        assert!(invalid.is_err());
        let invalid_image = workspace.create_card_typed(
            &note.path,
            "image-occlusion",
            "Bild",
            "Antwort",
            "",
            Some("bilder/zelle.png"),
            Vec::new(),
            false,
            false,
            "",
        );
        assert!(invalid_image.is_err());

        let raw = std::fs::read_to_string(
            workspace
                .root()
                .join(&course.dir)
                .join("karten/karten.json"),
        )
        .unwrap();
        assert!(raw.contains("openstudy/cards@2"));
        assert!(raw.contains("\"kind\": \"cloze\""));

        // Existing fronts are not suggested again.
        workspace
            .create_card(&note.path, "Zellkern", "Steuert", "")
            .unwrap();
        let suggestions = workspace.suggest_cards(&note.path).unwrap();
        assert!(!suggestions.iter().any(|item| item.front == "Zellkern"));

        let first: serde_json::Value = serde_json::from_str(
            r#"{"due":"2099-12-01T08:00:00Z","stability":2.0,"difficulty":4.0,"rating":4}"#,
        )
        .unwrap();
        let second: serde_json::Value = serde_json::from_str(
            r#"{"due":"2099-12-05T08:00:00Z","stability":1.0,"difficulty":6.0,"rating":1}"#,
        )
        .unwrap();
        let today = chrono::Local::now().format("%Y-%m-%d").to_string();
        let reviewed = workspace
            .review_card(
                &course.dir,
                &cloze.id,
                first.clone(),
                &format!("{today}T10:00:00+01:00"),
            )
            .unwrap();
        assert_eq!(reviewed.reviews, 1);
        assert_eq!(reviewed.history.len(), 1);
        assert_eq!(reviewed.history[0].rating, 4);
        workspace
            .review_card(
                &course.dir,
                &cloze.id,
                second,
                &format!("{today}T10:05:00+01:00"),
            )
            .unwrap();
        let undone = workspace.undo_review(&course.dir, &cloze.id).unwrap();
        assert_eq!(undone.reviews, 1);
        assert_eq!(undone.history.len(), 1);
        assert_eq!(undone.fsrs["rating"], 4);
        assert!(
            undone.fsrs["due"]
                .as_str()
                .unwrap()
                .starts_with("2099-12-01")
        );
        assert!(workspace.undo_review(&course.dir, &cloze.id).is_ok());
        assert!(workspace.undo_review(&course.dir, &cloze.id).is_err());

        workspace
            .review_card(
                &course.dir,
                &cloze.id,
                first,
                &format!("{today}T11:00:00+01:00"),
            )
            .unwrap();

        let stats = workspace.card_stats(Some(&course.dir)).unwrap();
        assert_eq!(stats.total, 4);
        assert_eq!(stats.reviews, 1);
        assert_eq!(stats.correct, 1);
        assert!((stats.accuracy - 1.0).abs() < 1e-9);
        assert_eq!(stats.streak_days, 1);
        assert_eq!(stats.forecast.len(), 7);
        assert!(stats.forecast[0].due >= 3);

        let moved = workspace
            .move_card(&course.dir, &typed.id, &other.dir)
            .unwrap();
        assert_eq!(moved.id, typed.id);
        assert_eq!(workspace.read_deck(&course.dir).unwrap().cards.len(), 3);
        assert_eq!(workspace.read_deck(&other.dir).unwrap().cards.len(), 1);

        let paused = workspace
            .suspend_card(&course.dir, &cloze.id, true)
            .unwrap();
        assert!(paused.suspended);
        let deck = workspace
            .list_decks()
            .unwrap()
            .into_iter()
            .find(|entry| entry.dir == course.dir)
            .unwrap();
        assert_eq!(deck.total, 3);
        assert_eq!(deck.due, 2);
    }
    #[test]
    fn manages_events_dashboard_study_plan_and_ics() {
        let (directory, workspace) = setup();
        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, Some(1))
            .unwrap();
        let course = workspace
            .create_course(&semester.dir, "Mathematik", None)
            .unwrap();
        let note = workspace.create_lecture(&course.dir, "Analysis").unwrap();
        workspace
            .create_card(&note.path, "Ableitung von x²?", "2x", "")
            .unwrap();
        let today = chrono::Local::now().date_naive();
        workspace
            .add_task(
                &course.dir,
                "Heute fällig",
                Some(today.format("%Y-%m-%d").to_string()),
            )
            .unwrap();
        workspace
            .add_task(
                &course.dir,
                "Überfällig",
                Some(
                    (today - chrono::Duration::days(2))
                        .format("%Y-%m-%d")
                        .to_string(),
                ),
            )
            .unwrap();

        let exam_date = (today + chrono::Duration::days(5))
            .format("%Y-%m-%d")
            .to_string();
        let event = workspace
            .add_event("Mathe Klausur", &exam_date, "klausur", &course.dir)
            .unwrap();
        assert_eq!(event.kind, "klausur");
        assert!(workspace.add_event("", &exam_date, "test", "").is_err());
        assert!(
            workspace
                .add_event("Falsches Datum", "2026-13-40", "test", "")
                .is_err()
        );

        let events = workspace.list_events().unwrap();
        assert_eq!(events.len(), 1);
        let updated = workspace
            .update_event(
                &event.id,
                "Mathe Klausur 2",
                &exam_date,
                "test",
                &course.dir,
            )
            .unwrap();
        assert_eq!(updated.title, "Mathe Klausur 2");
        assert_eq!(updated.kind, "test");

        let overview = workspace.today_overview().unwrap();
        assert_eq!(overview.due_cards, 1);
        assert_eq!(overview.due_minutes, 2);
        assert_eq!(overview.tasks_today, 1);
        assert_eq!(overview.tasks_overdue, 1);
        assert_eq!(overview.upcoming_events.len(), 1);
        assert!(
            overview
                .recent_notes
                .iter()
                .any(|entry| entry.title == "Analysis")
        );

        let plan = workspace.study_plan(&event.id).unwrap();
        assert_eq!(plan.days_left, 6);
        assert_eq!(plan.total_cards, 1);
        assert_eq!(plan.due_cards, 1);
        assert_eq!(plan.cards_per_day, 1);
        assert_eq!(plan.minutes_per_day, 2);

        let ics_path = directory.path().join("kalender.ics");
        workspace.export_ics(ics_path.to_str().unwrap()).unwrap();
        let raw = std::fs::read_to_string(&ics_path).unwrap();
        assert!(raw.contains("BEGIN:VCALENDAR"));
        assert!(raw.contains("BEGIN:VEVENT"));
        assert!(raw.contains("SUMMARY:Mathe Klausur 2"));
        assert!(raw.contains("DTSTART;VALUE=DATE:"));

        let other_dir = tempfile::tempdir().unwrap();
        let other = Workspace::open(other_dir.path().to_path_buf()).unwrap();
        let added = other.import_ics(ics_path.to_str().unwrap()).unwrap();
        assert_eq!(added, 1);
        assert_eq!(other.list_events().unwrap()[0].title, "Mathe Klausur 2");
        assert_eq!(other.import_ics(ics_path.to_str().unwrap()).unwrap(), 0);

        other
            .delete_event(&other.list_events().unwrap()[0].id)
            .unwrap();
        assert!(other.list_events().unwrap().is_empty());
        assert!(other.delete_event("missing").is_err());
    }
    #[test]
    fn supports_task_metadata_learning_objectives_quiz_and_vocab() {
        let (directory, workspace) = setup();
        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, Some(1))
            .unwrap();
        let course = workspace
            .create_course(&semester.dir, "Mathematik", None)
            .unwrap();
        let note = workspace.create_lecture(&course.dir, "Geometrie").unwrap();
        workspace
            .save_note(
                &note.path,
                "Geometrie",
                "## Lernziele\n\n- [ ] Satz des Pythagoras anwenden\n- [ ] Sinus und Kosinus berechnen\n\n## Satz des Pythagoras\n\nDer **Satz des Pythagoras** lautet a² + b² = c².\n\n## Formel\n\n$$\nA = \\pi r^2\n$$\n",
                Vec::new(),
                None,
            )
            .unwrap();

        workspace
            .add_task_full(
                &course.dir,
                "Übungsblatt 3",
                Some("2026-12-10".to_string()),
                Some("hoch".to_string()),
                vec!["mathe".to_string(), "#klausur".to_string()],
                Some("Geometrie".to_string()),
            )
            .unwrap();
        let tasks = workspace.list_tasks().unwrap();
        let task = tasks
            .iter()
            .find(|task| task.title == "Übungsblatt 3")
            .unwrap();
        assert_eq!(task.due.as_deref(), Some("2026-12-10"));
        assert_eq!(task.priority, "hoch");
        assert_eq!(task.tags, vec!["mathe", "klausur"]);
        assert_eq!(task.link.as_deref(), Some("Geometrie"));
        let raw_task =
            std::fs::read_to_string(workspace.root().join(&course.dir).join("aufgaben.md"))
                .unwrap();
        assert!(raw_task.contains("!hoch"));
        assert!(raw_task.contains("#mathe"));
        assert!(raw_task.contains("[[Geometrie]]"));

        let card = workspace
            .create_card(&note.path, "Satz des Pythagoras", "a² + b² = c²", "")
            .unwrap();
        let progress = workspace.course_progress(&course.dir).unwrap();
        assert_eq!(progress.total, 2);
        assert_eq!(progress.covered, 1);
        assert_eq!(progress.mastered, 0);
        assert_eq!(progress.objectives[0].card_count, 1);
        assert_eq!(progress.objectives[1].card_count, 0);

        let strong: serde_json::Value = serde_json::from_str(
            r#"{"due":"2099-12-01T08:00:00Z","stability":12.0,"difficulty":4.0,"rating":4}"#,
        )
        .unwrap();
        workspace
            .review_card(&course.dir, &card.id, strong, "2026-12-01T10:00:00+01:00")
            .unwrap();
        let progress = workspace.course_progress(&course.dir).unwrap();
        assert_eq!(progress.mastered, 1);

        let suggestions = workspace.suggest_cards(&note.path).unwrap();
        assert!(
            suggestions
                .iter()
                .any(|item| item.front == "Formel: Formel" && item.back.contains("pi"))
        );

        let quiz = workspace.generate_quiz(&note.path).unwrap();
        assert!(quiz.iter().any(|item| item.kind == "cloze"
            && item.answer == "Satz des Pythagoras"
            && item.prompt.contains("_____")));
        assert!(
            quiz.iter()
                .any(|item| item.kind == "short" && item.prompt == "Erkläre: Satz des Pythagoras")
        );
        assert!(!quiz.iter().any(|item| item.prompt.contains("Lernziele")));

        let csv_path = directory.path().join("vokabeln.csv");
        std::fs::write(&csv_path, "der Baum;tree;The tree is green\nHaus;house\n").unwrap();
        let added = workspace
            .import_vocab_csv(&course.dir, csv_path.to_str().unwrap())
            .unwrap();
        assert_eq!(added, 2);
        let deck = workspace.read_deck(&course.dir).unwrap();
        let vocab = deck
            .cards
            .iter()
            .find(|card| card.front == "der Baum")
            .unwrap();
        assert!(vocab.typed && vocab.reversed);
        assert!(vocab.back.contains("Baum") || vocab.back.contains("tree"));
        assert!(vocab.tags.contains(&"vokabel".to_string()));
        assert_eq!(
            workspace
                .import_vocab_csv(&course.dir, csv_path.to_str().unwrap())
                .unwrap(),
            0
        );
    }

    #[test]
    fn supports_timetable_grades_quick_capture_and_imports() {
        let (directory, workspace) = setup();
        let today = chrono::Local::now().format("%Y-%m-%d").to_string();
        let weekday: u8 = chrono::Local::now()
            .format("%u")
            .to_string()
            .parse()
            .unwrap();

        let slot = workspace
            .add_slot(
                weekday,
                "08:00",
                "09:30",
                "Mathematik",
                "Frau Muster",
                "R101",
            )
            .unwrap();
        assert_eq!(slot.start, "08:00");
        assert!(
            workspace
                .add_slot(0, "08:00", "09:00", "X", "", "")
                .is_err()
        );
        assert!(workspace.add_slot(1, "9:00", "08:00", "X", "", "").is_err());
        assert!(workspace.add_slot(1, "08:00", "09:00", "", "", "").is_err());
        workspace
            .add_slot(1, "10:00", "11:30", "Physik", "", "")
            .unwrap();
        let slots = workspace.list_slots().unwrap();
        assert_eq!(slots.len(), 2);
        assert_eq!(slots[0].day, 1);
        let overview = workspace.today_overview().unwrap();
        assert!(
            overview
                .today_slots
                .iter()
                .any(|entry| entry.subject == "Mathematik")
        );
        workspace.delete_slot(&slot.id).unwrap();
        assert_eq!(workspace.list_slots().unwrap().len(), 1);

        workspace
            .add_grade(
                "Klausur 1",
                "klausur",
                Some(2.0),
                None,
                None,
                2.0,
                &today,
                "Mathe",
            )
            .unwrap();
        workspace
            .add_grade(
                "Test",
                "test",
                None,
                Some(45.0),
                Some(60.0),
                1.0,
                &today,
                "Mathe",
            )
            .unwrap();
        workspace
            .add_grade(
                "Mündlich",
                "muendlich",
                Some(1.0),
                None,
                None,
                1.0,
                &today,
                "Mathe",
            )
            .unwrap();
        assert!(
            workspace
                .add_grade("Ungültig", "test", Some(7.0), None, None, 1.0, &today, "")
                .is_err()
        );
        let grades = workspace.list_grades().unwrap();
        assert_eq!(grades.len(), 3);
        let summary = workspace.grade_summary().unwrap();
        assert_eq!(summary.count, 3);
        assert!((summary.average.unwrap() - 1.75).abs() < 1e-9);
        assert!((summary.total_weight - 4.0).abs() < 1e-9);
        workspace.delete_grade(&grades[0].id).unwrap();
        assert_eq!(workspace.list_grades().unwrap().len(), 2);

        let first = workspace.quick_capture("Erste Idee").unwrap();
        assert!(first.path.starts_with("persoenlich/"));
        let second = workspace.quick_capture("Zweite Idee").unwrap();
        assert_eq!(first.path, second.path);
        assert!(second.body.contains("Erste Idee"));
        assert!(second.body.contains("Zweite Idee"));
        assert!(workspace.quick_capture("   ").is_err());

        // Build an Anki APKG archive with one notes table.
        let db_path = directory.path().join("anki.sqlite");
        {
            let connection = rusqlite::Connection::open(&db_path).unwrap();
            connection
                .execute_batch("CREATE TABLE notes (flds TEXT);")
                .unwrap();
            connection
                .execute(
                    "INSERT INTO notes (flds) VALUES (?1), (?2)",
                    rusqlite::params![
                        "Hauptstadt von Frankreich?\u{1f}<b>Paris</b>",
                        "Hauptstadt von Italien?\u{1f}<div>Rom</div>"
                    ],
                )
                .unwrap();
        }
        let apkg_path = directory.path().join("deck.apkg");
        {
            let file = std::fs::File::create(&apkg_path).unwrap();
            let mut writer = zip::ZipWriter::new(file);
            writer
                .start_file("collection.anki2", SimpleFileOptions::default())
                .unwrap();
            let mut db_file = std::fs::File::open(&db_path).unwrap();
            std::io::copy(&mut db_file, &mut writer).unwrap();
            writer.finish().unwrap();
        }
        let program = workspace
            .create_program("Test", "bachelor", Some(2026), None)
            .unwrap();
        let semester = workspace
            .create_semester(&program.dir, "wise", 2026, Some(1))
            .unwrap();
        let course = workspace
            .create_course(&semester.dir, "Geografie", None)
            .unwrap();
        let added = workspace
            .import_anki(&course.dir, apkg_path.to_str().unwrap())
            .unwrap();
        assert_eq!(added, 2);
        let deck = workspace.read_deck(&course.dir).unwrap();
        assert_eq!(deck.cards.len(), 2);
        let paris = deck
            .cards
            .iter()
            .find(|card| card.front.contains("Frankreich"))
            .unwrap();
        assert_eq!(paris.front, "Hauptstadt von Frankreich?");
        assert_eq!(paris.back, "Paris");
        assert!(paris.tags.contains(&"anki".to_string()));
        assert_eq!(
            workspace
                .import_anki(&course.dir, apkg_path.to_str().unwrap())
                .unwrap(),
            0
        );

        // Markdown folder import creates one lecture per note.
        let source_dir = directory.path().join("obsidian-export");
        std::fs::create_dir_all(&source_dir).unwrap();
        std::fs::write(
            source_dir.join("algebra.md"),
            "---\ntitle: Algebra\n---\n\nSatz und Definition.",
        )
        .unwrap();
        std::fs::write(source_dir.join("analysis.md"), "Grenzwerte und Stetigkeit.").unwrap();
        let imported = workspace
            .import_markdown_folder(&course.dir, source_dir.to_str().unwrap())
            .unwrap();
        assert_eq!(imported, 2);
        let info = workspace.scan().unwrap();
        let lectures = &info.programs[0].semesters[0].courses[0].lectures;
        assert_eq!(lectures.len(), 2);
        let algebra = lectures
            .iter()
            .find(|lecture| lecture.title == "Algebra")
            .unwrap();
        let note = workspace.read_note(&algebra.note_path).unwrap();
        assert!(note.body.contains("Satz und Definition"));
    }

    #[test]
    fn supports_git_initialization_commit_push_and_status() {
        let (directory, workspace) = setup();
        assert!(!workspace.git_status().unwrap().is_repo);
        assert!(workspace.git_commit("Ohne Repo").is_err());

        let status = workspace.git_init().unwrap();
        assert!(status.is_repo);
        let root = workspace.root().to_path_buf();
        for (key, value) in [
            ("user.email", "test@example.invalid"),
            ("user.name", "OpenStudy Test"),
        ] {
            let output = std::process::Command::new("git")
                .args(["config", key, value])
                .current_dir(&root)
                .output()
                .unwrap();
            assert!(output.status.success());
        }

        workspace.quick_capture("Git-Testnotiz").unwrap();
        workspace
            .add_event("Git-Klausur", "2026-12-20", "klausur", "")
            .unwrap();
        let status = workspace.git_status().unwrap();
        assert!(!status.changes.is_empty());
        assert!(
            !status
                .changes
                .iter()
                .any(|line| line.contains(".openstudy"))
        );

        let committed = workspace.git_commit("Notizen sichern").unwrap();
        assert!(committed.changes.is_empty());
        assert!(committed.last_commit.contains("Notizen sichern"));

        let remote_dir = directory.path().join("remote.git");
        let init = std::process::Command::new("git")
            .args(["init", "--bare"])
            .arg(&remote_dir)
            .output()
            .unwrap();
        assert!(init.status.success());
        assert!(workspace.git_set_remote("-ungueltig").is_err());
        let status = workspace
            .git_set_remote(remote_dir.to_str().unwrap())
            .unwrap();
        assert_eq!(status.remote, remote_dir.to_string_lossy());
        let pushed = workspace.git_push().unwrap();
        assert_eq!(pushed.ahead, 0);
        assert_eq!(pushed.behind, 0);
        let pulled = workspace.git_pull().unwrap();
        assert_eq!(pulled.ahead, 0);
    }

    #[test]
    fn supports_encrypted_webdav_sync_with_conflict_detection() {
        use std::net::TcpListener;
        use std::sync::atomic::{AtomicBool, Ordering};
        use std::sync::{Arc, Mutex};

        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        listener.set_nonblocking(true).unwrap();
        let stored: Arc<Mutex<Option<Vec<u8>>>> = Arc::new(Mutex::new(None));
        let stop = Arc::new(AtomicBool::new(false));
        let stored_server = Arc::clone(&stored);
        let stop_server = Arc::clone(&stop);

        let handle = std::thread::spawn(move || {
            fn respond(stream: &mut std::net::TcpStream, status: &str, body: &[u8]) {
                use std::io::Write;
                let header = format!(
                    "HTTP/1.1 {status}\r\nContent-Type: application/octet-stream\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    body.len()
                );
                let _ = stream.write_all(header.as_bytes());
                let _ = stream.write_all(body);
            }
            while !stop_server.load(Ordering::Relaxed) {
                match listener.accept() {
                    Ok((mut stream, _)) => {
                        use std::io::{Read, Write};
                        let _ =
                            stream.set_read_timeout(Some(std::time::Duration::from_millis(500)));
                        let mut buffer = Vec::new();
                        let mut chunk = [0u8; 4096];
                        let mut header_end = None;
                        loop {
                            match stream.read(&mut chunk) {
                                Ok(0) => break,
                                Ok(count) => {
                                    buffer.extend_from_slice(&chunk[..count]);
                                    if header_end.is_none() {
                                        if let Some(position) = buffer
                                            .windows(4)
                                            .position(|window| window == b"\r\n\r\n")
                                        {
                                            header_end = Some(position + 4);
                                        }
                                    }
                                    if let Some(end) = header_end {
                                        let header_text =
                                            String::from_utf8_lossy(&buffer[..end]).to_lowercase();
                                        let length = header_text
                                            .lines()
                                            .find_map(|line| line.strip_prefix("content-length:"))
                                            .and_then(|value| value.trim().parse::<usize>().ok())
                                            .unwrap_or(0);
                                        if buffer.len() >= end + length {
                                            break;
                                        }
                                    }
                                }
                                Err(_) => break,
                            }
                        }
                        let Some(end) = header_end else { continue };
                        let header_text = String::from_utf8_lossy(&buffer[..end]).to_string();
                        let method = header_text
                            .lines()
                            .next()
                            .and_then(|line| line.split_whitespace().next())
                            .unwrap_or("")
                            .to_string();
                        let body = buffer.get(end..).unwrap_or(&[]).to_vec();
                        if method == "PUT" {
                            *stored_server.lock().unwrap() = Some(body);
                            respond(&mut stream, "201 Created", b"");
                        } else if method == "GET" {
                            let data = stored_server.lock().unwrap().clone();
                            match data {
                                Some(data) => respond(&mut stream, "200 OK", &data),
                                None => respond(&mut stream, "404 Not Found", b""),
                            }
                        } else {
                            respond(&mut stream, "405 Method Not Allowed", b"");
                        }
                    }
                    Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                        std::thread::sleep(std::time::Duration::from_millis(5));
                    }
                    Err(_) => break,
                }
            }
        });
        let url = format!("http://{address}/openstudy.osync");
        let passphrase = "geheime-passphrase";

        let (_directory, workspace) = setup();
        workspace
            .quick_capture("Geheime Nachricht für den Sync")
            .unwrap();
        let initial = workspace.sync_status(&url, "", "", passphrase).unwrap();
        assert!(!initial.remote_exists);
        assert!(initial.local_changed);
        assert!(!initial.conflict);

        let uploaded = workspace.sync_upload(&url, "", "", passphrase).unwrap();
        assert!(uploaded.remote_exists);
        assert!(!uploaded.local_changed);
        assert!(!uploaded.conflict);
        assert!(uploaded.last_sync_at.ends_with('Z') || !uploaded.last_sync_at.is_empty());
        let remote_bytes = stored.lock().unwrap().clone().unwrap();
        assert!(
            !remote_bytes
                .windows(16)
                .any(|window| window == b"Geheime Nachricht")
        );

        let after = workspace.sync_status(&url, "", "", passphrase).unwrap();
        assert!(!after.local_changed);
        assert!(!after.remote_changed);
        assert!(!after.conflict);
        assert!(
            workspace
                .sync_status(&url, "", "", "falsche-passphrase")
                .is_err()
        );

        // A second workspace with its own data detects a conflict.
        let second_dir = tempfile::tempdir().unwrap();
        let second = Workspace::open(second_dir.path().to_path_buf()).unwrap();
        second.quick_capture("Andere lokale Notiz").unwrap();
        let conflict = second.sync_status(&url, "", "", passphrase).unwrap();
        assert!(conflict.remote_exists);
        assert!(conflict.local_changed);
        assert!(conflict.remote_changed);
        assert!(conflict.conflict);

        let target_dir = tempfile::tempdir().unwrap();
        let target = target_dir.path().join("restored");
        let restored_path = second
            .sync_download(&url, "", "", passphrase, target.to_str().unwrap())
            .unwrap();
        let restored = Workspace::open(PathBuf::from(&restored_path)).unwrap();
        let info = restored.scan().unwrap();
        let note = info
            .notebooks
            .iter()
            .flat_map(|notebook| notebook.notes.iter())
            .find(|note| note.title == "Schnellerfassung")
            .expect("restored note");
        let content = restored.read_note(&note.path).unwrap();
        assert!(content.body.contains("Geheime Nachricht für den Sync"));
        assert!(
            Path::new(&restored_path)
                .join(".openstudy/sync-state.json")
                .is_file()
        );

        stop.store(true, Ordering::Relaxed);
        handle.join().unwrap();
    }
}

fn strip_html(value: &str) -> String {
    let mut result = String::new();
    let mut in_tag = false;
    for character in value.chars() {
        match character {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => result.push(character),
            _ => {}
        }
    }
    result
        .replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .trim()
        .to_string()
}

fn ics_escape(value: &str) -> String {
    value
        .replace('\\', "\\\\")
        .replace(';', "\\;")
        .replace(',', "\\,")
        .replace('\n', "\\n")
}
