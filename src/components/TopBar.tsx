import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Theme } from "../lib/theme";
import type { Language } from "../lib/i18n";
import type { View } from "../lib/views";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { ThemeSwitcher } from "./ThemeSwitcher";

type TopBarProps = {
  view: View;
  theme: Theme;
  language: Language;
  onThemeChange: (theme: Theme) => void;
  onLanguageChange: (language: Language) => void;
};

export function TopBar({
  view,
  theme,
  language,
  onThemeChange,
  onLanguageChange,
}: TopBarProps) {
  const { t } = useTranslation();

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-bg px-5">
      <div className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-muted">
        {view !== "home" && (
          <>
            <span>{t("nav.home")}</span>
            <ChevronRight size={13} className="shrink-0 opacity-60" />
          </>
        )}
        <span className="truncate font-medium text-ink">
          {t(`nav.${view}`)}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <ThemeSwitcher theme={theme} onChange={onThemeChange} />
        <LanguageSwitcher language={language} onChange={onLanguageChange} />
      </div>
    </header>
  );
}
