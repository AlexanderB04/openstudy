import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, type Note } from "../lib/api";
import { Modal } from "./Modal";

export function QuickCaptureModal({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (note: Note) => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const note = await api.quickCapture(text);
      onSaved(note);
      onClose();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={t("quick.title")}
      description={t("quick.description")}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3">
        <textarea
          autoFocus
          rows={5}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={t("quick.placeholder")}
          className="w-full resize-none rounded-lg border border-line bg-elevated px-3 py-2 text-[13px] leading-relaxed outline-none focus:border-accent"
        />
        {error && (
          <p className="rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[12px] text-warn">
            {error}
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted">{t("quick.hint")}</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-line bg-surface px-3.5 py-1.5 text-[12.5px] font-medium"
            >
              {t("actions.cancel")}
            </button>
            <button
              type="submit"
              disabled={busy || !text.trim()}
              className="rounded-lg bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-ink disabled:opacity-40"
            >
              {busy ? t("create.busy") : t("quick.save")}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
