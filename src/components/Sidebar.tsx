import {
  ArrowUpDown,
  BookMarked,
  BookOpen,
  CalendarDays,
  FileText,
  GraduationCap,
  GripVertical,
  Layers,
  ListTodo,
  Map,
  Notebook,
  NotebookPen,
  Pencil,
  Plus,
  School,
  Search,
  Sun,
  Target,
  Settings,
  Trash2,
} from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  CourseNode,
  LectureNode,
  NotebookNode,
  ProgramNode,
  SemesterNode,
  WorkspaceInfo,
} from "../lib/api";
import type { SidebarTarget } from "../lib/createTargets";
import type { View } from "../lib/views";
import { Logo } from "./Logo";
import { OrderListDialog } from "./OrderDialog";
type SidebarProps = {
  view: View;
  info: WorkspaceInfo | null;
  loading: boolean;
  selectedNote: string | null;
  onNavigate: (view: View) => void;
  onSelectNote: (path: string) => void;
  onOpenSearch: () => void;
  onCreate: (target: SidebarTarget) => void;
  onQuickCapture: () => void;
  onDelete: (target: { path: string; title: string }) => void;
  onDailyNote: (notebookDir: string) => void;
  onReorderPrograms: (dirs: string[]) => void;
  onReorderSemesters: (programDir: string, dirs: string[]) => void;
  onManageOrder: () => void;
  onEditProgram: (program: ProgramNode) => void;
  onEditSemester: (program: ProgramNode, semester: SemesterNode) => void;
  onEditCourse: (course: CourseNode) => void;
  onEditNotebook: (notebook: NotebookNode) => void;
  onReorderCourses: (semesterDir: string, dirs: string[]) => void;
  onReorderLectures: (courseDir: string, dirs: string[]) => void;
};

const NAV_ITEMS: { view: View; icon: typeof NotebookPen; labelKey: string }[] =
  [
    { view: "today", icon: Sun, labelKey: "nav.today" },
    { view: "calendar", icon: CalendarDays, labelKey: "nav.calendar" },
    { view: "progress", icon: Target, labelKey: "nav.progress" },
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

function degreeLabel(degree: string): string {
  switch (degree) {
    case "bachelor":
      return "B.Sc.";
    case "master":
      return "M.Sc.";
    case "diplom":
      return "Dipl.";
    case "abitur":
      return "Abi";
    case "msa":
      return "MSA";
    default:
      return "";
  }
}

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

function SchoolSection({
  info,
  loading,
  selectedNote,
  onSelectNote,
  onCreate,
  onDelete,
  onEditProgram,
  onEditSemester,
  onEditCourse,
}: {
  info: WorkspaceInfo | null;
  loading: boolean;
  selectedNote: string | null;
  onSelectNote: (path: string) => void;
  onCreate: (target: SidebarTarget) => void;
  onDelete: (target: { path: string; title: string }) => void;
  onEditProgram: (program: ProgramNode) => void;
  onEditSemester: (program: ProgramNode, semester: SemesterNode) => void;
  onEditCourse: (course: CourseNode) => void;
}) {
  const { t } = useTranslation();

  return (
    <>
      <div className="mt-5 flex items-center justify-between px-2">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
          {t("nav.school")}
        </span>
        <IconAction
          label={t("sidebar.addSchool")}
          onClick={() => onCreate({ kind: "program", area: "schule" })}
        >
          <Plus size={14} />
        </IconAction>
      </div>

      {loading ? (
        <div className="mt-3 space-y-2 px-2">
          <div className="h-3 w-2/3 animate-pulse rounded bg-elevated" />
        </div>
      ) : !info || (info.school ?? []).length === 0 ? (
        <div className="mt-2 rounded-lg border border-dashed border-line px-3 py-3">
          <p className="text-[12px] font-medium">{t("sidebar.noSchool")}</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            {t("sidebar.noSchoolHint")}
          </p>
          <button
            type="button"
            onClick={() => onCreate({ kind: "program", area: "schule" })}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-accent px-2.5 py-1 text-[11.5px] font-medium text-accent-ink transition-opacity hover:opacity-90"
          >
            <Plus size={12} />
            {t("sidebar.addSchool")}
          </button>
        </div>
      ) : (
        <div className="mt-2 space-y-3">
          {(info.school ?? []).map((program) => (
            <div key={program.dir}>
              <div className="group flex items-center gap-1 rounded-md px-1 py-1">
                <School size={14} className="shrink-0 text-accent" />
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">
                  {program.title}
                </span>
                {degreeLabel(program.degree) && (
                  <span className="rounded border border-line px-1 py-px text-[9px] font-medium uppercase tracking-wide text-muted">
                    {degreeLabel(program.degree)}
                  </span>
                )}
                <IconAction
                  label={t("sidebar.addHalfYear")}
                  onClick={() =>
                    onCreate({
                      kind: "semester",
                      programDir: program.dir,
                      programTitle: program.title,
                      area: "schule",
                    })
                  }
                >
                  <Plus size={13} />
                </IconAction>
                <IconAction
                  label={t("sidebar.edit")}
                  className="hidden group-hover:flex group-focus-within:flex"
                  onClick={() => onEditProgram(program)}
                >
                  <Pencil size={12} />
                </IconAction>
                <IconAction
                  label={t("sidebar.delete")}
                  danger
                  className="hidden group-hover:flex group-focus-within:flex"
                  onClick={() =>
                    onDelete({ path: program.dir, title: program.title })
                  }
                >
                  <Trash2 size={12} />
                </IconAction>
              </div>

              <div className="ml-[13px] border-l border-line pl-2">
                {program.semesters.length === 0 ? (
                  <p className="px-2 py-1 text-[11px] text-muted">
                    {t("sidebar.noHalfYears")}
                  </p>
                ) : (
                  program.semesters.map((semester) => (
                    <div key={semester.dir} className="mt-1">
                      <div className="group/semester flex items-center gap-1 rounded-md px-1 py-1">
                        <CalendarDays
                          size={12}
                          className="shrink-0 text-muted"
                        />
                        <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                          {semester.title}
                        </span>
                        {semester.number && (
                          <span className="shrink-0 rounded-full border border-line px-1.5 py-px text-[9.5px] text-muted">
                            {t("create.gradeShort", { value: semester.number })}
                          </span>
                        )}
                        <IconAction
                          label={t("sidebar.addSubject")}
                          onClick={() =>
                            onCreate({
                              kind: "course",
                              semesterDir: semester.dir,
                              semesterTitle: semester.title,
                              area: "schule",
                            })
                          }
                        >
                          <Plus size={12} />
                        </IconAction>
                        <IconAction
                          label={t("sidebar.edit")}
                          className="hidden group-hover/semester:flex group-focus-within/semester:flex"
                          onClick={() => onEditSemester(program, semester)}
                        >
                          <Pencil size={11} />
                        </IconAction>
                        <IconAction
                          label={t("sidebar.delete")}
                          danger
                          className="hidden group-hover/semester:flex group-focus-within/semester:flex"
                          onClick={() =>
                            onDelete({
                              path: semester.dir,
                              title: semester.title,
                            })
                          }
                        >
                          <Trash2 size={11} />
                        </IconAction>
                      </div>

                      <div className="ml-1 space-y-0.5 border-l border-line pl-2">
                        {semester.courses.map((course) => (
                          <div key={course.dir} className="mt-1">
                            <div className="group/course flex items-center gap-1 rounded-md px-1 py-1">
                              <BookOpen
                                size={13}
                                className="shrink-0 text-muted"
                              />
                              <span className="min-w-0 flex-1 truncate text-[12px]">
                                {course.title}
                              </span>
                              {course.level && (
                                <span className="shrink-0 rounded border border-line px-1 py-px text-[9px] font-medium uppercase text-muted">
                                  {course.level}
                                </span>
                              )}
                              <IconAction
                                label={t("sidebar.addLesson")}
                                onClick={() =>
                                  onCreate({
                                    kind: "lecture",
                                    courseDir: course.dir,
                                    courseTitle: course.title,
                                    area: "schule",
                                  })
                                }
                              >
                                <Plus size={12} />
                              </IconAction>
                              <IconAction
                                label={t("sidebar.edit")}
                                className="hidden group-hover/course:flex group-focus-within/course:flex"
                                onClick={() => onEditCourse(course)}
                              >
                                <Pencil size={11} />
                              </IconAction>
                              <IconAction
                                label={t("sidebar.delete")}
                                danger
                                className="hidden group-hover/course:flex group-focus-within/course:flex"
                                onClick={() =>
                                  onDelete({
                                    path: course.dir,
                                    title: course.title,
                                  })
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
                                  const active =
                                    selectedNote === lecture.notePath;
                                  return (
                                    <div
                                      key={lecture.dir}
                                      className={`group/lecture flex items-center gap-0.5 rounded-md ${
                                        active
                                          ? "bg-accent-soft"
                                          : "hover:bg-elevated"
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onSelectNote(lecture.notePath)
                                        }
                                        aria-current={
                                          active ? "page" : undefined
                                        }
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
                                        className="hidden group-hover/lecture:flex group-focus-within/lecture:flex"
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
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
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
  onQuickCapture,
  onDelete,
  onDailyNote,
  onReorderPrograms,
  onReorderSemesters,
  onManageOrder,
  onEditProgram,
  onEditSemester,
  onEditCourse,
  onEditNotebook,
  onReorderCourses,
  onReorderLectures,
}: SidebarProps) {
  const { t } = useTranslation();
  const [dragging, setDragging] = useState<
    | { kind: "program"; dir: string }
    | { kind: "semester"; dir: string; programDir: string }
    | { kind: "course"; dir: string; semesterDir: string }
    | { kind: "lecture"; dir: string; courseDir: string }
    | null
  >(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [orderCourses, setOrderCourses] = useState<SemesterNode | null>(null);
  const [orderLectures, setOrderLectures] = useState<CourseNode | null>(null);

  function moveProgram(targetDir: string) {
    if (!dragging || dragging.kind !== "program" || !info) return;
    const dirs = info.programs
      .map((program) => program.dir)
      .filter((dir) => dir !== dragging.dir);
    const index = dirs.indexOf(targetDir);
    dirs.splice(index < 0 ? dirs.length : index, 0, dragging.dir);
    setDragging(null);
    setDropTarget(null);
    onReorderPrograms(dirs);
  }

  function moveCourse(semesterDir: string, targetDir: string) {
    if (
      !dragging ||
      dragging.kind !== "course" ||
      dragging.semesterDir !== semesterDir ||
      !info
    ) {
      return;
    }

    let courses: CourseNode[] = [];
    for (const program of info.programs) {
      const semester = program.semesters.find((entry) => entry.dir === semesterDir);
      if (semester) {
        courses = semester.courses;
        break;
      }
    }

    const dirs = courses
      .map((course) => course.dir)
      .filter((dir) => dir !== dragging.dir);
    const index = dirs.indexOf(targetDir);
    dirs.splice(index < 0 ? dirs.length : index, 0, dragging.dir);
    setDragging(null);
    setDropTarget(null);
    onReorderCourses(semesterDir, dirs);
  }

  function moveLecture(courseDir: string, targetDir: string) {
    if (
      !dragging ||
      dragging.kind !== "lecture" ||
      dragging.courseDir !== courseDir ||
      !info
    ) {
      return;
    }

    let lectures: LectureNode[] = [];
    for (const program of info.programs) {
      for (const semester of program.semesters) {
        const course = semester.courses.find((entry) => entry.dir === courseDir);
        if (course) {
          lectures = course.lectures;
          break;
        }
      }
    }

    const dirs = lectures
      .map((lecture) => lecture.dir)
      .filter((dir) => dir !== dragging.dir);
    const index = dirs.indexOf(targetDir);
    dirs.splice(index < 0 ? dirs.length : index, 0, dragging.dir);
    setDragging(null);
    setDropTarget(null);
    onReorderLectures(courseDir, dirs);
  }

  function moveSemester(programDir: string, targetDir: string) {
    if (
      !dragging ||
      dragging.kind !== "semester" ||
      dragging.programDir !== programDir ||
      !info
    ) {
      return;
    }

    const program = info.programs.find((entry) => entry.dir === programDir);
    if (!program) return;

    const dirs = program.semesters
      .map((semester) => semester.dir)
      .filter((dir) => dir !== dragging.dir);
    const index = dirs.indexOf(targetDir);
    dirs.splice(index < 0 ? dirs.length : index, 0, dragging.dir);
    setDragging(null);
    setDropTarget(null);
    onReorderSemesters(programDir, dirs);
  }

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

      <div className="flex items-center gap-1.5 px-3">
        <button
          type="button"
          onClick={onOpenSearch}
          title={t("search.dialogTitle")}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-elevated px-2.5 py-1.5 text-left text-[13px] text-muted transition-colors hover:border-accent/40 hover:text-ink"
        >
          <Search size={14} className="shrink-0" />
          <span className="flex-1 truncate">{t("search.placeholder")}</span>
          <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-medium text-muted">
            ⌘K
          </kbd>
        </button>
        <IconAction label={t("quick.open")} onClick={onQuickCapture}>
          <Plus size={14} />
        </IconAction>
      </div>

      <div className="mt-5 flex-1 overflow-y-auto px-3 pb-4">
        <SchoolSection
          info={info}
          loading={loading}
          selectedNote={selectedNote}
          onSelectNote={onSelectNote}
          onCreate={onCreate}
          onDelete={onDelete}
          onEditProgram={onEditProgram}
          onEditSemester={onEditSemester}
          onEditCourse={onEditCourse}
        />

        <div className="mt-6 flex items-center justify-between px-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
            {t("nav.study")}
          </span>
          <div className="flex items-center gap-0.5">
            <IconAction label={t("order.open")} onClick={onManageOrder}>
              <ArrowUpDown size={13} />
            </IconAction>
            <IconAction
              label={t("sidebar.addProgram")}
              onClick={() => onCreate({ kind: "program" })}
            >
              <Plus size={14} />
            </IconAction>
          </div>
        </div>

        {loading ? (
          <div className="mt-3 space-y-2 px-2">
            <div className="h-3 w-2/3 animate-pulse rounded bg-elevated" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-elevated" />
          </div>
        ) : !info || info.programs.length === 0 ? (
          <div className="mt-2 rounded-lg border border-dashed border-line px-3 py-3">
            <p className="text-[12px] font-medium">{t("sidebar.noPrograms")}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
              {t("sidebar.noProgramsHint")}
            </p>
            <button
              type="button"
              onClick={() => onCreate({ kind: "program" })}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-accent px-2.5 py-1 text-[11.5px] font-medium text-accent-ink transition-opacity hover:opacity-90"
            >
              <Plus size={12} />
              {t("sidebar.addProgram")}
            </button>
          </div>
        ) : (
          <div className="mt-2 space-y-3">
            {info.programs.map((program) => (
              <div key={program.dir}>
                <div
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    setDragging({ kind: "program", dir: program.dir });
                  }}
                  onDragOver={(event) => {
                    if (
                      dragging?.kind === "program" &&
                      dragging.dir !== program.dir
                    ) {
                      event.preventDefault();
                      setDropTarget(program.dir);
                    }
                  }}
                  onDragLeave={() => setDropTarget(null)}
                  onDrop={(event) => {
                    event.preventDefault();
                    moveProgram(program.dir);
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setDropTarget(null);
                  }}
                  className={`group flex items-center gap-1 rounded-md px-1 py-1 transition-colors ${
                    dragging?.kind === "program" &&
                    dragging.dir === program.dir
                      ? "opacity-50"
                      : ""
                  } ${
                    dropTarget === program.dir
                      ? "border-t-2 border-accent"
                      : ""
                  }`}
                >
                  <GripVertical
                    size={12}
                    className="shrink-0 text-muted/60"
                  />
                  <GraduationCap size={14} className="shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">
                    {program.title}
                  </span>
                  {degreeLabel(program.degree) && (
                    <span className="rounded border border-line px-1 py-px text-[9px] font-medium uppercase tracking-wide text-muted">
                      {degreeLabel(program.degree)}
                    </span>
                  )}
                  <IconAction
                    label={t("sidebar.addSemester")}
                    onClick={() =>
                      onCreate({
                        kind: "semester",
                        programDir: program.dir,
                        programTitle: program.title,
                      })
                    }
                  >
                    <Plus size={13} />
                  </IconAction>
                  <IconAction
                    label={t("sidebar.edit")}
                    className="hidden group-hover:flex group-focus-within:flex"
                    onClick={() => onEditProgram(program)}
                  >
                    <Pencil size={12} />
                  </IconAction>
                  <IconAction
                    label={t("sidebar.delete")}
                    danger
                    className="hidden group-hover:flex group-focus-within:flex"
                    onClick={() =>
                      onDelete({ path: program.dir, title: program.title })
                    }
                  >
                    <Trash2 size={12} />
                  </IconAction>
                </div>

                <div className="ml-[13px] border-l border-line pl-2">
                  {program.semesters.length === 0 ? (
                    <p className="px-2 py-1 text-[11px] text-muted">
                      {t("sidebar.noSemesters")}
                    </p>
                  ) : (
                    program.semesters.map((semester) => (
                      <div key={semester.dir} className="mt-1">
                        <div
                          draggable
                          onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = "move";
                            setDragging({
                              kind: "semester",
                              dir: semester.dir,
                              programDir: program.dir,
                            });
                          }}
                          onDragOver={(event) => {
                            if (
                              dragging?.kind === "semester" &&
                              dragging.programDir === program.dir &&
                              dragging.dir !== semester.dir
                            ) {
                              event.preventDefault();
                              setDropTarget(semester.dir);
                            }
                          }}
                          onDragLeave={() => setDropTarget(null)}
                          onDrop={(event) => {
                            event.preventDefault();
                            moveSemester(program.dir, semester.dir);
                          }}
                          onDragEnd={() => {
                            setDragging(null);
                            setDropTarget(null);
                          }}
                          className={`group/semester flex items-center gap-1 rounded-md px-1 py-1 ${
                            dragging?.kind === "semester" &&
                            dragging.dir === semester.dir
                              ? "opacity-50"
                              : ""
                          } ${
                            dropTarget === semester.dir
                              ? "border-t-2 border-accent"
                              : ""
                          }`}
                        >
                          <GripVertical
                            size={11}
                            className="shrink-0 text-muted/60"
                          />
                          <CalendarDays
                            size={12}
                            className="shrink-0 text-muted"
                          />
                          <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                            {semester.title}
                          </span>
                          {semester.number && (
                            <span className="shrink-0 rounded-full border border-line px-1.5 py-px text-[9.5px] text-muted">
                              {t("sidebar.semesterNumber", {
                                value: semester.number,
                              })}
                            </span>
                          )}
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
                            <Plus size={12} />
                          </IconAction>
                          <IconAction
                            label={t("order.openCourses")}
                            className="hidden group-hover/semester:flex group-focus-within/semester:flex"
                            onClick={() => setOrderCourses(semester)}
                          >
                            <ArrowUpDown size={11} />
                          </IconAction>
                          <IconAction
                            label={t("sidebar.edit")}
                            className="hidden group-hover/semester:flex group-focus-within/semester:flex"
                            onClick={() => onEditSemester(program, semester)}
                          >
                            <Pencil size={11} />
                          </IconAction>
                          <IconAction
                            label={t("sidebar.delete")}
                            danger
                            className="hidden group-hover/semester:flex group-focus-within/semester:flex"
                            onClick={() =>
                              onDelete({
                                path: semester.dir,
                                title: semester.title,
                              })
                            }
                          >
                            <Trash2 size={11} />
                          </IconAction>
                        </div>

                        <div className="ml-1 space-y-0.5 border-l border-line pl-2">
                          {semester.courses.map((course) => (
                            <div key={course.dir} className="mt-1">
                              <div
                                draggable
                                onDragStart={(event) => {
                                  event.stopPropagation();
                                  event.dataTransfer.effectAllowed = "move";
                                  setDragging({
                                    kind: "course",
                                    dir: course.dir,
                                    semesterDir: semester.dir,
                                  });
                                }}
                                onDragOver={(event) => {
                                  if (
                                    dragging?.kind === "course" &&
                                    dragging.semesterDir === semester.dir &&
                                    dragging.dir !== course.dir
                                  ) {
                                    event.preventDefault();
                                    setDropTarget(course.dir);
                                  }
                                }}
                                onDragLeave={() => setDropTarget(null)}
                                onDrop={(event) => {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  moveCourse(semester.dir, course.dir);
                                }}
                                onDragEnd={() => {
                                  setDragging(null);
                                  setDropTarget(null);
                                }}
                                className={`group/course flex items-center gap-1 rounded-md px-1 py-1 ${
                                  dragging?.kind === "course" &&
                                  dragging.dir === course.dir
                                    ? "opacity-50"
                                    : ""
                                } ${
                                  dropTarget === course.dir
                                    ? "border-t-2 border-accent"
                                    : ""
                                }`}
                              >
                                <GripVertical
                                  size={11}
                                  className="shrink-0 text-muted/60"
                                />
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
                                  label={t("order.openLectures")}
                                  className="hidden group-hover/course:flex group-focus-within/course:flex"
                                  onClick={() => setOrderLectures(course)}
                                >
                                  <ArrowUpDown size={11} />
                                </IconAction>
                                <IconAction
                                  label={t("sidebar.edit")}
                                  className="hidden group-hover/course:flex group-focus-within/course:flex"
                                  onClick={() => onEditCourse(course)}
                                >
                                  <Pencil size={11} />
                                </IconAction>
                                <IconAction
                                  label={t("sidebar.delete")}
                                  danger
                                  className="hidden group-hover/course:flex group-focus-within/course:flex"
                                  onClick={() =>
                                    onDelete({
                                      path: course.dir,
                                      title: course.title,
                                    })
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
                                    const active =
                                      selectedNote === lecture.notePath;
                                    return (
                                      <div
                                        key={lecture.dir}
                                        draggable
                                        onDragStart={(event) => {
                                          event.stopPropagation();
                                          event.dataTransfer.effectAllowed =
                                            "move";
                                          setDragging({
                                            kind: "lecture",
                                            dir: lecture.dir,
                                            courseDir: course.dir,
                                          });
                                        }}
                                        onDragOver={(event) => {
                                          if (
                                            dragging?.kind === "lecture" &&
                                            dragging.courseDir === course.dir &&
                                            dragging.dir !== lecture.dir
                                          ) {
                                            event.preventDefault();
                                            setDropTarget(lecture.dir);
                                          }
                                        }}
                                        onDragLeave={() => setDropTarget(null)}
                                        onDrop={(event) => {
                                          event.preventDefault();
                                          event.stopPropagation();
                                          moveLecture(course.dir, lecture.dir);
                                        }}
                                        onDragEnd={() => {
                                          setDragging(null);
                                          setDropTarget(null);
                                        }}
                                        className={`group/lecture flex items-center gap-0.5 rounded-md ${
                                          active
                                            ? "bg-accent-soft"
                                            : "hover:bg-elevated"
                                        } ${
                                          dragging?.kind === "lecture" &&
                                          dragging.dir === lecture.dir
                                            ? "opacity-50"
                                            : ""
                                        } ${
                                          dropTarget === lecture.dir
                                            ? "border-t-2 border-accent"
                                            : ""
                                        }`}
                                      >
                                        <GripVertical
                                          size={9}
                                          className="ml-1 shrink-0 text-muted/50"
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onSelectNote(lecture.notePath)
                                          }
                                          aria-current={
                                            active ? "page" : undefined
                                          }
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
                                          className="hidden group-hover/lecture:flex group-focus-within/lecture:flex"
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
                    ))
                  )}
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
                    className="hidden group-hover/notebook:flex group-focus-within/notebook:flex"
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
                    label={t("sidebar.edit")}
                    className="hidden group-hover/notebook:flex group-focus-within/notebook:flex"
                    onClick={() => onEditNotebook(notebook)}
                  >
                    <Pencil size={12} />
                  </IconAction>
                  <IconAction
                    label={t("sidebar.delete")}
                    danger
                    className="hidden group-hover/notebook:flex group-focus-within/notebook:flex"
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
                            className="hidden group-hover/note:flex group-focus-within/note:flex"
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

      {orderCourses && (
        <OrderListDialog
          title={t("order.coursesTitle", { title: orderCourses.title })}
          description={t("order.coursesDescription")}
          items={orderCourses.courses.map((course) => ({
            dir: course.dir,
            title: course.title,
          }))}
          onClose={() => setOrderCourses(null)}
          onSave={async (dirs) => {
            onReorderCourses(orderCourses.dir, dirs);
          }}
        />
      )}

      {orderLectures && (
        <OrderListDialog
          title={t("order.lecturesTitle", { title: orderLectures.title })}
          description={t("order.lecturesDescription")}
          items={orderLectures.lectures.map((lecture) => ({
            dir: lecture.dir,
            title: lecture.title,
          }))}
          onClose={() => setOrderLectures(null)}
          onSave={async (dirs) => {
            onReorderLectures(orderLectures.dir, dirs);
          }}
        />
      )}
    </aside>
  );
}
