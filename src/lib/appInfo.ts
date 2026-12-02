import { invoke } from "@tauri-apps/api/core";

export type AppInfo = {
  name: string;
  version: string;
  os: string;
  arch: string;
};

const FALLBACK: AppInfo = {
  name: "OpenStudy",
  version: "1.3.0",
  os: "Web",
  arch: typeof navigator !== "undefined" ? navigator.platform : "Browser",
};

/**
 * Reads version and platform from the Rust side. When the frontend runs in a
 * plain browser (`pnpm dev` without Tauri) the invoke call fails and we fall
 * back to static values so the UI still renders.
 */
export async function loadAppInfo(): Promise<AppInfo> {
  try {
    return await invoke<AppInfo>("app_info");
  } catch {
    return FALLBACK;
  }
}

export function platformLabel(info: AppInfo): string {
  const os =
    info.os === "macos"
      ? "macOS"
      : info.os === "windows"
        ? "Windows"
        : info.os === "linux"
          ? "Linux"
          : info.os;

  return `${os} · ${info.arch}`;
}
