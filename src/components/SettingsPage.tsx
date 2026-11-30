import { FolderOpen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { platformLabel, type AppInfo } from "../lib/appInfo";
import type { Language } from "../lib/i18n";
import type { Theme } from "../lib/theme";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { Logo } from "./Logo";
import { ThemeSwitcher } from "./ThemeSwitcher";

type SettingsPageProps = {
  theme: Theme;
  language: Language;
  info: AppInfo | null;
  onThemeChange: (theme: Theme) => void;
  onLanguageChange: (language: Language) => void;
};

export function SettingsPage({
  theme,
  language,
  info,
  onThemeChange,
  onLanguageChange,
}: SettingsPageProps) {
  const { t } = useTranslation();

  return (
    <div className="os-rise mx-auto max-w-3xl px-10 py-12">
      <h1 className="font-serif text-[34px] leading-tight tracking-[-0.02em]">
        {t("settings.title")}
      </h1>
      <p className="mt-1 text-[13.5px] text-muted">{t("settings.subtitle")}</p>

      <div className="mt-8 space-y-4">
        <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-sm">
            <h2 className="text-[14px] font-semibold">
              {t("settings.appearance.title")}
            </h2>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
              {t("settings.appearance.description")}
            </p>
          </div>
          <ThemeSwitcher theme={theme} onChange={onThemeChange} />
        </section>

        <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-sm">
            <h2 className="text-[14px] font-semibold">
              {t("settings.language.title")}
            </h2>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
              {t("settings.language.description")}
            </p>
          </div>
          <LanguageSwitcher language={language} onChange={onLanguageChange} />
        </section>

        <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-sm">
            <h2 className="text-[14px] font-semibold">
              {t("settings.data.title")}
            </h2>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
              {t("settings.data.description")}
            </p>
          </div>

          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <code className="rounded-md border border-line bg-elevated px-2 py-1 font-mono text-[11.5px]">
              {t("settings.data.path")}
            </code>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled
                className="inline-flex cursor-default items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] font-medium text-muted"
              >
                <FolderOpen size={13} />
                {t("settings.data.button")}
              </button>
              <span className="text-[10.5px] text-muted">
                {t("settings.data.hint")}
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-start gap-3">
            <Logo size={38} />
            <div>
              <h2 className="text-[14px] font-semibold">
                {t("settings.about.title")}
              </h2>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                {t("settings.about.description")}
              </p>
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-3">
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted">
                {t("settings.about.version")}
              </dt>
              <dd className="mt-0.5 font-mono text-[12px]">
                {info ? info.version : "…"}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted">
                {t("settings.about.platform")}
              </dt>
              <dd className="mt-0.5 font-mono text-[12px]">
                {info ? platformLabel(info) : "…"}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted">
                {t("settings.about.license")}
              </dt>
              <dd className="mt-0.5 font-mono text-[12px]">GPL-3.0-or-later</dd>
            </div>
          </dl>
        </section>

        <p className="pt-1 text-center text-[10.5px] text-muted">
          {t("footer.madeFor")} · {t("footer.phase")}
        </p>
      </div>
    </div>
  );
}
