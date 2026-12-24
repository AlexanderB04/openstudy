import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type WorkspaceInfo } from "../lib/api";
import { Modal } from "./Modal";

type Row = { dir: string; title: string };
type ProgramRow = Row & { semesters: Row[] };

export function OrderDialog({
  info,
  onClose,
  onSaved,
}: {
  info: WorkspaceInfo;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [programs, setPrograms] = useState<ProgramRow[]>(
    [...info.programs, ...(info.school ?? [])].map((program) => ({
      dir: program.dir,
      title: program.title,
      semesters: program.semesters.map((semester) => ({
        dir: semester.dir,
        title: semester.title,
      })),
    })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function moveProgram(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= programs.length) return;
    const next = [...programs];
    [next[index], next[target]] = [next[target], next[index]];
    setPrograms(next);
  }

  function moveSemester(programIndex: number, index: number, delta: number) {
    const semesters = programs[programIndex].semesters;
    const target = index + delta;
    if (target < 0 || target >= semesters.length) return;

    const next = [...programs];
    const updated = [...semesters];
    [updated[index], updated[target]] = [updated[target], updated[index]];
    next[programIndex] = { ...next[programIndex], semesters: updated };
    setPrograms(next);
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api.reorderPrograms(programs.map((program) => program.dir));
      for (const program of programs) {
        await api.reorderSemesters(
          program.dir,
          program.semesters.map((semester) => semester.dir),
        );
      }
      onSaved();
      onClose();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  const arrow =
    "flex h-6 w-6 items-center justify-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-ink disabled:opacity-25";

  return (
    <Modal
      title={t("order.title")}
      description={t("order.description")}
      onClose={onClose}
    >
      <div className="max-h-[55vh] space-y-2 overflow-y-auto">
        {programs.map((program, programIndex) => (
          <div
            key={program.dir}
            className="rounded-lg border border-line bg-elevated p-2"
          >
            <div className="flex items-center gap-1">
              <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">
                {program.title}
              </span>
              <button
                type="button"
                aria-label={t("order.up")}
                disabled={programIndex === 0}
                onClick={() => moveProgram(programIndex, -1)}
                className={arrow}
              >
                <ChevronUp size={13} />
              </button>
              <button
                type="button"
                aria-label={t("order.down")}
                disabled={programIndex === programs.length - 1}
                onClick={() => moveProgram(programIndex, 1)}
                className={arrow}
              >
                <ChevronDown size={13} />
              </button>
            </div>

            {program.semesters.length > 0 && (
              <div className="mt-1.5 space-y-0.5 border-t border-line pt-1.5">
                {program.semesters.map((semester, index) => (
                  <div key={semester.dir} className="flex items-center gap-1">
                    <span className="min-w-0 flex-1 truncate pl-1 text-[11.5px] text-muted">
                      {semester.title}
                    </span>
                    <button
                      type="button"
                      aria-label={t("order.up")}
                      disabled={index === 0}
                      onClick={() => moveSemester(programIndex, index, -1)}
                      className={arrow}
                    >
                      <ChevronUp size={12} />
                    </button>
                    <button
                      type="button"
                      aria-label={t("order.down")}
                      disabled={index === program.semesters.length - 1}
                      onClick={() => moveSemester(programIndex, index, 1)}
                      className={arrow}
                    >
                      <ChevronDown size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {error && (
        <p className="mt-3 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[12px] text-warn">
          {error}
        </p>
      )}

      <div className="mt-4 flex items-center justify-between gap-2">
        <p className="text-[10.5px] text-muted">{t("order.hint")}</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line bg-surface px-3.5 py-1.5 text-[12.5px] font-medium"
          >
            {t("actions.cancel")}
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={busy}
            className="rounded-lg bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-ink disabled:opacity-40"
          >
            {busy ? t("actions.saving") : t("order.save")}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function OrderListDialog({
  title,
  description,
  items,
  onClose,
  onSave,
}: {
  title: string;
  description: string;
  items: { dir: string; title: string }[];
  onClose: () => void;
  onSave: (dirs: string[]) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [rows, setRows] = useState(items);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target], next[index]];
    setRows(next);
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await onSave(rows.map((row) => row.dir));
      onClose();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  const arrow =
    "flex h-6 w-6 items-center justify-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-ink disabled:opacity-25";

  return (
    <Modal title={title} description={description} onClose={onClose}>
      <div className="max-h-[50vh] space-y-0.5 overflow-y-auto">
        {rows.map((row, index) => (
          <div
            key={row.dir}
            className="flex items-center gap-1 rounded-lg border border-line bg-elevated px-2.5 py-1.5"
          >
            <span className="min-w-0 flex-1 truncate text-[12px]">
              {row.title}
            </span>
            <button
              type="button"
              aria-label={t("order.up")}
              disabled={index === 0}
              onClick={() => move(index, -1)}
              className={arrow}
            >
              <ChevronUp size={13} />
            </button>
            <button
              type="button"
              aria-label={t("order.down")}
              disabled={index === rows.length - 1}
              onClick={() => move(index, 1)}
              className={arrow}
            >
              <ChevronDown size={13} />
            </button>
          </div>
        ))}
      </div>

      {error && (
        <p className="mt-3 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[12px] text-warn">
          {error}
        </p>
      )}

      <div className="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-line bg-surface px-3.5 py-1.5 text-[12.5px] font-medium"
        >
          {t("actions.cancel")}
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy}
          className="rounded-lg bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-ink disabled:opacity-40"
        >
          {busy ? t("actions.saving") : t("order.save")}
        </button>
      </div>
    </Modal>
  );
}
