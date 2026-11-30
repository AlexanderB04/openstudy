import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Modal } from "./Modal";

export type CreateTarget =
  | { kind: "semester" }
  | { kind: "course"; semesterDir: string; semesterTitle: string }
  | { kind: "lecture"; courseDir: string; courseTitle: string }
  | { kind: "notebook" }
  | { kind: "personalNote"; notebookDir: string; notebookTitle: string };

type CreateDialogProps = {
  target: CreateTarget;
  onClose: () => void;
  onSubmit: (data: { title: string; lecturer?: string }) => Promise<void>;
};

const INPUT_CLASSES =
  "w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[13.5px] outline-none transition-colors focus:border-accent";

export function CreateDialog({ target, onClose, onSubmit }: CreateDialogProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState("");
  const [lecturer, setLecturer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const heading =
    target.kind === "semester"
      ? t("create.semesterTitle")
      : target.kind === "course"
        ? t("create.courseTitle")
        : target.kind === "lecture"
          ? t("create.lectureTitle")
          : target.kind === "notebook"
            ? t("create.notebookTitle")
            : t("create.noteTitle");
  const description =
    target.kind === "semester"
      ? t("create.semesterDescription")
      : target.kind === "course"
        ? t("create.courseDescription")
        : target.kind === "lecture"
          ? t("create.lectureDescription")
          : target.kind === "notebook"
            ? t("create.notebookDescription")
            : t("create.noteDescription");
  const placeholder =
    target.kind === "semester"
      ? t("create.semesterPlaceholder")
      : target.kind === "course"
        ? t("create.namePlaceholder")
        : target.kind === "lecture"
          ? t("create.lecturePlaceholder")
          : target.kind === "notebook"
            ? t("create.notebookPlaceholder")
            : t("create.notePlaceholder");
  const parent =
    target.kind === "course"
      ? target.semesterTitle
      : target.kind === "lecture"
        ? target.courseTitle
        : target.kind === "personalNote"
          ? target.notebookTitle
          : null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || busy) {
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        title: trimmed,
        lecturer: lecturer.trim() || undefined,
      });
      onClose();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={heading} description={description} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {parent && (
          <p className="rounded-lg border border-line bg-elevated px-3 py-2 text-[12px] text-muted">
            {t("create.parent")}: <span className="text-ink">{parent}</span>
          </p>
        )}

        <label className="block">
          <span className="mb-1.5 block text-[12px] font-medium">
            {t("create.name")}
          </span>
          <input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={placeholder}
            className={INPUT_CLASSES}
            disabled={busy}
          />
        </label>

        {target.kind === "course" && (
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("create.lecturer")}
            </span>
            <input
              value={lecturer}
              onChange={(event) => setLecturer(event.target.value)}
              placeholder={t("create.lecturerPlaceholder")}
              className={INPUT_CLASSES}
              disabled={busy}
            />
          </label>
        )}

        {error && (
          <p className="rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[12px] text-warn">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg border border-line bg-surface px-3.5 py-1.5 text-[12.5px] font-medium transition-colors hover:bg-elevated disabled:opacity-50"
          >
            {t("actions.cancel")}
          </button>
          <button
            type="submit"
            disabled={busy || !title.trim()}
            className="rounded-lg bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {busy ? t("create.busy") : t("create.submit")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
