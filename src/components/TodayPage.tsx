import {
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  ListTodo,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type StudyPlan, type TodayOverview } from "../lib/api";
import type { View } from "../lib/views";

type TodayPageProps = {
  onNavigate: (view: View) => void;
  onOpenNote: (path: string) => void;
};

function formatDate(value: string, locale: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).format(date);
}

export function TodayPage({ onNavigate, onOpenNote }: TodayPageProps) {
  const { t, i18n } = useTranslation();
  const [overview, setOverview] = useState<TodayOverview | null>(null);
  const [plans, setPlans] = useState<StudyPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const next = await api.todayOverview();
      setOverview(next);
      const examEvents = next.upcomingEvents.filter(
        (event) => event.kind === "klausur" || event.kind === "test",
      );
      const loadedPlans = await Promise.all(
        examEvents.map((event) => api.studyPlan(event.id).catch(() => null)),
      );
      setPlans(loadedPlans.filter((plan): plan is StudyPlan => plan !== null));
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

  const locale = i18n.language === "de" ? "de-DE" : "en-GB";
  const dateLine = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="os-rise mx-auto max-w-4xl px-10 py-10">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-accent">
            {dateLine}
          </p>
          <h1 className="mt-2 font-serif text-[36px] leading-tight tracking-[-0.02em]">
            {t("today.title")}
          </h1>
          <p className="mt-1.5 max-w-xl text-[13.5px] leading-relaxed text-muted">
            {t("today.subtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-2 inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[12px] font-medium text-muted hover:text-ink"
        >
          <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
          {t("today.refresh")}
        </button>
      </div>

      {error && (
        <p className="mt-5 rounded-xl border border-warn/30 bg-warn/10 px-4 py-2.5 text-[12px] text-warn">
          {error}
        </p>
      )}

      {!overview ? (
        loading ? (
          <div className="mt-10 h-28 animate-pulse rounded-2xl bg-elevated" />
        ) : null
      ) : (
        <>
          <div className="mt-7 grid gap-3 md:grid-cols-3">
            <button
              type="button"
              onClick={() => onNavigate("cards")}
              className="group rounded-2xl border border-line bg-surface p-5 text-left transition-colors hover:border-accent/40"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
                  <Layers size={17} />
                </span>
                <span className="text-[10.5px] uppercase tracking-wide text-muted">
                  {t("today.cardsLabel")}
                </span>
              </div>
              <p className="mt-4 text-[28px] font-semibold leading-none">
                {overview.dueCards}
              </p>
              <p className="mt-1.5 text-[12px] text-muted">
                {overview.dueCards > 0
                  ? t("today.dueCardsHint", { minutes: overview.dueMinutes })
                  : t("today.nothingDue")}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("tasks")}
              className="group rounded-2xl border border-line bg-surface p-5 text-left transition-colors hover:border-accent/40"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
                  <ListTodo size={17} />
                </span>
                <span className="text-[10.5px] uppercase tracking-wide text-muted">
                  {t("today.tasksLabel")}
                </span>
              </div>
              <p className="mt-4 text-[28px] font-semibold leading-none">
                {overview.tasksToday + overview.tasksOverdue}
              </p>
              <p className="mt-1.5 text-[12px] text-muted">
                {overview.tasksOverdue > 0
                  ? t("today.tasksHintOverdue", {
                      today: overview.tasksToday,
                      overdue: overview.tasksOverdue,
                    })
                  : t("today.tasksHint", { today: overview.tasksToday })}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("calendar")}
              className="group rounded-2xl border border-line bg-surface p-5 text-left transition-colors hover:border-accent/40"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
                  <CalendarDays size={17} />
                </span>
                <span className="text-[10.5px] uppercase tracking-wide text-muted">
                  {t("today.nextEventLabel")}
                </span>
              </div>
              {overview.upcomingEvents.length > 0 ? (
                <>
                  <p className="mt-4 truncate text-[18px] font-semibold leading-snug">
                    {overview.upcomingEvents[0].title}
                  </p>
                  <p className="mt-1.5 text-[12px] text-muted">
                    {formatDate(overview.upcomingEvents[0].date, locale)}
                  </p>
                </>
              ) : (
                <p className="mt-4 text-[13px] text-muted">
                  {t("today.noEvents")}
                </p>
              )}
            </button>
          </div>

          {overview.todaySlots.length > 0 && (
            <section className="mt-6">
              <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
                {t("today.scheduleTitle")}
              </h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {overview.todaySlots.map((slot) => (
                  <li
                    key={slot.id}
                    className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5"
                  >
                    <span className="shrink-0 text-[11px] font-medium text-accent">
                      {slot.start}–{slot.end}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">{slot.subject}</span>
                      {(slot.room || slot.teacher) && (
                        <span className="block truncate text-[10.5px] text-muted">
                          {[slot.room, slot.teacher].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate("cards")}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-[13px] font-medium text-accent-ink transition-opacity hover:opacity-90"
            >
              <Sparkles size={14} />
              {t("today.startLearning")}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("calendar")}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-[13px] font-medium"
            >
              <CalendarDays size={14} />
              {t("nav.calendar")}
            </button>
          </div>

          {plans.length > 0 && (
            <section className="mt-8">
              <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
                {t("today.studyPlans")}
              </h2>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {plans.map((plan) => (
                  <div
                    key={plan.eventId}
                    className="rounded-2xl border border-line bg-surface p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[14px] font-semibold">
                        {plan.title}
                      </p>
                      <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[10.5px] text-muted">
                        {t("today.daysLeft", { value: plan.daysLeft })}
                      </span>
                    </div>
                    <p className="mt-2 text-[12.5px] text-muted">
                      {plan.cardsPerDay > 0
                        ? t("today.planLine", {
                            cards: plan.cardsPerDay,
                            minutes: plan.minutesPerDay,
                          })
                        : t("today.planNoCards")}
                    </p>
                    <div className="mt-3 flex items-center gap-3 text-[11px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Layers size={11} />
                        {t("today.planTotal", { value: plan.totalCards })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock size={11} />
                        {t("today.planDue", { value: plan.dueCards })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <section>
              <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
                {t("today.upcoming")}
              </h2>
              {overview.upcomingEvents.length === 0 ? (
                <p className="mt-3 rounded-xl border border-dashed border-line px-4 py-4 text-[12.5px] text-muted">
                  {t("today.noEventsHint")}
                </p>
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {overview.upcomingEvents.map((event) => (
                    <li
                      key={event.id}
                      className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5"
                    >
                      <span className="w-24 shrink-0 text-[11.5px] text-muted">
                        {formatDate(event.date, locale)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                        {event.title}
                      </span>
                      <span className="shrink-0 rounded-full bg-elevated px-2 py-0.5 text-[10px] text-muted">
                        {t(`calendar.kind.${event.kind}`)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
                {t("today.recentNotes")}
              </h2>
              {overview.recentNotes.length === 0 ? (
                <p className="mt-3 rounded-xl border border-dashed border-line px-4 py-4 text-[12.5px] text-muted">
                  {t("today.noNotesHint")}
                </p>
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {overview.recentNotes.map((note) => (
                    <li key={note.path}>
                      <button
                        type="button"
                        onClick={() => onOpenNote(note.path)}
                        className="flex w-full items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-left transition-colors hover:border-accent/40"
                      >
                        <FileText size={14} className="shrink-0 text-muted" />
                        <span className="min-w-0 flex-1 truncate text-[13px]">
                          {note.title}
                        </span>
                        {note.updated && (
                          <span className="shrink-0 text-[10.5px] text-muted">
                            {note.updated.slice(0, 10)}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="mt-8 flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-[12px] text-muted">
            <CheckCircle2 size={14} className="shrink-0 text-accent" />
            {t("today.footer")}
          </div>
        </>
      )}
    </div>
  );
}
