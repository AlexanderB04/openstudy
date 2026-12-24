import { FolderInput, Loader2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Note, WorkspaceInfo } from "../lib/api";
import { Modal } from "./Modal";

type MoveTarget = {
  dir: string;
  label: string;
};

export function MoveNoteDialog({
  note,
  info,
  onClose,
  onMove,
}: {
  note: Note;
  info: WorkspaceInfo;
  onClose: () => void;
  onMove: (targetDir: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const personal = note.meta.area === "persoenlich";

  const targets: MoveTarget[] = personal
    ? info.notebooks
        .filter((notebook) => !note.path.startsWith(`${notebook.dir}/`))
        .map((notebook) => ({
          dir: notebook.dir,
          label: notebook.title,
        }))
    : (note.meta.area === "schule" ? info.school : info.programs).flatMap((program) =>
        program.semesters.flatMap((semester) =>
          semester.courses
            .filter((course) => !note.path.startsWith(`${course.dir}/`))
            .map((course) => ({
              dir: course.dir,
              label: `${program.title} › ${semester.title} › ${course.title}`,
            })),
        ),
      );

  const [selected, setSelected] = useState(targets[0]?.dir ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!selected || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onMove(selected);
      onClose();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={t("move.title")}
      description={
        personal ? t("move.descriptionNotebook") : t("move.descriptionStudy")
      }
      onClose={onClose}
    >
      {targets.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-3 py-4 text-[12.5px] text-muted">
          {t("move.empty")}
        </p>
      ) : (
        <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
          {targets.map((target) => (
            <label
              key={target.dir}
              className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 transition-colors ${
                selected === target.dir
                  ? "border-accent/50 bg-accent-soft"
                  : "border-line hover:bg-elevated"
              }`}
            >
              <input
                type="radio"
                name="move-target"
                value={target.dir}
                checked={selected === target.dir}
                onChange={() => setSelected(target.dir)}
                className="mt-0.5 accent-[var(--os-accent)]"
              />
              <span className="flex min-w-0 items-center gap-2 text-[12.5px]">
                <FolderInput size={13} className="shrink-0 text-muted" />
                <span className="truncate">{target.label}</span>
              </span>
            </label>
          ))}
        </div>
      )}

      <p className="mt-3 text-[11px] leading-relaxed text-muted">
        {t("move.hint")}
      </p>

      {error && (
        <p className="mt-3 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[12px] text-warn">
          {error}
        </p>
      )}

      <div className="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] font-medium transition-colors hover:bg-surface"
        >
          {t("actions.cancel")}
        </button>
        <button
          type="button"
          disabled={!selected || busy}
          onClick={() => void submit()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {busy ? (
            <Loader2 size={13} className="animate-spin" />
          ) : (
            <FolderInput size={13} />
          )}
          {t("move.action")}
        </button>
      </div>
    </Modal>
  );
}
