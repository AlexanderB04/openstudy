import { BookOpen, Notebook, NotebookPen, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { WorkspaceInfo } from "../lib/api";

type NotesLandingProps = {
  info: WorkspaceInfo | null;
  onSelectNote: (path: string) => void;
  onCreateProgram: () => void;
  onCreateNotebook: () => void;
};

type RecentNote = {
  path: string;
  title: string;
  subtitle: string;
  updated: string | null;
  personal: boolean;
};

function formatDate(value: string | null, locale: string): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function NotesLanding({
  info,
  onSelectNote,
  onCreateProgram,
  onCreateNotebook,
}: NotesLandingProps) {
  const { t, i18n } = useTranslation();

  const programs = [...(info?.programs ?? []), ...(info?.school ?? [])];

  const studyNotes: RecentNote[] =
    programs.flatMap((program) =>
      program.semesters.flatMap((semester) =>
        semester.courses.flatMap((course) =>
          course.lectures.map((lecture) => ({
            path: lecture.notePath,
            title: lecture.title,
            subtitle: `${program.title} · ${course.title}`,
            updated: lecture.updated,
            personal: false,
          })),
        ),
      ),
    ) ?? [];

  const personalNotes: RecentNote[] =
    info?.notebooks.flatMap((notebook) =>
      notebook.notes.map((note) => ({
        path: note.path,
        title: note.title,
        subtitle: notebook.title,
        updated: note.updated,
        personal: true,
      })),
    ) ?? [];

  const recent = [...studyNotes, ...personalNotes]
    .sort((left, right) => (right.updated ?? "").localeCompare(left.updated ?? ""))
    .slice(0, 8);

  const courseCount =
    programs.reduce(
      (sum, program) =>
        sum +
        program.semesters.reduce(
          (semesterSum, semester) => semesterSum + semester.courses.length,
          0,
        ),
      0,
    ) ?? 0;
  const notebookCount = info?.notebooks.length ?? 0;
  const hasContent = programs.length > 0 || notebookCount > 0;

  return (
    <div className="os-rise mx-auto max-w-3xl px-10 py-12">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <NotebookPen size={22} />
      </div>

      <h1 className="mt-5 font-serif text-[34px] leading-tight tracking-[-0.02em]">
        {t("notes.title")}
      </h1>
      <p className="mt-1.5 max-w-lg text-[13.5px] leading-relaxed text-muted">
        {t("notes.subtitle")}
      </p>

      {!hasContent ? (
        <div className="mt-8 rounded-2xl border border-dashed border-line bg-surface/60 p-8">
          <h2 className="text-[15px] font-semibold">{t("notes.emptyTitle")}</h2>
          <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
            {t("notes.emptyBody")}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onCreateProgram}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-[13px] font-medium text-accent-ink transition-opacity hover:opacity-90"
            >
              <Plus size={15} />
              {t("notes.firstProgram")}
            </button>
            <button
              type="button"
              onClick={onCreateNotebook}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-[13px] font-medium transition-colors hover:bg-elevated"
            >
              <Notebook size={15} />
              {t("notes.firstNotebook")}
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-4 text-[11.5px] text-muted">
            {t("notes.count", {
              notes: info?.noteCount ?? 0,
              courses: courseCount,
              notebooks: notebookCount,
            })}
          </p>

          <h2 className="mt-9 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
            {t("notes.recent")}
          </h2>

          {recent.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-line bg-surface/60 p-6">
              <p className="text-[13px] text-muted">{t("notes.noNotes")}</p>
              <p className="mt-2 text-[12px] text-muted">
                {t("notes.addNoteHint")}
              </p>
            </div>
          ) : (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {recent.map((note) => (
                <li key={note.path}>
                  <button
                    type="button"
                    onClick={() => onSelectNote(note.path)}
                    className="group flex h-full w-full flex-col rounded-xl border border-line bg-surface p-4 text-left transition-all hover:-translate-y-0.5 hover:border-accent/40"
                  >
                    <span className="flex items-center gap-2 text-[10.5px] text-muted">
                      {note.personal ? (
                        <Notebook size={12} />
                      ) : (
                        <BookOpen size={12} />
                      )}
                      <span className="truncate">{note.subtitle}</span>
                    </span>
                    <span className="mt-1.5 line-clamp-2 text-[13.5px] font-medium">
                      {note.title}
                    </span>
                    {formatDate(note.updated, i18n.language) && (
                      <span className="mt-2 text-[10.5px] text-muted">
                        {formatDate(note.updated, i18n.language)}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
