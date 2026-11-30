import {
  ArrowUpRight,
  FileText,
  Layers,
  Map,
  NotebookPen,
  Plus,
  Share2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AppInfo } from "../lib/appInfo";
import { platformLabel } from "../lib/appInfo";
import type { WorkspaceInfo } from "../lib/api";
import type { View } from "../lib/views";
import type { LucideIcon } from "lucide-react";

type WelcomeProps = {
  info: AppInfo | null;
  workspace: WorkspaceInfo | null;
  onNavigate: (view: View) => void;
  onCreateSemester: () => void;
};

type Feature = {
  key: "notes" | "scripts" | "cards" | "share";
  view: View;
  icon: LucideIcon;
  phase: number;
};

const FEATURES: Feature[] = [
  { key: "notes", view: "notes", icon: NotebookPen, phase: 1 },
  { key: "scripts", view: "scripts", icon: FileText, phase: 2 },
  { key: "cards", view: "cards", icon: Layers, phase: 3 },
  { key: "share", view: "roadmap", icon: Share2, phase: 4 },
];

export function Welcome({
  info,
  workspace,
  onNavigate,
  onCreateSemester,
}: WelcomeProps) {
  const { t } = useTranslation();
  const hasSemesters = (workspace?.semesters.length ?? 0) > 0;

  return (
    <div className="mx-auto max-w-5xl px-10 py-12">
      <div className="os-rise">
        <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-[11.5px] font-medium text-muted">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
          </span>
          {t("welcome.eyebrow")}
        </div>

        <h1 className="mt-5 max-w-2xl font-serif text-[42px] leading-[1.08] tracking-[-0.02em]">
          {t("welcome.title")}
        </h1>
        <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-muted">
          {t("welcome.subtitle")}
        </p>

        {workspace && workspace.noteCount > 0 && (
          <p className="mt-3 text-[11.5px] text-muted">
            {t("welcome.stats", {
              notes: workspace.noteCount,
              semesters: workspace.semesters.length,
            })}
          </p>
        )}

        <div className="mt-7 flex flex-wrap items-center gap-3">
          {hasSemesters ? (
            <button
              type="button"
              onClick={() => onNavigate("notes")}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-[13.5px] font-medium text-accent-ink transition-opacity hover:opacity-90"
            >
              <NotebookPen size={15} />
              {t("welcome.startNotes")}
            </button>
          ) : (
            <button
              type="button"
              onClick={onCreateSemester}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-[13.5px] font-medium text-accent-ink transition-opacity hover:opacity-90"
            >
              <Plus size={15} />
              {t("welcome.firstSemester")}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate("roadmap")}
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-[13.5px] font-medium transition-colors hover:bg-elevated"
          >
            <Map size={15} />
            {t("welcome.roadmap")}
          </button>
        </div>
      </div>

      <div className="os-rise mt-10 grid gap-4 sm:grid-cols-2">
        {FEATURES.map(({ key, view, icon: Icon, phase }) => (
          <button
            key={key}
            type="button"
            onClick={() => onNavigate(view)}
            className="group relative flex flex-col items-start rounded-2xl border border-line bg-surface p-5 text-left transition-all hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-[0_14px_34px_-24px_rgba(0,0,0,0.45)]"
          >
            <div className="flex w-full items-start justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Icon size={19} />
              </span>
              <span className="rounded-full border border-line px-2 py-0.5 text-[10.5px] font-medium text-muted">
                {t("common.phase", { number: phase })}
              </span>
            </div>

            <h2 className="mt-4 text-[15px] font-semibold tracking-tight">
              {t(`features.${key}.title`)}
            </h2>
            <p className="mt-1 pr-4 text-[13px] leading-relaxed text-muted">
              {t(`features.${key}.description`)}
            </p>

            <ArrowUpRight
              size={15}
              className="absolute bottom-4 right-4 text-muted opacity-0 transition-opacity group-hover:opacity-100"
            />
          </button>
        ))}
      </div>

      <div className="mt-8 flex flex-col gap-2 border-t border-line pt-4 text-[11.5px] text-muted sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-xl">{t("welcome.note")}</p>
        {info && (
          <p className="shrink-0 font-mono text-[11px]">
            {t("welcome.status", {
              version: info.version,
              platform: platformLabel(info),
            })}
          </p>
        )}
      </div>
    </div>
  );
}
