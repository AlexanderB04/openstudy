import { FileText, Layers, ListTodo, Map, NotebookPen } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ContentView, View } from "../lib/views";

type PlaceholderViewProps = {
  view: ContentView;
  onNavigate: (view: View) => void;
};

const META: Record<
  ContentView,
  { icon: typeof NotebookPen; phase: number }
> = {
  notes: { icon: NotebookPen, phase: 1 },
  scripts: { icon: FileText, phase: 2 },
  cards: { icon: Layers, phase: 3 },
  tasks: { icon: ListTodo, phase: 5 },
};

export function PlaceholderView({ view, onNavigate }: PlaceholderViewProps) {
  const { t } = useTranslation();
  const { icon: Icon, phase } = META[view];

  return (
    <div className="os-rise mx-auto max-w-3xl px-10 py-16">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <Icon size={22} />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        <h1 className="font-serif text-[34px] leading-tight tracking-[-0.02em]">
          {t(`views.${view}.title`)}
        </h1>
        <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[10.5px] font-medium text-muted">
          {t("common.phase", { number: phase })}
        </span>
      </div>

      <p className="mt-3 max-w-xl text-[14.5px] leading-relaxed text-muted">
        {t(`views.${view}.description`)}
      </p>

      <div className="mt-8 rounded-2xl border border-dashed border-line bg-surface/60 p-6">
        <p className="max-w-lg text-[13px] text-muted">
          {t("common.comingSoon", { number: phase })}
        </p>
        <button
          type="button"
          onClick={() => onNavigate("roadmap")}
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-1.5 text-[12.5px] font-medium transition-colors hover:bg-elevated"
        >
          <Map size={14} />
          {t("nav.roadmap")}
        </button>
      </div>
    </div>
  );
}
