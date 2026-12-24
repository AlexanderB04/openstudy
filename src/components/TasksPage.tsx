import { Check, ListTodo, Loader2, Plus } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  api,
  type DeckSummary,
  type TaskItem,
} from "../lib/api";
import { Modal } from "./Modal";

function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function formatDue(value: string, locale: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
}

function TaskDialog({
  decks,
  onClose,
  onCreated,
}: {
  decks: DeckSummary[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [priority, setPriority] = useState("normal");
  const [tags, setTags] = useState("");
  const [link, setLink] = useState("");
  const [deckDir, setDeckDir] = useState(decks[0]?.dir ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || !deckDir || busy) return;

    setBusy(true);
    setError(null);
    try {
      await api.addTask(
        deckDir,
        title.trim(),
        due || null,
        priority,
        tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        link.trim() || null,
      );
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
      title={t("tasks.dialogTitle")}
      description={t("tasks.dialogDescription")}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-medium">
            {t("tasks.titleLabel")}
          </span>
          <input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t("tasks.titlePlaceholder")}
            className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none focus:border-accent"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("tasks.dueLabel")}
            </span>
            <input
              type="date"
              value={due}
              onChange={(event) => setDue(event.target.value)}
              className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none focus:border-accent"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("tasks.target")}
            </span>
            <select
              value={deckDir}
              onChange={(event) => setDeckDir(event.target.value)}
              className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none focus:border-accent"
            >
              {decks.map((deck) => (
                <option key={deck.dir} value={deck.dir}>
                  {deck.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("tasks.priorityLabel")}
            </span>
            <select
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
              className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none focus:border-accent"
            >
              <option value="normal">{t("tasks.priorityNormal")}</option>
              <option value="hoch">{t("tasks.priorityHigh")}</option>
              <option value="niedrig">{t("tasks.priorityLow")}</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("tasks.tagsLabel")}
            </span>
            <input
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder={t("tasks.tagsPlaceholder")}
              className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none focus:border-accent"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-[12px] font-medium">
            {t("tasks.linkLabel")}
          </span>
          <input
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder={t("tasks.linkPlaceholder")}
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
            disabled={busy || !title.trim() || !deckDir}
            className="rounded-lg bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-ink disabled:opacity-40"
          >
            {busy ? t("create.busy") : t("tasks.create")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function TasksPage() {
  const { t, i18n } = useTranslation();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [dialogOpen, setDialogOpen] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [nextTasks, nextDecks] = await Promise.all([
        api.listTasks(),
        api.listDecks(),
      ]);
      setTasks(nextTasks);
      setDecks(nextDecks);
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

  const open = tasks.filter((task) => !task.done);
  const overdue = open.filter((task) => task.due && task.due < today());
  const visible = filter === "open" ? open : tasks;

  return (
    <div className="os-rise mx-auto max-w-3xl px-10 py-12">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <ListTodo size={22} />
          </div>
          <h1 className="mt-5 font-serif text-[34px] leading-tight tracking-[-0.02em]">
            {t("tasks.title")}
          </h1>
          <p className="mt-1.5 max-w-lg text-[13.5px] leading-relaxed text-muted">
            {t("tasks.subtitle")}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          disabled={decks.length === 0}
          className="mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-[12.5px] font-medium text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          <Plus size={14} />
          {t("tasks.new")}
        </button>
      </div>

      <div className="mt-4 flex items-center gap-3 text-[11.5px] text-muted">
        <span>{t("tasks.openCount", { value: open.length })}</span>
        {overdue.length > 0 && (
          <span className="text-warn">
            {t("tasks.overdueCount", { value: overdue.length })}
          </span>
        )}
      </div>

      <div className="mt-6 flex items-center gap-1 rounded-lg border border-line bg-elevated p-0.5 text-[11.5px] font-medium">
        {(["open", "all"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`rounded-md px-3 py-1 transition-colors ${
              filter === value
                ? "bg-surface text-accent shadow-sm ring-1 ring-line"
                : "text-muted hover:text-ink"
            }`}
          >
            {value === "open" ? t("tasks.open") : t("tasks.all")}
          </button>
        ))}
      </div>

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
          <h2 className="text-[15px] font-semibold">{t("tasks.emptyTitle")}</h2>
          <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
            {t("tasks.emptyBody")}
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-1.5">
          {visible.map((task) => {
            const isOverdue = Boolean(task.due && task.due < today() && !task.done);
            return (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => {
                    void api
                      .toggleTask(task.file, task.line, !task.done)
                      .then(load)
                      .catch((cause) => setError(String(cause)));
                  }}
                  className="flex w-full items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-left transition-colors hover:bg-elevated"
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      task.done
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-line"
                    }`}
                  >
                    {task.done && <Check size={11} />}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-[13px] ${
                        task.done ? "text-muted line-through" : "text-ink"
                      }`}
                    >
                      {task.title}
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted">
                      <span>
                        {task.context} ·{" "}
                        {task.area === "studium"
                          ? t("nav.study")
                          : task.area === "schule"
                            ? t("nav.school")
                            : t("nav.personal")}
                      </span>
                      {task.priority && task.priority !== "normal" && (
                        <span
                          className={`rounded-full border px-1.5 py-px text-[9.5px] font-medium ${
                            task.priority === "hoch"
                              ? "border-warn/40 text-warn"
                              : "border-line text-muted"
                          }`}
                        >
                          {t(`tasks.priority.${task.priority}`)}
                        </span>
                      )}
                      {task.tags?.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-accent-soft px-1.5 py-px text-[9.5px] text-accent"
                        >
                          #{tag}
                        </span>
                      ))}
                      {task.link && (
                        <span className="rounded-full border border-line px-1.5 py-px text-[9.5px]">
                          [[{task.link}]]
                        </span>
                      )}
                    </span>
                  </span>

                  {task.due && (
                    <span
                      className={`shrink-0 text-[10.5px] ${
                        isOverdue ? "text-warn" : "text-muted"
                      }`}
                    >
                      {formatDue(task.due, i18n.language)}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {dialogOpen && (
        <TaskDialog
          decks={decks}
          onClose={() => setDialogOpen(false)}
          onCreated={() => void load()}
        />
      )}
    </div>
  );
}
