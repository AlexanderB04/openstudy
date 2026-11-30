import {
  BookOpen,
  FileText,
  GraduationCap,
  Layers,
  ListTodo,
  Map,
  NotebookPen,
  Search,
  Settings,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { View } from "../lib/views";
import { Logo } from "./Logo";

type SidebarProps = {
  view: View;
  onNavigate: (view: View) => void;
};

const NAV_ITEMS: { view: View; icon: typeof NotebookPen; labelKey: string }[] =
  [
    { view: "notes", icon: NotebookPen, labelKey: "nav.notes" },
    { view: "scripts", icon: FileText, labelKey: "nav.scripts" },
    { view: "cards", icon: Layers, labelKey: "nav.cards" },
    { view: "tasks", icon: ListTodo, labelKey: "nav.tasks" },
  ];

const FOOTER_ITEMS: { view: View; icon: typeof Map; labelKey: string }[] = [
  { view: "roadmap", icon: Map, labelKey: "nav.roadmap" },
  { view: "settings", icon: Settings, labelKey: "nav.settings" },
];

function NavButton({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: typeof NotebookPen;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`group relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors ${
        active
          ? "bg-accent-soft font-medium text-ink"
          : "text-muted hover:bg-elevated hover:text-ink"
      }`}
    >
      {active && (
        <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-accent" />
      )}
      <Icon
        size={15}
        className={active ? "shrink-0 text-accent" : "shrink-0"}
      />
      <span className="truncate">{label}</span>
    </button>
  );
}

export function Sidebar({ view, onNavigate }: SidebarProps) {
  const { t } = useTranslation();

  return (
    <aside className="flex h-full w-[272px] shrink-0 flex-col border-r border-line bg-surface">
      <div className="flex items-center gap-2.5 px-4 pb-4 pt-4">
        <Logo size={32} />
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold leading-tight tracking-tight">
            {t("app.name")}
          </div>
          <div className="truncate text-[11px] leading-tight text-muted">
            {t("app.tagline")}
          </div>
        </div>
      </div>

      <div className="px-3">
        <button
          type="button"
          disabled
          title={t("search.hint")}
          className="flex w-full cursor-default items-center gap-2 rounded-lg border border-line bg-elevated px-2.5 py-1.5 text-left text-[13px] text-muted"
        >
          <Search size={14} className="shrink-0" />
          <span className="flex-1 truncate">{t("search.placeholder")}</span>
          <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-medium text-muted">
            ⌘K
          </kbd>
        </button>
      </div>

      <div className="mt-5 flex-1 overflow-y-auto px-3 pb-4">
        <div className="flex items-center justify-between px-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
            {t("nav.study")}
          </span>
          <span className="rounded-full border border-line px-1.5 py-px text-[9.5px] font-medium text-muted">
            {t("sidebar.preview")}
          </span>
        </div>

        <div className="mt-2 rounded-lg border border-dashed border-line px-1 py-1.5">
          <div className="flex items-center gap-2 px-2 py-1 text-[12.5px] font-medium">
            <GraduationCap size={15} className="shrink-0 text-accent" />
            <span className="truncate">{t("sidebar.semester")}</span>
          </div>

          <div className="ml-[15px] border-l border-line pl-3">
            <div className="flex items-center gap-2 px-2 py-1 text-[12.5px]">
              <BookOpen size={14} className="shrink-0 text-muted" />
              <span className="truncate">{t("sidebar.course")}</span>
            </div>

            <div className="ml-1 space-y-0.5 border-l border-line pl-3">
              <div className="flex items-center gap-2 px-2 py-0.5 text-[11.5px] text-muted">
                <span className="h-1 w-1 shrink-0 rounded-full bg-line" />
                <span className="truncate">{t("sidebar.lectureA")}</span>
              </div>
              <div className="flex items-center gap-2 px-2 py-0.5 text-[11.5px] text-muted">
                <span className="h-1 w-1 shrink-0 rounded-full bg-line" />
                <span className="truncate">{t("sidebar.lectureB")}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 px-2 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
          {t("sidebar.sections")}
        </div>

        <nav className="mt-2 space-y-0.5">
          {NAV_ITEMS.map((item) => (
            <NavButton
              key={item.view}
              active={view === item.view}
              icon={item.icon}
              label={t(item.labelKey)}
              onClick={() => onNavigate(item.view)}
            />
          ))}
        </nav>
      </div>

      <div className="border-t border-line p-3">
        <nav className="space-y-0.5">
          {FOOTER_ITEMS.map((item) => (
            <NavButton
              key={item.view}
              active={view === item.view}
              icon={item.icon}
              label={t(item.labelKey)}
              onClick={() => onNavigate(item.view)}
            />
          ))}
        </nav>

        <div className="mt-3 flex items-center gap-2 px-2 text-[10.5px] text-muted">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
          <span className="truncate">{t("footer.phase")}</span>
        </div>
      </div>
    </aside>
  );
}
