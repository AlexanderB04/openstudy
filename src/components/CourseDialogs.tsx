import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { CourseNode, NotebookNode } from "../lib/api";
import { Modal } from "./Modal";

const INPUT =
  "w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[13px] outline-none transition-colors focus:border-accent";

export function CourseDialog({
  initial,
  onClose,
  onSubmit,
}: {
  initial: CourseNode;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    lecturer: string | null;
    credits: number | null;
    color: string | null;
    level: string | null;
    hours: number | null;
  }) => Promise<void>;
}) {
  const { t } = useTranslation();
  const isSchool = initial.area === "schule";
  const [title, setTitle] = useState(initial.title);
  const [lecturer, setLecturer] = useState(initial.lecturer ?? "");
  const [level, setLevel] = useState(initial.level || "gk");
  const [hours, setHours] = useState(initial.hours ? String(initial.hours) : "");
  const [credits, setCredits] = useState(
    initial.credits ? String(initial.credits) : "",
  );
  const [color, setColor] = useState(initial.color || "#206A4F");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || busy) return;

    const parsedCredits = Number.parseInt(credits, 10);
    const parsedHours = Number.parseInt(hours, 10);
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        title: title.trim(),
        lecturer: lecturer.trim() || null,
        credits: Number.isFinite(parsedCredits) ? parsedCredits : null,
        color,
        level: isSchool ? level : null,
        hours: isSchool && Number.isFinite(parsedHours) ? parsedHours : null,
      });
      onClose();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={t("create.editCourseTitle")}
      description={t("create.editCourseDescription")}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-medium">
            {t("create.name")}
          </span>
          <input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className={INPUT}
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {isSchool ? t("create.lecturer") : t("create.lecturer")}
            </span>
            <input
              value={lecturer}
              onChange={(event) => setLecturer(event.target.value)}
              className={INPUT}
            />
          </label>
          {isSchool ? (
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
                className={INPUT}
              />
            </label>
          ) : (
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium">
                {t("create.credits")}
              </span>
              <input
                type="number"
                min="0"
                max="60"
                value={credits}
                onChange={(event) => setCredits(event.target.value)}
                className={INPUT}
              />
            </label>
          )}
        </div>

        {isSchool && (
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("create.level")}
            </span>
            <select
              value={level}
              onChange={(event) => setLevel(event.target.value)}
              className={INPUT}
            >
              <option value="gk">{t("create.levelGk")}</option>
              <option value="lk">{t("create.levelLk")}</option>
            </select>
          </label>
        )}

        <label className="flex items-center gap-3">
          <span className="text-[12px] font-medium">{t("create.color")}</span>
          <input
            type="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            className="h-8 w-12 cursor-pointer rounded border border-line bg-elevated p-0.5"
          />
          <span className="font-mono text-[11px] text-muted">{color}</span>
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
            {busy ? t("create.busy") : t("actions.save")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function NotebookDialog({
  initial,
  onClose,
  onSubmit,
}: {
  initial: NotebookNode;
  onClose: () => void;
  onSubmit: (data: { title: string; color: string | null }) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(initial.title);
  const [color, setColor] = useState(initial.color || "#206A4F");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || busy) return;

    setBusy(true);
    setError(null);
    try {
      await onSubmit({ title: title.trim(), color });
      onClose();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={t("create.editNotebookTitle")}
      description={t("create.editNotebookDescription")}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-medium">
            {t("create.name")}
          </span>
          <input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className={INPUT}
          />
        </label>

        <label className="flex items-center gap-3">
          <span className="text-[12px] font-medium">{t("create.color")}</span>
          <input
            type="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            className="h-8 w-12 cursor-pointer rounded border border-line bg-elevated p-0.5"
          />
          <span className="font-mono text-[11px] text-muted">{color}</span>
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
            {busy ? t("create.busy") : t("actions.save")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
