import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { useTranslation } from "react-i18next";
import { BibliographyPage } from "./components/BibliographyPage";
import { CalendarPage } from "./components/CalendarPage";
import { CardsPage } from "./components/CardsPage";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { CourseDialog, NotebookDialog } from "./components/CourseDialogs";
import { CreateDialog } from "./components/CreateDialog";
import { MoveNoteDialog } from "./components/MoveNoteDialog";
import { NotesLanding } from "./components/NotesLanding";
import { OrderDialog } from "./components/OrderDialog";
import { PlaceholderView } from "./components/PlaceholderView";
import { ProgressPage } from "./components/ProgressPage";
import { QuickCaptureModal } from "./components/QuickCaptureModal";
import { RoadmapPage } from "./components/RoadmapPage";
import { SearchDialog } from "./components/SearchDialog";
import { SettingsPage } from "./components/SettingsPage";
import { Sidebar } from "./components/Sidebar";
import {
  ProgramDialog,
  SemesterDialog,
} from "./components/StudyDialogs";
import { TasksPage } from "./components/TasksPage";
import { TodayPage } from "./components/TodayPage";
import { TopBar } from "./components/TopBar";
import { Welcome } from "./components/Welcome";
import { useWorkspace } from "./hooks/useWorkspace";
import { loadAppInfo, type AppInfo } from "./lib/appInfo";
import type { CourseNode, NotebookNode, ProgramNode, SemesterNode, WorkspaceInfo } from "./lib/api";
import type { CreateTarget, SidebarTarget } from "./lib/createTargets";
import type { NoteTarget } from "./lib/links";
import {
  getInitialLanguage,
  setLanguage,
  type Language,
} from "./lib/i18n";
import { applyTheme, getInitialTheme, type Theme } from "./lib/theme";
import type { View } from "./lib/views";

const NoteEditor = lazy(() =>
  import("./components/NoteEditor").then((module) => ({
    default: module.NoteEditor,
  })),
);

function findContext(info: WorkspaceInfo | null, notePath: string) {
  for (const program of [...(info?.programs ?? []), ...(info?.school ?? [])]) {
    for (const semester of program.semesters) {
      for (const course of semester.courses) {
        if (course.lectures.some((lecture) => lecture.notePath === notePath)) {
          return {
            program: program.title,
            semester: semester.title,
            course: course.title,
          };
        }
      }
    }
  }

  for (const notebook of info?.notebooks ?? []) {
    if (notebook.notes.some((note) => note.path === notePath)) {
      return { notebook: notebook.title };
    }
  }

  return null;
}

function collectNoteTargets(info: WorkspaceInfo | null): NoteTarget[] {
  const study =
    [...(info?.programs ?? []), ...(info?.school ?? [])].flatMap((program) =>
      program.semesters.flatMap((semester) =>
        semester.courses.flatMap((course) =>
          course.lectures.map((lecture) => ({
            path: lecture.notePath,
            title: lecture.title,
            context: `${program.title} · ${course.title}`,
          })),
        ),
      ),
    ) ?? [];

  const personal =
    info?.notebooks.flatMap((notebook) =>
      notebook.notes.map((note) => ({
        path: note.path,
        title: note.title,
        context: notebook.title,
      })),
    ) ?? [];

  return [...study, ...personal];
}

export default function App() {
  const { t } = useTranslation();
  const workspace = useWorkspace();

  const [view, setView] = useState<View>("today");
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [language, setLanguageState] = useState<Language>(getInitialLanguage);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [dialogTarget, setDialogTarget] = useState<SidebarTarget | null>(null);
  const [orderOpen, setOrderOpen] = useState(false);
  const [editProgram, setEditProgram] = useState<ProgramNode | null>(null);
  const [editSemester, setEditSemester] = useState<{
    program: ProgramNode;
    semester: SemesterNode;
  } | null>(null);
  const [editCourse, setEditCourse] = useState<CourseNode | null>(null);
  const [editNotebook, setEditNotebook] = useState<NotebookNode | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    path: string;
    title: string;
  } | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    void loadAppInfo().then((value) => {
      if (active) {
        setInfo(value);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [view, workspace.note?.path]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (
        (event.metaKey || event.ctrlKey) &&
        event.shiftKey &&
        event.key.toLowerCase() === "n"
      ) {
        event.preventDefault();
        setQuickOpen(true);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let active = true;

    void listen<{ paths: string[] }>("workspace-changed", () => {
      void workspace.refresh();
    })
      .then((fn) => {
        if (active) {
          unlisten = fn;
        } else {
          fn();
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      unlisten?.();
    };
  }, [workspace.refresh]);

  function handleLanguageChange(value: Language) {
    setLanguageState(value);
    setLanguage(value);
  }

  function openNote(path: string) {
    setSelectedPath(path);
    setView("notes");
    void workspace.openNote(path);
  }

  function handleBack() {
    workspace.closeNote();
    setSelectedPath(null);
  }

  async function handleCreate(data: {
    title: string;
    lecturer?: string;
    level?: string | null;
    hours?: number | null;
    template?: string | null;
  }) {
    if (
      !dialogTarget ||
      dialogTarget.kind === "program" ||
      dialogTarget.kind === "semester"
    ) {
      return;
    }

    if (dialogTarget.kind === "course") {
      await workspace.createCourse(
        dialogTarget.semesterDir,
        data.title,
        data.lecturer,
        data.level,
        data.hours,
      );
      return;
    }

    if (dialogTarget.kind === "notebook") {
      await workspace.createNotebook(data.title);
      return;
    }

    if (dialogTarget.kind === "personalNote") {
      const note = await workspace.createPersonalNote(
        dialogTarget.notebookDir,
        data.title,
      );
      setSelectedPath(note.path);
      setView("notes");
      return;
    }

    const note = await workspace.createLecture(
      dialogTarget.courseDir,
      data.title,
      data.template,
    );
    setSelectedPath(note.path);
    setView("notes");
  }

  async function handleProgram(data: {
    title: string;
    degree: string;
    start: number | null;
    area: "studium" | "schule";
    schoolType: string | null;
  }) {
    await workspace.createProgram(
      data.title,
      data.degree,
      data.start,
      data.area,
      data.schoolType,
    );
  }

  async function handleSemester(data: {
    programDir: string;
    term: string;
    year: number;
    number: number | null;
  }) {
    await workspace.createSemester(
      data.programDir,
      data.term,
      data.year,
      data.number,
    );
  }

  async function handleUpdateProgram(data: {
    title: string;
    degree: string;
    start: number | null;
    area: "studium" | "schule";
    schoolType: string | null;
  }) {
    if (!editProgram) return;
    await workspace.updateProgram(
      editProgram.dir,
      data.title,
      data.degree,
      data.start ?? new Date().getFullYear(),
      data.schoolType,
    );
    setEditProgram(null);
  }

  async function handleUpdateSemester(data: {
    programDir: string;
    term: string;
    year: number;
    number: number | null;
  }) {
    if (!editSemester) return;
    await workspace.updateSemester(
      editSemester.semester.dir,
      data.term,
      data.year,
      data.number,
    );
    setEditSemester(null);
  }

  async function handleUpdateCourse(data: {
    title: string;
    lecturer: string | null;
    credits: number | null;
    color: string | null;
    level: string | null;
    hours: number | null;
  }) {
    if (!editCourse) return;
    await workspace.updateCourse(
      editCourse.dir,
      data.title,
      data.lecturer,
      data.credits,
      data.color,
      data.level,
      data.hours,
    );
    setEditCourse(null);
  }

  async function handleMoveNote(targetDir: string) {
    if (!workspace.note) return;
    const moved = await workspace.moveNote(workspace.note.path, targetDir);
    setSelectedPath(moved.path);
  }

  async function handleUpdateNotebook(data: {
    title: string;
    color: string | null;
  }) {
    if (!editNotebook) return;
    await workspace.updateNotebook(
      editNotebook.dir,
      data.title,
      data.color,
    );
    setEditNotebook(null);
  }

  async function handleDailyNote(notebookDir: string) {
    const note = await workspace.createDailyNote(notebookDir);
    setSelectedPath(note.path);
    setView("notes");
  }

  async function handleDelete() {
    if (!deleteTarget) {
      return;
    }

    await workspace.deleteEntry(deleteTarget.path);
    if (
      selectedPath === deleteTarget.path ||
      selectedPath?.startsWith(`${deleteTarget.path}/`)
    ) {
      setSelectedPath(null);
    }
  }

  function renderContent() {
    switch (view) {
      case "today":
        return <TodayPage onNavigate={setView} onOpenNote={openNote} />;

      case "calendar":
        return <CalendarPage />;

      case "progress":
        return (
          <ProgressPage
            notes={collectNoteTargets(workspace.info)}
            onOpenNote={openNote}
          />
        );

      case "home":
        return (
          <Welcome
            info={info}
            workspace={workspace.info}
            onNavigate={setView}
          />
        );

      case "roadmap":
        return <RoadmapPage />;

      case "cards":
        return <CardsPage />;

      case "tasks":
        return <TasksPage />;

      case "literature":
        return <BibliographyPage />;

      case "settings":
        return (
          <SettingsPage
            theme={theme}
            language={language}
            info={info}
            workspace={workspace.info}
            onThemeChange={setTheme}
            onLanguageChange={handleLanguageChange}
            onWorkspaceChange={workspace.changeWorkspace}
            onImported={workspace.refresh}
          />
        );

      case "notes": {
        if (workspace.note) {
          const context = findContext(workspace.info, workspace.note.path);
          return (
            <Suspense
              fallback={
                <div className="px-10 py-12 text-[13px] text-muted">
                  {t("common.loading")}
                </div>
              }
            >
              <NoteEditor
                key={workspace.note.path}
                note={workspace.note}
                notes={collectNoteTargets(workspace.info)}
                semesterTitle={context?.semester}
                courseTitle={context?.course}
                programTitle={context?.program}
                notebookTitle={context?.notebook}
                onBack={handleBack}
                onMove={() => setMoveOpen(true)}
                onSave={workspace.saveNote}
                onOpenNote={openNote}
              />
            </Suspense>
          );
        }

        return (
          <NotesLanding
            info={workspace.info}
            onSelectNote={openNote}
            onCreateProgram={() => setDialogTarget({ kind: "program" })}
            onCreateNotebook={() => setDialogTarget({ kind: "notebook" })}
          />
        );
      }

      default:
        return <PlaceholderView view={view} onNavigate={setView} />;
    }
  }

  return (
    <div className="flex h-full overflow-hidden bg-bg text-ink">
      <Sidebar
        view={view}
        info={workspace.info}
        loading={workspace.loading}
        selectedNote={selectedPath}
        onNavigate={setView}
        onSelectNote={openNote}
        onOpenSearch={() => setSearchOpen(true)}
        onCreate={setDialogTarget}
        onQuickCapture={() => setQuickOpen(true)}
        onDelete={setDeleteTarget}
        onDailyNote={(notebookDir) => void handleDailyNote(notebookDir)}
        onReorderPrograms={(dirs) => void workspace.reorderPrograms(dirs)}
        onReorderSemesters={(programDir, dirs) =>
          void workspace.reorderSemesters(programDir, dirs)
        }
        onReorderCourses={(semesterDir, dirs) =>
          void workspace.reorderCourses(semesterDir, dirs)
        }
        onReorderLectures={(courseDir, dirs) =>
          void workspace.reorderLectures(courseDir, dirs)
        }
        onEditCourse={setEditCourse}
        onEditNotebook={setEditNotebook}
        onManageOrder={() => setOrderOpen(true)}
        onEditProgram={setEditProgram}
        onEditSemester={(program, semester) =>
          setEditSemester({ program, semester })
        }
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          view={view}
          theme={theme}
          language={language}
          onThemeChange={setTheme}
          onLanguageChange={handleLanguageChange}
        />

        {workspace.noteLoading && (
          <div className="h-0.5 shrink-0 animate-pulse bg-accent" />
        )}

        {workspace.error && (
          <div className="shrink-0 border-b border-warn/30 bg-warn/10 px-5 py-2 text-[12px] text-warn">
            {workspace.error}
          </div>
        )}

        <main ref={mainRef} className="min-h-0 flex-1 overflow-y-auto">{renderContent()}</main>
      </div>

      {moveOpen && workspace.note && workspace.info && (
        <MoveNoteDialog
          note={workspace.note}
          info={workspace.info}
          onClose={() => setMoveOpen(false)}
          onMove={handleMoveNote}
        />
      )}

      {quickOpen && (
        <QuickCaptureModal
          onClose={() => setQuickOpen(false)}
          onSaved={(note) => {
            void workspace.refresh();
            openNote(note.path);
          }}
        />
      )}

      {searchOpen && (
        <SearchDialog
          info={workspace.info}
          onClose={() => setSearchOpen(false)}
          onOpenNote={openNote}
          search={workspace.search}
          loadTags={workspace.listTags}
        />
      )}

      {dialogTarget?.kind === "program" && (
        <ProgramDialog
          area={dialogTarget.area ?? "studium"}
          onClose={() => setDialogTarget(null)}
          onSubmit={handleProgram}
        />
      )}

      {dialogTarget?.kind === "semester" && (
        <SemesterDialog
          programs={
            dialogTarget.area === "schule"
              ? (workspace.info?.school ?? [])
              : [...(workspace.info?.programs ?? []), ...(workspace.info?.school ?? [])]
          }
          defaultProgramDir={dialogTarget.programDir}
          onClose={() => setDialogTarget(null)}
          onSubmit={handleSemester}
        />
      )}

      {dialogTarget &&
        dialogTarget.kind !== "program" &&
        dialogTarget.kind !== "semester" && (
          <CreateDialog
            target={dialogTarget as CreateTarget}
            onClose={() => setDialogTarget(null)}
            onSubmit={handleCreate}
          />
        )}

      {editProgram && (
        <ProgramDialog
          initial={editProgram}
          onClose={() => setEditProgram(null)}
          onSubmit={handleUpdateProgram}
        />
      )}

      {editSemester && (
        <SemesterDialog
          programs={[
            ...(workspace.info?.programs ?? []),
            ...(workspace.info?.school ?? []),
          ]}
          defaultProgramDir={editSemester.program.dir}
          initial={editSemester.semester}
          onClose={() => setEditSemester(null)}
          onSubmit={handleUpdateSemester}
        />
      )}

      {editCourse && (
        <CourseDialog
          initial={editCourse}
          onClose={() => setEditCourse(null)}
          onSubmit={handleUpdateCourse}
        />
      )}

      {editNotebook && (
        <NotebookDialog
          initial={editNotebook}
          onClose={() => setEditNotebook(null)}
          onSubmit={handleUpdateNotebook}
        />
      )}

      {orderOpen && workspace.info && (
        <OrderDialog
          info={workspace.info}
          onClose={() => setOrderOpen(false)}
          onSaved={() => void workspace.refresh()}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={t("confirm.deleteTitle")}
          message={t("confirm.deleteBody", { title: deleteTarget.title })}
          confirmLabel={t("confirm.deleteConfirm")}
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleDelete}
        />
      )}
    </div>
  );
}
