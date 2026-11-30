import { useEffect, useState } from "react";
import { PlaceholderView } from "./components/PlaceholderView";
import { RoadmapPage } from "./components/RoadmapPage";
import { SettingsPage } from "./components/SettingsPage";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { Welcome } from "./components/Welcome";
import { loadAppInfo, type AppInfo } from "./lib/appInfo";
import {
  getInitialLanguage,
  setLanguage,
  type Language,
} from "./lib/i18n";
import { applyTheme, getInitialTheme, type Theme } from "./lib/theme";
import type { View } from "./lib/views";

export default function App() {
  const [view, setView] = useState<View>("home");
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [language, setLanguageState] = useState<Language>(getInitialLanguage);
  const [info, setInfo] = useState<AppInfo | null>(null);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    void loadAppInfo().then((value) => {
      if (active) {
        setInfo(value);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  function handleLanguageChange(value: Language) {
    setLanguageState(value);
    setLanguage(value);
  }

  function renderContent() {
    switch (view) {
      case "home":
        return <Welcome info={info} onNavigate={setView} />;
      case "roadmap":
        return <RoadmapPage />;
      case "settings":
        return (
          <SettingsPage
            theme={theme}
            language={language}
            info={info}
            onThemeChange={setTheme}
            onLanguageChange={handleLanguageChange}
          />
        );
      default:
        return <PlaceholderView view={view} onNavigate={setView} />;
    }
  }

  return (
    <div className="flex h-full overflow-hidden bg-bg text-ink">
      <Sidebar view={view} onNavigate={setView} />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          view={view}
          theme={theme}
          language={language}
          onThemeChange={setTheme}
          onLanguageChange={handleLanguageChange}
        />
        <main className="min-h-0 flex-1 overflow-y-auto">{renderContent()}</main>
      </div>
    </div>
  );
}
