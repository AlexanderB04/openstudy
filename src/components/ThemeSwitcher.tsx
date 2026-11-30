import { Moon, Palette, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { THEMES, type Theme } from "../lib/theme";

const ICONS = {
  light: Sun,
  dark: Moon,
  vivid: Palette,
} as const;

type ThemeSwitcherProps = {
  theme: Theme;
  onChange: (theme: Theme) => void;
};

export function ThemeSwitcher({ theme, onChange }: ThemeSwitcherProps) {
  const { t } = useTranslation();

  return (
    <div
      role="group"
      aria-label={t("theme.label")}
      className="flex items-center gap-0.5 rounded-lg border border-line bg-elevated p-0.5"
    >
      {THEMES.map((value) => {
        const Icon = ICONS[value];
        const active = value === theme;

        return (
          <button
            key={value}
            type="button"
            onClick={() => onChange(value)}
            aria-pressed={active}
            title={t(`theme.${value}`)}
            className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
              active
                ? "bg-surface text-accent shadow-sm ring-1 ring-line"
                : "text-muted hover:text-ink"
            }`}
          >
            <Icon size={15} />
          </button>
        );
      })}
    </div>
  );
}
