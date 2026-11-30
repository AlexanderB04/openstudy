use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{RecvTimeoutError, channel};
use std::time::Duration;

use notify::{RecursiveMode, Watcher};
use serde::Serialize;
use tauri::{AppHandle, Emitter};

#[derive(Clone, Serialize)]
struct WorkspaceChanged {
    paths: Vec<String>,
}

pub struct WatcherHandle {
    stop: Arc<AtomicBool>,
}

impl WatcherHandle {
    pub fn stop(&self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

impl Drop for WatcherHandle {
    fn drop(&mut self) {
        self.stop();
    }
}

/// Watches the workspace and emits a debounced `workspace-changed` event.
///
/// The watcher lives on its own thread; dropping the returned handle stops it.
pub fn start(app: AppHandle, root: PathBuf) -> Result<WatcherHandle, String> {
    let stop = Arc::new(AtomicBool::new(false));
    let thread_stop = Arc::clone(&stop);

    std::thread::spawn(move || {
        let (sender, receiver) = channel();

        let mut watcher = match notify::recommended_watcher(sender) {
            Ok(watcher) => watcher,
            Err(_) => return,
        };

        if watcher.watch(&root, RecursiveMode::Recursive).is_err() {
            return;
        }

        let mut pending: Vec<String> = Vec::new();

        loop {
            if thread_stop.load(Ordering::Relaxed) {
                break;
            }

            match receiver.recv_timeout(Duration::from_millis(300)) {
                Ok(Ok(event)) => {
                    for path in event.paths {
                        if path
                            .components()
                            .any(|component| component.as_os_str() == ".openstudy")
                        {
                            continue;
                        }

                        let name = path
                            .file_name()
                            .map(|value| value.to_string_lossy().to_string())
                            .unwrap_or_default();

                        if name.is_empty() || name.starts_with('.') || name.ends_with(".tmp") {
                            continue;
                        }

                        if let Ok(relative) = path.strip_prefix(&root) {
                            let relative = relative.to_string_lossy().replace('\\', "/");
                            if !relative.is_empty() && !pending.contains(&relative) {
                                pending.push(relative);
                            }
                        }
                    }
                }
                Ok(Err(_)) => {}
                Err(RecvTimeoutError::Timeout) => {
                    if !pending.is_empty() {
                        let paths = std::mem::take(&mut pending);
                        let _ = app.emit("workspace-changed", WorkspaceChanged { paths });
                    }
                }
                Err(RecvTimeoutError::Disconnected) => break,
            }
        }
    });

    Ok(WatcherHandle { stop })
}
