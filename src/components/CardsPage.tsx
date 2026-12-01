import { ArrowLeft, Check, Layers, Loader2, Play, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  createEmptyCard,
  fsrs,
  Rating,
  type Card as FsrsCard,
} from "ts-fsrs";
import {
  api,
  type DeckSummary,
  type Flashcard,
  type FlashcardDeck,
} from "../lib/api";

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

  useEffect(() => {
    let active = true;
    setLoading(true);

    void api
      .readDeck(deckDir)
      .then((deck: FlashcardDeck) => {
        if (!active) return;
        const now = new Date();
        const due = deck.cards.filter((card) => isDue(card, now));
        const queue = due.length > 0 ? due : deck.cards;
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
      await api.reviewCard(deckDir, card.id, serialize(result.card), now.toISOString());
      setReviewed((value) => value + 1);

      if (index + 1 >= cards.length) {
        setFinished(true);
      } else {
        setIndex((value) => value + 1);
        setRevealed(false);
      }
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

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
        <button
          type="button"
          onClick={onBack}
          className="mt-6 rounded-lg bg-accent px-4 py-2 text-[13px] font-medium text-accent-ink"
        >
          {t("cards.back")}
        </button>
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
        <span className="text-[11px] text-muted">
          {t("cards.progress", { index: index + 1, count: cards.length })}
        </span>
      </div>

      <div className="mt-4 h-1 overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full bg-accent transition-all"
          style={{ width: `${((index + (revealed ? 1 : 0)) / cards.length) * 100}%` }}
        />
      </div>

      <div className="mt-8 rounded-2xl border border-line bg-surface p-8 shadow-sm">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
          {title}
        </p>
        <p className="mt-4 whitespace-pre-wrap font-serif text-[24px] leading-snug">
          {card.front}
        </p>

        {revealed && (
          <>
            <div className="my-6 border-t border-line" />
            <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-ink">
              {card.back}
            </p>
          </>
        )}
      </div>

      <div className="mt-6">
        {!revealed ? (
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="w-full rounded-xl bg-accent py-3 text-[14px] font-medium text-accent-ink transition-opacity hover:opacity-90"
          >
            {t("cards.showAnswer")}
          </button>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {[
              { rating: Rating.Again, label: t("cards.again"), classes: "border-warn/40 text-warn hover:bg-warn/10" },
              { rating: Rating.Hard, label: t("cards.hard"), classes: "border-line text-ink hover:bg-elevated" },
              { rating: Rating.Good, label: t("cards.good"), classes: "border-accent/40 text-accent hover:bg-accent-soft" },
              { rating: Rating.Easy, label: t("cards.easy"), classes: "border-accent bg-accent-soft text-accent hover:bg-accent/20" },
            ].map((entry) => (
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
    </div>
  );
}

export function CardsPage() {
  const { t } = useTranslation();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ dir: string; title: string } | null>(
    null,
  );

  async function load() {
    setLoading(true);
    try {
      setDecks(await api.listDecks());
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

  const total = decks.reduce((sum, deck) => sum + deck.total, 0);
  const due = decks.reduce((sum, deck) => sum + deck.due, 0);
  const groups = [
    { area: "studium", label: t("nav.study"), items: decks.filter((deck) => deck.area === "studium") },
    { area: "persoenlich", label: t("nav.personal"), items: decks.filter((deck) => deck.area === "persoenlich") },
  ];

  return (
    <div className="os-rise mx-auto max-w-3xl px-10 py-12">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <Layers size={22} />
      </div>

      <h1 className="mt-5 font-serif text-[34px] leading-tight tracking-[-0.02em]">
        {t("cards.title")}
      </h1>
      <p className="mt-1.5 max-w-lg text-[13.5px] leading-relaxed text-muted">
        {t("cards.subtitle")}
      </p>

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
    </div>
  );
}
