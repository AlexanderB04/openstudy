export type AiConfig = {
  enabled: boolean;
  endpoint: string;
  model: string;
};

const STORAGE_KEY = "openstudy.ai.config";

const DEFAULT_CONFIG: AiConfig = {
  enabled: false,
  endpoint: "http://localhost:11434",
  model: "llama3.2",
};

export function loadAiConfig(): AiConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AiConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      endpoint: typeof parsed.endpoint === "string" && parsed.endpoint.trim() ? parsed.endpoint : DEFAULT_CONFIG.endpoint,
      model: typeof parsed.model === "string" && parsed.model.trim() ? parsed.model : DEFAULT_CONFIG.model,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveAiConfig(config: AiConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Settings stay in memory when local storage is unavailable.
  }
}
