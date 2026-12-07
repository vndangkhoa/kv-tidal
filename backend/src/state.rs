use crate::api::search_tracker::SearchVelocityTracker;
use crate::config::SharedConfig;
use crate::engines::{MetadataResolver, QobuzEngine, SoulseekEngine, StreamResolver, TidalEngine};
use crate::storage::scanner::SharedLibrary;
use crate::trending::SharedTrending;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;

#[derive(Debug, Clone)]
pub struct ActiveOutputConfig {
    pub active_device_id: String,
    pub volume: f32,
    pub sample_rate: u32,
    pub bit_depth: u32,
    pub is_dsd: bool,
    pub hardware_mode: String,
    pub dsd_mode: String,
    pub buffer_frames: u32,
    pub replay_gain_mode: String,
}

impl Default for ActiveOutputConfig {
    fn default() -> Self {
        Self {
            active_device_id: "browser".to_string(),
            volume: 0.85,
            sample_rate: 44100,
            bit_depth: 16,
            is_dsd: false,
            hardware_mode: "hw".to_string(),
            dsd_mode: "dop".to_string(),
            buffer_frames: 512,
            replay_gain_mode: "off".to_string(),
        }
    }
}

#[derive(Clone)]
pub struct AppState {
    pub config: SharedConfig,
    pub trending: SharedTrending,
    pub library: SharedLibrary,
    pub metadata: Arc<MetadataResolver>,
    pub tidal: Arc<TidalEngine>,
    pub qobuz: Arc<QobuzEngine>,
    pub soulseek: Arc<SoulseekEngine>,
    pub resolver: Arc<StreamResolver>,
    pub search_tracker: Arc<SearchVelocityTracker>,
    pub active_output: Arc<RwLock<ActiveOutputConfig>>,
    pub download_queue: crate::api::download::SharedDownloadQueue,
    pub download_semaphore: Arc<tokio::sync::Semaphore>,
    pub cover_fetch_semaphore: Arc<tokio::sync::Semaphore>,
    pub download_tokens: Arc<RwLock<std::collections::HashMap<String, tokio_util::sync::CancellationToken>>>,
    pub nas_online: Arc<AtomicBool>,
    pub nas_probe_in_flight: Arc<AtomicBool>,
}

impl AppState {
    pub fn is_nas_online(&self) -> bool {
        self.nas_online.load(Ordering::Relaxed)
    }

    pub async fn mark_nas_offline(&self) {
        if self.nas_online.swap(false, Ordering::Relaxed) {
            tracing::warn!("NAS storage marked offline — Cloud Fallback Mode active (Tidal & YouTube Music)");
            let mut lib = self.library.write().await;
            lib.cached_summary_json = None;
        }
    }

    pub fn new(
        config: SharedConfig,
        trending: SharedTrending,
        library: SharedLibrary,
    ) -> Self {
        let (tidal_token, tidal_refresh, tidal_country, tidal_quality) = {
            if let Ok(c) = config.try_read() {
                (
                    c.tidal_access_token.clone(),
                    c.tidal_refresh_token.clone(),
                    c.tidal_country_code.clone(),
                    Some(c.tidal_quality.clone()),
                )
            } else {
                (None, None, None, None)
            }
        };

        Self {
            config: config.clone(),
            trending,
            library,
            metadata: Arc::new(MetadataResolver::new()),
            tidal: Arc::new(TidalEngine::new(
                None,
                tidal_country,
                tidal_token,
                tidal_refresh,
                tidal_quality,
            )),
            qobuz: Arc::new(QobuzEngine::new(None)),
            soulseek: Arc::new(SoulseekEngine::new(config)),
            resolver: Arc::new(StreamResolver::new()),
            search_tracker: Arc::new(SearchVelocityTracker::new()),
            active_output: Arc::new(RwLock::new(ActiveOutputConfig::default())),
            download_queue: crate::api::download::new_download_queue(),
            download_semaphore: Arc::new(tokio::sync::Semaphore::new(2)),
            cover_fetch_semaphore: Arc::new(tokio::sync::Semaphore::new(8)),
            download_tokens: Arc::new(RwLock::new(std::collections::HashMap::new())),
            nas_online: Arc::new(AtomicBool::new(true)),
            nas_probe_in_flight: Arc::new(AtomicBool::new(false)),
        }
    }
}

pub async fn probe_nas_health(
    config: &SharedConfig,
    library: &SharedLibrary,
    nas_online: &Arc<AtomicBool>,
    in_flight: &Arc<AtomicBool>,
) -> bool {
    if in_flight
        .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
        .is_err()
    {
        return nas_online.load(Ordering::Relaxed);
    }

    let paths: Vec<PathBuf> = {
        let cfg = config.read().await;
        let mut p: Vec<PathBuf> = cfg.libraries.iter().map(|l| l.path.clone()).collect();
        if !p.contains(&cfg.download_dir) {
            p.push(cfg.download_dir.clone());
        }
        p
    };

    let has_cached_tracks = {
        let lib = library.read().await;
        !lib.tracks.is_empty()
    };

    let in_flight_flag = in_flight.clone();
    let probe_fut = tokio::task::spawn_blocking(move || {
        let mut healthy = false;
        for dir in paths {
            if let Ok(mut entries) = std::fs::read_dir(&dir) {
                if has_cached_tracks {
                    // Require at least 1 entry when cached tracks exist so empty unmounted NFS dirs don't read as online
                    if entries.next().is_some() {
                        healthy = true;
                        break;
                    }
                } else {
                    healthy = true;
                    break;
                }
            }
        }
        in_flight_flag.store(false, Ordering::Release);
        healthy
    });

    let online_now = match tokio::time::timeout(Duration::from_millis(1500), probe_fut).await {
        Ok(Ok(val)) => val,
        Ok(Err(_)) => {
            in_flight.store(false, Ordering::Release);
            false
        }
        Err(_) => {
            // Timed out on stalled NFS syscall; leave in_flight=true until blocking thread exits
            false
        }
    };

    let prev = nas_online.swap(online_now, Ordering::Relaxed);
    if prev != online_now {
        if online_now {
            tracing::info!("NAS storage online — local bit-perfect FLAC/DSD playback active");
        } else {
            tracing::warn!("NAS storage offline — Cloud Fallback Mode active (Tidal & YouTube Music)");
        }
        let mut lib = library.write().await;
        lib.cached_summary_json = None;
    }

    online_now
}
