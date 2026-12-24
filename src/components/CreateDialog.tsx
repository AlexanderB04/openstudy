import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { CreateTarget } from "../lib/createTargets";
import { Modal } from "./Modal";

type CreateDialogProps = {
  target: CreateTarget;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    lecturer?: string;
    level?: string | null;
    hours?: number | null;
    template?: string | null;
  }) => Promise<void>;
};

const INPUT_CLASSES =
  "w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[13.5px] outline-none transition-colors focus:border-accent";

export function CreateDialog({ target, onClose, onSubmit }: CreateDialogProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState("");
  const [lecturer, setLecturer] = useState("");
  const [level, setLevel] = useState("gk");
  const [hours, setHours] = useState("");
  const [template, setTemplate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSchool = target.kind === "course" || target.kind === "lecture"
    ? target.area === "schule"
    : false;

  const heading =
    target.kind === "course"
      ? isSchool
        ? t("create.schoolCourseTitle")
        : t("create.courseTitle")
      : target.kind === "lecture"
        ? isSchool
          ? t("create.schoolLectureTitle")
          : t("create.lectureTitle")
        : target.kind === "notebook"
          ? t("create.notebookTitle")
          : t("create.noteTitle");
  const description =
    target.kind === "course"
      ? isSchool
        ? t("create.schoolCourseDescription")
        : t("create.courseDescription")
      : target.kind === "lecture"
        ? isSchool
          ? t("create.schoolLectureDescription")
          : t("create.lectureDescription")
        : target.kind === "notebook"
          ? t("create.notebookDescription")
          : t("create.noteDescription");
  const placeholder =
    target.kind === "course"
      ? isSchool
        ? t("create.fachPlaceholder")
        : t("create.namePlaceholder")
      : target.kind === "lecture"
        ? isSchool
          ? t("create.lecturePlaceholder")
          : t("create.lecturePlaceholder")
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

    const parsedHours = Number.parseInt(hours, 10);
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        title: trimmed,
        lecturer: lecturer.trim() || undefined,
        level: isSchool && target.kind === "course" ? level : null,
        hours:
          isSchool && target.kind === "course" && Number.isFinite(parsedHours)
            ? parsedHours
            : null,
        template:
          isSchool && target.kind === "lecture" ? template || null : null,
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
          <>
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium">
                {isSchool ? t("create.lecturer") : t("create.lecturer")}
              </span>
              <input
                value={lecturer}
                onChange={(event) => setLecturer(event.target.value)}
                placeholder={
                  isSchool
                    ? t("create.teacherPlaceholder")
                    : t("create.lecturerPlaceholder")
                }
                className={INPUT_CLASSES}
                disabled={busy}
              />
            </label>
            {isSchool && (
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-medium">
                    {t("create.level")}
                  </span>
                  <select
                    value={level}
                    onChange={(event) => setLevel(event.target.value)}
                    className={INPUT_CLASSES}
                    disabled={busy}
                  >
                    <option value="gk">{t("create.levelGk")}</option>
                    <option value="lk">{t("create.levelLk")}</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-medium">
                    {t("create.hours")}
                  </span>
                  <input
                    type="number"
                    min="1"
                    max="40"
                    value={hours}
                    onChange={(event) => setHours(event.target.value)}
                    placeholder="z. B. 5"
                    className={INPUT_CLASSES}
                    disabled={busy}
                  />
                </label>
              </div>
            )}
          </>
        )}

        {target.kind === "lecture" && isSchool && (
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("create.template")}
            </span>
            <select
              value={template}
              onChange={(event) => setTemplate(event.target.value)}
              className={INPUT_CLASSES}
              disabled={busy}
            >
              <option value="">{t("create.templateNone")}</option>
              <option value="math">{t("create.templateMath")}</option>
              <option value="language">{t("create.templateLanguage")}</option>
              <option value="science">{t("create.templateScience")}</option>
              <option value="coding">{t("create.templateCoding")}</option>
            </select>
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
