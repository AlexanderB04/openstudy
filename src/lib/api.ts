import { invoke } from "@tauri-apps/api/core";

export type LectureNode = {
  dir: string;
  title: string;
  slug: string;
  notePath: string;
  updated: string | null;
};

export type CourseNode = {
  dir: string;
  title: string;
  slug: string;
  lectures: LectureNode[];
};

export type SemesterNode = {
  dir: string;
  title: string;
  slug: string;
  courses: CourseNode[];
};

export type NoteSummary = {
  path: string;
  title: string;
  slug: string;
  updated: string | null;
};

export type NotebookNode = {
  dir: string;
  title: string;
  slug: string;
  notes: NoteSummary[];
};

export type WorkspaceInfo = {
  path: string;
  semesters: SemesterNode[];
  notebooks: NotebookNode[];
  noteCount: number;
};

export type NoteMeta = {
  schema: string;
  title: string;
  slug: string;
  area: string;
  notebook: string | null;
  course: string;
  semester: string;
  lecture: number | null;
  tags: string[];
  created: string;
  updated: string;
};

export type Note = {
  path: string;
  meta: NoteMeta;
  body: string;
};

export type SaveOutcome = {
  conflict: boolean;
  note: Note | null;
};

export type SearchHit = {
  path: string;
  title: string;
  snippet: string;
};

export type NoteRef = {
  path: string;
  title: string;
};

export const api = {
  workspaceInfo: () => invoke<WorkspaceInfo>("workspace_info"),

  setWorkspace: (path: string) =>
    invoke<WorkspaceInfo>("set_workspace", { path }),

  createSemester: (title: string) =>
    invoke<SemesterNode>("create_semester", {
      title,
      start: null,
      end: null,
    }),

  createCourse: (semesterDir: string, title: string, lecturer?: string) =>
    invoke<CourseNode>("create_course", {
      semesterDir,
      title,
      lecturer: lecturer?.trim() ? lecturer.trim() : null,
    }),

  createLecture: (courseDir: string, title: string) =>
    invoke<Note>("create_lecture", { courseDir, title }),

  createNotebook: (title: string) =>
    invoke<NotebookNode>("create_notebook", { title }),

  createPersonalNote: (notebookDir: string, title: string) =>
    invoke<Note>("create_personal_note", { notebookDir, title }),

  createDailyNote: (notebookDir: string) =>
    invoke<Note>("create_daily_note", { notebookDir }),

  readNote: (path: string) => invoke<Note>("read_note", { path }),

  saveNote: (args: {
    path: string;
    title: string;
    body: string;
    tags: string[];
    expectedUpdated: string | null;
  }) => invoke<SaveOutcome>("save_note", args),

  deleteEntry: (path: string) => invoke<void>("delete_entry", { path }),

  searchNotes: (query: string, limit = 20) =>
    invoke<SearchHit[]>("search_notes", { query, limit }),

  backlinks: (path: string) => invoke<NoteRef[]>("backlinks", { path }),
};
