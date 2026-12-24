import { open, save } from "@tauri-apps/plugin-dialog";
import {
  CalendarDays,
  ChevronLeft,
  Clock,
  ChevronRight,
  Download,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, type AppEvent, type TimetableSlot } from "../lib/api";

const INPUT =
  "w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[13px] outline-none transition-colors focus:border-accent";

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function CalendarPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === "de" ? "de-DE" : "en-GB";
  const today = useMemo(() => new Date(), []);
  const todayIso = toIsoDate(today);
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(todayIso);
  const [kind, setKind] = useState("klausur");
  const [course, setCourse] = useState("");
  const [busy, setBusy] = useState(false);
  const [slotDay, setSlotDay] = useState("1");
  const [slotStart, setSlotStart] = useState("08:00");
  const [slotEnd, setSlotEnd] = useState("09:30");
  const [slotSubject, setSlotSubject] = useState("");
  const [slotTeacher, setSlotTeacher] = useState("");
  const [slotRoom, setSlotRoom] = useState("");
  const [slotBusy, setSlotBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [nextEvents, nextSlots] = await Promise.all([
        api.listEvents(),
        api.listSlots(),
      ]);
      setEvents(nextEvents);
      setSlots(nextSlots);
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

  async function addEvent(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api.addEvent(title.trim(), date, kind, course.trim() || null);
      setTitle("");
      setCourse("");
      await load();
      setMessage(t("calendar.added"));
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function addSlot(event: FormEvent) {
    event.preventDefault();
    if (!slotSubject.trim() || slotBusy) return;
    setSlotBusy(true);
    setError(null);
    try {
      await api.addSlot(
        Number(slotDay),
        slotStart,
        slotEnd,
        slotSubject.trim(),
        slotTeacher.trim() || null,
        slotRoom.trim() || null,
      );
      setSlotSubject("");
      setSlotTeacher("");
      setSlotRoom("");
      await load();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setSlotBusy(false);
    }
  }

  async function removeSlot(id: string) {
    setError(null);
    try {
      await api.deleteSlot(id);
      await load();
    } catch (cause) {
      setError(String(cause));
    }
  }

  async function removeEvent(id: string) {
    setError(null);
    try {
      await api.deleteEvent(id);
      await load();
    } catch (cause) {
      setError(String(cause));
    }
  }

  async function exportIcs() {
    setError(null);
    setMessage(null);
    try {
      const target = await save({
        defaultPath: `openstudy-kalender-${todayIso}.ics`,
        filters: [{ name: "iCalendar", extensions: ["ics"] }],
      });
      if (typeof target !== "string") return;
      await api.exportIcs(target);
      setMessage(t("calendar.exported", { path: target }));
    } catch (cause) {
      setError(String(cause));
    }
  }

  async function importIcs() {
    setError(null);
    setMessage(null);
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "iCalendar", extensions: ["ics"] }],
      });
      if (typeof selected !== "string") return;
      const added = await api.importIcs(selected);
      await load();
      setMessage(t("calendar.imported", { value: added }));
    } catch (cause) {
      setError(String(cause));
    }
  }

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const weekdayLabels = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: "short" }).format(
      new Date(2024, 0, 1 + index),
    ),
  );
  const monthLabel = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
  }).format(cursor);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, AppEvent[]>();
    for (const event of events) {
      const list = map.get(event.date) ?? [];
      list.push(event);
      map.set(event.date, list);
    }
    return map;
  }, [events]);

  const upcoming = events.filter((event) => event.date >= todayIso).slice(0, 12);

  return (
    <div className="os-rise mx-auto max-w-5xl px-10 py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <CalendarDays size={22} />
          </div>
          <h1 className="mt-5 font-serif text-[34px] leading-tight tracking-[-0.02em]">
            {t("calendar.title")}
          </h1>
          <p className="mt-1.5 max-w-lg text-[13.5px] leading-relaxed text-muted">
            {t("calendar.subtitle")}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void importIcs()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[12px] font-medium"
          >
            <Upload size={13} />
            {t("calendar.importIcs")}
          </button>
          <button
            type="button"
            onClick={() => void exportIcs()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[12px] font-medium"
          >
            <Download size={13} />
            {t("calendar.exportIcs")}
          </button>
        </div>
      </div>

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

      <div className="mt-7 grid gap-6 lg:grid-cols-[1fr_300px]">
        <section className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-muted hover:text-ink"
              aria-label={t("calendar.previousMonth")}
            >
              <ChevronLeft size={15} />
            </button>
            <h2 className="text-[14px] font-semibold capitalize">{monthLabel}</h2>
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-muted hover:text-ink"
              aria-label={t("calendar.nextMonth")}
            >
              <ChevronRight size={15} />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[10px] font-medium uppercase tracking-wide text-muted">
            {weekdayLabels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((day, index) => {
              if (day === null) {
                return <div key={`empty-${index}`} className="min-h-20 rounded-lg" />;
              }
              const iso = toIsoDate(new Date(year, month, day));
              const dayEvents = eventsByDate.get(iso) ?? [];
              const isToday = iso === todayIso;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setDate(iso)}
                  className={`min-h-20 rounded-lg border p-1.5 text-left align-top transition-colors ${
                    date === iso
                      ? "border-accent/60 bg-accent-soft/50"
                      : "border-line/70 bg-elevated/40 hover:border-accent/30"
                  }`}
                >
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                      isToday ? "bg-accent font-semibold text-accent-ink" : ""
                    }`}
                  >
                    {day}
                  </span>
                  <span className="mt-1 block space-y-0.5">
                    {dayEvents.slice(0, 2).map((event) => (
                      <span
                        key={event.id}
                        className={`block truncate rounded px-1 py-px text-[9.5px] leading-tight ${
                          event.kind === "klausur" || event.kind === "test"
                            ? "bg-warn/15 text-warn"
                            : "bg-accent-soft text-accent"
                        }`}
                      >
                        {event.title}
                      </span>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className="block px-1 text-[9px] text-muted">
                        +{dayEvents.length - 2}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <aside className="space-y-6">
          <section className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="text-[13px] font-semibold">{t("calendar.addTitle")}</h2>
            <form onSubmit={addEvent} className="mt-3 space-y-2.5">
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">
                  {t("calendar.eventTitle")}
                </span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder={t("calendar.eventPlaceholder")}
                  className={INPUT}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium">
                    {t("calendar.date")}
                  </span>
                  <input
                    type="date"
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                    className={INPUT}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium">
                    {t("calendar.kindLabel")}
                  </span>
                  <select
                    value={kind}
                    onChange={(event) => setKind(event.target.value)}
                    className={INPUT}
                  >
                    <option value="klausur">{t("calendar.kind.klausur")}</option>
                    <option value="test">{t("calendar.kind.test")}</option>
                    <option value="abgabe">{t("calendar.kind.abgabe")}</option>
                    <option value="sonstiges">{t("calendar.kind.sonstiges")}</option>
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">
                  {t("calendar.courseOptional")}
                </span>
                <input
                  value={course}
                  onChange={(event) => setCourse(event.target.value)}
                  placeholder={t("calendar.coursePlaceholder")}
                  className={INPUT}
                />
              </label>
              <button
                type="submit"
                disabled={busy || !title.trim()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-[12.5px] font-medium text-accent-ink disabled:opacity-40"
              >
                <Plus size={13} />
                {t("calendar.add")}
              </button>
            </form>
          </section>

          <section>
            <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
              {t("calendar.upcoming")}
            </h2>
            {loading ? (
              <div className="mt-3 h-16 animate-pulse rounded-xl bg-elevated" />
            ) : upcoming.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-line px-3 py-3 text-[12px] text-muted">
                {t("calendar.empty")}
              </p>
            ) : (
              <ul className="mt-3 space-y-1.5">
                {upcoming.map((event) => (
                  <li
                    key={event.id}
                    className="flex items-start gap-2 rounded-xl border border-line bg-surface px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-medium">
                        {event.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {event.date} · {t(`calendar.kind.${event.kind}`)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void removeEvent(event.id)}
                      aria-label={t("sidebar.delete")}
                      className="mt-0.5 text-muted hover:text-warn"
                    >
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      <section className="mt-8">
        <h2 className="flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
          <Clock size={13} />
          {t("calendar.timetableTitle")}
        </h2>
        <div className="mt-3 grid gap-5 lg:grid-cols-[1fr_340px]">
          <div className="rounded-2xl border border-line bg-surface p-4">
            {[1, 2, 3, 4, 5, 6, 7].map((day) => {
              const daySlots = slots.filter((slot) => slot.day === day);
              if (daySlots.length === 0) return null;
              return (
                <div key={day} className="mb-3 last:mb-0">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">
                    {t(`calendar.weekday.${day}`)}
                  </p>
                  <ul className="mt-1 space-y-1">
                    {daySlots.map((slot) => (
                      <li
                        key={slot.id}
                        className="flex items-center gap-3 rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px]"
                      >
                        <span className="w-24 shrink-0 text-[11px] font-medium text-accent">
                          {slot.start}–{slot.end}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-medium">{slot.subject}</span>
                        <span className="hidden shrink-0 text-[10.5px] text-muted sm:block">
                          {[slot.room, slot.teacher].filter(Boolean).join(" · ")}
                        </span>
                        <button
                          type="button"
                          onClick={() => void removeSlot(slot.id)}
                          aria-label={t("sidebar.delete")}
                          className="text-muted hover:text-warn"
                        >
                          <Trash2 size={12} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            {slots.length === 0 && (
              <p className="rounded-xl border border-dashed border-line px-4 py-4 text-[12.5px] text-muted">
                {t("calendar.noSlots")}
              </p>
            )}
          </div>

          <form
            onSubmit={addSlot}
            className="space-y-2.5 rounded-2xl border border-line bg-surface p-4"
          >
            <h3 className="text-[13px] font-semibold">{t("calendar.addSlotTitle")}</h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">
                  {t("calendar.slotDay")}
                </span>
                <select
                  value={slotDay}
                  onChange={(event) => setSlotDay(event.target.value)}
                  className={INPUT}
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                    <option key={day} value={day}>
                      {t(`calendar.weekday.${day}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">
                  {t("calendar.slotSubject")}
                </span>
                <input
                  value={slotSubject}
                  onChange={(event) => setSlotSubject(event.target.value)}
                  placeholder={t("calendar.slotSubjectPlaceholder")}
                  className={INPUT}
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">
                  {t("calendar.slotStart")}
                </span>
                <input
                  type="time"
                  value={slotStart}
                  onChange={(event) => setSlotStart(event.target.value)}
                  className={INPUT}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">
                  {t("calendar.slotEnd")}
                </span>
                <input
                  type="time"
                  value={slotEnd}
                  onChange={(event) => setSlotEnd(event.target.value)}
                  className={INPUT}
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">
                  {t("calendar.slotRoom")}
                </span>
                <input
                  value={slotRoom}
                  onChange={(event) => setSlotRoom(event.target.value)}
                  className={INPUT}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium">
                  {t("calendar.slotTeacher")}
                </span>
                <input
                  value={slotTeacher}
                  onChange={(event) => setSlotTeacher(event.target.value)}
                  className={INPUT}
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={slotBusy || !slotSubject.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-[12.5px] font-medium text-accent-ink disabled:opacity-40"
            >
              <Plus size={13} />
              {t("calendar.addSlot")}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
