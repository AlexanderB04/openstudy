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
  area = "studium",
  onClose,
  onSubmit,
}: {
  initial?: ProgramNode;
  area?: "studium" | "schule";
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    degree: string;
    start: number | null;
    area: "studium" | "schule";
    schoolType: string | null;
  }) => Promise<void>;
}) {
  const { t } = useTranslation();
  const isSchool = (initial?.area as "studium" | "schule" | undefined) === "schule" || area === "schule";
  const [title, setTitle] = useState(initial?.title ?? "");
  const [degree, setDegree] = useState(
    initial?.degree || (isSchool ? "abitur" : "bachelor"),
  );
  const [schoolType, setSchoolType] = useState(
    initial?.schoolType || "gymnasium",
  );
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
        area: isSchool ? "schule" : "studium",
        schoolType: isSchool ? schoolType : null,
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
        initial
          ? isSchool
            ? t("create.editSchoolTitle")
            : t("create.editProgramTitle")
          : isSchool
            ? t("create.schoolTitle")
            : t("create.programTitle")
      }
      description={
        isSchool ? t("create.schoolDescription") : t("create.programDescription")
      }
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
            placeholder={
              isSchool
                ? t("create.schoolPlaceholder")
                : t("create.programPlaceholder")
            }
            className={INPUT}
          />
        </label>

        {isSchool && (
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("create.schoolType")}
            </span>
            <select
              value={schoolType}
              onChange={(event) => setSchoolType(event.target.value)}
              className={INPUT}
            >
              <option value="gymnasium">{t("create.schoolTypeGymnasium")}</option>
              <option value="realschule">{t("create.schoolTypeRealschule")}</option>
              <option value="gesamtschule">{t("create.schoolTypeGesamtschule")}</option>
              <option value="grundschule">{t("create.schoolTypeGrundschule")}</option>
              <option value="berufsschule">{t("create.schoolTypeBerufsschule")}</option>
              <option value="other">{t("create.schoolTypeOther")}</option>
            </select>
          </label>
        )}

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
              {isSchool ? (
                <>
                  <option value="abitur">{t("create.degreeAbitur")}</option>
                  <option value="msa">{t("create.degreeMsa")}</option>
                  <option value="other">{t("create.degreeOther")}</option>
                </>
              ) : (
                <>
                  <option value="bachelor">{t("create.degreeBachelor")}</option>
                  <option value="master">{t("create.degreeMaster")}</option>
                  <option value="diplom">{t("create.degreeDiplom")}</option>
                  <option value="other">{t("create.degreeOther")}</option>
                </>
              )}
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
  const next = String((year + 1) % 100).padStart(2, "0");
  switch (term) {
    case "wise":
      return `WiSe ${year}/${next}`;
    case "sose":
      return `SoSe ${year}`;
    case "hj1":
      return `1. Halbjahr ${year}/${next}`;
    case "hj2":
      return `2. Halbjahr ${year}/${next}`;
    default:
      return `SoSe ${year}`;
  }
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
  const initialIsSchool = initial?.term === "hj1" || initial?.term === "hj2";
  const [programDir, setProgramDir] = useState(
    defaultProgramDir ?? programs[0]?.dir ?? "",
  );
  const selectedProgram = programs.find((entry) => entry.dir === programDir);
  const isSchool = selectedProgram?.area === "schule" || (!selectedProgram && initialIsSchool);
  const [term, setTerm] = useState(
    initial ? initial.term : isSchool ? "hj1" : "wise",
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
  const activeTerm = isSchool
    ? term === "hj2"
      ? "hj2"
      : "hj1"
    : term === "sose"
      ? "sose"
      : "wise";

  function changeProgram(nextDir: string) {
    setProgramDir(nextDir);
    const nextProgram = programs.find((entry) => entry.dir === nextDir);
    const nextIsSchool = nextProgram?.area === "schule";
    if (nextIsSchool && term !== "hj1" && term !== "hj2") {
      setTerm("hj1");
    } else if (!nextIsSchool && term !== "wise" && term !== "sose") {
      setTerm("wise");
    }
  }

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
        term: activeTerm,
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
        initial
          ? isSchool
            ? t("create.editHalfYearTitle")
            : t("create.editSemesterTitle")
          : isSchool
            ? t("create.halfYearTitle")
            : t("create.semesterTitle")
      }
      description={
        isSchool ? t("create.halfYearDescription") : t("create.semesterDescription")
      }
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-medium">
            {isSchool ? t("create.school") : t("create.program")}
          </span>
          <select
            value={programDir}
            onChange={(event) => changeProgram(event.target.value)}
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
            {isSchool ? t("create.halfYear") : t("create.term")}
          </span>
          <div className="flex items-center gap-1 rounded-lg border border-line bg-elevated p-0.5 text-[12px] font-medium">
            {(isSchool
              ? ([
                  ["hj1", t("create.halfYear1")],
                  ["hj2", t("create.halfYear2")],
                ] as const)
              : ([
                  ["wise", t("create.wise")],
                  ["sose", t("create.sose")],
                ] as const)
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setTerm(value)}
                className={`flex-1 rounded-md px-2 py-1.5 transition-colors ${
                  activeTerm === value
                    ? "bg-surface text-accent shadow-sm ring-1 ring-line"
                    : "text-muted hover:text-ink"
                }`}
              >
                {label}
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
              {isSchool ? t("create.gradeLevel") : t("create.number")}
            </span>
            <input
              type="number"
              min="1"
              max={isSchool ? "13" : "30"}
              value={number}
              onChange={(event) => setNumber(event.target.value)}
              placeholder={isSchool ? t("create.gradePlaceholder") : t("create.numberPlaceholder")}
              className={INPUT}
            />
          </label>
        </div>

        <p className="rounded-lg border border-line bg-elevated px-3 py-2 text-[12px] text-muted">
          {t("create.preview", {
            label: semesterLabel(activeTerm, previewYear),
            number:
              parsedNumber > 0
                ? isSchool
                  ? ` · ${t("create.gradeLevel")} ${parsedNumber}`
                  : t("create.numberShort", { value: parsedNumber })
                : "",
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
