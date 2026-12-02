import { open, save } from "@tauri-apps/plugin-dialog";
import { Archive, ArchiveRestore, FolderOpen, Loader2, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { platformLabel, type AppInfo } from "../lib/appInfo";
import { api, type WorkspaceInfo } from "../lib/api";
import type { Language } from "../lib/i18n";
import type { Theme } from "../lib/theme";
import { BackupDialog, TrashDialog } from "./DataDialogs";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { Logo } from "./Logo";
import { ThemeSwitcher } from "./ThemeSwitcher";

type SettingsPageProps = {
  theme: Theme;
  language: Language;
  info: AppInfo | null;
  workspace: WorkspaceInfo | null;
  onThemeChange: (theme: Theme) => void;
  onLanguageChange: (language: Language) => void;
  onWorkspaceChange: (path: string) => Promise<void>;
  onImported: () => Promise<void>;
};

export function SettingsPage({
  theme,
  language,
  info,
  workspace,
  onThemeChange,
  onLanguageChange,
  onWorkspaceChange,
  onImported,
}: SettingsPageProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [backupsOpen, setBackupsOpen] = useState(false);
  const [safetyBusy, setSafetyBusy] = useState(false);
  const [safetyMessage, setSafetyMessage] = useState<string | null>(null);
  const [safetyError, setSafetyError] = useState<string | null>(null);

  async function exportWorkspace() {
    setSafetyBusy(true);
    setSafetyError(null);
    setSafetyMessage(null);
    try {
      const target = await save({
        defaultPath: `openstudy-backup-${new Date().toISOString().slice(0, 10)}.zip`,
        filters: [{ name: "OpenStudy", extensions: ["zip"] }],
      });
      if (typeof target !== "string") return;
      const path = await api.exportWorkspace(target);
      setSafetyMessage(t("settings.safety.exported", { path }));
    } catch (cause) {
      setSafetyError(String(cause));
    } finally {
      setSafetyBusy(false);
    }
  }

  async function restoreWorkspace() {
    setSafetyBusy(true);
    setSafetyError(null);
    setSafetyMessage(null);
    try {
      const source = await open({
        multiple: false,
        filters: [{ name: "OpenStudy", extensions: ["zip"] }],
      });
      if (typeof source !== "string") return;

      const target = await open({
        directory: true,
        multiple: false,
        title: t("settings.safety.chooseTarget"),
      });
      if (typeof target !== "string") return;

      await api.restoreWorkspace(source, target);
      setSafetyMessage(t("settings.safety.restored"));
      await onWorkspaceChange(target);
    } catch (cause) {
      setSafetyError(String(cause));
    } finally {
      setSafetyBusy(false);
    }
  }

  async function importPackageFile() {
    setImporting(true);
    setImportError(null);
    setImportMessage(null);
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "OpenStudy", extensions: ["zip"] }],
      });

      if (typeof selected !== "string") {
        return;
      }

      const result = await api.importPackage(selected);
      setImportMessage(t("share.imported", { title: result.title }));
      await onImported();
    } catch (cause) {
      setImportError(
        t("share.importError", { message: String(cause) }),
      );
    } finally {
      setImporting(false);
    }
  }

  async function chooseFolder() {
    if (busy) {
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: t("settings.data.chooseTitle"),
      });

      if (typeof selected === "string") {
        await onWorkspaceChange(selected);
      }
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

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

        <section className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-sm">
              <h2 className="text-[14px] font-semibold">
                {t("settings.data.title")}
              </h2>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                {t("settings.data.description")}
              </p>
            </div>

            <div className="flex max-w-full flex-col items-start gap-1.5 sm:items-end">
              <code
                title={workspace?.path}
                className="max-w-full truncate rounded-md border border-line bg-elevated px-2 py-1 font-mono text-[11.5px]"
              >
                {workspace?.path ?? t("settings.data.path")}
              </code>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void chooseFolder()}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] font-medium transition-colors hover:border-accent/40 disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <FolderOpen size={13} />
                  )}
                  {busy ? t("settings.data.chooseBusy") : t("settings.data.button")}
                </button>
                <span className="text-[10.5px] text-muted">
                  {t("settings.data.notes", {
                    count: workspace?.noteCount ?? 0,
                  })}
                </span>
              </div>
            </div>
          </div>

          <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
            {t("settings.data.hint")}
          </p>

          {error && (
            <p className="mt-2 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[11.5px] text-warn">
              {error}
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-sm">
              <h2 className="text-[14px] font-semibold">
                {t("settings.safety.title")}
              </h2>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                {t("settings.safety.description")}
              </p>
            </div>

            <div className="flex max-w-xs flex-wrap justify-start gap-2 sm:justify-end">
              <button
                type="button"
                onClick={() => setTrashOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated px-2.5 py-1.5 text-[11.5px] font-medium transition-colors hover:border-accent/40"
              >
                <Trash2 size={13} />
                {t("trash.open")}
              </button>
              <button
                type="button"
                onClick={() => setBackupsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated px-2.5 py-1.5 text-[11.5px] font-medium transition-colors hover:border-accent/40"
              >
                <ArchiveRestore size={13} />
                {t("backups.open")}
              </button>
              <button
                type="button"
                disabled={safetyBusy}
                onClick={() => void exportWorkspace()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated px-2.5 py-1.5 text-[11.5px] font-medium transition-colors hover:border-accent/40 disabled:opacity-40"
              >
                {safetyBusy ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Archive size={13} />
                )}
                {t("settings.safety.export")}
              </button>
              <button
                type="button"
                disabled={safetyBusy}
                onClick={() => void restoreWorkspace()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated px-2.5 py-1.5 text-[11.5px] font-medium transition-colors hover:border-accent/40 disabled:opacity-40"
              >
                <Upload size={13} />
                {t("settings.safety.restore")}
              </button>
            </div>
          </div>

          {safetyMessage && (
            <p className="mt-3 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2 text-[11.5px]">
              {safetyMessage}
            </p>
          )}
          {safetyError && (
            <p className="mt-3 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[11.5px] text-warn">
              {safetyError}
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-sm">
              <h2 className="text-[14px] font-semibold">
                {t("share.importTitle")}
              </h2>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                {t("share.importDescription")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void importPackageFile()}
              disabled={importing}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] font-medium transition-colors hover:border-accent/40 disabled:opacity-50"
            >
              {importing ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Upload size={13} />
              )}
              {t("share.import")}
            </button>
          </div>

          {importMessage && (
            <p className="mt-3 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2 text-[11.5px] text-ink">
              {importMessage}
            </p>
          )}
          {importError && (
            <p className="mt-3 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[11.5px] text-warn">
              {importError}
            </p>
          )}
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

      {trashOpen && (
        <TrashDialog
          onClose={() => setTrashOpen(false)}
          onChanged={onImported}
        />
      )}
      {backupsOpen && (
        <BackupDialog
          onClose={() => setBackupsOpen(false)}
          onChanged={onImported}
        />
      )}
    </div>
  );
}
