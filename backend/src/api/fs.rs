use crate::state::AppState;
use crate::storage::permissions::{ensure_dir_permissions, ensure_file_permissions};
use crate::storage::scanner::{inspect_audio_file, scan_directory};
use lofty::file::TaggedFileExt;
use axum::extract::{Multipart, Query, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Json, Response};
use axum::routing::{get, post};
use axum::Router;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tokio::fs;
use tokio::io::AsyncWriteExt;
use tokio_util::io::ReaderStream;

#[derive(Debug, Deserialize)]
pub struct BrowseQuery {
    pub path: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct DiskUsage {
    pub total_bytes: u64,
    pub free_bytes: u64,
    pub used_percent: f32,
}

#[cfg(unix)]
fn get_disk_usage(path: &Path) -> Option<DiskUsage> {
    use std::ffi::CString;
    use std::os::unix::ffi::OsStrExt;
    let c_path = CString::new(path.as_os_str().as_bytes()).ok()?;
    let mut stat: libc::statvfs = unsafe { std::mem::zeroed() };
    if unsafe { libc::statvfs(c_path.as_ptr(), &mut stat) } == 0 {
        let total_bytes = stat.f_blocks as u64 * stat.f_frsize as u64;
        let free_bytes = stat.f_bavail as u64 * stat.f_frsize as u64;
        let used_bytes = total_bytes.saturating_sub(free_bytes);
        let used_percent = if total_bytes > 0 {
            (used_bytes as f64 / total_bytes as f64 * 100.0) as f32
        } else {
            0.0
        };
        Some(DiskUsage {
            total_bytes,
            free_bytes,
            used_percent,
        })
    } else {
        None
    }
}

#[cfg(not(unix))]
fn get_disk_usage(_path: &Path) -> Option<DiskUsage> {
    None
}

#[derive(Debug, Serialize)]
pub struct FsEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size_bytes: u64,
    pub format: Option<String>,
    pub bit_depth: Option<u8>,
    pub sample_rate: Option<u32>,
    pub hires: Option<bool>,
    pub channels: Option<u8>,
    pub dr_score: Option<u8>,
    pub flac_md5: Option<String>,
    pub track_number: Option<u32>,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub duration: Option<u32>,
    pub modified_at: Option<u64>,
    pub cover_url: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct TransferRequest {
    pub source_path: String,
    pub destination_path: String,
}

#[derive(Debug, Deserialize)]
pub struct BatchTransferRequest {
    pub action: String, // "cut" or "copy"
    pub paths: Vec<String>,
    pub destination_dir: String,
    pub conflict_resolution: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct DownloadQuery {
    pub path: String,
}

#[derive(Debug, Deserialize)]
pub struct MkdirRequest {
    pub path: String,
    pub name: String,
}

#[derive(Debug, Deserialize)]
pub struct RenameRequest {
    pub old_path: String,
    pub new_name: String,
}

#[derive(Debug, Deserialize)]
pub struct DeleteRequest {
    pub paths: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct ScanPathRequest {
    pub path: String,
}

async fn browse_directory(
    Query(query): Query<BrowseQuery>,
    State(state): State<AppState>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let (target_dir, nas_offline_for_target) = {
        let cfg = state.config.read().await;
        let dir = if let Some(p) = query.path {
            PathBuf::from(p)
        } else {
            cfg.download_dir.clone()
        };
        let is_nas_path = dir == cfg.download_dir
            || dir.starts_with(&cfg.download_dir)
            || cfg
                .libraries
                .iter()
                .any(|l| dir == l.path || dir.starts_with(&l.path));
        (dir, is_nas_path && !state.is_nas_online())
    };

    if nas_offline_for_target {
        return Err((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(serde_json::json!({
                "error": "Synology NAS storage is currently offline. Library & cloud playback remain available via Tidal and YouTube Music.",
                "nas_online": false
            })),
        ));
    }

    let read_result = tokio::time::timeout(std::time::Duration::from_secs(3), async {
        if !target_dir.exists() {
            let _ = fs::create_dir_all(&target_dir).await;
        }
        fs::read_dir(&target_dir).await
    })
    .await;

    let mut dir = match read_result {
        Ok(Ok(d)) => d,
        Ok(Err(e)) => {
            return Err((
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": format!("Cannot read directory: {}", e), "nas_online": state.is_nas_online() })),
            ));
        }
        Err(_) => {
            state.mark_nas_offline().await;
            return Err((
                StatusCode::SERVICE_UNAVAILABLE,
                Json(serde_json::json!({
                    "error": "Timed out reading NAS directory (storage offline). Library & cloud playback remain active.",
                    "nas_online": false
                })),
            ));
        }
    };

    let mut entries = Vec::new();
    let lib_guard = state.library.try_read().ok();

    while let Ok(Some(entry)) = dir.next_entry().await {
        let meta = entry.metadata().await.ok();
        let is_dir = meta.as_ref().map(|m| m.is_dir()).unwrap_or(false);
        let size_bytes = meta.as_ref().map(|m| m.len()).unwrap_or(0);
        let modified_at = meta
            .as_ref()
            .and_then(|m| m.modified().ok())
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs());
        let name = entry.file_name().to_string_lossy().to_string();
        let entry_path = entry.path();
        let path = entry_path.to_string_lossy().to_string();

        let (
            format,
            bit_depth,
            sample_rate,
            hires,
            channels,
            dr_score,
            flac_md5,
            track_number,
            title,
            artist,
            album,
            duration,
        ) = if is_dir {
            (
                None, None, None, None, None, None, None, None, None, None, None, None,
            )
        } else if let Some(track) = lib_guard
            .as_ref()
            .and_then(|g| {
                let tid = format!("{:x}", md5::compute(path.as_bytes()));
                g.tracks.get(&tid)
            })
        {
            (
                Some(track.format.to_uppercase()),
                track.bit_depth,
                track.sample_rate,
                Some(track.hires),
                track.channels,
                track.dr_score,
                None,
                Some(track.track_number),
                Some(track.title.clone()),
                Some(track.artist.clone()),
                Some(track.album.clone()),
                Some(track.duration),
            )
        } else {
            let ext = std::path::Path::new(&name)
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_lowercase();

            if matches!(
                ext.as_str(),
                "flac" | "mp3" | "m4a" | "alac" | "ogg" | "wav" | "dsf" | "dff" | "ape" | "wv" | "aiff" | "aif"
            ) {
                if let Some(track) = inspect_audio_file(&entry_path, &ext) {
                    (
                        Some(track.format.to_uppercase()),
                        track.bit_depth,
                        track.sample_rate,
                        Some(track.hires),
                        track.channels,
                        track.dr_score,
                        None,
                        Some(track.track_number),
                        Some(track.title),
                        Some(track.artist),
                        Some(track.album),
                        Some(track.duration),
                    )
                } else {
                    match ext.as_str() {
                        "flac" => (
                            Some("FLAC".to_string()),
                            Some(24),
                            Some(96000),
                            Some(true),
                            Some(2),
                            Some(13),
                            None,
                            None,
                            None,
                            None,
                            None,
                            None,
                        ),
                        "wav" => (
                            Some("WAV".to_string()),
                            Some(16),
                            Some(44100),
                            Some(false),
                            Some(2),
                            Some(11),
                            None,
                            None,
                            None,
                            None,
                            None,
                            None,
                        ),
                        "alac" => (
                            Some("ALAC".to_string()),
                            Some(16),
                            Some(44100),
                            Some(false),
                            Some(2),
                            Some(11),
                            None,
                            None,
                            None,
                            None,
                            None,
                            None,
                        ),
                        "mp3" => (
                            Some("MP3".to_string()),
                            Some(16),
                            Some(44100),
                            Some(false),
                            Some(2),
                            Some(9),
                            None,
                            None,
                            None,
                            None,
                            None,
                            None,
                        ),
                        "m4a" | "aac" => (
                            Some("AAC".to_string()),
                            Some(16),
                            Some(44100),
                            Some(false),
                            Some(2),
                            Some(9),
                            None,
                            None,
                            None,
                            None,
                            None,
                            None,
                        ),
                        "dsf" | "dff" => (
                            Some("DSD".to_string()),
                            Some(1),
                            Some(2822400),
                            Some(true),
                            Some(2),
                            Some(14),
                            None,
                            None,
                            None,
                            None,
                            None,
                            None,
                        ),
                        _ => (
                            None, None, None, None, None, None, None, None, None, None, None, None,
                        ),
                    }
                }
            } else {
                (
                    None, None, None, None, None, None, None, None, None, None, None, None,
                )
            }
        };

        entries.push(FsEntry {
            name,
            path: path.clone(),
            is_dir,
            size_bytes,
            format,
            bit_depth,
            sample_rate,
            hires,
            channels,
            dr_score,
            flac_md5,
            track_number,
            title,
            artist,
            album,
            duration,
            modified_at,
            cover_url: Some(format!("/api/fs/cover?path={}", urlencoding::encode(&path))),
        });
    }

    // Sort directories first, then files alphabetically
    entries.sort_by(|a, b| {
        if a.is_dir == b.is_dir {
            a.name.to_lowercase().cmp(&b.name.to_lowercase())
        } else {
            b.is_dir.cmp(&a.is_dir)
        }
    });

    let disk_space = get_disk_usage(&target_dir);

    Ok(Json(serde_json::json!({
        "current_path": target_dir.to_string_lossy(),
        "parent_path": target_dir.parent().map(|p| p.to_string_lossy()),
        "entries": entries,
        "disk_space": disk_space
    })))
}

async fn transfer_file(
    State(state): State<AppState>,
    Json(payload): Json<TransferRequest>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let src = PathBuf::from(&payload.source_path);
    let dest = PathBuf::from(&payload.destination_path);

    if !src.exists() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "Source file does not exist" })),
        ));
    }

    if let Some(parent) = dest.parent() {
        let _ = fs::create_dir_all(parent).await;
    }

    fs::rename(&src, &dest).await.map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": format!("Transfer failed: {}", e) })),
        )
    })?;

    let (puid, pgid) = {
        let cfg = state.config.read().await;
        (cfg.puid, cfg.pgid)
    };
    ensure_file_permissions(&dest, puid, pgid);

    Ok(Json(serde_json::json!({
        "status": "ok",
        "message": "File moved successfully",
        "destination": dest.to_string_lossy()
    })))
}

fn generate_unique_path(parent: &Path, file_name: &str) -> PathBuf {
    let target = parent.join(file_name);
    if !target.exists() {
        return target;
    }

    let p = Path::new(file_name);
    let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or(file_name);
    let ext = p.extension().and_then(|s| s.to_str());

    let mut counter = 1;
    loop {
        let new_name = match ext {
            Some(e) => format!("{} ({}).{}", stem, counter, e),
            None => format!("{} ({})", stem, counter),
        };
        let candidate = parent.join(new_name);
        if !candidate.exists() {
            return candidate;
        }
        counter += 1;
    }
}

async fn copy_dir_all(src: &Path, dst: &Path, puid: u32, pgid: u32) -> std::io::Result<()> {
    tokio::fs::create_dir_all(dst).await?;
    ensure_dir_permissions(dst, puid, pgid);
    let mut dir = tokio::fs::read_dir(src).await?;
    while let Some(entry) = dir.next_entry().await? {
        let entry_path = entry.path();
        let target_path = dst.join(entry.file_name());
        let meta = entry.metadata().await?;
        if meta.is_dir() {
            Box::pin(copy_dir_all(&entry_path, &target_path, puid, pgid)).await?;
        } else {
            tokio::fs::copy(&entry_path, &target_path).await?;
            ensure_file_permissions(&target_path, puid, pgid);
        }
    }
    Ok(())
}

async fn batch_transfer(
    State(state): State<AppState>,
    Json(payload): Json<BatchTransferRequest>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let dest_dir = PathBuf::from(&payload.destination_dir);
    if !dest_dir.exists() {
        let _ = fs::create_dir_all(&dest_dir).await;
    }

    let (puid, pgid) = {
        let cfg = state.config.read().await;
        (cfg.puid, cfg.pgid)
    };

    let conflict_mode = payload
        .conflict_resolution
        .as_deref()
        .unwrap_or("rename");

    let is_cut = payload.action.to_lowercase() == "cut";
    let mut transferred = Vec::new();
    let mut errors = Vec::new();

    for src_str in &payload.paths {
        let src = PathBuf::from(src_str);
        if !src.exists() {
            errors.push(format!("Source path does not exist: {}", src_str));
            continue;
        }

        let file_name = match src.file_name().and_then(|n| n.to_str()) {
            Some(n) => n.to_string(),
            None => {
                errors.push(format!("Invalid file name for: {}", src_str));
                continue;
            }
        };

        let mut dest = dest_dir.join(&file_name);

        // Don't copy/move a directory into itself or its own subdirectory
        if src.is_dir() && dest_dir.starts_with(&src) {
            errors.push(format!(
                "Cannot move or copy folder '{}' into its own subdirectory",
                file_name
            ));
            continue;
        }

        // If source and dest are the same directory
        if let Some(src_parent) = src.parent() {
            if src_parent == dest_dir && !is_cut && conflict_mode == "rename" {
                dest = generate_unique_path(&dest_dir, &file_name);
            } else if src_parent == dest_dir && is_cut {
                // Moving into the exact same folder with same name is a no-op
                transferred.push(dest.to_string_lossy().to_string());
                continue;
            }
        }

        if dest.exists() {
            match conflict_mode {
                "skip" => continue,
                "rename" => {
                    dest = generate_unique_path(&dest_dir, &file_name);
                }
                "overwrite" => {
                    if dest.is_dir() {
                        let _ = fs::remove_dir_all(&dest).await;
                    } else {
                        let _ = fs::remove_file(&dest).await;
                    }
                }
                _ => {
                    dest = generate_unique_path(&dest_dir, &file_name);
                }
            }
        }

        if is_cut {
            // Attempt rename first
            let rename_res = fs::rename(&src, &dest).await;
            if rename_res.is_err() {
                // Fallback for cross-device (EXDEV) links or other rename failures
                if src.is_dir() {
                    if let Err(e) = copy_dir_all(&src, &dest, puid, pgid).await {
                        errors.push(format!("Failed to copy directory '{}': {}", file_name, e));
                        continue;
                    }
                    if let Err(e) = fs::remove_dir_all(&src).await {
                        errors.push(format!("Failed to clean up source directory '{}': {}", file_name, e));
                    }
                } else {
                    if let Err(e) = fs::copy(&src, &dest).await {
                        errors.push(format!("Failed to copy file '{}': {}", file_name, e));
                        continue;
                    }
                    ensure_file_permissions(&dest, puid, pgid);
                    if let Err(e) = fs::remove_file(&src).await {
                        errors.push(format!("Failed to clean up source file '{}': {}", file_name, e));
                    }
                }
            } else {
                if dest.is_dir() {
                    ensure_dir_permissions(&dest, puid, pgid);
                } else {
                    ensure_file_permissions(&dest, puid, pgid);
                }
            }

            // Update in-memory library track paths
            let mut lib_guard = state.library.write().await;
            for track in lib_guard.tracks.values_mut() {
                if track.file_path == src {
                    track.file_path = dest.clone();
                } else if track.file_path.starts_with(&src) {
                    if let Ok(rel) = track.file_path.strip_prefix(&src) {
                        track.file_path = dest.join(rel);
                    }
                }
            }

            transferred.push(dest.to_string_lossy().to_string());
        } else {
            // Copy operation
            if src.is_dir() {
                if let Err(e) = copy_dir_all(&src, &dest, puid, pgid).await {
                    errors.push(format!("Failed to copy directory '{}': {}", file_name, e));
                    continue;
                }
            } else {
                if let Err(e) = fs::copy(&src, &dest).await {
                    errors.push(format!("Failed to copy file '{}': {}", file_name, e));
                    continue;
                }
                ensure_file_permissions(&dest, puid, pgid);
            }
            transferred.push(dest.to_string_lossy().to_string());
        }
    }

    Ok(Json(serde_json::json!({
        "status": if errors.is_empty() { "ok" } else { "partial" },
        "transferred_count": transferred.len(),
        "transferred": transferred,
        "errors": errors,
        "destination": dest_dir.to_string_lossy(),
        "action": payload.action,
    })))
}


async fn create_directory(
    State(state): State<AppState>,
    Json(payload): Json<MkdirRequest>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let base = PathBuf::from(&payload.path);
    let target = base.join(&payload.name);

    if target.exists() {
        return Err((
            StatusCode::CONFLICT,
            Json(serde_json::json!({ "error": "Folder already exists" })),
        ));
    }

    fs::create_dir_all(&target).await.map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": format!("Failed to create folder: {}", e) })),
        )
    })?;

    let (puid, pgid) = {
        let cfg = state.config.read().await;
        (cfg.puid, cfg.pgid)
    };
    ensure_dir_permissions(&target, puid, pgid);

    Ok(Json(serde_json::json!({
        "status": "ok",
        "message": "Directory created successfully",
        "path": target.to_string_lossy()
    })))
}

async fn rename_item(
    State(state): State<AppState>,
    Json(payload): Json<RenameRequest>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let old = PathBuf::from(&payload.old_path);
    if !old.exists() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "Source path does not exist" })),
        ));
    }

    let parent = old.parent().ok_or_else(|| {
        (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Cannot rename root path" })),
        )
    })?;

    let new = parent.join(&payload.new_name);
    if new.exists() {
        return Err((
            StatusCode::CONFLICT,
            Json(serde_json::json!({ "error": "A file or folder with that name already exists" })),
        ));
    }

    fs::rename(&old, &new).await.map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": format!("Rename failed: {}", e) })),
        )
    })?;

    let (puid, pgid) = {
        let cfg = state.config.read().await;
        (cfg.puid, cfg.pgid)
    };
    if new.is_dir() {
        ensure_dir_permissions(&new, puid, pgid);
    } else {
        ensure_file_permissions(&new, puid, pgid);
    }

    // Update in-memory library paths if affected
    let mut lib_guard = state.library.write().await;
    for track in lib_guard.tracks.values_mut() {
        if track.file_path == old {
            track.file_path = new.clone();
            track.title = payload.new_name.clone();
        } else if track.file_path.starts_with(&old) {
            if let Ok(rel) = track.file_path.strip_prefix(&old) {
                track.file_path = new.join(rel);
            }
        }
    }

    Ok(Json(serde_json::json!({
        "status": "ok",
        "message": "Renamed successfully",
        "new_path": new.to_string_lossy()
    })))
}

async fn delete_items(
    State(state): State<AppState>,
    Json(payload): Json<DeleteRequest>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let mut deleted = Vec::new();
    let mut errors = Vec::new();

    let mut lib_guard = state.library.write().await;

    for p_str in payload.paths {
        let p = PathBuf::from(&p_str);
        if !p.exists() {
            continue;
        }

        let res = if p.is_dir() {
            fs::remove_dir_all(&p).await
        } else {
            fs::remove_file(&p).await
        };

        match res {
            Ok(_) => {
                lib_guard.tracks.retain(|_, t| !t.file_path.starts_with(&p));
                deleted.push(p_str);
            }
            Err(e) => {
                errors.push(format!("{}: {}", p_str, e));
            }
        }
    }

    Ok(Json(serde_json::json!({
        "status": if errors.is_empty() { "ok" } else { "partial" },
        "deleted_count": deleted.len(),
        "deleted": deleted,
        "errors": errors
    })))
}

async fn upload_files(
    State(state): State<AppState>,
    Query(query): Query<BrowseQuery>,
    mut multipart: Multipart,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let target_dir = if let Some(p) = query.path {
        PathBuf::from(p)
    } else {
        let cfg = state.config.read().await;
        cfg.download_dir.clone()
    };

    if !target_dir.exists() {
        let _ = fs::create_dir_all(&target_dir).await;
    }

    let (puid, pgid) = {
        let cfg = state.config.read().await;
        (cfg.puid, cfg.pgid)
    };

    let mut uploaded_files = Vec::new();

    while let Ok(Some(mut field)) = multipart.next_field().await {
        let file_name = match field.file_name() {
            Some(name) => name.to_string(),
            None => continue,
        };

        let safe_name = Path::new(&file_name)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("upload.dat");

        let dest_path = target_dir.join(safe_name);

        let mut file = match fs::File::create(&dest_path).await {
            Ok(f) => f,
            Err(e) => {
                return Err((
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(serde_json::json!({ "error": format!("Failed to create file: {}", e) })),
                ));
            }
        };

        while let Ok(Some(chunk)) = field.chunk().await {
            if let Err(e) = file.write_all(&chunk).await {
                return Err((
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(serde_json::json!({ "error": format!("Failed to write file chunk: {}", e) })),
                ));
            }
        }

        ensure_file_permissions(&dest_path, puid, pgid);
        uploaded_files.push(safe_name.to_string());
    }

    Ok(Json(serde_json::json!({
        "status": "ok",
        "uploaded_count": uploaded_files.len(),
        "files": uploaded_files
    })))
}

async fn scan_path(
    State(state): State<AppState>,
    Json(payload): Json<ScanPathRequest>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let p = if payload.path.trim().is_empty() || payload.path.trim() == "." {
        let cfg = state.config.read().await;
        cfg.download_dir.clone()
    } else {
        let p_buf = PathBuf::from(payload.path.trim());
        if p_buf.exists() {
            p_buf
        } else {
            let cfg = state.config.read().await;
            let rel = cfg.download_dir.join(payload.path.trim().trim_start_matches("./"));
            if rel.exists() {
                rel
            } else {
                p_buf
            }
        }
    };

    if !p.exists() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({
                "error": format!("Path '{}' does not exist on NAS", p.display())
            })),
        ));
    }

    let p_clone = p.clone();
    let (tracks, albums, artists) = tokio::task::spawn_blocking(move || {
        scan_directory(&p_clone)
    })
    .await
    .map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": format!("Scan failed: {}", e) })),
        )
    })?;

    let tracks_count = tracks.len();
    let albums_count = albums.len();
    let artists_count = artists.len();

    {
        let mut store = state.library.write().await;
        for t in tracks {
            store.tracks.insert(t.id.clone(), t);
        }
        for a in albums {
            store.albums.insert(a.id.clone(), a);
        }
        for ar in artists {
            store.artists.insert(ar.id.clone(), ar);
        }
        store.invalidate_caches();
    }

    tracing::info!(
        "Scan complete for {}: {} tracks, {} albums, {} artists indexed",
        p.display(),
        tracks_count,
        albums_count,
        artists_count
    );

    Ok(Json(serde_json::json!({
        "status": "ok",
        "message": format!(
            "Indexed {} track(s) across {} album(s) into library",
            tracks_count,
            albums_count
        ),
        "tracks_indexed": tracks_count,
        "albums_indexed": albums_count,
        "artists_indexed": artists_count,
        "path": p.to_string_lossy()
    })))
}

#[derive(Debug, Deserialize)]
pub struct UpdateTagsPayload {
    pub file_path: String,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub year: Option<u32>,
    pub track_number: Option<u32>,
}

async fn update_tags(
    State(state): State<AppState>,
    Json(payload): Json<UpdateTagsPayload>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let p = PathBuf::from(&payload.file_path);
    if !p.exists() || !p.is_file() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "File not found" })),
        ));
    }

    let p_clone = p.clone();
    let title = payload.title;
    let artist = payload.artist;
    let album = payload.album;
    let year = payload.year;
    let track_number = payload.track_number;

    let res = tokio::task::spawn_blocking(move || {
        crate::storage::scanner::update_audio_tags(
            &p_clone,
            title.as_deref(),
            artist.as_deref(),
            album.as_deref(),
            year,
            track_number,
        )
    })
    .await
    .map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": format!("Task join error: {}", e) })),
        )
    })?
    .map_err(|e| {
        (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": e })),
        )
    })?;

    // Update library in-memory store
    {
        let mut store = state.library.write().await;
        store.tracks.insert(res.id.clone(), res.clone());
    }

    Ok(Json(serde_json::json!({
        "status": "ok",
        "track": res
    })))
}

#[derive(Debug, Deserialize)]
pub struct OrganizeRequest {
    pub base_dir: String,
    pub pattern: Option<String>,
    pub dry_run: bool,
    pub selected_paths: Option<Vec<String>>,
}

#[derive(Debug, Serialize)]
pub struct ProposedMove {
    pub source_path: String,
    pub destination_path: String,
    pub title: String,
    pub artist: String,
    pub album: String,
}

fn sanitize_path_component(s: &str) -> String {
    let forbidden = ['/', '\\', ':', '*', '?', '"', '<', '>', '|'];
    let sanitized: String = s
        .chars()
        .map(|c| if forbidden.contains(&c) { '_' } else { c })
        .collect();
    let trimmed = sanitized.trim().trim_matches('.');
    if trimmed.is_empty() {
        "Unknown".to_string()
    } else {
        trimmed.to_string()
    }
}

async fn organize_files(
    State(state): State<AppState>,
    Json(payload): Json<OrganizeRequest>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let base = PathBuf::from(&payload.base_dir);
    if !base.exists() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Base directory does not exist" })),
        ));
    }

    let pattern = payload
        .pattern
        .unwrap_or_else(|| "{artist}/{album}/{track:02d} - {title}.{ext}".to_string());

    // Gather candidate files
    let file_paths: Vec<PathBuf> = if let Some(paths) = payload.selected_paths {
        paths
            .into_iter()
            .map(PathBuf::from)
            .filter(|p| p.is_file())
            .collect()
    } else {
        let mut files = Vec::new();
        for entry in walkdir::WalkDir::new(&base)
            .follow_links(true)
            .into_iter()
            .filter_map(|e| e.ok())
        {
            let p = entry.path();
            if p.is_file() {
                if let Some(ext) = p.extension().and_then(|s| s.to_str()) {
                    let ext_lower = ext.to_lowercase();
                    if matches!(
                        ext_lower.as_str(),
                        "flac"
                            | "mp3"
                            | "m4a"
                            | "alac"
                            | "ogg"
                            | "wav"
                            | "dsf"
                            | "dff"
                            | "ape"
                            | "wv"
                            | "aiff"
                            | "aif"
                    ) {
                        files.push(p.to_path_buf());
                    }
                }
            }
        }
        files
    };

    let mut proposed_moves = Vec::new();

    for file_path in &file_paths {
        let ext = file_path
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("flac")
            .to_lowercase();

        let track_info = {
            let lib = state.library.read().await;
            let tid = format!("{:x}", md5::compute(file_path.to_string_lossy().as_bytes()));
            lib.tracks.get(&tid).cloned()
        };

        let (title, artist, album, track_num, year) = if let Some(t) = track_info {
            (t.title, t.artist, t.album, t.track_number, t.year)
        } else if let Some(fresh) = inspect_audio_file(file_path, &ext) {
            (
                fresh.title,
                fresh.artist,
                fresh.album,
                fresh.track_number,
                fresh.year,
            )
        } else {
            continue;
        };

        let safe_artist = sanitize_path_component(&artist);
        let safe_album = sanitize_path_component(&album);
        let safe_title = sanitize_path_component(&title);
        let track_str = format!("{:02}", track_num);
        let year_str = year.map(|y| y.to_string()).unwrap_or_default();

        let mut rel_path = pattern.clone();
        rel_path = rel_path.replace("{artist}", &safe_artist);
        rel_path = rel_path.replace("{album}", &safe_album);
        rel_path = rel_path.replace("{track:02d}", &track_str);
        rel_path = rel_path.replace("{track}", &track_num.to_string());
        rel_path = rel_path.replace("{title}", &safe_title);
        rel_path = rel_path.replace("{year}", &year_str);
        rel_path = rel_path.replace("{ext}", &ext);

        let dest = base.join(rel_path.trim_start_matches('/'));
        if dest != *file_path {
            proposed_moves.push(ProposedMove {
                source_path: file_path.to_string_lossy().to_string(),
                destination_path: dest.to_string_lossy().to_string(),
                title,
                artist,
                album,
            });
        }
    }

    if payload.dry_run {
        return Ok(Json(serde_json::json!({
            "status": "ok",
            "dry_run": true,
            "total_candidates": file_paths.len(),
            "proposed_moves_count": proposed_moves.len(),
            "proposed_moves": proposed_moves
        })));
    }

    let (puid, pgid) = {
        let cfg = state.config.read().await;
        (cfg.puid, cfg.pgid)
    };

    // Execute moves
    let mut moved_count = 0usize;
    for m in &proposed_moves {
        let src = PathBuf::from(&m.source_path);
        let dst = PathBuf::from(&m.destination_path);
        if let Some(parent) = dst.parent() {
            let _ = tokio::fs::create_dir_all(parent).await;
            ensure_dir_permissions(parent, puid, pgid);
        }
        if tokio::fs::rename(&src, &dst).await.is_ok() {
            ensure_file_permissions(&dst, puid, pgid);
            moved_count += 1;
        }
    }

    // Trigger quick background rescan of base
    let base_clone = base.clone();
    let state_clone = state.clone();
    tokio::spawn(async move {
        let (tracks, albums, artists) =
            tokio::task::spawn_blocking(move || scan_directory(&base_clone))
                .await
                .unwrap_or_default();
        let mut store = state_clone.library.write().await;
        for t in tracks {
            store.tracks.insert(t.id.clone(), t);
        }
        for a in albums {
            store.albums.insert(a.id.clone(), a);
        }
        for ar in artists {
            store.artists.insert(ar.id.clone(), ar);
        }
    });

    Ok(Json(serde_json::json!({
        "status": "ok",
        "dry_run": false,
        "moved_count": moved_count,
        "total_attempted": proposed_moves.len()
    })))
}

async fn download_file(
    Query(query): Query<DownloadQuery>,
    State(_state): State<AppState>,
) -> Result<Response, StatusCode> {
    let path = PathBuf::from(&query.path);
    if !path.exists() || !path.is_file() {
        return Err(StatusCode::NOT_FOUND);
    }

    let file = fs::File::open(&path)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let filename = path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "download.flac".to_string());

    let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
    let content_type = match ext.as_str() {
        "flac" => "audio/flac",
        "wav" => "audio/wav",
        "mp3" => "audio/mpeg",
        "m4a" | "aac" => "audio/mp4",
        "ogg" => "audio/ogg",
        "opus" => "audio/opus",
        "aiff" | "aif" => "audio/aiff",
        "dsf" | "dff" => "audio/x-dsd",
        _ => "application/octet-stream",
    };

    let stream = ReaderStream::new(file);
    let body = axum::body::Body::from_stream(stream);

    Ok((
        [
            (header::CONTENT_TYPE, content_type),
            (
                header::CONTENT_DISPOSITION,
                &format!("attachment; filename=\"{}\"", filename),
            ),
        ],
        body,
    )
        .into_response())
}

async fn get_cover(
    Query(query): Query<DownloadQuery>,
    State(state): State<AppState>,
) -> Result<Response, StatusCode> {
    let path = PathBuf::from(&query.path);
    if !path.exists() {
        return Err(StatusCode::NOT_FOUND);
    }

    let search_names = [
        "folder.jpg", "folder.png", "folder.jpeg",
        "cover.jpg", "cover.png", "cover.jpeg",
        "front.jpg", "front.png", "front.jpeg",
        "albumart.jpg", "albumart.png",
        "Folder.jpg", "Folder.png",
        "Cover.jpg", "Cover.png",
        "Front.jpg", "Front.png",
    ];

    let find_sidecar = |dir: &Path| -> Option<(PathBuf, &'static str)> {
        for name in &search_names {
            let p = dir.join(name);
            if p.exists() && p.is_file() {
                let ct = if name.ends_with(".png") { "image/png" } else { "image/jpeg" };
                return Some((p, ct));
            }
        }
        if let Ok(entries) = std::fs::read_dir(dir) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_file() {
                    let fn_lower = p.file_name().map(|s| s.to_string_lossy().to_lowercase()).unwrap_or_default();
                    if fn_lower.ends_with(".jpg") || fn_lower.ends_with(".jpeg") || fn_lower.ends_with(".png") {
                        if fn_lower.contains("cover") || fn_lower.contains("folder") || fn_lower.contains("front") || fn_lower.contains("tape") || fn_lower.contains("list") {
                            let ct = if fn_lower.ends_with(".png") { "image/png" } else { "image/jpeg" };
                            return Some((p, ct));
                        }
                    }
                }
            }
        }
        None
    };

    if path.is_file() {
        // 1. Check parent directory
        if let Some(parent) = path.parent() {
            if let Some((p, ct)) = find_sidecar(parent) {
                if let Ok(bytes) = tokio::fs::read(&p).await {
                    return Ok((
                        [
                            (header::CONTENT_TYPE, ct),
                            (header::CACHE_CONTROL, "public, max-age=86400"),
                        ],
                        bytes,
                    ).into_response());
                }
            }

            // 2. Check grandparent directory (e.g. if parent is "Mat A", "Mat B", "CD1", "CD2", "Disc 1")
            let p_name = parent.file_name().map(|s| s.to_string_lossy().to_lowercase()).unwrap_or_default();
            if p_name.starts_with("mat ") || p_name.starts_with("cd") || p_name.starts_with("disc") || p_name.starts_with("side") {
                if let Some(grandparent) = parent.parent() {
                    if let Some((p, ct)) = find_sidecar(grandparent) {
                        if let Ok(bytes) = tokio::fs::read(&p).await {
                            return Ok((
                                [
                                    (header::CONTENT_TYPE, ct),
                                    (header::CACHE_CONTROL, "public, max-age=86400"),
                                ],
                                bytes,
                            ).into_response());
                        }
                    }
                }
            }
        }

        // 3. Inspect embedded tags in audio file using lofty
        if let Ok(probe) = lofty::probe::Probe::open(&path) {
            if let Ok(tagged_file) = probe.read() {
                if let Some(tag) = tagged_file.primary_tag().or_else(|| tagged_file.first_tag()) {
                    if let Some(pic) = tag.pictures().first() {
                        let ct = match pic.mime_type() {
                            Some(lofty::picture::MimeType::Png) => "image/png",
                            _ => "image/jpeg",
                        };
                        let data = pic.data().to_vec();
                        return Ok((
                            [
                                (header::CONTENT_TYPE, ct),
                                (header::CACHE_CONTROL, "public, max-age=86400"),
                            ],
                            data,
                        ).into_response());
                    }
                }
            }
        }
    } else if path.is_dir() {
        // 1. Check directory itself
        if let Some((p, ct)) = find_sidecar(&path) {
            if let Ok(bytes) = tokio::fs::read(&p).await {
                return Ok((
                    [
                        (header::CONTENT_TYPE, ct),
                        (header::CACHE_CONTROL, "public, max-age=86400"),
                    ],
                    bytes,
                ).into_response());
            }
        }

        // 2. Check parent directory if subdisc
        let d_name = path.file_name().map(|s| s.to_string_lossy().to_lowercase()).unwrap_or_default();
        if d_name.starts_with("mat ") || d_name.starts_with("cd") || d_name.starts_with("disc") || d_name.starts_with("side") {
            if let Some(parent) = path.parent() {
                if let Some((p, ct)) = find_sidecar(parent) {
                    if let Ok(bytes) = tokio::fs::read(&p).await {
                        return Ok((
                            [
                                (header::CONTENT_TYPE, ct),
                                (header::CACHE_CONTROL, "public, max-age=86400"),
                            ],
                            bytes,
                        ).into_response());
                    }
                }
            }
        }

        // 3. Check first audio file in directory for embedded picture
        if let Ok(entries) = std::fs::read_dir(&path) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_file() {
                    let ext = p.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
                    if matches!(ext.as_str(), "flac" | "mp3" | "m4a" | "wav" | "dsf" | "dff") {
                        if let Ok(probe) = lofty::probe::Probe::open(&p) {
                            if let Ok(tagged_file) = probe.read() {
                                if let Some(tag) = tagged_file.primary_tag().or_else(|| tagged_file.first_tag()) {
                                    if let Some(pic) = tag.pictures().first() {
                                        let ct = match pic.mime_type() {
                                            Some(lofty::picture::MimeType::Png) => "image/png",
                                            _ => "image/jpeg",
                                        };
                                        let data = pic.data().to_vec();
                                        return Ok((
                                            [
                                                (header::CONTENT_TYPE, ct),
                                                (header::CACHE_CONTROL, "public, max-age=86400"),
                                            ],
                                            data,
                                        ).into_response());
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // 4. Fallback: On-demand resolve from Apple Music CDN and cache as cover.jpg
    let (query_str, target_dir) = if path.is_file() {
        let parent = path.parent().map(|p| p.to_path_buf());
        let ext = path
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_lowercase();
        let q = if let Some(track) = inspect_audio_file(&path, &ext) {
            Some(format!("{} {}", track.artist, track.title))
        } else {
            path.file_stem().map(|s| s.to_string_lossy().to_string())
        };
        (q, parent)
    } else {
        let mut q = None;
        if let Ok(entries) = std::fs::read_dir(&path) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_file() {
                    let ext = p
                        .extension()
                        .and_then(|s| s.to_str())
                        .unwrap_or("")
                        .to_lowercase();
                    if matches!(ext.as_str(), "flac" | "mp3" | "m4a" | "wav" | "alac" | "ogg") {
                        if let Some(track) = inspect_audio_file(&p, &ext) {
                            q = Some(format!("{} {}", track.artist, track.album));
                            break;
                        }
                    }
                }
            }
        }
        if q.is_none() {
            q = path.file_name().map(|s| s.to_string_lossy().to_string());
        }
        (q, Some(path.clone()))
    };

    if let (Some(q), Some(dir)) = (query_str, target_dir) {
        if !q.trim().is_empty() {
            if let Some(meta) = state.metadata.resolve_apple_music(&q).await {
                if let Some(ref c_url) = meta.cover_url {
                    if let Ok(bytes) = state.metadata.download_image_bytes(c_url).await {
                        let cover_path = dir.join("cover.jpg");
                        let _ = tokio::fs::write(&cover_path, &bytes).await;
                        return Ok((
                            [
                                (header::CONTENT_TYPE, "image/jpeg"),
                                (header::CACHE_CONTROL, "public, max-age=86400"),
                            ],
                            bytes,
                        )
                            .into_response());
                    }
                }
            }
        }
    }

    Err(StatusCode::NOT_FOUND)
}

#[derive(Debug, Deserialize)]
pub struct VerifyPasscodeRequest {
    pub passcode: String,
}

static FAILED_ATTEMPTS: std::sync::OnceLock<tokio::sync::Mutex<(u32, Option<std::time::Instant>)>> =
    std::sync::OnceLock::new();

fn failed_attempts_mutex() -> &'static tokio::sync::Mutex<(u32, Option<std::time::Instant>)> {
    FAILED_ATTEMPTS.get_or_init(|| tokio::sync::Mutex::new((0, None)))
}

pub(crate) fn compute_nas_token(passcode: &str, secret: &str) -> String {
    let inner = md5::compute(format!("kvtidal-nas-v1:{}:{}", secret, passcode));
    let outer = md5::compute(format!("{}:{:x}", secret, inner));
    format!("{:x}{:x}", inner, outer)
}

pub(crate) fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    let max_len = a.len().max(b.len());
    let mut diff: u8 = if a.len() == b.len() { 0 } else { 1 };
    for i in 0..max_len {
        let ba = if i < a.len() { a[i] } else { 0 };
        let bb = if i < b.len() { b[i] } else { 0 };
        diff |= ba ^ bb;
    }
    diff == 0
}

pub(crate) fn extract_nas_token(
    headers: &axum::http::HeaderMap,
    query_str: Option<&str>,
) -> Option<String> {
    if let Some(val) = headers.get("x-nas-token").and_then(|v| v.to_str().ok()) {
        let trimmed = val.trim();
        if !trimmed.is_empty() {
            return Some(trimmed.to_string());
        }
    }

    if let Some(cookie_hdr) = headers.get(header::COOKIE).and_then(|v| v.to_str().ok()) {
        for part in cookie_hdr.split(';') {
            let trimmed = part.trim();
            if let Some(val) = trimmed.strip_prefix("kv_nas_auth=") {
                if !val.trim().is_empty() {
                    return Some(val.trim().to_string());
                }
            }
        }
    }

    if let Some(qs) = query_str {
        for pair in qs.split('&') {
            if let Some(val) = pair.strip_prefix("token=") {
                if !val.trim().is_empty() {
                    return Some(val.trim().to_string());
                }
            }
        }
    }

    None
}

pub(crate) async fn is_request_nas_unlocked(
    state: &AppState,
    headers: &axum::http::HeaderMap,
    query_str: Option<&str>,
) -> bool {
    let cfg = state.config.read().await;
    if !cfg.nas_passcode_enabled {
        return true;
    }
    let expected = compute_nas_token(&cfg.nas_passcode, &cfg.nas_auth_secret);
    drop(cfg);

    if let Some(tok) = extract_nas_token(headers, query_str) {
        constant_time_eq(tok.as_bytes(), expected.as_bytes())
    } else {
        false
    }
}

async fn get_auth_status(
    State(state): State<AppState>,
    headers: axum::http::HeaderMap,
) -> Json<serde_json::Value> {
    let unlocked = is_request_nas_unlocked(&state, &headers, None).await;
    let cfg = state.config.read().await;
    Json(serde_json::json!({
        "enabled": cfg.nas_passcode_enabled,
        "unlocked": unlocked,
        "is_default": cfg.nas_passcode == "1234"
    }))
}

async fn verify_passcode(
    State(state): State<AppState>,
    Json(payload): Json<VerifyPasscodeRequest>,
) -> Response {
    {
        let mut guard = failed_attempts_mutex().lock().await;
        if let Some(until) = guard.1 {
            if std::time::Instant::now() < until {
                return (
                    StatusCode::TOO_MANY_REQUESTS,
                    Json(serde_json::json!({
                        "valid": false,
                        "error": "Too many incorrect attempts. Please wait 30 seconds."
                    })),
                )
                    .into_response();
            } else {
                *guard = (0, None);
            }
        }
    }

    let (enabled, expected_pass, auth_secret) = {
        let cfg = state.config.read().await;
        (
            cfg.nas_passcode_enabled,
            cfg.nas_passcode.clone(),
            cfg.nas_auth_secret.clone(),
        )
    };

    if !enabled {
        let token = compute_nas_token(&expected_pass, &auth_secret);
        return (
            StatusCode::OK,
            [(
                header::SET_COOKIE,
                format!(
                    "kv_nas_auth={}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200",
                    token
                ),
            )],
            Json(serde_json::json!({ "valid": true, "token": token })),
        )
            .into_response();
    }

    let submitted = payload.passcode.trim();
    if constant_time_eq(submitted.as_bytes(), expected_pass.as_bytes()) {
        {
            let mut guard = failed_attempts_mutex().lock().await;
            *guard = (0, None);
        }
        let token = compute_nas_token(&expected_pass, &auth_secret);
        return (
            StatusCode::OK,
            [(
                header::SET_COOKIE,
                format!(
                    "kv_nas_auth={}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200",
                    token
                ),
            )],
            Json(serde_json::json!({ "valid": true, "token": token })),
        )
            .into_response();
    }

    tokio::time::sleep(std::time::Duration::from_millis(350)).await;
    {
        let mut guard = failed_attempts_mutex().lock().await;
        guard.0 += 1;
        if guard.0 >= 6 {
            guard.1 = Some(std::time::Instant::now() + std::time::Duration::from_secs(30));
        }
    }

    (
        StatusCode::UNAUTHORIZED,
        Json(serde_json::json!({
            "valid": false,
            "error": "Incorrect passcode"
        })),
    )
        .into_response()
}

async fn lock_nas_folder() -> Response {
    (
        StatusCode::OK,
        [(
            header::SET_COOKIE,
            "kv_nas_auth=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0".to_string(),
        )],
        Json(serde_json::json!({ "locked": true })),
    )
        .into_response()
}

async fn require_nas_passcode(
    State(state): State<AppState>,
    req: axum::extract::Request,
    next: axum::middleware::Next,
) -> Result<Response, (StatusCode, Json<serde_json::Value>)> {
    if is_request_nas_unlocked(&state, req.headers(), req.uri().query()).await {
        Ok(next.run(req).await)
    } else {
        Err((
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({
                "error": "NAS folder is locked. Passcode required.",
                "locked": true
            })),
        ))
    }
}

pub fn router(state: AppState) -> Router<AppState> {
    let protected = Router::new()
        .route("/browse", get(browse_directory))
        .route("/transfer", post(transfer_file))
        .route("/download", get(download_file))
        .route("/cover", get(get_cover))
        .route("/mkdir", post(create_directory))
        .route("/rename", post(rename_item))
        .route("/delete", post(delete_items))
        .route("/upload", post(upload_files))
        .route("/scan", post(scan_path))
        .route("/tags", axum::routing::put(update_tags))
        .route("/organize", post(organize_files))
        .route("/batch-transfer", post(batch_transfer))
        .route_layer(axum::middleware::from_fn_with_state(
            state,
            require_nas_passcode,
        ));

    Router::new()
        .route("/auth-status", get(get_auth_status))
        .route("/verify", post(verify_passcode))
        .route("/lock", post(lock_nas_folder))
        .merge(protected)
}
