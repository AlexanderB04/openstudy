import {
  BookMarked,
  BookOpen,
  CalendarDays,
  FileText,
  GraduationCap,
  Layers,
  ListTodo,
  Map,
  Notebook,
  NotebookPen,
  Plus,
  Search,
  Settings,
  Trash2,
} from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { WorkspaceInfo } from "../lib/api";
import type { View } from "../lib/views";
import type { CreateTarget } from "./CreateDialog";
import { Logo } from "./Logo";
type SidebarProps = {
  view: View;
  info: WorkspaceInfo | null;
  loading: boolean;
  selectedNote: string | null;
  onNavigate: (view: View) => void;
  onSelectNote: (path: string) => void;
  onOpenSearch: () => void;
  onCreate: (target: CreateTarget) => void;
  onDelete: (target: { path: string; title: string }) => void;
  onDailyNote: (notebookDir: string) => void;
};

const NAV_ITEMS: { view: View; icon: typeof NotebookPen; labelKey: string }[] =
  [
    { view: "notes", icon: NotebookPen, labelKey: "nav.notes" },
    { view: "scripts", icon: FileText, labelKey: "nav.scripts" },
    { view: "cards", icon: Layers, labelKey: "nav.cards" },
    { view: "tasks", icon: ListTodo, labelKey: "nav.tasks" },
    { view: "literature", icon: BookMarked, labelKey: "nav.literature" },
  ];

const FOOTER_ITEMS: { view: View; icon: typeof Map; labelKey: string }[] = [
  { view: "roadmap", icon: Map, labelKey: "nav.roadmap" },
  { view: "settings", icon: Settings, labelKey: "nav.settings" },
];

function NavButton({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: typeof NotebookPen;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`group relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors ${
        active
          ? "bg-accent-soft font-medium text-ink"
          : "text-muted hover:bg-elevated hover:text-ink"
      }`}
    >
      {active && (
        <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-accent" />
      )}
      <Icon
        size={15}
        className={active ? "shrink-0 text-accent" : "shrink-0"}
      />
      <span className="truncate">{label}</span>
    </button>
  );
}

function IconAction({
  label,
  onClick,
  danger = false,
  className = "",
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors ${
        danger
          ? "text-muted hover:bg-warn/10 hover:text-warn"
          : "text-muted hover:bg-accent-soft hover:text-accent"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Sidebar({
  view,
  info,
  loading,
  selectedNote,
  onNavigate,
  onSelectNote,
  onOpenSearch,
  onCreate,
  onDelete,
  onDailyNote,
}: SidebarProps) {
  const { t } = useTranslation();

  return (
    <aside className="flex h-full w-[288px] shrink-0 flex-col border-r border-line bg-surface">
      <div className="flex items-center gap-2.5 px-4 pb-4 pt-4">
        <Logo size={32} />
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold leading-tight tracking-tight">
            {t("app.name")}
          </div>
          <div className="truncate text-[11px] leading-tight text-muted">
            {t("app.tagline")}
          </div>
        </div>
      </div>

      <div className="px-3">
        <button
          type="button"
          onClick={onOpenSearch}
          title={t("search.dialogTitle")}
          className="flex w-full items-center gap-2 rounded-lg border border-line bg-elevated px-2.5 py-1.5 text-left text-[13px] text-muted transition-colors hover:border-accent/40 hover:text-ink"
        >
          <Search size={14} className="shrink-0" />
          <span className="flex-1 truncate">{t("search.placeholder")}</span>
          <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-medium text-muted">
            ⌘K
          </kbd>
        </button>
      </div>

      <div className="mt-5 flex-1 overflow-y-auto px-3 pb-4">
        <div className="flex items-center justify-between px-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
            {t("nav.study")}
          </span>
          <IconAction
            label={t("sidebar.addSemester")}
            onClick={() => onCreate({ kind: "semester" })}
          >
            <Plus size={14} />
          </IconAction>
        </div>

        {loading ? (
          <div className="mt-3 space-y-2 px-2">
            <div className="h-3 w-2/3 animate-pulse rounded bg-elevated" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-elevated" />
          </div>
        ) : !info || info.semesters.length === 0 ? (
          <div className="mt-2 rounded-lg border border-dashed border-line px-3 py-3">
            <p className="text-[12px] font-medium">{t("sidebar.empty")}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
              {t("sidebar.emptyHint")}
            </p>
            <button
              type="button"
              onClick={() => onCreate({ kind: "semester" })}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-accent px-2.5 py-1 text-[11.5px] font-medium text-accent-ink transition-opacity hover:opacity-90"
            >
              <Plus size={12} />
              {t("sidebar.addSemester")}
            </button>
          </div>
        ) : (
          <div className="mt-2 space-y-3">
            {info.semesters.map((semester) => (
              <div key={semester.dir}>
                <div className="group flex items-center gap-1.5 rounded-md px-1 py-1">
                  <GraduationCap
                    size={14}
                    className="shrink-0 text-accent"
                  />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">
                    {semester.title}
                  </span>
                  <IconAction
                    label={t("sidebar.addCourse")}
                    onClick={() =>
                      onCreate({
                        kind: "course",
                        semesterDir: semester.dir,
                        semesterTitle: semester.title,
                      })
                    }
                  >
                    <Plus size={13} />
                  </IconAction>
                </div>

                <div className="ml-[13px] border-l border-line pl-2">
                  {semester.courses.map((course) => (
                    <div key={course.dir} className="mt-1">
                      <div className="group/course flex items-center gap-1.5 rounded-md px-1 py-1">
                        <BookOpen
                          size={13}
                          className="shrink-0 text-muted"
                        />
                        <span className="min-w-0 flex-1 truncate text-[12px]">
                          {course.title}
                        </span>
                        <IconAction
                          label={t("sidebar.addLecture")}
                          onClick={() =>
                            onCreate({
                              kind: "lecture",
                              courseDir: course.dir,
                              courseTitle: course.title,
                            })
                          }
                        >
                          <Plus size={12} />
                        </IconAction>
                        <IconAction
                          label={t("sidebar.delete")}
                          danger
                          className="opacity-0 transition-opacity focus-visible:opacity-100 group-hover/course:opacity-100"
                          onClick={() =>
                            onDelete({ path: course.dir, title: course.title })
                          }
                        >
                          <Trash2 size={12} />
                        </IconAction>
                      </div>

                      <div className="ml-1 space-y-0.5 border-l border-line pl-2">
                        {course.lectures.length === 0 ? (
                          <p className="px-2 py-1 text-[11px] text-muted">
                            {t("sidebar.noNotes")}
                          </p>
                        ) : (
                          course.lectures.map((lecture) => {
                            const active = selectedNote === lecture.notePath;
                            return (
                              <div
                                key={lecture.dir}
                                className={`group/lecture flex items-center gap-0.5 rounded-md ${
                                  active ? "bg-accent-soft" : "hover:bg-elevated"
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => onSelectNote(lecture.notePath)}
                                  aria-current={active ? "page" : undefined}
                                  className="flex min-w-0 flex-1 items-center gap-1.5 px-2 py-1 text-left text-[11.5px]"
                                >
                                  <FileText
                                    size={11}
                                    className={
                                      active
                                        ? "shrink-0 text-accent"
                                        : "shrink-0 text-muted"
                                    }
                                  />
                                  <span
                                    className={`truncate ${
                                      active
                                        ? "font-medium text-ink"
                                        : "text-muted"
                                    }`}
                                  >
                                    {lecture.title}
                                  </span>
                                </button>
                                <IconAction
                                  label={t("sidebar.delete")}
                                  danger
                                  className="opacity-0 transition-opacity focus-visible:opacity-100 group-hover/lecture:opacity-100"
                                  onClick={() =>
                                    onDelete({
                                      path: lecture.dir,
                                      title: lecture.title,
                                    })
                                  }
                                >
                                  <Trash2 size={11} />
                                </IconAction>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between px-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
            {t("nav.personal")}
          </span>
          <IconAction
            label={t("sidebar.addNotebook")}
            onClick={() => onCreate({ kind: "notebook" })}
          >
            <Plus size={14} />
          </IconAction>
        </div>

        {!info || info.notebooks.length === 0 ? (
          <div className="mt-2 rounded-lg border border-dashed border-line px-3 py-3">
            <p className="text-[12px] font-medium">
              {t("sidebar.noNotebooks")}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
              {t("sidebar.noNotebooksHint")}
            </p>
            <button
              type="button"
              onClick={() => onCreate({ kind: "notebook" })}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-accent px-2.5 py-1 text-[11.5px] font-medium text-accent-ink transition-opacity hover:opacity-90"
            >
              <Plus size={12} />
              {t("sidebar.addNotebook")}
            </button>
          </div>
        ) : (
          <div className="mt-2 space-y-2">
            {info.notebooks.map((notebook) => (
              <div key={notebook.dir}>
                <div className="group/notebook flex items-center gap-1.5 rounded-md px-1 py-1">
                  <Notebook size={13} className="shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">
                    {notebook.title}
                  </span>
                  <IconAction
                    label={t("sidebar.today")}
                    className="opacity-0 transition-opacity focus-visible:opacity-100 group-hover/notebook:opacity-100"
                    onClick={() => onDailyNote(notebook.dir)}
                  >
                    <CalendarDays size={12} />
                  </IconAction>
                  <IconAction
                    label={t("sidebar.addNote")}
                    onClick={() =>
                      onCreate({
                        kind: "personalNote",
                        notebookDir: notebook.dir,
                        notebookTitle: notebook.title,
                      })
                    }
                  >
                    <Plus size={12} />
                  </IconAction>
                  <IconAction
                    label={t("sidebar.delete")}
                    danger
                    className="opacity-0 transition-opacity focus-visible:opacity-100 group-hover/notebook:opacity-100"
                    onClick={() =>
                      onDelete({ path: notebook.dir, title: notebook.title })
                    }
                  >
                    <Trash2 size={12} />
                  </IconAction>
                </div>

                <div className="ml-[13px] border-l border-line pl-2">
                  {notebook.notes.length === 0 ? (
                    <p className="px-2 py-1 text-[11px] text-muted">
                      {t("sidebar.noNotes")}
                    </p>
                  ) : (
                    notebook.notes.map((note) => {
                      const active = selectedNote === note.path;
                      return (
                        <div
                          key={note.path}
                          className={`group/note flex items-center gap-0.5 rounded-md ${
                            active ? "bg-accent-soft" : "hover:bg-elevated"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectNote(note.path)}
                            aria-current={active ? "page" : undefined}
                            className="flex min-w-0 flex-1 items-center gap-1.5 px-2 py-1 text-left text-[11.5px]"
                          >
                            <FileText
                              size={11}
                              className={
                                active
                                  ? "shrink-0 text-accent"
                                  : "shrink-0 text-muted"
                              }
                            />
                            <span
                              className={`truncate ${
                                active ? "font-medium text-ink" : "text-muted"
                              }`}
                            >
                              {note.title}
                            </span>
                          </button>
                          <IconAction
                            label={t("sidebar.delete")}
                            danger
                            className="opacity-0 transition-opacity focus-visible:opacity-100 group-hover/note:opacity-100"
                            onClick={() =>
                              onDelete({ path: note.path, title: note.title })
                            }
                          >
                            <Trash2 size={11} />
                          </IconAction>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 px-2 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
          {t("sidebar.sections")}
        </div>

        <nav className="mt-2 space-y-0.5">
          {NAV_ITEMS.map((item) => (
            <NavButton
              key={item.view}
              active={view === item.view}
              icon={item.icon}
              label={t(item.labelKey)}
              onClick={() => onNavigate(item.view)}
            />
          ))}
        </nav>
      </div>

      <div className="border-t border-line p-3">
        <nav className="space-y-0.5">
          {FOOTER_ITEMS.map((item) => (
            <NavButton
              key={item.view}
              active={view === item.view}
              icon={item.icon}
              label={t(item.labelKey)}
              onClick={() => onNavigate(item.view)}
            />
          ))}
        </nav>

        <div className="mt-3 flex items-center gap-2 px-2 text-[10.5px] text-muted">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
          <span className="truncate">{t("footer.phase")}</span>
        </div>
      </div>
    </aside>
  );
}
