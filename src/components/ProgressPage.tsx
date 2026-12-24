import { open } from "@tauri-apps/plugin-dialog";
import {
  Check,
  FileText,
  GraduationCap,
  Loader2,
  Play,
  Plus,
  Target,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  api,
  type CourseProgress,
  type DeckSummary,
  type GradeEntry,
  type GradeSummary,
  type QuizQuestion,
} from "../lib/api";
import type { NoteTarget } from "../lib/links";

type ProgressPageProps = {
  notes: NoteTarget[];
  onOpenNote: (path: string) => void;
};

type QuizState = {
  title: string;
  questions: QuizQuestion[];
  index: number;
  revealed: boolean;
  results: ("known" | "unsure" | "unknown")[];
  finished: boolean;
};

function pct(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * 100) : 0;
}

function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function ProgressPage({ notes, onOpenNote }: ProgressPageProps) {
  const { t, i18n } = useTranslation();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [deckDir, setDeckDir] = useState("");
  const [progress, setProgress] = useState<CourseProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [notePath, setNotePath] = useState("");
  const [quiz, setQuiz] = useState<QuizState | null>(null);
  const [answerInput, setAnswerInput] = useState("");
  const [quizBusy, setQuizBusy] = useState(false);

  const [grades, setGrades] = useState<GradeEntry[]>([]);
  const [gradeSummary, setGradeSummary] = useState<GradeSummary | null>(null);
  const [gradeTitle, setGradeTitle] = useState("");
  const [gradeKind, setGradeKind] = useState("klausur");
  const [gradeValue, setGradeValue] = useState("");
  const [gradePoints, setGradePoints] = useState("");
  const [gradeMax, setGradeMax] = useState("");
  const [gradeWeight, setGradeWeight] = useState("1");
  const [gradeDate, setGradeDate] = useState(todayIso());
  const [gradeCourse, setGradeCourse] = useState("");
  const [gradeBusy, setGradeBusy] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);

  async function loadDecks() {
    try {
      const list = await api.listDecks();
      setDecks(list);
      setDeckDir((current) => current || list[0]?.dir || "");
      setError(null);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setLoading(false);
    }
  }

  async function loadGrades() {
    try {
      const [entries, summary] = await Promise.all([
        api.listGrades(),
        api.gradeSummary(),
      ]);
      setGrades(entries);
      setGradeSummary(summary);
    } catch (cause) {
      setError(String(cause));
    }
  }

  useEffect(() => {
    void loadDecks();
    void loadGrades();
  }, []);

  async function addGrade() {
    if (!gradeTitle.trim() || gradeBusy) return;
    const parsedGrade = gradeValue.trim() ? Number.parseFloat(gradeValue.replace(",", ".")) : null;
    const parsedPoints = gradePoints.trim() ? Number.parseFloat(gradePoints.replace(",", ".")) : null;
    const parsedMax = gradeMax.trim() ? Number.parseFloat(gradeMax.replace(",", ".")) : null;
    const parsedWeight = gradeWeight.trim() ? Number.parseFloat(gradeWeight.replace(",", ".")) : 1;
    if (
      (parsedGrade !== null && !Number.isFinite(parsedGrade)) ||
      (parsedPoints !== null && !Number.isFinite(parsedPoints)) ||
      (parsedMax !== null && !Number.isFinite(parsedMax)) ||
      (parsedWeight !== null && !Number.isFinite(parsedWeight))
    ) {
      setError(t("grades.invalidNumber"));
      return;
    }
    setGradeBusy(true);
    setError(null);
    try {
      await api.addGrade({
        title: gradeTitle.trim(),
        kind: gradeKind,
        grade: parsedGrade,
        points: parsedPoints,
        maxPoints: parsedMax,
        weight: parsedWeight,
        date: gradeDate || null,
        course: gradeCourse.trim() || null,
      });
      setGradeTitle("");
      setGradeValue("");
      setGradePoints("");
      setGradeMax("");
      setGradeCourse("");
      await loadGrades();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setGradeBusy(false);
    }
  }

  async function removeGrade(id: string) {
    try {
      await api.deleteGrade(id);
      await loadGrades();
    } catch (cause) {
      setError(String(cause));
    }
  }

  async function importAnki() {
    if (!deckDir) return;
    setError(null);
    setImportMessage(null);
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "Anki", extensions: ["apkg"] }],
      });
      if (typeof selected !== "string") return;
      const added = await api.importAnki(deckDir, selected);
      setImportMessage(t("progress.importAnkiDone", { value: added }));
      await loadDecks();
    } catch (cause) {
      setError(String(cause));
    }
  }

  async function importMarkdown() {
    if (!deckDir) return;
    setError(null);
    setImportMessage(null);
    try {
      const selected = await open({ directory: true, multiple: false });
      if (typeof selected !== "string") return;
      const added = await api.importMarkdownFolder(deckDir, selected);
      setImportMessage(t("progress.importMarkdownDone", { value: added }));
    } catch (cause) {
      setError(String(cause));
    }
  }

  useEffect(() => {
    if (!deckDir) {
      setProgress(null);
      return;
    }
    let active = true;
    setProgress(null);
    void api
      .courseProgress(deckDir)
      .then((value) => {
        if (active) setProgress(value);
      })
      .catch((cause) => {
        if (active) setError(String(cause));
      });
    return () => {
      active = false;
    };
  }, [deckDir]);

  useEffect(() => {
    if (!notePath && notes.length > 0) {
      setNotePath(notes[0].path);
    }
  }, [notes, notePath]);

  async function startQuiz() {
    const chosen = notes.find((note) => note.path === notePath);
    if (!chosen || quizBusy) return;
    setQuizBusy(true);
    setError(null);
    setMessage(null);
    try {
      const questions = await api.generateQuiz(chosen.path);
      setQuiz({
        title: chosen.title,
        questions,
        index: 0,
        revealed: false,
        results: [],
        finished: questions.length === 0,
      });
      setAnswerInput("");
    } catch (cause) {
      setError(String(cause));
    } finally {
      setQuizBusy(false);
    }
  }

  function rateQuiz(value: "known" | "unsure" | "unknown") {
    if (!quiz) return;
    const results = [...quiz.results, value];
    if (quiz.index + 1 >= quiz.questions.length) {
      setQuiz({ ...quiz, results, finished: true, revealed: true });
    } else {
      setQuiz({
        ...quiz,
        results,
        index: quiz.index + 1,
        revealed: false,
      });
      setAnswerInput("");
    }
  }

  async function importVocab() {
    if (!deckDir) return;
    setError(null);
    setMessage(null);
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "CSV", extensions: ["csv", "txt", "tsv"] }],
      });
      if (typeof selected !== "string") return;
      const added = await api.importVocabCsv(deckDir, selected);
      setMessage(t("vocab.imported", { value: added }));
    } catch (cause) {
      setError(String(cause));
    }
  }

  const currentQuestion = quiz && !quiz.finished ? quiz.questions[quiz.index] : null;

  return (
    <div className="os-rise mx-auto max-w-4xl px-10 py-10">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <Target size={22} />
      </div>
      <h1 className="mt-5 font-serif text-[34px] leading-tight tracking-[-0.02em]">
        {t("progress.title")}
      </h1>
      <p className="mt-1.5 max-w-xl text-[13.5px] leading-relaxed text-muted">
        {t("progress.subtitle")}
      </p>

      {error && (
        <p className="mt-4 rounded-xl border border-warn/30 bg-warn/10 px-4 py-2.5 text-[12px] text-warn">
          {error}
        </p>
      )}
      {message && (
        <p className="mt-4 rounded-xl border border-accent/30 bg-accent-soft px-4 py-2.5 text-[12px] text-accent">
          {message}
        </p>
      )}

      <section className="mt-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
            {t("progress.objectivesTitle")}
          </h2>
          <label className="flex items-center gap-2 text-[12px]">
            <span className="text-muted">{t("progress.course")}</span>
            <select
              value={deckDir}
              onChange={(event) => setDeckDir(event.target.value)}
              className="max-w-64 rounded-lg border border-line bg-elevated px-2.5 py-1.5 text-[12px] outline-none focus:border-accent"
            >
              {decks.map((deck) => (
                <option key={deck.dir} value={deck.dir}>
                  {deck.title} ({deck.total})
                </option>
              ))}
            </select>
          </label>
        </div>

        {loading ? (
          <div className="mt-4 h-24 animate-pulse rounded-2xl bg-elevated" />
        ) : decks.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-line px-4 py-4 text-[12.5px] text-muted">
            {t("progress.noDecks")}
          </p>
        ) : !progress ? (
          <div className="mt-4 h-24 animate-pulse rounded-2xl bg-elevated" />
        ) : progress.total === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed border-line bg-surface/60 p-6">
            <h3 className="text-[14px] font-semibold">{t("progress.emptyTitle")}</h3>
            <p className="mt-1.5 max-w-lg text-[12.5px] leading-relaxed text-muted">
              {t("progress.emptyBody")}
            </p>
          </div>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-3 gap-3">
              {[
                { label: t("progress.total"), value: progress.total, color: "bg-ink/70" },
                { label: t("progress.covered"), value: progress.covered, color: "bg-accent/60" },
                { label: t("progress.mastered"), value: progress.mastered, color: "bg-accent" },
              ].map((item) => (
                <div key={item.label} className="rounded-2xl border border-line bg-surface p-4">
                  <p className="text-[10.5px] uppercase tracking-wide text-muted">{item.label}</p>
                  <p className="mt-1.5 text-[24px] font-semibold leading-none">{item.value}</p>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-elevated">
                    <div className={`h-full rounded-full ${item.color}`} style={{ width: `${pct(item.value, progress.total)}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <ul className="mt-3 space-y-1.5">
              {progress.objectives.map((objective, index) => {
                const mastered = objective.masteredCount > 0;
                const covered = objective.cardCount > 0;
                return (
                  <li
                    key={`${objective.notePath}-${index}`}
                    className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-4 py-2.5"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        mastered
                          ? "border-accent bg-accent text-accent-ink"
                          : covered
                            ? "border-accent/50 bg-accent-soft text-accent"
                            : "border-line text-muted"
                      }`}
                    >
                      {mastered ? <Check size={11} /> : covered ? <span className="h-1.5 w-1.5 rounded-full bg-accent" /> : null}
                    </span>
                    <span className="min-w-0 flex-1 text-[13px]">{objective.text}</span>
                    <span className="text-[10.5px] text-muted">{objective.noteTitle}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        covered
                          ? "bg-accent-soft text-accent"
                          : "border border-dashed border-line text-muted"
                      }`}
                    >
                      {covered
                        ? t("progress.cards", { count: objective.cardCount, due: objective.dueCount })
                        : t("progress.noCards")}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenNote(objective.notePath)}
                      className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-accent"
                    >
                      <FileText size={11} />
                      {t("progress.openNote")}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
          {t("quiz.title")}
        </h2>
        <p className="mt-1 text-[12px] text-muted">{t("quiz.subtitle")}</p>

        {!quiz || quiz.finished ? (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select
                value={notePath}
                onChange={(event) => setNotePath(event.target.value)}
                className="min-w-56 flex-1 rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none focus:border-accent"
              >
                {notes.map((note) => (
                  <option key={note.path} value={note.path}>
                    {note.title} · {note.context}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!notePath || quizBusy}
                onClick={() => void startQuiz()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-[12.5px] font-medium text-accent-ink disabled:opacity-40"
              >
                {quizBusy ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
                {t("quiz.start")}
              </button>
            </div>

            {quiz?.finished && (
              <div className="mt-4 rounded-2xl border border-line bg-surface p-5">
                {quiz.questions.length === 0 ? (
                  <p className="text-[12.5px] text-muted">{t("quiz.empty")}</p>
                ) : (
                  <>
                    <h3 className="text-[14px] font-semibold">
                      {t("quiz.summaryTitle", { title: quiz.title })}
                    </h3>
                    <p className="mt-1 text-[12.5px] text-muted">
                      {t("quiz.summary", {
                        known: quiz.results.filter((value) => value === "known").length,
                        total: quiz.questions.length,
                      })}
                    </p>
                    <ul className="mt-3 space-y-1.5">
                      {quiz.questions.map((question, index) => {
                        const result = quiz.results[index];
                        if (!result || result === "known") return null;
                        return (
                          <li
                            key={question.id}
                            className="rounded-xl border border-line bg-elevated px-3 py-2"
                          >
                            <p className="text-[12.5px] font-medium">{question.prompt}</p>
                            <p className="mt-0.5 text-[12px] text-muted">{question.answer}</p>
                            <span className={`mt-1 inline-block rounded-full px-2 py-px text-[10px] ${result === "unknown" ? "bg-warn/15 text-warn" : "bg-elevated text-muted"}`}>
                              {t(`quiz.${result}`)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setQuiz(null)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[12px] font-medium"
                >
                  <X size={12} />
                  {t("actions.close")}
                </button>
              </div>
            )}
          </>
        ) : quiz && currentQuestion ? (
          <div className="mt-4 rounded-2xl border border-line bg-surface p-6">
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span>{quiz.title}</span>
              <span>{t("quiz.progress", { index: quiz.index + 1, count: quiz.questions.length })}</span>
            </div>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${((quiz.index + (quiz.revealed ? 1 : 0)) / quiz.questions.length) * 100}%` }}
              />
            </div>
            <p className="mt-5 whitespace-pre-wrap font-serif text-[22px] leading-snug">
              {currentQuestion.prompt}
            </p>
            {!quiz.revealed && currentQuestion.kind === "short" && (
              <textarea
                rows={2}
                value={answerInput}
                onChange={(event) => setAnswerInput(event.target.value)}
                placeholder={t("quiz.answerPlaceholder")}
                className="mt-4 w-full resize-none rounded-lg border border-line bg-elevated px-3 py-2 text-[13px] outline-none focus:border-accent"
              />
            )}
            {quiz.revealed ? (
              <>
                <div className="my-4 border-t border-line" />
                <p className="text-[14px] leading-relaxed">{currentQuestion.answer}</p>
                <div className="mt-5 grid grid-cols-3 gap-2">
                  {(
                    [
                      ["known", "border-accent/40 text-accent hover:bg-accent-soft"],
                      ["unsure", "border-line text-ink hover:bg-elevated"],
                      ["unknown", "border-warn/40 text-warn hover:bg-warn/10"],
                    ] as const
                  ).map(([value, classes]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => rateQuiz(value)}
                      className={`rounded-xl border py-2 text-[12.5px] font-medium ${classes}`}
                    >
                      {t(`quiz.${value}`)}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setQuiz({ ...quiz, revealed: true })}
                className="mt-4 w-full rounded-xl bg-accent py-2.5 text-[13px] font-medium text-accent-ink"
              >
                {t("quiz.showAnswer")}
              </button>
            )}
            <button
              type="button"
              onClick={() => setQuiz(null)}
              className="mt-3 text-[11.5px] text-muted hover:text-ink"
            >
              {t("actions.cancel")}
            </button>
          </div>
        ) : null}
      </section>

      <section className="mt-10">
        <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
          {t("vocab.title")}
        </h2>
        <p className="mt-1 max-w-xl text-[12px] leading-relaxed text-muted">{t("vocab.subtitle")}</p>
        <button
          type="button"
          disabled={!deckDir}
          onClick={() => void importVocab()}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-[12.5px] font-medium disabled:opacity-40"
        >
          <Upload size={13} />
          {t("vocab.import")}
        </button>
      </section>

      <section className="mt-10">
        <h2 className="flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
          <GraduationCap size={13} />
          {t("grades.title")}
        </h2>
        <p className="mt-1 max-w-xl text-[12px] leading-relaxed text-muted">{t("grades.subtitle")}</p>

        <div className="mt-3 grid gap-5 lg:grid-cols-[1fr_340px]">
          <div>
            {gradeSummary && (
              <div className="mb-3 flex items-center gap-4 rounded-2xl border border-line bg-surface px-4 py-3">
                <span className="text-[26px] font-semibold leading-none">
                  {gradeSummary.average !== null
                    ? gradeSummary.average.toLocaleString(i18n.language === "de" ? "de-DE" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                    : "–"}
                </span>
                <span className="text-[12px] text-muted">
                  {t("grades.average", { value: gradeSummary.count })} · {t("grades.totalWeight", { value: gradeSummary.totalWeight })}
                </span>
              </div>
            )}
            {grades.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line px-4 py-4 text-[12.5px] text-muted">
                {t("grades.empty")}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {grades.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">{entry.title}</span>
                      <span className="mt-0.5 block text-[10.5px] text-muted">
                        {entry.date} · {t(`grades.kind.${entry.kind}`)}
                        {entry.course ? ` · ${entry.course}` : ""}
                        {entry.points !== null && entry.maxPoints !== null
                          ? ` · ${entry.points}/${entry.maxPoints} ${t("grades.pointsShort")}`
                          : ""}
                        {` · ×${entry.weight}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-[15px] font-semibold">
                      {entry.grade !== null
                        ? entry.grade.toLocaleString(i18n.language === "de" ? "de-DE" : "en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })
                        : "–"}
                    </span>
                    <button
                      type="button"
                      onClick={() => void removeGrade(entry.id)}
                      aria-label={t("sidebar.delete")}
                      className="text-muted hover:text-warn"
                    >
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void addGrade();
            }}
            className="space-y-2.5 rounded-2xl border border-line bg-surface p-4"
          >
            <h3 className="text-[13px] font-semibold">{t("grades.addTitle")}</h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">{t("grades.gradeTitle")}</span>
                <input
                  value={gradeTitle}
                  onChange={(event) => setGradeTitle(event.target.value)}
                  placeholder={t("grades.gradePlaceholder")}
                  className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none focus:border-accent"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">{t("grades.kindLabel")}</span>
                <select
                  value={gradeKind}
                  onChange={(event) => setGradeKind(event.target.value)}
                  className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none focus:border-accent"
                >
                  <option value="klausur">{t("grades.kind.klausur")}</option>
                  <option value="test">{t("grades.kind.test")}</option>
                  <option value="muendlich">{t("grades.kind.muendlich")}</option>
                  <option value="hausaufgabe">{t("grades.kind.hausaufgabe")}</option>
                  <option value="sonstiges">{t("grades.kind.sonstiges")}</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">{t("grades.gradeValue")}</span>
                <input
                  value={gradeValue}
                  onChange={(event) => setGradeValue(event.target.value)}
                  placeholder="1,0–6,0"
                  className="w-full rounded-lg border border-line bg-elevated px-2.5 py-2 text-[12.5px] outline-none focus:border-accent"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">{t("grades.points")}</span>
                <input
                  value={gradePoints}
                  onChange={(event) => setGradePoints(event.target.value)}
                  className="w-full rounded-lg border border-line bg-elevated px-2.5 py-2 text-[12.5px] outline-none focus:border-accent"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">{t("grades.maxPoints")}</span>
                <input
                  value={gradeMax}
                  onChange={(event) => setGradeMax(event.target.value)}
                  className="w-full rounded-lg border border-line bg-elevated px-2.5 py-2 text-[12.5px] outline-none focus:border-accent"
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">{t("grades.weight")}</span>
                <input
                  value={gradeWeight}
                  onChange={(event) => setGradeWeight(event.target.value)}
                  className="w-full rounded-lg border border-line bg-elevated px-2.5 py-2 text-[12.5px] outline-none focus:border-accent"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">{t("grades.date")}</span>
                <input
                  type="date"
                  value={gradeDate}
                  onChange={(event) => setGradeDate(event.target.value)}
                  className="w-full rounded-lg border border-line bg-elevated px-2 py-2 text-[12px] outline-none focus:border-accent"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">{t("grades.course")}</span>
                <input
                  value={gradeCourse}
                  onChange={(event) => setGradeCourse(event.target.value)}
                  className="w-full rounded-lg border border-line bg-elevated px-2.5 py-2 text-[12.5px] outline-none focus:border-accent"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={gradeBusy || !gradeTitle.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-[12.5px] font-medium text-accent-ink disabled:opacity-40"
            >
              <Plus size={13} />
              {t("grades.add")}
            </button>
          </form>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
          {t("progress.importTitle")}
        </h2>
        <p className="mt-1 max-w-xl text-[12px] leading-relaxed text-muted">{t("progress.importSubtitle")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!deckDir}
            onClick={() => void importAnki()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-[12.5px] font-medium disabled:opacity-40"
          >
            <Upload size={13} />
            {t("progress.importAnki")}
          </button>
          <button
            type="button"
            disabled={!deckDir}
            onClick={() => void importMarkdown()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-[12.5px] font-medium disabled:opacity-40"
          >
            <Upload size={13} />
            {t("progress.importMarkdown")}
          </button>
        </div>
        {importMessage && (
          <p className="mt-3 text-[12px] text-accent">{importMessage}</p>
        )}
      </section>
    </div>
  );
}
