import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";

type PhaseStatus = "done" | "next" | "planned";

const PHASES: { key: string; status: PhaseStatus }[] = [
  { key: "foundation", status: "done" },
  { key: "notes", status: "done" },
  { key: "personal", status: "done" },
  { key: "scripts", status: "next" },
  { key: "study", status: "planned" },
  { key: "share", status: "planned" },
  { key: "polish", status: "planned" },
];

const STATUS_STYLES: Record<PhaseStatus, string> = {
  done: "border-transparent bg-accent text-accent-ink",
  next: "border-warn/40 bg-warn/10 text-warn",
  planned: "border-line bg-elevated text-muted",
};

const CIRCLE_STYLES: Record<PhaseStatus, string> = {
  done: "border-accent bg-accent text-accent-ink",
  next: "border-warn bg-bg text-warn",
  planned: "border-line bg-surface text-muted",
};

export function RoadmapPage() {
  const { t } = useTranslation();

  return (
    <div className="os-rise mx-auto max-w-3xl px-10 py-12">
      <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-[11.5px] font-medium text-muted">
        {t("roadmap.eyebrow")}
      </div>

      <h1 className="mt-4 font-serif text-[36px] leading-tight tracking-[-0.02em]">
        {t("roadmap.title")}
      </h1>
      <p className="mt-3 max-w-xl text-[14.5px] leading-relaxed text-muted">
        {t("roadmap.subtitle")}
      </p>

      <ol className="mt-10">
        {PHASES.map((phase, index) => {
          const isLast = index === PHASES.length - 1;

          return (
            <li
              key={phase.key}
              className={`relative flex gap-4 ${isLast ? "" : "pb-8"}`}
            >
              {!isLast && (
                <span
                  aria-hidden
                  className="absolute bottom-0 left-4 top-9 w-px bg-line"
                />
              )}

              <div
                className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold ${CIRCLE_STYLES[phase.status]}`}
              >
                {phase.status === "done" ? (
                  <Check size={14} />
                ) : (
                  index.toString().padStart(2, "0")
                )}
              </div>

              <div className="pt-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[14.5px] font-semibold tracking-tight">
                    {t(`roadmap.phases.${phase.key}.title`)}
                  </h2>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLES[phase.status]}`}
                  >
                    {t(`common.${phase.status}`)}
                  </span>
                </div>
                <p className="mt-1 max-w-lg text-[13px] leading-relaxed text-muted">
                  {t(`roadmap.phases.${phase.key}.description`)}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
