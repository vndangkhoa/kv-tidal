use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;
use tracing::{error, info, warn};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrendingTrack {
    pub id: String,
    pub rank: usize,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub cover_url: String,
    pub preview_url: Option<String>,
    pub region: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrendingAlbum {
    pub id: String,
    pub rank: usize,
    pub title: String,
    pub artist: String,
    pub cover_url: String,
    pub release_date: Option<String>,
    pub track_count: Option<usize>,
    pub region: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrendingArtistItem {
    pub name: String,
    pub track_count: usize,
    pub cover_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HomeSnapshot {
    pub vietnam: Vec<TrendingTrack>,
    pub global: Vec<TrendingTrack>,
    pub vietnam_albums: Vec<TrendingAlbum>,
    pub global_albums: Vec<TrendingAlbum>,
    pub top_artists: Vec<TrendingArtistItem>,
    pub last_updated: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct TrendingStore {
    pub vietnam: Vec<TrendingTrack>,
    pub global: Vec<TrendingTrack>,
    pub vietnam_albums: Vec<TrendingAlbum>,
    pub global_albums: Vec<TrendingAlbum>,
    pub last_updated: Option<DateTime<Utc>>,
    #[serde(skip)]
    pub cached_home_json: Option<Arc<String>>,
}

pub type SharedTrending = Arc<RwLock<TrendingStore>>;

pub fn compute_top_artists(vietnam: &[TrendingTrack], global: &[TrendingTrack]) -> Vec<TrendingArtistItem> {
    let mut artist_counts: HashMap<String, (usize, String)> = HashMap::new();
    for track in vietnam.iter().chain(global.iter()) {
        let entry = artist_counts
            .entry(track.artist.clone())
            .or_insert_with(|| (0, track.cover_url.clone()));
        entry.0 += 1;
        if entry.1.is_empty() && !track.cover_url.is_empty() {
            entry.1 = track.cover_url.clone();
        }
    }

    let mut top_artists: Vec<TrendingArtistItem> = artist_counts
        .into_iter()
        .map(|(name, (track_count, cover_url))| TrendingArtistItem {
            name,
            track_count,
            cover_url,
        })
        .collect();
    top_artists.sort_by(|a, b| b.track_count.cmp(&a.track_count));
    top_artists.truncate(8);
    top_artists
}

impl TrendingStore {
    pub fn build_home_snapshot(&self) -> HomeSnapshot {
        HomeSnapshot {
            vietnam: self.vietnam.clone(),
            global: self.global.clone(),
            vietnam_albums: self.vietnam_albums.clone(),
            global_albums: self.global_albums.clone(),
            top_artists: compute_top_artists(&self.vietnam, &self.global),
            last_updated: self.last_updated,
        }
    }

    pub fn get_or_build_home_json(&mut self) -> Arc<String> {
        if let Some(ref cached) = self.cached_home_json {
            return cached.clone();
        }
        let snapshot = self.build_home_snapshot();
        let json_str = serde_json::to_string(&snapshot).unwrap_or_else(|_| {
            "{\"vietnam\":[],\"global\":[],\"vietnam_albums\":[],\"global_albums\":[],\"top_artists\":[],\"last_updated\":null}".to_string()
        });
        let arc_json = Arc::new(json_str);
        self.cached_home_json = Some(arc_json.clone());
        arc_json
    }
}

fn get_home_snapshot_path() -> PathBuf {
    if let Ok(dir) = std::env::var("DATA_DIR") {
        return PathBuf::from(dir).join("home_snapshot.json");
    }
    if let Ok(cfg_path) = std::env::var("CONFIG_PATH") {
        let p = PathBuf::from(cfg_path);
        if let Some(parent) = p.parent() {
            if let Some(grandparent) = parent.parent() {
                let var_dir = grandparent.join("var");
                if var_dir.exists() {
                    return var_dir.join("home_snapshot.json");
                }
            }
            return parent.join("home_snapshot.json");
        }
    }
    PathBuf::from("./data/home_snapshot.json")
}

pub fn load_trending_snapshot() -> Option<TrendingStore> {
    let path = get_home_snapshot_path();
    let content = std::fs::read_to_string(&path).ok()?;
    let mut store = serde_json::from_str::<TrendingStore>(&content).ok()?;
    if !store.vietnam.is_empty()
        || !store.global.is_empty()
        || !store.vietnam_albums.is_empty()
        || !store.global_albums.is_empty()
    {
        store.get_or_build_home_json();
        info!(
            "Loaded warm trending snapshot from {} ({} VN, {} Global tracks)",
            path.display(),
            store.vietnam.len(),
            store.global.len()
        );
        Some(store)
    } else {
        None
    }
}

pub fn save_trending_snapshot(store: &TrendingStore) {
    let path = get_home_snapshot_path();
    if let Some(parent) = path.parent() {
        if let Err(e) = std::fs::create_dir_all(parent) {
            warn!("Failed to create home snapshot directory {}: {}", parent.display(), e);
            return;
        }
    }
    if let Ok(json_str) = serde_json::to_string(store) {
        let tmp_path = path.with_extension("json.tmp");
        if std::fs::write(&tmp_path, json_str).is_ok() {
            if let Err(e) = std::fs::rename(&tmp_path, &path) {
                warn!("Failed to persist warm home snapshot to {}: {}", path.display(), e);
            }
        }
    }
}

pub fn new_trending_store() -> SharedTrending {
    let initial = load_trending_snapshot().unwrap_or_default();
    Arc::new(RwLock::new(initial))
}

pub async fn start_trending_updater(store: SharedTrending) {
    // Run initial fetch + periodic 2-hour refresh cleanly in background so boot is instant
    tokio::spawn(async move {
        if let Err(e) = refresh_all_trending(&store).await {
            error!("Initial background trending fetch failed: {}", e);
        }

        let mut interval = tokio::time::interval(Duration::from_secs(7200));
        // Consume the immediate first tick since we just refreshed
        interval.tick().await;
        loop {
            interval.tick().await;
            info!("Refreshing trending charts...");
            if let Err(e) = refresh_all_trending(&store).await {
                error!("Failed to refresh trending charts: {}", e);
            }
        }
    });
}

pub async fn refresh_all_trending(store: &SharedTrending) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .build()?;

    let (vn_res, global_res, vn_alb_res, global_alb_res) = tokio::join!(
        fetch_trending(&client, "vn", "https://itunes.apple.com/vn/rss/topsongs/limit=50/json"),
        fetch_trending(&client, "global", "https://itunes.apple.com/us/rss/topsongs/limit=50/json"),
        fetch_trending_albums(&client, "vn", "https://itunes.apple.com/vn/rss/topalbums/limit=25/json"),
        fetch_trending_albums(&client, "global", "https://itunes.apple.com/us/rss/topalbums/limit=25/json")
    );

    let snapshot_to_persist = {
        let mut w = store.write().await;
        let mut changed = false;

        match vn_res {
            Ok(tracks) if !tracks.is_empty() => {
                info!("Updated Vietnam Trending ({} tracks)", tracks.len());
                w.vietnam = tracks;
                changed = true;
            }
            Ok(_) => warn!("Vietnam trending fetch returned empty list; preserving existing snapshot"),
            Err(e) => error!("Failed to fetch Vietnam trending: {}", e),
        }

        match global_res {
            Ok(tracks) if !tracks.is_empty() => {
                info!("Updated Global Trending ({} tracks)", tracks.len());
                w.global = tracks;
                changed = true;
            }
            Ok(_) => warn!("Global trending fetch returned empty list; preserving existing snapshot"),
            Err(e) => error!("Failed to fetch Global trending: {}", e),
        }

        match vn_alb_res {
            Ok(albums) if !albums.is_empty() => {
                info!("Updated Vietnam Top Albums ({} albums)", albums.len());
                w.vietnam_albums = albums;
                changed = true;
            }
            Ok(_) => warn!("Vietnam top albums fetch returned empty list; preserving existing snapshot"),
            Err(e) => error!("Failed to fetch Vietnam top albums: {}", e),
        }

        match global_alb_res {
            Ok(albums) if !albums.is_empty() => {
                info!("Updated Global Top Albums ({} albums)", albums.len());
                w.global_albums = albums;
                changed = true;
            }
            Ok(_) => warn!("Global top albums fetch returned empty list; preserving existing snapshot"),
            Err(e) => error!("Failed to fetch Global top albums: {}", e),
        }

        if changed {
            w.last_updated = Some(Utc::now());
            w.cached_home_json = None;
            w.get_or_build_home_json();
            Some(w.clone())
        } else {
            None
        }
    };

    if let Some(snap) = snapshot_to_persist {
        tokio::task::spawn_blocking(move || save_trending_snapshot(&snap));
    }

    Ok(())
}

async fn fetch_trending(
    client: &reqwest::Client,
    region: &str,
    url: &str,
) -> Result<Vec<TrendingTrack>, Box<dyn std::error::Error + Send + Sync>> {
    let resp = client.get(url).send().await?;
    if !resp.status().is_success() {
        return Err(format!("HTTP error {}: {}", resp.status(), url).into());
    }

    let json: serde_json::Value = resp.json().await?;
    let entries = json
        .get("feed")
        .and_then(|f| f.get("entry"))
        .and_then(|e| e.as_array())
        .ok_or("Invalid iTunes RSS feed format")?;

    let mut tracks = Vec::new();

    for (idx, entry) in entries.iter().enumerate() {
        let title = entry
            .get("im:name")
            .and_then(|v| v.get("label"))
            .and_then(|v| v.as_str())
            .unwrap_or("Unknown Title")
            .to_string();

        let artist = entry
            .get("im:artist")
            .and_then(|v| v.get("label"))
            .and_then(|v| v.as_str())
            .unwrap_or("Unknown Artist")
            .to_string();

        let album = entry
            .get("im:collection")
            .and_then(|v| v.get("im:name"))
            .and_then(|v| v.get("label"))
            .and_then(|v| v.as_str())
            .unwrap_or(&title)
            .to_string();

        let id = entry
            .get("id")
            .and_then(|v| v.get("attributes"))
            .and_then(|v| v.get("im:id"))
            .and_then(|v| v.as_str())
            .unwrap_or_else(|| &title)
            .to_string();

        let raw_cover = entry
            .get("im:image")
            .and_then(|v| v.as_array())
            .and_then(|arr| arr.last())
            .and_then(|v| v.get("label"))
            .and_then(|v| v.as_str())
            .unwrap_or("");

        // Upgrade cover to crystal-clear 1000x1000
        let cover_url = if !raw_cover.is_empty() {
            raw_cover
                .replace("170x170bb.png", "1000x1000bb.jpg")
                .replace("170x170bb.jpg", "1000x1000bb.jpg")
        } else {
            "".to_string()
        };

        let preview_url = entry
            .get("link")
            .and_then(|v| v.as_array())
            .and_then(|arr| {
                arr.iter().find(|link| {
                    link.get("attributes")
                        .and_then(|a| a.get("title"))
                        .and_then(|t| t.as_str())
                        == Some("Preview")
                })
            })
            .and_then(|link| link.get("attributes"))
            .and_then(|a| a.get("href"))
            .and_then(|h| h.as_str())
            .map(|s| s.to_string());

        tracks.push(TrendingTrack {
            id,
            rank: idx + 1,
            title,
            artist,
            album,
            cover_url,
            preview_url,
            region: region.to_string(),
        });
    }

    Ok(tracks)
}

async fn fetch_trending_albums(
    client: &reqwest::Client,
    region: &str,
    url: &str,
) -> Result<Vec<TrendingAlbum>, Box<dyn std::error::Error + Send + Sync>> {
    let resp = client.get(url).send().await?;
    if !resp.status().is_success() {
        return Err(format!("HTTP error {}: {}", resp.status(), url).into());
    }

    let json: serde_json::Value = resp.json().await?;
    let entries = json
        .get("feed")
        .and_then(|f| f.get("entry"))
        .and_then(|e| e.as_array())
        .ok_or("Invalid iTunes RSS feed format")?;

    let mut albums = Vec::new();

    for (idx, entry) in entries.iter().enumerate() {
        let title = entry
            .get("im:name")
            .and_then(|v| v.get("label"))
            .and_then(|v| v.as_str())
            .unwrap_or("Unknown Album")
            .to_string();

        let artist = entry
            .get("im:artist")
            .and_then(|v| v.get("label"))
            .and_then(|v| v.as_str())
            .unwrap_or("Unknown Artist")
            .to_string();

        let id = entry
            .get("id")
            .and_then(|v| v.get("attributes"))
            .and_then(|v| v.get("im:id"))
            .and_then(|v| v.as_str())
            .unwrap_or_else(|| &title)
            .to_string();

        let raw_cover = entry
            .get("im:image")
            .and_then(|v| v.as_array())
            .and_then(|arr| arr.last())
            .and_then(|v| v.get("label"))
            .and_then(|v| v.as_str())
            .unwrap_or("");

        let cover_url = if !raw_cover.is_empty() {
            raw_cover
                .replace("170x170bb.png", "1000x1000bb.jpg")
                .replace("170x170bb.jpg", "1000x1000bb.jpg")
        } else {
            "".to_string()
        };

        let release_date = entry
            .get("im:releaseDate")
            .and_then(|v| v.get("attributes"))
            .and_then(|v| v.get("label"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        let track_count = entry
            .get("im:itemCount")
            .and_then(|v| v.get("label"))
            .and_then(|v| v.as_str())
            .and_then(|s| s.parse::<usize>().ok());

        albums.push(TrendingAlbum {
            id,
            rank: idx + 1,
            title,
            artist,
            cover_url,
            release_date,
            track_count,
            region: region.to_string(),
        });
    }

    Ok(albums)
}

