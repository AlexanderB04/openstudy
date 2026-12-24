import {
  ArrowLeft,
  BarChart3,
  Check,
  Clock,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  createEmptyCard,
  fsrs,
  Rating,
  type Card as FsrsCard,
} from "ts-fsrs";
import {
  api,
  type CardStats,
  type DeckSummary,
  type Flashcard,
  type FlashcardDeck,
} from "../lib/api";
import { Modal } from "./Modal";

const scheduler = fsrs();

type Grade = 1 | 2 | 3 | 4;

function hydrate(card: Flashcard): FsrsCard {
  const base = createEmptyCard(new Date(card.created || Date.now()));
  const raw = card.fsrs as Partial<FsrsCard> & {
    due?: string | Date;
    last_review?: string | Date | null;
  };

  if (!raw || !raw.due) {
    return base;
  }

  return {
    due: new Date(raw.due),
    stability: raw.stability ?? base.stability,
    difficulty: raw.difficulty ?? base.difficulty,
    scheduled_days: raw.scheduled_days ?? base.scheduled_days,
    learning_steps: raw.learning_steps ?? base.learning_steps,
    reps: raw.reps ?? base.reps,
    lapses: raw.lapses ?? base.lapses,
    state: raw.state ?? base.state,
    last_review: raw.last_review ? new Date(raw.last_review) : undefined,
  } as FsrsCard;
}

function serialize(card: FsrsCard): Record<string, unknown> {
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review?.toISOString() ?? null,
  };
}

function isDue(card: Flashcard, now: Date): boolean {
  const raw = card.fsrs as { due?: string } | undefined;
  if (!raw?.due) return true;
  return new Date(raw.due) <= now;
}

function normalizeAnswer(value: string): string {
  return value
    .toLowerCase()
    .replace(/[.,;:!?"'`´]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function questionOf(card: Flashcard): string {
  if (card.kind === "cloze") return card.cloze || card.front;
  if (card.kind === "image-occlusion") return card.front;
  return card.reversed ? card.back : card.front;
}

function answerOf(card: Flashcard): string {
  if (card.kind === "image-occlusion") return card.back;
  if (card.kind === "cloze") return "";
  return card.reversed ? card.front : card.back;
}

function ClozeText({
  text,
  revealed,
}: {
  text: string;
  revealed: boolean;
}) {
  const parts: { text: string; answer?: string; hint?: string }[] = [];
  const pattern = /\{\{c\d+::(.*?)(?:::(.*?))?\}\}/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) {
      parts.push({ text: text.slice(last, match.index) });
    }
    parts.push({ text: "", answer: match[1], hint: match[2] });
    last = match.index + match[0].length;
  }
  if (last < text.length) {
    parts.push({ text: text.slice(last) });
  }

  return (
    <span className="whitespace-pre-wrap">
      {parts.map((part, index) =>
        part.answer === undefined ? (
          <span key={index}>{part.text}</span>
        ) : revealed ? (
          <span
            key={index}
            className="rounded bg-accent-soft px-1 font-medium text-accent"
          >
            {part.answer}
          </span>
        ) : (
          <span
            key={index}
            className="mx-0.5 inline-block min-w-16 rounded border-b-2 border-dashed border-accent bg-accent-soft/40 px-2 text-center text-muted"
          >
            {part.hint ? `[${part.hint}]` : "?"}
          </span>
        ),
      )}
    </span>
  );
}

function OcclusionImage({
  card,
  revealed,
}: {
  card: Flashcard;
  revealed: boolean;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    if (!card.image) {
      setSrc(null);
      return;
    }
    void api
      .readNoteImage(card.sourceNote, card.image)
      .then((value) => {
        if (active) setSrc(value);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [card.sourceNote, card.image]);

  if (failed) {
    return <p className="text-[12px] text-warn">Bild konnte nicht geladen werden.</p>;
  }
  if (!src) {
    return <Loader2 size={16} className="animate-spin text-muted" />;
  }

  return (
    <div className="relative inline-block max-w-full overflow-hidden rounded-xl border border-line">
      <img src={src} alt="" className="block max-h-80 w-auto max-w-full" />
      {card.masks.map((mask, index) => (
        <span
          key={mask.id || index}
          className={`absolute flex items-center justify-center border text-[11px] font-semibold transition-colors ${
            revealed
              ? "border-accent bg-accent/10 text-accent"
              : "border-line bg-ink/80 text-surface"
          }`}
          style={{
            left: `${mask.x * 100}%`,
            top: `${mask.y * 100}%`,
            width: `${mask.w * 100}%`,
            height: `${mask.h * 100}%`,
          }}
        >
          {revealed ? index + 1 : "?"}
        </span>
      ))}
    </div>
  );
}

function CardView({
  card,
  revealed,
  typedInput,
  onTypedInput,
  typedChecked,
  typedCorrect,
  onCheckTyped,
}: {
  card: Flashcard;
  revealed: boolean;
  typedInput: string;
  onTypedInput: (value: string) => void;
  typedChecked: boolean;
  typedCorrect: boolean | null;
  onCheckTyped: () => void;
}) {
  const { t } = useTranslation();
  const isCloze = card.kind === "cloze";
  const isOcclusion = card.kind === "image-occlusion";
  const isTyped = card.typed && !isCloze && !isOcclusion;
  const question = questionOf(card);
  const answer = answerOf(card);

  return (
    <div className="mt-8 rounded-2xl border border-line bg-surface p-8 shadow-sm">
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
        {t(`cards.kind.${isCloze ? "cloze" : isOcclusion ? "image" : isTyped ? "typed" : card.reversed ? "reversed" : "basic"}`)}
      </p>

      {isCloze ? (
        <p className="mt-4 font-serif text-[24px] leading-relaxed">
          <ClozeText text={question} revealed={revealed} />
        </p>
      ) : (
        <p className="mt-4 whitespace-pre-wrap font-serif text-[24px] leading-snug">
          {question}
        </p>
      )}

      {isOcclusion && (
        <div className="mt-5">
          <OcclusionImage card={card} revealed={revealed} />
        </div>
      )}

      {isTyped && !typedChecked && (
        <div className="mt-5 flex gap-2">
          <input
            autoFocus
            value={typedInput}
            onChange={(event) => onTypedInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onCheckTyped();
              }
            }}
            placeholder={t("cards.typedPlaceholder")}
            className="min-w-0 flex-1 rounded-lg border border-line bg-elevated px-3 py-2 text-[13.5px] outline-none focus:border-accent"
          />
          <button
            type="button"
            disabled={!typedInput.trim()}
            onClick={onCheckTyped}
            className="shrink-0 rounded-lg bg-accent px-3.5 py-2 text-[12.5px] font-medium text-accent-ink disabled:opacity-40"
          >
            {t("cards.checkAnswer")}
          </button>
        </div>
      )}

      {revealed && (
        <>
          <div className="my-6 border-t border-line" />
          {isTyped && (
            <p
              className={`mb-3 text-[12.5px] font-medium ${
                typedCorrect ? "text-accent" : "text-warn"
              }`}
            >
              {typedCorrect ? t("cards.typedCorrect") : t("cards.typedWrong")}
            </p>
          )}
          {isOcclusion ? (
            answer ? (
              <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-ink">
                {answer}
              </p>
            ) : (
              <p className="text-[13px] text-muted">{t("cards.occlusionRevealed")}</p>
            )
          ) : isCloze ? (
            <p className="text-[13px] text-muted">{t("cards.clozeRevealed")}</p>
          ) : (
            <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-ink">
              {answer}
            </p>
          )}
        </>
      )}
    </div>
  );
}

const GRADE_BUTTONS = (t: (key: string) => string) => [
  {
    rating: Rating.Again as Grade,
    label: t("cards.again"),
    classes: "border-warn/40 text-warn hover:bg-warn/10",
  },
  {
    rating: Rating.Hard as Grade,
    label: t("cards.hard"),
    classes: "border-line text-ink hover:bg-elevated",
  },
  {
    rating: Rating.Good as Grade,
    label: t("cards.good"),
    classes: "border-accent/40 text-accent hover:bg-accent-soft",
  },
  {
    rating: Rating.Easy as Grade,
    label: t("cards.easy"),
    classes: "border-accent bg-accent-soft text-accent hover:bg-accent/20",
  },
];

function StudySession({
  deckDir,
  title,
  onBack,
}: {
  deckDir: string;
  title: string;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [finished, setFinished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [typedInput, setTypedInput] = useState("");
  const [typedChecked, setTypedChecked] = useState(false);
  const [typedCorrect, setTypedCorrect] = useState<boolean | null>(null);
  const [lastGraded, setLastGraded] = useState<{ cardId: string; index: number } | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    setLoading(true);

    void api
      .readDeck(deckDir)
      .then((deck: FlashcardDeck) => {
        if (!active) return;
        const now = new Date();
        const activeCards = deck.cards.filter((card) => !card.suspended);
        const due = activeCards.filter((card) => isDue(card, now));
        const queue = due.length > 0 ? due : activeCards;
        setCards(queue);
        setLoading(false);
      })
      .catch((cause) => {
        if (active) {
          setError(String(cause));
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [deckDir]);

  async function grade(rating: Grade) {
    const card = cards[index];
    if (!card || busy) return;

    setBusy(true);
    try {
      const now = new Date();
      const result = scheduler.next(hydrate(card), now, rating);
      await api.reviewCard(deckDir, card.id, {
        ...serialize(result.card),
        rating,
      }, now.toISOString());
      setReviewed((value) => value + 1);
      setLastGraded({ cardId: card.id, index });

      if (index + 1 >= cards.length) {
        setFinished(true);
      } else {
        setIndex((value) => value + 1);
        resetCardState();
      }
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  function resetCardState() {
    setRevealed(false);
    setTypedInput("");
    setTypedChecked(false);
    setTypedCorrect(null);
  }

  async function undoLast() {
    if (!lastGraded || busy) return;
    setBusy(true);
    try {
      await api.undoReview(deckDir, lastGraded.cardId);
      setIndex(lastGraded.index);
      setFinished(false);
      setReviewed((value) => Math.max(0, value - 1));
      setRevealed(true);
      setTypedChecked(true);
      setLastGraded(null);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function suspendCurrent() {
    const card = cards[index];
    if (!card || busy) return;
    setBusy(true);
    try {
      await api.suspendCard(deckDir, card.id, true);
      if (index + 1 >= cards.length) {
        setFinished(true);
      } else {
        setIndex((value) => value + 1);
        resetCardState();
      }
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  function checkTyped() {
    const card = cards[index];
    if (!card) return;
    const expected = answerOf(card);
    setTypedCorrect(normalizeAnswer(typedInput) === normalizeAnswer(expected));
    setTypedChecked(true);
    setRevealed(true);
  }

  const grades = GRADE_BUTTONS(t);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
      ) {
        return;
      }
      if (finished || loading || busy || cards.length === 0) return;
      const card = cards[index];
      if (!card) return;
      const isTyped = card.typed && card.kind !== "cloze" && card.kind !== "image-occlusion";

      if (!revealed && !typedChecked) {
        if (event.code === "Space" || event.key === "Enter") {
          if (isTyped) return;
          event.preventDefault();
          setRevealed(true);
        }
      } else if (revealed) {
        const map: Record<string, Grade> = {
          "1": Rating.Again as Grade,
          "2": Rating.Hard as Grade,
          "3": Rating.Good as Grade,
          "4": Rating.Easy as Grade,
        };
        if (map[event.key]) {
          event.preventDefault();
          void grade(map[event.key]);
        }
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-muted">
        <Loader2 size={20} className="animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-10 py-12">
        <p className="rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-[12.5px] text-warn">
          {error}
        </p>
      </div>
    );
  }

  if (cards.length === 0) {
    return (
      <div className="os-rise mx-auto max-w-xl px-10 py-16 text-center">
        <Layers size={24} className="mx-auto text-muted" />
        <h1 className="mt-4 font-serif text-[28px]">{title}</h1>
        <p className="mt-2 text-[13px] text-muted">{t("cards.noCards")}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 rounded-lg border border-line bg-surface px-4 py-2 text-[13px] font-medium"
        >
          {t("cards.back")}
        </button>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="os-rise mx-auto max-w-xl px-10 py-16 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Check size={22} />
        </span>
        <h1 className="mt-4 font-serif text-[30px]">
          {t("cards.finishedTitle")}
        </h1>
        <p className="mt-2 text-[13px] text-muted">
          {t("cards.finishedBody", { value: reviewed })}
        </p>
        <div className="mt-6 flex justify-center gap-2">
          {lastGraded && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void undoLast()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-4 py-2 text-[13px] font-medium"
            >
              <Undo2 size={13} />
              {t("cards.undo")}
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg bg-accent px-4 py-2 text-[13px] font-medium text-accent-ink"
          >
            {t("cards.back")}
          </button>
        </div>
      </div>
    );
  }

  const card = cards[index];

  return (
    <div className="os-rise mx-auto flex max-w-2xl flex-col px-10 py-8">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-ink"
        >
          <ArrowLeft size={14} />
          {t("cards.title")}
        </button>
        <div className="flex items-center gap-2">
          {lastGraded && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void undoLast()}
              className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-[11px] text-muted hover:text-ink disabled:opacity-40"
            >
              <Undo2 size={11} />
              {t("cards.undo")}
            </button>
          )}
          <span className="text-[11px] text-muted">
            {t("cards.progress", { index: index + 1, count: cards.length })}
          </span>
        </div>
      </div>

      <div className="mt-4 h-1 overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full bg-accent transition-all"
          style={{
            width: `${((index + (revealed ? 1 : 0)) / cards.length) * 100}%`,
          }}
        />
      </div>

      <CardView
        card={card}
        revealed={revealed}
        typedInput={typedInput}
        onTypedInput={setTypedInput}
        typedChecked={typedChecked}
        typedCorrect={typedCorrect}
        onCheckTyped={checkTyped}
      />

      <div className="mt-6">
        {!revealed && !(card.typed && typedChecked) ? (
          card.typed && card.kind !== "cloze" && card.kind !== "image-occlusion" ? (
            <p className="text-center text-[11.5px] text-muted">
              {t("cards.typedHint")}
            </p>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRevealed(true)}
                className="flex-1 rounded-xl bg-accent py-3 text-[14px] font-medium text-accent-ink transition-opacity hover:opacity-90"
              >
                {t("cards.showAnswer")}
              </button>
            </div>
          )
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {grades.map((entry) => (
              <button
                key={entry.rating}
                type="button"
                disabled={busy}
                onClick={() => void grade(entry.rating)}
                className={`rounded-xl border py-2.5 text-[12.5px] font-medium transition-colors disabled:opacity-50 ${entry.classes}`}
              >
                {entry.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between text-[11px] text-muted">
        <span>{t("cards.shortcuts")}</span>
        <button
          type="button"
          disabled={busy}
          onClick={() => void suspendCurrent()}
          className="rounded-md border border-line px-2 py-1 hover:text-ink disabled:opacity-40"
        >
          {t("cards.suspend")}
        </button>
      </div>
    </div>
  );
}

function ExamSession({
  deck,
  cards,
  durationMinutes,
  onBack,
}: {
  deck: { dir: string; title: string };
  cards: Flashcard[];
  durationMinutes: number;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [typedInput, setTypedInput] = useState("");
  const [typedChecked, setTypedChecked] = useState(false);
  const [typedCorrect, setTypedCorrect] = useState<boolean | null>(null);
  const [results, setResults] = useState<{ card: Flashcard; rating: Grade }[]>([]);
  const [finished, setFinished] = useState(false);
  const [remaining, setRemaining] = useState(durationMinutes * 60);
  const startedAt = useRef(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt.current) / 1000);
      const left = Math.max(0, durationMinutes * 60 - elapsed);
      setRemaining(left);
      if (left === 0) {
        setFinished(true);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [durationMinutes]);

  function reset() {
    setRevealed(false);
    setTypedInput("");
    setTypedChecked(false);
    setTypedCorrect(null);
  }

  function gradeExam(rating: Grade) {
    const card = cards[index];
    if (!card) return;
    const next = [...results, { card, rating }];
    setResults(next);
    if (index + 1 >= cards.length) {
      setFinished(true);
    } else {
      setIndex((value) => value + 1);
      reset();
    }
  }

  function checkTyped() {
    const card = cards[index];
    if (!card) return;
    setTypedCorrect(normalizeAnswer(typedInput) === normalizeAnswer(answerOf(card)));
    setTypedChecked(true);
    setRevealed(true);
  }

  const grades = GRADE_BUTTONS(t);
  const minutes = Math.floor(remaining / 60);
  const seconds = String(remaining % 60).padStart(2, "0");

  if (finished) {
    const correct = results.filter((entry) => entry.rating >= 3).length;
    const wrong = results.filter((entry) => entry.rating < 3);
    const percent = results.length > 0 ? Math.round((correct / results.length) * 100) : 0;
    return (
      <div className="os-rise mx-auto max-w-2xl px-10 py-10">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Check size={22} />
        </span>
        <h1 className="mt-4 text-center font-serif text-[30px]">
          {t("exam.finishedTitle")}
        </h1>
        <p className="mt-2 text-center text-[13px] text-muted">
          {t("exam.summary", {
            correct,
            total: results.length,
            percent,
            minutes: durationMinutes,
          })}
        </p>

        {wrong.length > 0 && (
          <div className="mt-6 space-y-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              {t("exam.wrongCards", { value: wrong.length })}
            </h2>
            {wrong.map((entry, position) => (
              <div
                key={`${entry.card.id}-${position}`}
                className="rounded-xl border border-line bg-surface px-4 py-3"
              >
                <p className="text-[13px] font-medium">
                  {questionOf(entry.card)}
                </p>
                <p className="mt-1 text-[12px] text-muted">{answerOf(entry.card)}</p>
              </div>
            ))}
          </div>
        )}

        <div className="mt-7 flex justify-center">
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg bg-accent px-4 py-2 text-[13px] font-medium text-accent-ink"
          >
            {t("cards.back")}
          </button>
        </div>
      </div>
    );
  }

  const card = cards[index];

  return (
    <div className="os-rise mx-auto flex max-w-2xl flex-col px-10 py-8">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-ink"
        >
          <ArrowLeft size={14} />
          {t("cards.title")}
        </button>
        <div className="flex items-center gap-3 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1 font-medium text-ink">
            <Clock size={12} />
            {minutes}:{seconds}
          </span>
          <span>{t("cards.progress", { index: index + 1, count: cards.length })}</span>
        </div>
      </div>

      <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-accent">
        {t("exam.badge", { title: deck.title })}
      </p>

      <CardView
        card={card}
        revealed={revealed}
        typedInput={typedInput}
        onTypedInput={setTypedInput}
        typedChecked={typedChecked}
        typedCorrect={typedCorrect}
        onCheckTyped={checkTyped}
      />

      <div className="mt-6">
        {!revealed ? (
          card.typed && card.kind !== "cloze" && card.kind !== "image-occlusion" ? (
            <p className="text-center text-[11.5px] text-muted">
              {t("cards.typedHint")}
            </p>
          ) : (
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="w-full rounded-xl bg-accent py-3 text-[14px] font-medium text-accent-ink transition-opacity hover:opacity-90"
            >
              {t("cards.showAnswer")}
            </button>
          )
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {grades.map((entry) => (
              <button
                key={entry.rating}
                type="button"
                onClick={() => gradeExam(entry.rating)}
                className={`rounded-xl border py-2.5 text-[12.5px] font-medium transition-colors ${entry.classes}`}
              >
                {entry.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatsPanel({ stats }: { stats: CardStats }) {
  const { t } = useTranslation();
  const maxForecast = Math.max(1, ...stats.forecast.map((day) => day.due));
  const recent = stats.history.slice(-14);
  const maxHistory = Math.max(1, ...recent.map((day) => day.reviews));

  return (
    <div className="mt-8 rounded-2xl border border-line bg-surface p-5">
      <h2 className="flex items-center gap-2 text-[13px] font-semibold">
        <BarChart3 size={14} className="text-accent" />
        {t("stats.title")}
      </h2>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: t("stats.accuracy"),
            value: stats.reviews > 0 ? `${Math.round(stats.accuracy * 100)} %` : "–",
          },
          { label: t("stats.reviews"), value: stats.reviews },
          { label: t("stats.streak"), value: t("stats.days", { value: stats.streakDays }) },
          { label: t("stats.new"), value: stats.newCards },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-line bg-elevated px-3 py-2.5">
            <p className="text-[10.5px] uppercase tracking-wide text-muted">{item.label}</p>
            <p className="mt-0.5 text-[17px] font-semibold">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <div>
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
            {t("stats.forecast")}
          </p>
          <div className="mt-2 flex h-20 items-end gap-1.5">
            {stats.forecast.map((day, i) => (
              <div key={day.date} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[9.5px] text-muted">{day.due}</span>
                <div
                  className="w-full rounded-t bg-accent/70"
                  style={{ height: `${Math.max(4, (day.due / maxForecast) * 52)}px` }}
                  title={day.date}
                />
                <span className="text-[9px] text-muted">
                  {i === 0 ? t("stats.today") : i === 1 ? t("stats.tomorrow") : day.date.slice(8)}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
            {t("stats.history")}
          </p>
          {recent.length === 0 ? (
            <p className="mt-3 text-[11.5px] text-muted">{t("stats.noHistory")}</p>
          ) : (
            <div className="mt-2 flex h-20 items-end gap-1">
              {recent.map((day) => (
                <div
                  key={day.date}
                  className="flex-1 rounded-t bg-accent/40"
                  style={{ height: `${Math.max(4, (day.reviews / maxHistory) * 68)}px` }}
                  title={`${day.date}: ${day.reviews} (${day.correct} ${t("stats.correctShort")})`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

type WeakCard = { deck: string; card: Flashcard };

export function CardsPage() {
  const { t } = useTranslation();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<CardStats | null>(null);
  const [selected, setSelected] = useState<{ dir: string; title: string } | null>(null);
  const [exam, setExam] = useState<{
    deck: { dir: string; title: string };
    cards: Flashcard[];
    minutes: number;
  } | null>(null);
  const [examSetup, setExamSetup] = useState(false);
  const [examDeckDir, setExamDeckDir] = useState("");
  const [examCount, setExamCount] = useState("10");
  const [examMinutes, setExamMinutes] = useState("10");
  const [weakOpen, setWeakOpen] = useState(false);
  const [weakCards, setWeakCards] = useState<WeakCard[]>([]);
  const [weakLoading, setWeakLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [deckList, cardStats] = await Promise.all([
        api.listDecks(),
        api.cardStats().catch(() => null),
      ]);
      setDecks(deckList);
      setStats(cardStats);
      setError(null);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function startExam() {
    const deck = decks.find((entry) => entry.dir === examDeckDir) ?? decks.find((d) => d.total > 0);
    if (!deck) return;
    try {
      const full = await api.readDeck(deck.dir);
      const active = full.cards.filter((card) => !card.suspended);
      const parsedCount = Number.parseInt(examCount, 10);
      const count = Number.isFinite(parsedCount) && parsedCount > 0 ? parsedCount : active.length;
      const parsedMinutes = Number.parseInt(examMinutes, 10);
      const minutes = Number.isFinite(parsedMinutes) && parsedMinutes > 0 ? parsedMinutes : 10;
      if (active.length === 0) return;
      const shuffled = [...active];
      for (let i = shuffled.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      setExam({
        deck: { dir: deck.dir, title: deck.title },
        cards: shuffled.slice(0, count),
        minutes,
      });
      setExamSetup(false);
    } catch (cause) {
      setError(String(cause));
    }
  }

  async function openWeakCards() {
    setWeakOpen(true);
    setWeakLoading(true);
    try {
      const collected: WeakCard[] = [];
      for (const deck of decks) {
        if (deck.total === 0) continue;
        const full = await api.readDeck(deck.dir);
        for (const card of full.cards) {
          const last = card.history[card.history.length - 1];
          if (last && last.rating <= 2) {
            collected.push({ deck: deck.title, card });
          }
        }
      }
      setWeakCards(collected);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setWeakLoading(false);
    }
  }

  if (selected) {
    return (
      <StudySession
        deckDir={selected.dir}
        title={selected.title}
        onBack={() => {
          setSelected(null);
          void load();
        }}
      />
    );
  }

  if (exam && exam.cards.length > 0) {
    return (
      <ExamSession
        deck={exam.deck}
        cards={exam.cards}
        durationMinutes={exam.minutes}
        onBack={() => {
          setExam(null);
          void load();
        }}
      />
    );
  }

  const total = decks.reduce((sum, deck) => sum + deck.total, 0);
  const due = decks.reduce((sum, deck) => sum + deck.due, 0);
  const groups = [
    { area: "schule", label: t("nav.school"), items: decks.filter((deck) => deck.area === "schule") },
    { area: "studium", label: t("nav.study"), items: decks.filter((deck) => deck.area === "studium") },
    { area: "persoenlich", label: t("nav.personal"), items: decks.filter((deck) => deck.area === "persoenlich") },
  ];

  return (
    <div className="os-rise mx-auto max-w-3xl px-10 py-12">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <Layers size={22} />
          </div>
          <h1 className="mt-5 font-serif text-[34px] leading-tight tracking-[-0.02em]">
            {t("cards.title")}
          </h1>
          <p className="mt-1.5 max-w-lg text-[13.5px] leading-relaxed text-muted">
            {t("cards.subtitle")}
          </p>
        </div>
        <div className="mt-2 flex shrink-0 flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={total === 0}
            onClick={() => {
              const first = decks.find((deck) => deck.total > 0);
              setExamDeckDir(first?.dir ?? "");
              setExamCount(String(Math.min(first?.total ?? 10, 10)));
              setExamSetup(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[12px] font-medium disabled:opacity-40"
          >
            <Clock size={13} />
            {t("exam.start")}
          </button>
          <button
            type="button"
            disabled={total === 0}
            onClick={() => void openWeakCards()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[12px] font-medium disabled:opacity-40"
          >
            {t("cards.weakOpen")}
          </button>
        </div>
      </div>

      <div className="mt-4 flex gap-4 text-[11.5px] text-muted">
        <span>{t("cards.total", { value: total })}</span>
        <span className={due > 0 ? "text-accent" : ""}>
          {t("cards.due", { value: due })}
        </span>
      </div>

      {error && (
        <p className="mt-4 rounded-xl border border-warn/30 bg-warn/10 px-4 py-2.5 text-[12px] text-warn">
          {error}
        </p>
      )}

      {stats && total > 0 && <StatsPanel stats={stats} />}

      {loading ? (
        <div className="mt-10 flex justify-center text-muted">
          <Loader2 size={20} className="animate-spin" />
        </div>
      ) : total === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-line bg-surface/60 p-8">
          <h2 className="text-[15px] font-semibold">{t("cards.emptyTitle")}</h2>
          <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
            {t("cards.emptyBody")}
          </p>
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          {groups.map((group) =>
            group.items.length === 0 ? null : (
              <section key={group.area}>
                <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
                  {group.label}
                </h2>
                <ul className="mt-3 space-y-2">
                  {group.items.map((deck) => (
                    <li
                      key={deck.dir}
                      className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium">
                          {deck.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {t("cards.total", { value: deck.total })} ·{" "}
                          {t("cards.due", { value: deck.due })}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={deck.total === 0}
                        onClick={() =>
                          setSelected({ dir: deck.dir, title: deck.title })
                        }
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-30"
                      >
                        {deck.due > 0 ? <Play size={12} /> : <RotateCcw size={12} />}
                        {deck.due > 0
                          ? t("cards.learn")
                          : t("cards.reviewAll")}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ),
          )}
        </div>
      )}

      {examSetup && (
        <Modal
          title={t("exam.setupTitle")}
          description={t("exam.setupDescription")}
          onClose={() => setExamSetup(false)}
        >
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium">
                {t("exam.deck")}
              </span>
              <select
                value={examDeckDir}
                onChange={(event) => {
                  setExamDeckDir(event.target.value);
                  const deck = decks.find((entry) => entry.dir === event.target.value);
                  if (deck) setExamCount(String(Math.min(deck.total, 10)));
                }}
                className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[13px] outline-none focus:border-accent"
              >
                {decks
                  .filter((deck) => deck.total > 0)
                  .map((deck) => (
                    <option key={deck.dir} value={deck.dir}>
                      {deck.title} ({deck.total})
                    </option>
                  ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1.5 block text-[12px] font-medium">
                  {t("exam.count")}
                </span>
                <input
                  type="number"
                  min="1"
                  max="200"
                  value={examCount}
                  onChange={(event) => setExamCount(event.target.value)}
                  className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[13px] outline-none focus:border-accent"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[12px] font-medium">
                  {t("exam.minutes")}
                </span>
                <input
                  type="number"
                  min="1"
                  max="240"
                  value={examMinutes}
                  onChange={(event) => setExamMinutes(event.target.value)}
                  className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[13px] outline-none focus:border-accent"
                />
              </label>
            </div>
            <p className="rounded-lg border border-line bg-elevated px-3 py-2 text-[11.5px] text-muted">
              {t("exam.note")}
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setExamSetup(false)}
                className="rounded-lg border border-line bg-surface px-3.5 py-1.5 text-[12.5px] font-medium"
              >
                {t("actions.cancel")}
              </button>
              <button
                type="button"
                onClick={() => void startExam()}
                className="rounded-lg bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-ink"
              >
                {t("exam.startNow")}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {weakOpen && (
        <Modal
          title={t("cards.weakTitle")}
          description={t("cards.weakDescription")}
          onClose={() => setWeakOpen(false)}
        >
          {weakLoading ? (
            <div className="flex justify-center py-6 text-muted">
              <Loader2 size={18} className="animate-spin" />
            </div>
          ) : weakCards.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line px-3 py-4 text-[12.5px] text-muted">
              {t("cards.weakEmpty")}
            </p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {weakCards.map((entry) => (
                <div
                  key={`${entry.deck}-${entry.card.id}`}
                  className="rounded-xl border border-line bg-elevated px-3 py-2.5"
                >
                  <p className="text-[10.5px] uppercase tracking-wide text-muted">
                    {entry.deck}
                  </p>
                  <p className="mt-1 text-[12.5px] font-medium">
                    {questionOf(entry.card)}
                  </p>
                  <p className="mt-0.5 text-[12px] text-muted">
                    {entry.card.kind === "cloze"
                      ? entry.card.cloze.replace(/\{\{c\d+::(.*?)(::.*?)?\}\}/g, "$1")
                      : answerOf(entry.card)}
                  </p>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4 flex justify-between gap-2">
            <button
              type="button"
              onClick={() => void openWeakCards()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-1.5 text-[12px] font-medium"
            >
              <RotateCcw size={12} />
              {t("cards.weakRefresh")}
            </button>
            <button
              type="button"
              onClick={() => setWeakOpen(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-ink"
            >
              <X size={12} />
              {t("actions.close")}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
