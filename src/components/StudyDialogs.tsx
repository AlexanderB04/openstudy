import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type {
  ProgramNode,
  SemesterNode,
} from "../lib/api";
import { Modal } from "./Modal";

const INPUT =
  "w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[13px] outline-none transition-colors focus:border-accent";

export function ProgramDialog({
  initial,
  onClose,
  onSubmit,
}: {
  initial?: ProgramNode;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    degree: string;
    start: number | null;
  }) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [degree, setDegree] = useState(initial?.degree || "bachelor");
  const [start, setStart] = useState(
    String(initial?.start ?? new Date().getFullYear()),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || busy) return;

    setBusy(true);
    setError(null);
    try {
      const year = Number.parseInt(start, 10);
      await onSubmit({
        title: title.trim(),
        degree,
        start: Number.isFinite(year) ? year : null,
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
      title={
        initial ? t("create.editProgramTitle") : t("create.programTitle")
      }
      description={t("create.programDescription")}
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
            placeholder={t("create.programPlaceholder")}
            className={INPUT}
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("create.degree")}
            </span>
            <select
              value={degree}
              onChange={(event) => setDegree(event.target.value)}
              className={INPUT}
            >
              <option value="bachelor">{t("create.degreeBachelor")}</option>
              <option value="master">{t("create.degreeMaster")}</option>
              <option value="diplom">{t("create.degreeDiplom")}</option>
              <option value="other">{t("create.degreeOther")}</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("create.startYear")}
            </span>
            <input
              type="number"
              min="1900"
              max="2200"
              value={start}
              onChange={(event) => setStart(event.target.value)}
              className={INPUT}
            />
          </label>
        </div>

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
            {busy ? t("create.busy") : initial ? t("actions.save") : t("create.submit")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function semesterLabel(term: string, year: number): string {
  return term === "wise"
    ? `WiSe ${year}/${String((year + 1) % 100).padStart(2, "0")}`
    : `SoSe ${year}`;
}

export function SemesterDialog({
  programs,
  defaultProgramDir,
  initial,
  onClose,
  onSubmit,
}: {
  programs: ProgramNode[];
  defaultProgramDir?: string;
  initial?: SemesterNode;
  onClose: () => void;
  onSubmit: (data: {
    programDir: string;
    term: string;
    year: number;
    number: number | null;
  }) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [programDir, setProgramDir] = useState(
    defaultProgramDir ?? programs[0]?.dir ?? "",
  );
  const [term, setTerm] = useState<"wise" | "sose">(
    initial?.term === "sose" ? "sose" : "wise",
  );
  const [year, setYear] = useState(
    String(initial?.year ?? new Date().getFullYear()),
  );
  const [number, setNumber] = useState(
    initial?.number ? String(initial.number) : "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedYear = Number.parseInt(year, 10);
  const previewYear = Number.isFinite(parsedYear) ? parsedYear : new Date().getFullYear();
  const parsedNumber = Number.parseInt(number, 10);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!programDir || busy) return;

    if (!Number.isFinite(parsedYear)) {
      setError(t("create.invalidYear"));
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        programDir,
        term,
        year: parsedYear,
        number: Number.isFinite(parsedNumber) && parsedNumber > 0 ? parsedNumber : null,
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
      title={
        initial ? t("create.editSemesterTitle") : t("create.semesterTitle")
      }
      description={t("create.semesterDescription")}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-medium">
            {t("create.program")}
          </span>
          <select
            value={programDir}
            onChange={(event) => setProgramDir(event.target.value)}
            disabled={Boolean(initial)}
            className={INPUT}
          >
            {programs.map((program) => (
              <option key={program.dir} value={program.dir}>
                {program.title}
              </option>
            ))}
          </select>
        </label>

        <div>
          <span className="mb-1.5 block text-[12px] font-medium">
            {t("create.term")}
          </span>
          <div className="flex items-center gap-1 rounded-lg border border-line bg-elevated p-0.5 text-[12px] font-medium">
            {(["wise", "sose"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setTerm(value)}
                className={`flex-1 rounded-md px-2 py-1.5 transition-colors ${
                  term === value
                    ? "bg-surface text-accent shadow-sm ring-1 ring-line"
                    : "text-muted hover:text-ink"
                }`}
              >
                {value === "wise" ? t("create.wise") : t("create.sose")}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("create.year")}
            </span>
            <input
              type="number"
              min="1900"
              max="2200"
              value={year}
              onChange={(event) => setYear(event.target.value)}
              className={INPUT}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("create.number")}
            </span>
            <input
              type="number"
              min="1"
              max="30"
              value={number}
              onChange={(event) => setNumber(event.target.value)}
              placeholder={t("create.numberPlaceholder")}
              className={INPUT}
            />
          </label>
        </div>

        <p className="rounded-lg border border-line bg-elevated px-3 py-2 text-[12px] text-muted">
          {t("create.preview", {
            label: semesterLabel(term, previewYear),
            number: parsedNumber > 0 ? t("create.numberShort", { value: parsedNumber }) : "",
          })}
        </p>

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
            disabled={busy || !programDir}
            className="rounded-lg bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-ink disabled:opacity-40"
          >
            {busy ? t("create.busy") : initial ? t("actions.save") : t("create.submit")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
