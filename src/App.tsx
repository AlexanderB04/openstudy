import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { useTranslation } from "react-i18next";
import { BibliographyPage } from "./components/BibliographyPage";
import { CardsPage } from "./components/CardsPage";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { CreateDialog, type CreateTarget } from "./components/CreateDialog";
import { NotesLanding } from "./components/NotesLanding";
import { PlaceholderView } from "./components/PlaceholderView";
import { RoadmapPage } from "./components/RoadmapPage";
import { SearchDialog } from "./components/SearchDialog";
import { SettingsPage } from "./components/SettingsPage";
import { Sidebar } from "./components/Sidebar";
import { TasksPage } from "./components/TasksPage";
import { TopBar } from "./components/TopBar";
import { Welcome } from "./components/Welcome";
import { useWorkspace } from "./hooks/useWorkspace";
import { loadAppInfo, type AppInfo } from "./lib/appInfo";
import type { WorkspaceInfo } from "./lib/api";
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

function findContext(info: WorkspaceInfo | null, notePath: string) {  for (const semester of info?.semesters ?? []) {
    for (const course of semester.courses) {
      if (course.lectures.some((lecture) => lecture.notePath === notePath)) {
        return { semester: semester.title, course: course.title };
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
    info?.semesters.flatMap((semester) =>
      semester.courses.flatMap((course) =>
        course.lectures.map((lecture) => ({
          path: lecture.notePath,
          title: lecture.title,
          context: `${semester.title} · ${course.title}`,
        })),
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

  const [view, setView] = useState<View>("home");
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [language, setLanguageState] = useState<Language>(getInitialLanguage);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [createTarget, setCreateTarget] = useState<CreateTarget | null>(null);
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

  async function handleCreate(data: { title: string; lecturer?: string }) {
    if (!createTarget) {
      return;
    }

    if (createTarget.kind === "semester") {
      await workspace.createSemester(data.title);
      setView("notes");
      return;
    }

    if (createTarget.kind === "course") {
      await workspace.createCourse(
        createTarget.semesterDir,
        data.title,
        data.lecturer,
      );
      return;
    }

    if (createTarget.kind === "notebook") {
      await workspace.createNotebook(data.title);
      return;
    }

    if (createTarget.kind === "personalNote") {
      const note = await workspace.createPersonalNote(
        createTarget.notebookDir,
        data.title,
      );
      setSelectedPath(note.path);
      setView("notes");
      return;
    }

    const note = await workspace.createLecture(createTarget.courseDir, data.title);
    setSelectedPath(note.path);
    setView("notes");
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
                notebookTitle={context?.notebook}
                onBack={handleBack}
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
            onCreateSemester={() => setCreateTarget({ kind: "semester" })}
            onCreateNotebook={() => setCreateTarget({ kind: "notebook" })}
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
        onCreate={setCreateTarget}
        onDelete={setDeleteTarget}
        onDailyNote={(notebookDir) => void handleDailyNote(notebookDir)}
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

      {searchOpen && (
        <SearchDialog
          onClose={() => setSearchOpen(false)}
          onOpenNote={openNote}
          search={workspace.search}
        />
      )}

      {createTarget && (
        <CreateDialog
          target={createTarget}
          onClose={() => setCreateTarget(null)}
          onSubmit={handleCreate}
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
