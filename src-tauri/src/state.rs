use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

use crate::watcher::WatcherHandle;
use crate::workspace::Workspace;

pub struct AppState {
    workspace: Mutex<Workspace>,
    watcher: Mutex<Option<WatcherHandle>>,
    pub config_path: PathBuf,
}

impl AppState {
    pub fn new(workspace: Workspace, config_path: PathBuf, watcher: Option<WatcherHandle>) -> Self {
        Self {
            workspace: Mutex::new(workspace),
            watcher: Mutex::new(watcher),
            config_path,
        }
    }

    pub fn workspace(&self) -> Result<MutexGuard<'_, Workspace>, String> {
        self.workspace
            .lock()
            .map_err(|_| "Der Datenordner ist gerade gesperrt. Bitte erneut versuchen.".to_string())
    }

    pub fn replace_workspace(
        &self,
        workspace: Workspace,
        watcher: Option<WatcherHandle>,
    ) -> Result<(), String> {
        {
            let mut guard = self.workspace()?;
            *guard = workspace;
        }

        let mut guard = self
            .watcher
            .lock()
            .map_err(|_| "Der Datei-Watcher ist gerade gesperrt.".to_string())?;
        *guard = watcher;

        Ok(())
    }
}
