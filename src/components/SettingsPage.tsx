import { open, save } from "@tauri-apps/plugin-dialog";
import { Archive, ArchiveRestore, Cloud, FolderOpen, GitBranch, Loader2, RefreshCw, Sparkles, Trash2, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { platformLabel, type AppInfo } from "../lib/appInfo";
import { api, type GitStatus, type SyncStatus, type WorkspaceInfo } from "../lib/api";
import { loadAiConfig, saveAiConfig } from "../lib/aiConfig";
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
  const [git, setGit] = useState<GitStatus | null>(null);
  const [gitUrl, setGitUrl] = useState("");
  const [gitCommitMessage, setGitCommitMessage] = useState(t("settings.git.defaultMessage"));
  const [gitBusy, setGitBusy] = useState(false);
  const [gitError, setGitError] = useState<string | null>(null);
  const [gitMessage, setGitMessage] = useState<string | null>(null);
  const [aiConfig, setAiConfig] = useState(loadAiConfig);
  const [syncUrl, setSyncUrl] = useState(() => {
    try { return window.localStorage.getItem("openstudy.sync.url") ?? ""; } catch { return ""; }
  });
  const [syncUser, setSyncUser] = useState(() => {
    try { return window.localStorage.getItem("openstudy.sync.user") ?? ""; } catch { return ""; }
  });
  const [syncPassword, setSyncPassword] = useState("");
  const [syncPassphrase, setSyncPassphrase] = useState("");
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem("openstudy.sync.url", syncUrl);
      window.localStorage.setItem("openstudy.sync.user", syncUser);
    } catch {
      // Ignore storage failures; URL/user stay in memory.
    }
  }, [syncUrl, syncUser]);

  async function checkSync() {
    if (!syncUrl.trim() || syncBusy) return;
    setSyncBusy(true);
    setSyncError(null);
    setSyncMessage(null);
    try {
      const status = await api.syncStatus(syncUrl.trim(), syncUser.trim(), syncPassword, syncPassphrase);
      setSyncStatus(status);
    } catch (cause) {
      setSyncError(String(cause));
    } finally {
      setSyncBusy(false);
    }
  }

  async function uploadSync() {
    if (!syncUrl.trim() || !syncPassphrase || syncBusy) return;
    if (
      syncStatus?.conflict &&
      !window.confirm(t("settings.sync.confirmOverwrite"))
    ) {
      return;
    }
    setSyncBusy(true);
    setSyncError(null);
    setSyncMessage(null);
    try {
      const status = await api.syncUpload(syncUrl.trim(), syncUser.trim(), syncPassword, syncPassphrase);
      setSyncStatus(status);
      setSyncMessage(t("settings.sync.uploaded"));
    } catch (cause) {
      setSyncError(String(cause));
    } finally {
      setSyncBusy(false);
    }
  }

  async function downloadSync() {
    if (!syncUrl.trim() || !syncPassphrase || syncBusy) return;
    setSyncError(null);
    setSyncMessage(null);
    try {
      const target = await open({
        directory: true,
        multiple: false,
        title: t("settings.sync.chooseTarget"),
      });
      if (typeof target !== "string") return;
      setSyncBusy(true);
      const restored = await api.syncDownload(
        syncUrl.trim(),
        syncUser.trim(),
        syncPassword,
        syncPassphrase,
        target,
      );
      await onWorkspaceChange(restored);
      setSyncStatus(null);
      setSyncMessage(t("settings.sync.downloaded", { path: restored }));
    } catch (cause) {
      setSyncError(String(cause));
    } finally {
      setSyncBusy(false);
    }
  }

  function updateAiConfig(patch: Partial<ReturnType<typeof loadAiConfig>>) {
    setAiConfig((current) => {
      const next = { ...current, ...patch };
      saveAiConfig(next);
      return next;
    });
  }

  async function loadGit() {
    try {
      const status = await api.gitStatus();
      setGit(status);
      if (status.remote) setGitUrl(status.remote);
      setGitError(null);
    } catch (cause) {
      setGitError(String(cause));
    }
  }

  useEffect(() => {
    void loadGit();
  }, []);

  async function runGitAction(action: "init" | "remote" | "commit" | "pull" | "push") {
    setGitBusy(true);
    setGitError(null);
    setGitMessage(null);
    try {
      let status: GitStatus;
      if (action === "init") status = await api.gitInit();
      else if (action === "remote") status = await api.gitSetRemote(gitUrl.trim());
      else if (action === "commit") status = await api.gitCommit(gitCommitMessage.trim());
      else if (action === "pull") status = await api.gitPull();
      else status = await api.gitPush();
      setGit(status);
      if (status.remote) setGitUrl(status.remote);
      const key = { init: "initialized", remote: "remoteSaved", commit: "committed", pull: "pulled", push: "pushed" }[action];
      setGitMessage(t(`settings.git.${key}`));
    } catch (cause) {
      setGitError(String(cause));
    } finally {
      setGitBusy(false);
    }
  }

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
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <GitBranch size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[14px] font-semibold">{t("settings.git.title")}</h2>
              <p className="mt-0.5 max-w-lg text-[12.5px] leading-relaxed text-muted">
                {t("settings.git.description")}
              </p>

              {!git ? (
                <div className="mt-3 h-10 animate-pulse rounded-lg bg-elevated" />
              ) : !git.isRepo ? (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={gitBusy}
                    onClick={() => void runGitAction("init")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-accent-ink disabled:opacity-40"
                  >
                    {gitBusy ? <Loader2 size={13} className="animate-spin" /> : <GitBranch size={13} />}
                    {t("settings.git.init")}
                  </button>
                  <span className="text-[11px] text-muted">{t("settings.git.notRepo")}</span>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted">
                    <span className="rounded-md border border-line bg-elevated px-2 py-0.5 font-mono text-[11px] text-ink">
                      {git.branch || "HEAD"}
                    </span>
                    <span>{t("settings.git.changes", { value: git.changes.length })}</span>
                    {git.remote && (
                      <span>{t("settings.git.aheadBehind", { ahead: git.ahead, behind: git.behind })}</span>
                    )}
                    {git.lastCommit && <span className="truncate">↳ {git.lastCommit}</span>}
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      value={gitUrl}
                      onChange={(event) => setGitUrl(event.target.value)}
                      placeholder={t("settings.git.remotePlaceholder")}
                      className="min-w-0 flex-1 rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] outline-none focus:border-accent"
                    />
                    <button
                      type="button"
                      disabled={gitBusy || !gitUrl.trim()}
                      onClick={() => void runGitAction("remote")}
                      className="shrink-0 rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] font-medium disabled:opacity-40"
                    >
                      {t("settings.git.saveRemote")}
                    </button>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      value={gitCommitMessage}
                      onChange={(event) => setGitCommitMessage(event.target.value)}
                      placeholder={t("settings.git.messagePlaceholder")}
                      className="min-w-0 flex-1 rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] outline-none focus:border-accent"
                    />
                    <button
                      type="button"
                      disabled={gitBusy || !gitCommitMessage.trim()}
                      onClick={() => void runGitAction("commit")}
                      className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-accent-ink disabled:opacity-40"
                    >
                      {t("settings.git.commit")}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={gitBusy || !git.remote}
                      onClick={() => void runGitAction("pull")}
                      className="rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] font-medium disabled:opacity-40"
                    >
                      {t("settings.git.pull")}
                    </button>
                    <button
                      type="button"
                      disabled={gitBusy || !git.remote}
                      onClick={() => void runGitAction("push")}
                      className="rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] font-medium disabled:opacity-40"
                    >
                      {t("settings.git.push")}
                    </button>
                  </div>
                </div>
              )}

              {gitMessage && (
                <p className="mt-3 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2 text-[11.5px]">
                  {gitMessage}
                </p>
              )}
              {gitError && (
                <p className="mt-3 whitespace-pre-wrap rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[11.5px] text-warn">
                  {gitError}
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <Cloud size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[14px] font-semibold">{t("settings.sync.title")}</h2>
              <p className="mt-0.5 max-w-lg text-[12.5px] leading-relaxed text-muted">
                {t("settings.sync.description")}
              </p>

              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[11.5px] font-medium">{t("settings.sync.url")}</span>
                  <input
                    value={syncUrl}
                    onChange={(event) => setSyncUrl(event.target.value)}
                    placeholder="https://cloud.example/remote.php/dav/files/name/openstudy.osync"
                    className="w-full rounded-lg border border-line bg-elevated px-3 py-1.5 font-mono text-[11.5px] outline-none focus:border-accent"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium">{t("settings.sync.username")}</span>
                  <input
                    value={syncUser}
                    onChange={(event) => setSyncUser(event.target.value)}
                    autoComplete="off"
                    className="w-full rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] outline-none focus:border-accent"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium">{t("settings.sync.password")}</span>
                  <input
                    type="password"
                    value={syncPassword}
                    onChange={(event) => setSyncPassword(event.target.value)}
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] outline-none focus:border-accent"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[11.5px] font-medium">{t("settings.sync.passphrase")}</span>
                  <input
                    type="password"
                    value={syncPassphrase}
                    onChange={(event) => setSyncPassphrase(event.target.value)}
                    autoComplete="new-password"
                    placeholder={t("settings.sync.passphrasePlaceholder")}
                    className="w-full rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] outline-none focus:border-accent"
                  />
                </label>
              </div>
              <p className="mt-2 text-[10.5px] leading-relaxed text-muted">{t("settings.sync.privacy")}</p>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={syncBusy || !syncUrl.trim()}
                  onClick={() => void checkSync()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] font-medium disabled:opacity-40"
                >
                  {syncBusy ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                  {t("settings.sync.check")}
                </button>
                <button
                  type="button"
                  disabled={syncBusy || !syncUrl.trim() || !syncPassphrase}
                  onClick={() => void uploadSync()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-accent-ink disabled:opacity-40"
                >
                  <Upload size={13} />
                  {t("settings.sync.upload")}
                </button>
                <button
                  type="button"
                  disabled={syncBusy || !syncUrl.trim() || !syncPassphrase}
                  onClick={() => void downloadSync()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 py-1.5 text-[12px] font-medium disabled:opacity-40"
                >
                  <Cloud size={13} />
                  {t("settings.sync.download")}
                </button>
              </div>

              {syncStatus && (
                <div className="mt-3 space-y-1.5 rounded-xl border border-line bg-elevated px-3 py-2.5 text-[11.5px]">
                  {!syncStatus.remoteExists ? (
                    <p className="text-muted">{t("settings.sync.remoteMissing")}</p>
                  ) : (
                    <p className="text-muted">
                      {t("settings.sync.hashLine", {
                        local: syncStatus.localHash.slice(0, 8),
                        remote: syncStatus.remoteHash.slice(0, 8),
                      })}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${syncStatus.localChanged ? "bg-accent-soft text-accent" : "border border-line text-muted"}`}>
                      {syncStatus.localChanged ? t("settings.sync.localChanged") : t("settings.sync.localSame")}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${syncStatus.remoteChanged ? "bg-accent-soft text-accent" : "border border-line text-muted"}`}>
                      {syncStatus.remoteChanged ? t("settings.sync.remoteChanged") : t("settings.sync.remoteSame")}
                    </span>
                  </div>
                  {syncStatus.conflict && (
                    <p className="rounded-lg border border-warn/30 bg-warn/10 px-2.5 py-2 text-[11px] text-warn">
                      {t("settings.sync.conflict")}
                    </p>
                  )}
                  {syncStatus.lastSyncAt && (
                    <p className="text-[10.5px] text-muted">
                      {t("settings.sync.lastSync", { at: syncStatus.lastSyncAt })}
                    </p>
                  )}
                </div>
              )}
              {syncMessage && (
                <p className="mt-3 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2 text-[11.5px]">
                  {syncMessage}
                </p>
              )}
              {syncError && (
                <p className="mt-3 whitespace-pre-wrap rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[11.5px] text-warn">
                  {syncError}
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <Sparkles size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[14px] font-semibold">{t("settings.ai.title")}</h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    aiConfig.enabled
                      ? "bg-accent-soft text-accent"
                      : "border border-line text-muted"
                  }`}
                >
                  {aiConfig.enabled ? t("settings.ai.on") : t("settings.ai.off")}
                </span>
              </div>
              <p className="mt-0.5 max-w-lg text-[12.5px] leading-relaxed text-muted">
                {t("settings.ai.description")}
              </p>

              <label className="mt-4 flex items-center gap-2 text-[12.5px] font-medium">
                <input
                  type="checkbox"
                  checked={aiConfig.enabled}
                  onChange={(event) => updateAiConfig({ enabled: event.target.checked })}
                />
                {t("settings.ai.enable")}
              </label>

              {aiConfig.enabled && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-[11.5px] font-medium">
                      {t("settings.ai.endpoint")}
                    </span>
                    <input
                      value={aiConfig.endpoint}
                      onChange={(event) => updateAiConfig({ endpoint: event.target.value })}
                      placeholder="http://localhost:11434"
                      className="w-full rounded-lg border border-line bg-elevated px-3 py-1.5 font-mono text-[11.5px] outline-none focus:border-accent"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11.5px] font-medium">
                      {t("settings.ai.model")}
                    </span>
                    <input
                      value={aiConfig.model}
                      onChange={(event) => updateAiConfig({ model: event.target.value })}
                      placeholder="llama3.2"
                      className="w-full rounded-lg border border-line bg-elevated px-3 py-1.5 font-mono text-[11.5px] outline-none focus:border-accent"
                    />
                  </label>
                </div>
              )}

              <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
                {t("settings.ai.hint")}
              </p>
            </div>
          </div>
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
