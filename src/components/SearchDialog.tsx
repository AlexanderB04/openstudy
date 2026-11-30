import { Loader2, Search } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import type { SearchHit } from "../lib/api";

type SearchDialogProps = {
  onClose: () => void;
  onOpenNote: (path: string) => void;
  search: (query: string) => Promise<SearchHit[]>;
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

export function SearchDialog({ onClose, onOpenNote, search }: SearchDialogProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);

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
    if (!trimmed) {
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const timer = window.setTimeout(() => {
      void search(trimmed)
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
  }, [query, search]);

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

        <div className="max-h-[50vh] overflow-y-auto p-2">
          {error ? (
            <p className="px-3 py-6 text-center text-[12.5px] text-warn">
              {t("search.error", { message: error })}
            </p>
          ) : !query.trim() ? (
            <p className="px-3 py-6 text-center text-[12.5px] text-muted">
              {t("search.empty")}
            </p>
          ) : !loading && results.length === 0 ? (
            <p className="px-3 py-6 text-center text-[12.5px] text-muted">
              {t("search.noResults", { query: query.trim() })}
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
