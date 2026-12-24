import { Loader2, Search } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import type {
  SearchFilters,
  SearchHit,
  WorkspaceInfo,
} from "../lib/api";

type SearchDialogProps = {
  info: WorkspaceInfo | null;
  onClose: () => void;
  onOpenNote: (path: string) => void;
  search: (query: string, filters?: SearchFilters) => Promise<SearchHit[]>;
  loadTags: () => Promise<string[]>;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlight(text: string, query: string): ReactNode {
  const terms = query
    .split(/\s+/)
    .map((term) => term.trim())
    .filter(Boolean);

  if (terms.length === 0) {
    return text;
  }

  const pattern = new RegExp(`(${terms.map(escapeRegExp).join("|")})`, "gi");
  const lowered = terms.map((term) => term.toLowerCase());

  return text.split(pattern).map((part, index) =>
    lowered.includes(part.toLowerCase()) ? (
      <mark
        key={`${part}-${index}`}
        className="rounded-sm bg-accent-soft px-0.5 text-ink"
      >
        {part}
      </mark>
    ) : (
      <span key={`${part}-${index}`}>{part}</span>
    ),
  );
}

export function SearchDialog({
  info,
  onClose,
  onOpenNote,
  search,
  loadTags,
}: SearchDialogProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [program, setProgram] = useState("");
  const [semester, setSemester] = useState("");
  const [course, setCourse] = useState("");
  const [tag, setTag] = useState("");
  const [tags, setTags] = useState<string[]>([]);

  useEffect(() => {
    let activeRequest = true;
    void loadTags()
      .then((values) => {
        if (activeRequest) setTags(values);
      })
      .catch(() => {});
    return () => {
      activeRequest = false;
    };
  }, [loadTags]);

  const programs = [...(info?.programs ?? []), ...(info?.school ?? [])];
  const semesters = program
    ? (programs.find((entry) => entry.slug === program)?.semesters ?? [])
    : (programs.flatMap((entry) => entry.semesters) ?? []);
  const courses = semester
    ? (semesters.find((entry) => entry.slug === semester)?.courses ?? [])
    : semesters.flatMap((entry) => entry.courses);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  useEffect(() => {
    const trimmed = query.trim();
    const hasFilters = Boolean(program || semester || course || tag);
    if (!trimmed && !hasFilters) {
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const timer = window.setTimeout(() => {
      void search(trimmed, {
        program: program || null,
        semester: semester || null,
        course: course || null,
        tag: tag || null,
      })
        .then((hits) => {
          if (cancelled) return;
          setResults(hits);
          setActive(0);
          setError(null);
        })
        .catch((cause) => {
          if (!cancelled) {
            setError(String(cause));
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLoading(false);
          }
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, program, semester, course, tag, search]);

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => Math.min(current + 1, Math.max(results.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => Math.max(current - 1, 0));
    } else if (event.key === "Enter") {
      const hit = results[active];
      if (hit) {
        event.preventDefault();
        onOpenNote(hit.path);
        onClose();
      }
    }
  }

  const hasActiveFilters = Boolean(program || semester || course || tag);

  function hitContext(hit: SearchHit): string {
    const programme = programs.find((entry) => entry.slug === hit.program);
    const semesterEntry = programme?.semesters.find(
      (entry) => entry.slug === hit.semester,
    );
    const courseEntry = semesterEntry?.courses.find(
      (entry) => entry.slug === hit.course,
    );

    return [
      programme?.title ?? hit.program,
      semesterEntry?.title ?? hit.semester,
      courseEntry?.title ?? hit.course,
    ]
      .filter(Boolean)
      .join(" › ");
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-6 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("search.dialogTitle")}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
          {loading ? (
            <Loader2 size={16} className="animate-spin text-muted" />
          ) : (
            <Search size={16} className="text-muted" />
          )}
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("search.dialogPlaceholder")}
            className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted"
          />
          <kbd className="rounded border border-line bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-muted">
            ESC
          </kbd>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-line px-3 py-2">
          <select
            value={program}
            onChange={(event) => {
              setProgram(event.target.value);
              setSemester("");
              setCourse("");
            }}
            className="rounded-md border border-line bg-elevated px-2 py-1 text-[10.5px] text-muted outline-none focus:border-accent"
          >
            <option value="">{t("search.allPrograms")}</option>
            {programs.map((entry) => (
              <option key={entry.dir} value={entry.slug}>
                {entry.title}
              </option>
            ))}
          </select>

          <select
            value={semester}
            onChange={(event) => {
              setSemester(event.target.value);
              setCourse("");
            }}
            className="max-w-[150px] rounded-md border border-line bg-elevated px-2 py-1 text-[10.5px] text-muted outline-none focus:border-accent"
          >
            <option value="">{t("search.allSemesters")}</option>
            {semesters.map((entry) => (
              <option key={entry.dir} value={entry.slug}>
                {entry.title}
              </option>
            ))}
          </select>

          <select
            value={course}
            onChange={(event) => setCourse(event.target.value)}
            className="max-w-[150px] rounded-md border border-line bg-elevated px-2 py-1 text-[10.5px] text-muted outline-none focus:border-accent"
          >
            <option value="">{t("search.allCourses")}</option>
            {courses.map((entry) => (
              <option key={entry.dir} value={entry.slug}>
                {entry.title}
              </option>
            ))}
          </select>

          <select
            value={tag}
            onChange={(event) => setTag(event.target.value)}
            className="max-w-[130px] rounded-md border border-line bg-elevated px-2 py-1 text-[10.5px] text-muted outline-none focus:border-accent"
          >
            <option value="">{t("search.allTags")}</option>
            {tags.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </select>
        </div>

        <div className="max-h-[50vh] overflow-y-auto p-2">
          {error ? (
            <p className="px-3 py-6 text-center text-[12.5px] text-warn">
              {t("search.error", { message: error })}
            </p>
          ) : !query.trim() && !hasActiveFilters ? (
            <p className="px-3 py-6 text-center text-[12.5px] text-muted">
              {t("search.empty")}
            </p>
          ) : !loading && results.length === 0 ? (
            <p className="px-3 py-6 text-center text-[12.5px] text-muted">
              {query.trim()
                ? t("search.noResults", { query: query.trim() })
                : t("search.noFilterResults")}
            </p>
          ) : (
            <ul className="space-y-0.5">
              {results.map((hit, index) => (
                <li key={hit.path}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(index)}
                    onClick={() => {
                      onOpenNote(hit.path);
                      onClose();
                    }}
                    className={`w-full rounded-lg px-3 py-2 text-left transition-colors ${
                      index === active ? "bg-accent-soft" : "hover:bg-elevated"
                    }`}
                  >
                    <span className="block truncate text-[13px] font-medium">
                      {hit.title}
                    </span>
                    <span className="mt-0.5 block truncate text-[11.5px] text-muted">
                      {highlight(hit.snippet, query)}
                    </span>
                    {(hit.program || hit.semester || hit.course) && (
                      <span className="mt-0.5 block truncate text-[10px] text-muted">
                        {hitContext(hit)}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
