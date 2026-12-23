use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::SystemTime;

fn default_backup_dir() -> Result<PathBuf, String> {
    let base = dirs::document_dir()
        .or_else(dirs::home_dir)
        .ok_or_else(|| "Unable to locate user Documents directory".to_string())?;
    Ok(base.join("LifeLog-Backups"))
}

fn sanitize_filename(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains("..")
    {
        return Err("Invalid backup filename".to_string());
    }
    Ok(trimmed.to_string())
}

#[tauri::command]
fn get_host_platform_info() -> String {
    #[cfg(target_os = "windows")]
    {
        return "windows".to_string();
    }
    #[cfg(target_os = "macos")]
    {
        return "macos".to_string();
    }
    #[cfg(target_os = "linux")]
    {
        if std::env::var("APPIMAGE").is_ok() {
            return "linux-appimage".to_string();
        }
        if let Ok(os_release) = fs::read_to_string("/etc/os-release") {
            let lower = os_release.to_lowercase();
            if lower.contains("arch")
                || lower.contains("cachyos")
                || lower.contains("manjaro")
                || lower.contains("endeavouros")
            {
                return "linux-arch".to_string();
            }
            if lower.contains("fedora") || lower.contains("rhel") || lower.contains("centos") {
                return "linux-fedora".to_string();
            }
            if lower.contains("debian") || lower.contains("ubuntu") || lower.contains("mint") {
                return "linux-debian".to_string();
            }
        }
        return "linux-other".to_string();
    }
    #[allow(unreachable_code)]
    "web".to_string()
}

#[tauri::command]
fn keyring_set_secret(service: String, key: String, value: String) -> Result<(), String> {
    let entry = keyring::Entry::new(&service, &key).map_err(|e| e.to_string())?;
    entry.set_password(&value).map_err(|e| e.to_string())
}

#[tauri::command]
fn keyring_get_secret(service: String, key: String) -> Result<Option<String>, String> {
    let entry = keyring::Entry::new(&service, &key).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(val) => Ok(Some(val)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn keyring_delete_secret(service: String, key: String) -> Result<(), String> {
    let entry = keyring::Entry::new(&service, &key).map_err(|e| e.to_string())?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

fn prune_old_backups(dir: &Path, prune_prefix: &str, max_retained: usize) -> Result<(), String> {
    if max_retained == 0 || prune_prefix.is_empty() {
        return Ok(());
    }
    let mut matching: Vec<(PathBuf, SystemTime)> = Vec::new();
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())?.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !name.starts_with(prune_prefix) || name.ends_with(".tmp") {
            continue;
        }
        let modified = entry
            .metadata()
            .and_then(|m| m.modified())
            .unwrap_or(SystemTime::UNIX_EPOCH);
        matching.push((path, modified));
    }
    // Newest first, remove anything past max_retained
    matching.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| b.0.cmp(&a.0)));
    for (old_path, _) in matching.into_iter().skip(max_retained) {
        let _ = fs::remove_file(old_path);
    }
    Ok(())
}

#[tauri::command]
fn save_rolling_auto_backup(
    dir: Option<String>,
    filename: String,
    payload: String,
    prune_prefix: String,
    max_retained: usize,
) -> Result<String, String> {
    let safe_name = sanitize_filename(&filename)?;
    let target_dir = match dir.filter(|d| !d.trim().is_empty()) {
        Some(custom) => PathBuf::from(custom),
        None => default_backup_dir()?,
    };
    fs::create_dir_all(&target_dir).map_err(|e| e.to_string())?;

    let final_path = target_dir.join(&safe_name);
    let tmp_path = target_dir.join(format!("{safe_name}.tmp"));
    fs::write(&tmp_path, payload.as_bytes()).map_err(|e| e.to_string())?;
    fs::rename(&tmp_path, &final_path).map_err(|e| {
        let _ = fs::remove_file(&tmp_path);
        e.to_string()
    })?;

    let limit = max_retained.clamp(5, 30);
    prune_old_backups(&target_dir, &prune_prefix, limit)?;
    Ok(final_path.to_string_lossy().to_string())
}

#[tauri::command]
fn open_local_folder(path: Option<String>) -> Result<(), String> {
    let target_dir = match path.filter(|d| !d.trim().is_empty()) {
        Some(custom) => PathBuf::from(custom),
        None => default_backup_dir()?,
    };
    fs::create_dir_all(&target_dir).map_err(|e| e.to_string())?;

    #[cfg(target_os = "linux")]
    {
        // Strip AppImage/bundled env vars so the user's native file manager launches cleanly
        let mut cmd = Command::new("xdg-open");
        cmd.arg(&target_dir)
            .env_remove("LD_LIBRARY_PATH")
            .env_remove("QT_PLUGIN_PATH")
            .env_remove("QT_QPA_PLATFORM_PLUGIN_PATH")
            .env_remove("GTK_PATH")
            .env_remove("GIO_EXTRA_MODULES")
            .env_remove("APPDIR")
            .env_remove("APPIMAGE")
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        cmd.spawn().map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(&target_dir)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&target_dir)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn get_idle_seconds() -> u64 {
    #[cfg(target_os = "linux")]
    {
        if let Ok(out) = Command::new("xprintidle").output() {
            if out.status.success() {
                if let Ok(ms) = String::from_utf8_lossy(&out.stdout).trim().parse::<u64>() {
                    return ms / 1000;
                }
            }
        }
    }
    0
}

#[tauri::command]
fn save_manual_file(path: String, bytes: Vec<u8>) -> Result<String, String> {
    let target = PathBuf::from(path.trim());
    if target.as_os_str().is_empty() {
        return Err("Empty save path".to_string());
    }
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&target, &bytes).map_err(|e| e.to_string())?;
    Ok(target.to_string_lossy().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            get_host_platform_info,
            keyring_set_secret,
            keyring_get_secret,
            keyring_delete_secret,
            save_rolling_auto_backup,
            save_manual_file,
            open_local_folder,
            get_idle_seconds
        ])
        .run(tauri::generate_context!())
        .expect("error while running LifeLog OS");
}
