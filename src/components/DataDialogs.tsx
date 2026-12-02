import { ArchiveRestore, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type BackupEntry, type TrashItem } from "../lib/api";
import { Modal } from "./Modal";

function formatDate(value: string, locale: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function TrashDialog({
  onClose,
  onChanged,
}: {
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setItems(await api.listTrash());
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

  async function restore(id: string) {
    setBusy(true);
    try {
      await api.restoreTrash(id);
      await onChanged();
      await load();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function purge(id: string) {
    setBusy(true);
    try {
      await api.purgeTrash(id);
      await load();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function empty() {
    setBusy(true);
    try {
      await api.emptyTrash();
      setConfirmEmpty(false);
      await load();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={t("trash.title")}
      description={t("trash.description")}
      onClose={onClose}
    >
      {error && (
        <p className="mb-3 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[12px] text-warn">
          {error}
        </p>
      )}

      {loading ? (
        <div className="flex justify-center py-8 text-muted">
          <Loader2 size={18} className="animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <p className="py-8 text-center text-[12.5px] text-muted">
          {t("trash.empty")}
        </p>
      ) : (
        <ul className="max-h-[45vh] space-y-1.5 overflow-y-auto">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-lg border border-line bg-elevated px-3 py-2"
            >
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium">
                    {item.name}
                  </p>
                  <p className="mt-0.5 truncate text-[10.5px] text-muted">
                    {t(`trash.kind.${item.kind}`, item.kind)}
                    {item.deletedAt
                      ? ` · ${formatDate(item.deletedAt, i18n.language)}`
                      : ""}
                    {item.legacy ? ` · ${t("trash.legacy")}` : ""}
                  </p>
                  {item.originalPath && (
                    <p className="mt-0.5 truncate font-mono text-[10px] text-muted">
                      {item.originalPath}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 gap-1">
                  {!item.legacy && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void restore(item.id)}
                      title={t("trash.restore")}
                      aria-label={t("trash.restore")}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-accent-soft hover:text-accent disabled:opacity-40"
                    >
                      <RotateCcw size={13} />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void purge(item.id)}
                    title={t("trash.purge")}
                    aria-label={t("trash.purge")}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-warn/10 hover:text-warn disabled:opacity-40"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
        <p className="text-[10.5px] text-muted">
          {t("trash.count", { value: items.length })}
        </p>

        {confirmEmpty ? (
          <div className="flex items-center gap-2">
            <span className="text-[10.5px] text-warn">
              {t("trash.confirmEmpty")}
            </span>
            <button
              type="button"
              onClick={() => void empty()}
              disabled={busy}
              className="rounded-lg bg-warn px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-40"
            >
              {t("trash.emptyAll")}
            </button>
            <button
              type="button"
              onClick={() => setConfirmEmpty(false)}
              className="rounded-lg border border-line px-2.5 py-1 text-[11px]"
            >
              {t("actions.cancel")}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={items.length === 0 || busy}
            onClick={() => setConfirmEmpty(true)}
            className="rounded-lg border border-warn/30 px-3 py-1.5 text-[11.5px] font-medium text-warn transition-colors hover:bg-warn/10 disabled:opacity-30"
          >
            {t("trash.emptyAll")}
          </button>
        )}
      </div>
    </Modal>
  );
}

export function BackupDialog({
  onClose,
  onChanged,
}: {
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState<BackupEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setItems(await api.listBackups(50));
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

  async function restore(id: string) {
    setBusy(true);
    try {
      await api.restoreBackup(id);
      await onChanged();
      await load();
      setError(null);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={t("backups.title")}
      description={t("backups.description")}
      onClose={onClose}
    >
      {error && (
        <p className="mb-3 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[12px] text-warn">
          {error}
        </p>
      )}

      {loading ? (
        <div className="flex justify-center py-8 text-muted">
          <Loader2 size={18} className="animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <p className="py-8 text-center text-[12.5px] text-muted">
          {t("backups.empty")}
        </p>
      ) : (
        <ul className="max-h-[45vh] space-y-1.5 overflow-y-auto">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-start gap-3 rounded-lg border border-line bg-elevated px-3 py-2"
            >
              <ArchiveRestore size={15} className="mt-0.5 shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-medium">
                  {item.originalPath.split("/").pop() || item.name}
                </p>
                <p className="mt-0.5 truncate font-mono text-[10px] text-muted">
                  {item.originalPath}
                </p>
                <p className="mt-0.5 text-[10px] text-muted">
                  {formatDate(item.createdAt, i18n.language)} ·{" "}
                  {(item.size / 1024).toFixed(1)} KB · {item.reason}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void restore(item.id)}
                title={t("backups.restore")}
                aria-label={t("backups.restore")}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-accent-soft hover:text-accent disabled:opacity-40"
              >
                <RotateCcw size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-4 border-t border-line pt-3 text-[10.5px] text-muted">
        {t("backups.retention")}
      </p>
    </Modal>
  );
}
