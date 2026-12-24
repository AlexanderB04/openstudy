import { invoke } from "@tauri-apps/api/core";

export type LectureNode = {
  dir: string;
  title: string;
  slug: string;
  notePath: string;
  order: number;
  updated: string | null;
};

export type Area = "studium" | "schule" | "persoenlich";

export type CourseNode = {
  dir: string;
  title: string;
  slug: string;
  area: string;
  level: string | null;
  hours: number | null;
  lecturer: string | null;
  credits: number | null;
  color: string | null;
  order: number;
  lectures: LectureNode[];
};

export type SemesterNode = {
  dir: string;
  title: string;
  slug: string;
  program: string;
  term: string;
  year: number;
  number: number | null;
  order: number;
  courses: CourseNode[];
};

export type ProgramNode = {
  dir: string;
  title: string;
  slug: string;
  degree: string;
  area: string;
  schoolType: string | null;
  start: number;
  color: string;
  order: number;
  semesters: SemesterNode[];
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
  color: string;
  order: number;
  notes: NoteSummary[];
};

export type WorkspaceInfo = {
  path: string;
  programs: ProgramNode[];
  school: ProgramNode[];
  notebooks: NotebookNode[];
  noteCount: number;
};

export type NoteMeta = {
  schema: string;
  title: string;
  slug: string;
  area: string;
  notebook: string | null;
  program: string;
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
  program: string;
  semester: string;
  course: string;
  tags: string[];
  updated: string;
};

export type NoteRef = {
  path: string;
  title: string;
};

export type TrashItem = {
  id: string;
  originalPath: string;
  name: string;
  kind: string;
  deletedAt: string;
  legacy: boolean;
};

export type BackupEntry = {
  id: string;
  originalPath: string;
  name: string;
  createdAt: string;
  reason: string;
  size: number;
};

export type SearchFilters = {
  program?: string | null;
  semester?: string | null;
  course?: string | null;
  tag?: string | null;
};

export type PdfInfo = {
  relativePath: string;
  absolutePath: string;
  name: string;
  size: number;
};

export type PdfRect = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type Highlight = {
  id: string;
  page: number;
  rects: PdfRect[];
  color: string;
  text: string;
  comment: string;
  created: string;
  updated: string;
};

export type InkPoint = {
  x: number;
  y: number;
};

export type InkStroke = {
  id: string;
  page: number;
  color: string;
  width: number;
  points: InkPoint[];
};

export type AnnotationFile = {
  schema: string;
  file: string;
  pageCount: number;
  highlights: Highlight[];
  ink: InkStroke[];
};

export type CardMask = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type ReviewEvent = {
  at: string;
  rating: number;
  fsrsBefore: Record<string, unknown>;
};

export type Flashcard = {
  id: string;
  kind: string;
  front: string;
  back: string;
  cloze: string;
  image?: string | null;
  masks: CardMask[];
  reversed: boolean;
  typed: boolean;
  suspended: boolean;
  tags: string[];
  sourceNote: string;
  sourceText: string;
  created: string;
  updated: string;
  reviews: number;
  lastReview: string | null;
  fsrs: Record<string, unknown>;
  history: ReviewEvent[];
};

export type DayStat = {
  date: string;
  reviews: number;
  correct: number;
};

export type ForecastDay = {
  date: string;
  due: number;
};

export type CardStats = {
  total: number;
  due: number;
  newCards: number;
  suspended: number;
  reviews: number;
  correct: number;
  accuracy: number;
  streakDays: number;
  history: DayStat[];
  forecast: ForecastDay[];
};

export type FlashcardDeck = {
  schema: string;
  cards: Flashcard[];
};

export type DeckSummary = {
  dir: string;
  title: string;
  area: string;
  total: number;
  due: number;
};

export type CardSuggestion = {
  front: string;
  back: string;
};

export type PackageResult = {
  path: string;
  title: string;
  kind: string;
};

export type TaskItem = {
  id: string;
  file: string;
  line: number;
  title: string;
  done: boolean;
  due: string | null;
  priority: string;
  tags: string[];
  link: string | null;
  context: string;
  area: string;
};

export type LearningObjective = {
  text: string;
  notePath: string;
  noteTitle: string;
  cardCount: number;
  masteredCount: number;
  dueCount: number;
};

export type CourseProgress = {
  total: number;
  covered: number;
  mastered: number;
  objectives: LearningObjective[];
};

export type QuizQuestion = {
  id: string;
  kind: string;
  prompt: string;
  answer: string;
  hint: string | null;
};

export type AppEvent = {
  id: string;
  title: string;
  date: string;
  kind: string;
  course: string;
  created: string;
  updated: string;
};

export type RecentNote = {
  path: string;
  title: string;
  updated: string | null;
};

export type TimetableSlot = {
  id: string;
  day: number;
  start: string;
  end: string;
  subject: string;
  teacher: string;
  room: string;
  created: string;
  updated: string;
};

export type GradeEntry = {
  id: string;
  title: string;
  kind: string;
  grade: number | null;
  points: number | null;
  maxPoints: number | null;
  weight: number;
  date: string;
  course: string;
  created: string;
  updated: string;
};

export type GradeSummary = {
  average: number | null;
  totalWeight: number;
  count: number;
};

export type SyncStatus = {
  localHash: string;
  remoteHash: string;
  lastSyncedHash: string;
  localChanged: boolean;
  remoteChanged: boolean;
  conflict: boolean;
  remoteExists: boolean;
  lastSyncAt: string;
};

export type GitStatus = {
  isRepo: boolean;
  branch: string;
  remote: string;
  changes: string[];
  ahead: number;
  behind: number;
  lastCommit: string;
};

export type TodayOverview = {
  dueCards: number;
  dueMinutes: number;
  tasksToday: number;
  tasksOverdue: number;
  upcomingEvents: AppEvent[];
  recentNotes: RecentNote[];
  todaySlots: TimetableSlot[];
};

export type StudyPlan = {
  eventId: string;
  title: string;
  date: string;
  daysLeft: number;
  totalCards: number;
  dueCards: number;
  cardsPerDay: number;
  minutesPerDay: number;
};

export type BibliographyEntry = {
  id: string;
  key: string;
  title: string;
  author: string;
  year: string;
  url: string;
};

export const api = {
  workspaceInfo: () => invoke<WorkspaceInfo>("workspace_info"),

  setWorkspace: (path: string) =>
    invoke<WorkspaceInfo>("set_workspace", { path }),

  createSemester: (
    programDir: string,
    term: string,
    year: number,
    number: number | null,
  ) =>
    invoke<SemesterNode>("create_semester", {
      programDir,
      term,
      year,
      number,
    }),

  createProgram: (
    title: string,
    degree: string,
    start: number | null,
    color?: string,
    area?: "studium" | "schule",
    schoolType?: string | null,
  ) =>
    invoke<ProgramNode>("create_program", {
      title,
      degree,
      start,
      color: color ?? null,
      area: area ?? "studium",
      schoolType: schoolType ?? null,
    }),

  reorderPrograms: (dirs: string[]) =>
    invoke<void>("reorder_programs", { dirs }),

  reorderSemesters: (programDir: string, dirs: string[]) =>
    invoke<void>("reorder_semesters", { programDir, dirs }),

  updateProgram: (
    programDir: string,
    title: string,
    degree: string,
    start: number,
    color?: string,
    schoolType?: string | null,
  ) =>
    invoke<void>("update_program", {
      programDir,
      title,
      degree,
      start,
      color: color ?? null,
      schoolType: schoolType ?? null,
    }),

  updateSemester: (
    semesterDir: string,
    term: string,
    year: number,
    number: number | null,
  ) =>
    invoke<void>("update_semester", {
      semesterDir,
      term,
      year,
      number,
    }),

  updateCourse: (
    courseDir: string,
    title: string,
    lecturer: string | null,
    credits: number | null,
    color: string | null,
    level?: string | null,
    hours?: number | null,
  ) =>
    invoke<void>("update_course", {
      courseDir,
      title,
      lecturer,
      credits,
      color,
      level: level ?? null,
      hours: hours ?? null,
    }),

  updateNotebook: (
    notebookDir: string,
    title: string,
    color: string | null,
  ) =>
    invoke<void>("update_notebook", { notebookDir, title, color }),

  reorderCourses: (semesterDir: string, dirs: string[]) =>
    invoke<void>("reorder_courses", { semesterDir, dirs }),

  reorderLectures: (courseDir: string, dirs: string[]) =>
    invoke<void>("reorder_lectures", { courseDir, dirs }),

  createCourse: (
    semesterDir: string,
    title: string,
    lecturer?: string,
    level?: string | null,
    hours?: number | null,
  ) =>
    invoke<CourseNode>("create_course", {
      semesterDir,
      title,
      lecturer: lecturer?.trim() ? lecturer.trim() : null,
      level: level ?? null,
      hours: hours ?? null,
    }),

  createLecture: (courseDir: string, title: string, template?: string | null) =>
    invoke<Note>("create_lecture", {
      courseDir,
      title,
      template: template ?? null,
    }),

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

  moveNote: (notePath: string, targetDir: string) =>
    invoke<Note>("move_note", { notePath, targetDir }),

  deleteEntry: (path: string) => invoke<void>("delete_entry", { path }),

  listTrash: () => invoke<TrashItem[]>("list_trash"),

  restoreTrash: (id: string) => invoke<string>("restore_trash", { id }),

  purgeTrash: (id: string) => invoke<void>("purge_trash", { id }),

  emptyTrash: () => invoke<void>("empty_trash"),

  listBackups: (limit = 50) =>
    invoke<BackupEntry[]>("list_backups", { limit }),

  restoreBackup: (id: string) =>
    invoke<string>("restore_backup", { id }),

  exportWorkspace: (target: string) =>
    invoke<string>("export_workspace", { target }),

  restoreWorkspace: (source: string, target: string) =>
    invoke<string>("restore_workspace", { source, target }),

  searchNotes: (query: string, limit = 20, filters?: SearchFilters) =>
    invoke<SearchHit[]>("search_notes", { query, limit, filters: filters ?? null }),

  listTags: () => invoke<string[]>("list_tags"),

  backlinks: (path: string) => invoke<NoteRef[]>("backlinks", { path }),

  pdfInfo: (notePath: string) =>
    invoke<PdfInfo | null>("pdf_info", { notePath }),

  importPdf: (notePath: string, source: string) =>
    invoke<PdfInfo>("import_pdf", { notePath, source }),

  readAnnotations: (notePath: string) =>
    invoke<AnnotationFile>("read_annotations", { notePath }),

  saveAnnotations: (args: {
    notePath: string;
    pageCount: number;
    highlights: Highlight[];
    ink: InkStroke[];
  }) => invoke<void>("save_annotations", args),

  createCard: (
    notePath: string,
    front: string,
    back: string,
    sourceText?: string,
  ) =>
    invoke<Flashcard>("create_card", {
      notePath,
      front,
      back,
      sourceText: sourceText ?? null,
    }),

  readDeck: (deckDir: string) =>
    invoke<FlashcardDeck>("read_deck", { deckDir }),

  listDecks: () => invoke<DeckSummary[]>("list_decks"),

  createCardTyped: (
    notePath: string,
    args: {
      kind?: string;
      front: string;
      back?: string;
      cloze?: string;
      image?: string | null;
      masks?: CardMask[];
      reversed?: boolean;
      typed?: boolean;
      sourceText?: string;
    },
  ) =>
    invoke<Flashcard>("create_card_typed", {
      notePath,
      kind: args.kind ?? "basic",
      front: args.front,
      back: args.back ?? "",
      cloze: args.cloze ?? "",
      image: args.image ?? null,
      masks: args.masks ?? [],
      reversed: args.reversed ?? false,
      typed: args.typed ?? false,
      sourceText: args.sourceText ?? "",
    }),

  saveCard: (
    deckDir: string,
    cardId: string,
    front: string,
    back: string,
    tags: string[],
  ) =>
    invoke<Flashcard>("save_card", {
      deckDir,
      cardId,
      front,
      back,
      tags,
    }),

  saveCardFull: (
    deckDir: string,
    cardId: string,
    args: {
      kind: string;
      front: string;
      back: string;
      cloze?: string;
      image?: string | null;
      masks?: CardMask[];
      reversed?: boolean;
      typed?: boolean;
      suspended?: boolean;
      tags: string[];
    },
  ) =>
    invoke<Flashcard>("save_card_full", {
      deckDir,
      cardId,
      kind: args.kind,
      front: args.front,
      back: args.back,
      cloze: args.cloze ?? "",
      image: args.image ?? null,
      masks: args.masks ?? [],
      reversed: args.reversed ?? false,
      typed: args.typed ?? false,
      suspended: args.suspended ?? false,
      tags: args.tags,
    }),

  reviewCard: (
    deckDir: string,
    cardId: string,
    fsrs: Record<string, unknown>,
    reviewedAt: string,
  ) =>
    invoke<Flashcard>("review_card", {
      deckDir,
      cardId,
      fsrs,
      reviewedAt,
    }),

  deleteCard: (deckDir: string, cardId: string) =>
    invoke<void>("delete_card", { deckDir, cardId }),

  moveCard: (deckDir: string, cardId: string, targetDeck: string) =>
    invoke<Flashcard>("move_card", { deckDir, cardId, targetDeck }),

  suspendCard: (deckDir: string, cardId: string, suspended: boolean) =>
    invoke<Flashcard>("suspend_card", { deckDir, cardId, suspended }),

  undoReview: (deckDir: string, cardId: string) =>
    invoke<Flashcard>("undo_review", { deckDir, cardId }),

  cardStats: (scope?: string | null) =>
    invoke<CardStats>("card_stats", { scope: scope ?? null }),

  suggestCards: (notePath: string) =>
    invoke<CardSuggestion[]>("suggest_cards", { notePath }),

  exportNoteMarkdown: (notePath: string, target: string) =>
    invoke<string>("export_note_markdown", { notePath, target }),

  exportPackage: (notePath: string, target: string) =>
    invoke<PackageResult>("export_package", { notePath, target }),

  importPackage: (source: string) =>
    invoke<PackageResult>("import_package", { source }),

  saveExportBytes: (target: string, bytes: number[]) =>
    invoke<void>("save_export_bytes", { target, bytes }),

  readImageDataUrl: (path: string) =>
    invoke<string>("read_image_data_url", { path }),

  readNoteImage: (notePath: string, src: string) =>
    invoke<string>("read_note_image", { notePath, src }),

  saveNoteImage: (
    notePath: string,
    bytes: number[],
    extension: string,
  ) => invoke<string>("save_note_image", { notePath, bytes, extension }),

  listTasks: () => invoke<TaskItem[]>("list_tasks"),

  toggleTask: (filePath: string, line: number, done: boolean) =>
    invoke<void>("toggle_task", { filePath, line, done }),

  addTask: (
    deckDir: string,
    title: string,
    due: string | null,
    priority?: string,
    tags?: string[],
    link?: string | null,
  ) =>
    invoke<TaskItem>("add_task", {
      deckDir,
      title,
      due,
      priority: priority ?? null,
      tags: tags ?? [],
      link: link ?? null,
    }),

  listBibliography: () =>
    invoke<BibliographyEntry[]>("list_bibliography"),

  addBibliographyEntry: (
    title: string,
    author: string,
    year: string,
    url: string,
  ) =>
    invoke<BibliographyEntry>("add_bibliography_entry", {
      title,
      author,
      year,
      url,
    }),

  deleteBibliographyEntry: (id: string) =>
    invoke<void>("delete_bibliography_entry", { id }),

  importBibtex: (source: string) =>
    invoke<number>("import_bibtex", { source }),

  listEvents: () => invoke<AppEvent[]>("list_events"),

  addEvent: (title: string, date: string, kind?: string, course?: string | null) =>
    invoke<AppEvent>("add_event", {
      title,
      date,
      kind: kind ?? "sonstiges",
      course: course ?? null,
    }),

  updateEvent: (
    id: string,
    title: string,
    date: string,
    kind?: string,
    course?: string | null,
  ) =>
    invoke<AppEvent>("update_event", {
      id,
      title,
      date,
      kind: kind ?? "sonstiges",
      course: course ?? null,
    }),

  deleteEvent: (id: string) => invoke<void>("delete_event", { id }),

  todayOverview: () => invoke<TodayOverview>("today_overview"),

  studyPlan: (eventId: string) =>
    invoke<StudyPlan>("study_plan", { eventId }),

  exportIcs: (target: string) => invoke<string>("export_ics", { target }),

  importIcs: (source: string) => invoke<number>("import_ics", { source }),

  courseProgress: (courseDir: string) =>
    invoke<CourseProgress>("course_progress", { courseDir }),

  generateQuiz: (notePath: string) =>
    invoke<QuizQuestion[]>("generate_quiz", { notePath }),

  importVocabCsv: (deckDir: string, source: string) =>
    invoke<number>("import_vocab_csv", { deckDir, source }),

  listSlots: () => invoke<TimetableSlot[]>("list_slots"),

  addSlot: (
    day: number,
    start: string,
    end: string,
    subject: string,
    teacher?: string | null,
    room?: string | null,
  ) =>
    invoke<TimetableSlot>("add_slot", {
      day,
      start,
      end,
      subject,
      teacher: teacher ?? null,
      room: room ?? null,
    }),

  deleteSlot: (id: string) => invoke<void>("delete_slot", { id }),

  listGrades: () => invoke<GradeEntry[]>("list_grades"),

  addGrade: (args: {
    title: string;
    kind?: string;
    grade?: number | null;
    points?: number | null;
    maxPoints?: number | null;
    weight?: number | null;
    date?: string | null;
    course?: string | null;
  }) =>
    invoke<GradeEntry>("add_grade", {
      title: args.title,
      kind: args.kind ?? "sonstiges",
      grade: args.grade ?? null,
      points: args.points ?? null,
      maxPoints: args.maxPoints ?? null,
      weight: args.weight ?? null,
      date: args.date ?? null,
      course: args.course ?? null,
    }),

  deleteGrade: (id: string) => invoke<void>("delete_grade", { id }),

  gradeSummary: () => invoke<GradeSummary>("grade_summary"),

  quickCapture: (text: string) => invoke<Note>("quick_capture", { text }),

  importAnki: (deckDir: string, source: string) =>
    invoke<number>("import_anki", { deckDir, source }),

  importMarkdownFolder: (courseDir: string, sourceDir: string) =>
    invoke<number>("import_markdown_folder", { courseDir, sourceDir }),

  gitStatus: () => invoke<GitStatus>("git_status"),

  gitInit: () => invoke<GitStatus>("git_init"),

  gitSetRemote: (url: string) =>
    invoke<GitStatus>("git_set_remote", { url }),

  gitCommit: (message: string) =>
    invoke<GitStatus>("git_commit", { message }),

  gitPull: () => invoke<GitStatus>("git_pull"),

  gitPush: () => invoke<GitStatus>("git_push"),

  ocrImage: (source: string) => invoke<string>("ocr_image", { source }),

  syncStatus: (
    url: string,
    username: string,
    password: string,
    passphrase: string,
  ) =>
    invoke<SyncStatus>("sync_status", { url, username, password, passphrase }),

  syncUpload: (
    url: string,
    username: string,
    password: string,
    passphrase: string,
  ) =>
    invoke<SyncStatus>("sync_upload", { url, username, password, passphrase }),

  syncDownload: (
    url: string,
    username: string,
    password: string,
    passphrase: string,
    target: string,
  ) =>
    invoke<string>("sync_download", {
      url,
      username,
      password,
      passphrase,
      target,
    }),

  aiSuggestCards: (notePath: string, endpoint: string, model: string, count = 5) =>
    invoke<CardSuggestion[]>("ai_suggest_cards", {
      notePath,
      endpoint,
      model,
      count,
    }),
};
