import { open } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  BookMarked,
  ExternalLink,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, type BibliographyEntry } from "../lib/api";
import { Modal } from "./Modal";

function AddEntryDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [year, setYear] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || busy) return;

    setBusy(true);
    setError(null);
    try {
      await api.addBibliographyEntry(title, author, year, url);
      onCreated();
      onClose();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={t("literature.dialogTitle")}
      description={t("literature.dialogDescription")}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-medium">
            {t("literature.titleLabel")}
          </span>
          <input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t("literature.titlePlaceholder")}
            className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none focus:border-accent"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("literature.author")}
            </span>
            <input
              value={author}
              onChange={(event) => setAuthor(event.target.value)}
              placeholder={t("literature.authorPlaceholder")}
              className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none focus:border-accent"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("literature.year")}
            </span>
            <input
              value={year}
              onChange={(event) => setYear(event.target.value)}
              placeholder="2024"
              className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none focus:border-accent"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-[12px] font-medium">
            {t("literature.url")}
          </span>
          <input
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://…"
            className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none focus:border-accent"
          />
        </label>

        {error && (
          <p className="rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[12px] text-warn">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line bg-surface px-3.5 py-1.5 text-[12.5px] font-medium"
          >
            {t("actions.cancel")}
          </button>
          <button
            type="submit"
            disabled={busy || !title.trim()}
            className="rounded-lg bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-ink disabled:opacity-40"
          >
            {busy ? t("create.busy") : t("literature.create")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function BibliographyPage() {
  const { t } = useTranslation();
  const [entries, setEntries] = useState<BibliographyEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [filter, setFilter] = useState("");

  async function load() {
    setLoading(true);
    try {
      setEntries(await api.listBibliography());
      setError(null);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function importBibtex() {
    setImporting(true);
    setError(null);
    setMessage(null);
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "BibTeX", extensions: ["bib"] }],
      });
      if (typeof selected !== "string") return;
      const count = await api.importBibtex(selected);
      setMessage(t("literature.imported", { value: count }));
      await load();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setImporting(false);
    }
  }

  const lowered = filter.trim().toLowerCase();
  const visible = lowered
    ? entries.filter((entry) =>
        `${entry.title} ${entry.author} ${entry.year} ${entry.key}`
          .toLowerCase()
          .includes(lowered),
      )
    : entries;

  return (
    <div className="os-rise mx-auto max-w-3xl px-10 py-12">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <BookMarked size={22} />
          </div>
          <h1 className="mt-5 font-serif text-[34px] leading-tight tracking-[-0.02em]">
            {t("literature.title")}
          </h1>
          <p className="mt-1.5 max-w-lg text-[13.5px] leading-relaxed text-muted">
            {t("literature.subtitle")}
          </p>
        </div>

        <div className="mt-1 flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => void importBibtex()}
            disabled={importing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-[12px] font-medium hover:border-accent/40 disabled:opacity-50"
          >
            {importing ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Upload size={13} />
            )}
            {t("literature.import")}
          </button>
          <button
            type="button"
            onClick={() => setDialogOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-[12px] font-medium text-accent-ink"
          >
            <Plus size={13} />
            {t("literature.add")}
          </button>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-3">
        <input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={t("literature.search")}
          className="w-56 rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] outline-none focus:border-accent"
        />
        <span className="text-[11.5px] text-muted">
          {t("literature.count", { value: entries.length })}
        </span>
      </div>

      {message && (
        <p className="mt-4 rounded-xl border border-accent/30 bg-accent-soft px-4 py-2.5 text-[12px]">
          {message}
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-xl border border-warn/30 bg-warn/10 px-4 py-2.5 text-[12px] text-warn">
          {error}
        </p>
      )}

      {loading ? (
        <div className="mt-10 flex justify-center text-muted">
          <Loader2 size={20} className="animate-spin" />
        </div>
      ) : visible.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-line bg-surface/60 p-8">
          <h2 className="text-[15px] font-semibold">
            {t("literature.emptyTitle")}
          </h2>
          <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
            {t("literature.emptyBody")}
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {visible.map((entry) => (
            <li
              key={entry.id}
              className="flex items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-medium">{entry.title}</p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {[entry.author, entry.year].filter(Boolean).join(" · ")}
                </p>
                {entry.key && (
                  <code className="mt-1 inline-block rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-muted">
                    {entry.key}
                  </code>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {entry.url && (
                  <button
                    type="button"
                    onClick={() => void openUrl(entry.url)}
                    aria-label={t("literature.open")}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-elevated hover:text-ink"
                  >
                    <ExternalLink size={13} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    void api
                      .deleteBibliographyEntry(entry.id)
                      .then(load)
                      .catch((cause) => setError(String(cause)));
                  }}
                  aria-label={t("literature.delete")}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-warn/10 hover:text-warn"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {dialogOpen && (
        <AddEntryDialog
          onClose={() => setDialogOpen(false)}
          onCreated={() => void load()}
        />
      )}
    </div>
  );
}
