export const THEMES = ["light", "dark", "vivid"] as const;
export type Theme = (typeof THEMES)[number];

const STORAGE_KEY = "openstudy.theme";

function isTheme(value: string | null): value is Theme {
  return value === "light" || value === "dark" || value === "vivid";
}

export function getInitialTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (isTheme(stored)) {
    return stored;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(STORAGE_KEY, theme);
}
