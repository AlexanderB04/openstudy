import { open } from "@tauri-apps/plugin-dialog";
import {
  Check,
  FileText,
  Loader2,
  Play,
  Target,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  api,
  type CourseProgress,
  type DeckSummary,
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

export function ProgressPage({ notes, onOpenNote }: ProgressPageProps) {
  const { t } = useTranslation();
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

  useEffect(() => {
    void loadDecks();
  }, []);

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
    </div>
  );
}
