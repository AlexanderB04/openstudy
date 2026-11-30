import { useTranslation } from "react-i18next";
import { LANGUAGES, type Language } from "../lib/i18n";

type LanguageSwitcherProps = {
  language: Language;
  onChange: (language: Language) => void;
};

export function LanguageSwitcher({
  language,
  onChange,
}: LanguageSwitcherProps) {
  const { t } = useTranslation();

  return (
    <div
      role="group"
      aria-label={t("language.label")}
      className="flex items-center gap-0.5 rounded-lg border border-line bg-elevated p-0.5"
    >
      {LANGUAGES.map((value) => {
        const active = value === language;

        return (
          <button
            key={value}
            type="button"
            onClick={() => onChange(value)}
            aria-pressed={active}
            className={`h-7 rounded-md px-2 text-[10.5px] font-semibold uppercase tracking-wide transition-colors ${
              active
                ? "bg-surface text-accent shadow-sm ring-1 ring-line"
                : "text-muted hover:text-ink"
            }`}
          >
            {value}
          </button>
        );
      })}
    </div>
  );
}
