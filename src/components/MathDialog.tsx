import katex from "katex";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal } from "./Modal";

export type MathMode = "inline" | "block";

type MathDialogProps = {
  mode: MathMode;
  latex: string;
  editing: boolean;
  onClose: () => void;
  onSave: (latex: string, mode: MathMode) => void;
  onDelete?: () => void;
};

export function MathDialog({
  mode: initialMode,
  latex: initialLatex,
  editing,
  onClose,
  onSave,
  onDelete,
}: MathDialogProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<MathMode>(initialMode);
  const [latex, setLatex] = useState(initialLatex);
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(() => {
    const value = latex.trim();
    if (!value) {
      return "";
    }

    try {
      return katex.renderToString(value, {
        throwOnError: true,
        displayMode: mode === "block",
      });
    } catch {
      return "";
    }
  }, [latex, mode]);

  function handleSave() {
    const value = latex.trim();
    if (!value) {
      setError(t("math.empty"));
      return;
    }
    onSave(value, mode);
  }

  return (
    <Modal
      title={editing ? t("math.editTitle") : t("math.insertTitle")}
      description={t("math.description")}
      onClose={onClose}
    >
      <div className="space-y-4">
        {!editing && (
          <div className="flex items-center gap-1 rounded-lg border border-line bg-elevated p-0.5 text-[11.5px] font-medium">
            {(["inline", "block"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setMode(value)}
                className={`flex-1 rounded-md px-2 py-1 transition-colors ${
                  mode === value
                    ? "bg-surface text-accent shadow-sm ring-1 ring-line"
                    : "text-muted hover:text-ink"
                }`}
              >
                {t(`math.${value}`)}
              </button>
            ))}
          </div>
        )}

        <label className="block">
          <span className="mb-1.5 block text-[12px] font-medium">
            {t("math.latex")}
          </span>
          <textarea
            autoFocus
            value={latex}
            onChange={(event) => {
              setLatex(event.target.value);
              setError(null);
            }}
            rows={3}
            spellCheck={false}
            placeholder={t("math.placeholder")}
            className="w-full resize-none rounded-lg border border-line bg-elevated px-3 py-2 font-mono text-[12.5px] outline-none transition-colors focus:border-accent"
          />
        </label>

        <div>
          <span className="mb-1.5 block text-[12px] font-medium">
            {t("math.preview")}
          </span>
          <div className="flex min-h-[64px] items-center justify-center overflow-x-auto rounded-lg border border-line bg-elevated px-3 py-2 text-[14px]">
            {preview ? (
              <div dangerouslySetInnerHTML={{ __html: preview }} />
            ) : (
              <span className="text-[12px] text-muted">
                {t("math.previewEmpty")}
              </span>
            )}
          </div>
        </div>

        {error && (
          <p className="rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[12px] text-warn">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <div>
            {editing && onDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="rounded-lg border border-warn/30 px-3 py-1.5 text-[12px] font-medium text-warn transition-colors hover:bg-warn/10"
              >
                {t("math.delete")}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-line bg-surface px-3.5 py-1.5 text-[12.5px] font-medium transition-colors hover:bg-elevated"
            >
              {t("actions.cancel")}
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-lg bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-ink transition-opacity hover:opacity-90"
            >
              {editing ? t("math.update") : t("math.insert")}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
