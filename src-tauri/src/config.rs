use std::path::Path;

use serde::{Deserialize, Serialize};

#[derive(Debug, Default, Serialize, Deserialize)]
pub struct Settings {
    #[serde(default)]
    pub workspace: String,
}

pub fn load(config_path: &Path) -> Settings {
    std::fs::read_to_string(config_path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

pub fn save(config_path: &Path, workspace: &Path) -> Result<(), String> {
    let settings = Settings {
        workspace: workspace.to_string_lossy().to_string(),
    };
    let raw = serde_json::to_string_pretty(&settings)
        .map_err(|error| format!("Einstellungen konnten nicht geschrieben werden: {error}"))?;

    if let Some(parent) = config_path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|error| format!("Konfigurationsordner fehlt: {error}"))?;
    }

    std::fs::write(config_path, raw)
        .map_err(|error| format!("Einstellungen konnten nicht gespeichert werden: {error}"))
}
