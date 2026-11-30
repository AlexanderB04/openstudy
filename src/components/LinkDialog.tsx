import { Search } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { NoteTarget } from "../lib/links";
import { Modal } from "./Modal";

type LinkDialogProps = {
  notes: NoteTarget[];
  onClose: () => void;
  onSelect: (target: NoteTarget) => void;
};

export function LinkDialog({ notes, onClose, onSelect }: LinkDialogProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");

  const lowered = query.trim().toLowerCase();
  const filtered = (
    lowered
      ? notes.filter((note) =>
          `${note.title} ${note.context} ${note.path}`
            .toLowerCase()
            .includes(lowered),
        )
      : notes
  ).slice(0, 60);

  return (
    <Modal title={t("link.title")} description={t("link.description")} onClose={onClose}>
      <div className="flex items-center gap-2 rounded-lg border border-line bg-elevated px-3 py-2">
        <Search size={14} className="shrink-0 text-muted" />
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("link.search")}
          className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted"
        />
      </div>

      <div className="mt-3 max-h-[320px] overflow-y-auto">
        {filtered.length === 0 ? (
          <p className="px-2 py-6 text-center text-[12px] text-muted">
            {t("link.noResults")}
          </p>
        ) : (
          <ul className="space-y-0.5">
            {filtered.map((note) => (
              <li key={note.path}>
                <button
                  type="button"
                  onClick={() => onSelect(note)}
                  className="w-full rounded-lg px-3 py-2 text-left transition-colors hover:bg-accent-soft"
                >
                  <span className="block truncate text-[13px] font-medium">
                    {note.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-muted">
                    {note.context}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
        {t("link.hint")}
      </p>
    </Modal>
  );
}
