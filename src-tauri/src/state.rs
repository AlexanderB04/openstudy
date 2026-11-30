use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

use crate::workspace::Workspace;

pub struct AppState {
    workspace: Mutex<Workspace>,
    pub config_path: PathBuf,
}

impl AppState {
    pub fn new(workspace: Workspace, config_path: PathBuf) -> Self {
        Self {
            workspace: Mutex::new(workspace),
            config_path,
        }
    }

    pub fn workspace(&self) -> Result<MutexGuard<'_, Workspace>, String> {
        self.workspace
            .lock()
            .map_err(|_| "Der Datenordner ist gerade gesperrt. Bitte erneut versuchen.".to_string())
    }

    pub fn replace_workspace(&self, workspace: Workspace) -> Result<(), String> {
        let mut guard = self.workspace()?;
        *guard = workspace;
        Ok(())
    }
}
