pub mod api;
pub mod config;
pub mod engines;
pub mod state;
pub mod storage;
pub mod subsonic;
pub mod trending;

use axum::extract::Request;
use axum::http::{header, HeaderValue, Method, StatusCode};
use axum::middleware::{self, Next};
use axum::response::Response;
use axum::Router;
use config::AppConfig;
use state::AppState;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::RwLock;
use tower_http::compression::{CompressionLayer, Predicate};
use tower_http::cors::{Any, CorsLayer};
use tower_http::services::ServeDir;
use tracing::info;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

#[derive(Clone, Copy, Default)]
struct SafeCompressionPredicate;

impl Predicate for SafeCompressionPredicate {
    fn should_compress<B>(&self, response: &axum::http::Response<B>) -> bool {
        if response.status() == StatusCode::PARTIAL_CONTENT {
            return false;
        }
        let headers = response.headers();
        if headers.contains_key(header::CONTENT_RANGE) || headers.contains_key(header::CONTENT_ENCODING) {
            return false;
        }
        let Some(ct) = headers.get(header::CONTENT_TYPE).and_then(|v| v.to_str().ok()) else {
            return false;
        };
        let ct_lower = ct.to_ascii_lowercase();
        if ct_lower.starts_with("text/event-stream") {
            return false;
        }
        ct_lower.starts_with("application/json")
            || ct_lower.starts_with("text/")
            || ct_lower.starts_with("application/javascript")
            || ct_lower.starts_with("application/xml")
            || ct_lower.starts_with("image/svg+xml")
            || ct_lower.starts_with("application/manifest+json")
    }
}

async fn cache_headers_middleware(req: Request, next: Next) -> Response {
    let method = req.method().clone();
    let path = req.uri().path().to_string();
    let mut res = next.run(req).await;

    if (method != Method::GET && method != Method::HEAD) || res.status() != StatusCode::OK {
        return res;
    }

    if res.headers().contains_key(header::CACHE_CONTROL) {
        return res;
    }

    let policy: Option<&'static str> = if path.starts_with("/_next/static/") {
        Some("public, max-age=31536000, immutable")
    } else if path == "/sw.js" || path == "/manifest.json" {
        Some("no-cache")
    } else if (path.starts_with("/icon-") && path.ends_with(".png"))
        || path == "/apple-touch-icon.png"
        || path.starts_with("/favicon.")
        || path == "/rest/getCoverArt.view"
        || path == "/api/library/cover"
        || path == "/api/fs/cover"
    {
        Some("public, max-age=86400, stale-while-revalidate=604800")
    } else if path == "/api/home"
        || path == "/api/home/"
        || path == "/api/trending"
        || path == "/api/trending/"
        || path == "/api/search/trending"
        || path == "/api/search/trending/"
        || path == "/api/library"
        || path == "/api/library/"
    {
        Some("public, max-age=120, stale-while-revalidate=900")
    } else if path == "/api/library/tracks" || path == "/api/library/tracks/" {
        Some("public, max-age=60, stale-while-revalidate=300")
    } else if path == "/"
        || path.ends_with(".html")
        || matches!(
            path.as_str(),
            "/library" | "/library/" | "/search" | "/search/" | "/files" | "/files/" | "/settings" | "/settings/"
        )
    {
        Some("no-cache")
    } else {
        None
    };

    if let Some(val) = policy {
        res.headers_mut()
            .insert(header::CACHE_CONTROL, HeaderValue::from_static(val));
    }

    res
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // 1. Initialize logging
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info,kv_tidal=debug".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    info!("Starting KV-Tidal Server for Synology NAS (Docker / Native SPK)...");

    // 2. Load Configuration
    let config_path = std::env::var("CONFIG_PATH")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("./data/config.json"));

    let config = Arc::new(RwLock::new(AppConfig::load_or_create(&config_path)));
    let (host, port, web_dir) = {
        let cfg = config.read().await;
        (cfg.host.clone(), cfg.port, cfg.web_dir.clone())
    };

    // 3. Initialize In-Memory Stores
    let trending = trending::new_trending_store();
    let library = storage::scanner::new_library_store();

    // Synchronize native slskd configuration on startup
    {
        let cfg = config.read().await;
        let _ = engines::soulseek::sync_slskd_config(
            &cfg.data_dir,
            &cfg.download_dir,
            cfg.soulseek_username.as_deref(),
            cfg.soulseek_password.as_deref(),
        );
    }

    // 4. Start Background Tasks
    trending::start_trending_updater(trending.clone()).await;
    storage::watcher::start_library_watcher(config.clone(), library.clone()).await;

    // Initial background scan of mapped libraries
    {
        let lib_store = library.clone();
        let cfg_store = config.clone();
        tokio::spawn(async move {
            let libraries = {
                let cfg = cfg_store.read().await;
                cfg.libraries.clone()
            };
            tokio::task::spawn_blocking(move || {
                for lib in &libraries {
                    if lib.path.exists() {
                        let (tracks, albums, artists) = storage::scanner::scan_directory(&lib.path);
                        let rt = tokio::runtime::Handle::current();
                        rt.block_on(async {
                            let mut store = lib_store.write().await;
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
                        });
                    }
                }
            });
        });
    }

    // 5. Build Shared Application State
    let app_state = AppState::new(config.clone(), trending, library);

    // Initialize Tidal OAuth refresh token & country code from AppConfig on startup
    {
        let (access_tok, refresh_tok, country_code) = {
            let cfg = config.read().await;
            (
                cfg.tidal_access_token.clone(),
                cfg.tidal_refresh_token.clone(),
                cfg.tidal_country_code.clone(),
            )
        };
        app_state
            .tidal
            .set_oauth_session(access_tok.clone(), refresh_tok.clone(), country_code)
            .await;

        if access_tok.as_deref().unwrap_or("").trim().is_empty()
            && refresh_tok.as_deref().map(|r| !r.trim().is_empty()).unwrap_or(false)
        {
            let tidal = app_state.tidal.clone();
            let cfg_store = config.clone();
            tokio::spawn(async move {
                if let Ok(_) = tidal.refresh_access_token().await {
                    if let Some((new_access, new_refresh, new_country)) = tidal.take_dirty_tokens().await {
                        let mut cfg = cfg_store.write().await;
                        cfg.tidal_access_token = new_access;
                        if new_refresh.is_some() {
                            cfg.tidal_refresh_token = new_refresh;
                        }
                        cfg.tidal_country_code = Some(new_country);
                        let p = cfg.resolve_config_path();
                        let _ = cfg.save(&p);
                    }
                }
            });
        }
    }

    // Automatically trigger Soulseek network connection on startup if slskd is active
    {
        let soulseek = app_state.soulseek.clone();
        tokio::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_secs(3)).await;
            let status = soulseek.check_status().await;
            if !status.is_logged_in {
                info!("Triggering automatic Soulseek network connection on startup...");
                let _ = soulseek.ensure_connected_and_logged_in().await;
            }
        });
    }

    // 6. CORS Configuration
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods([
            Method::GET,
            Method::HEAD,
            Method::POST,
            Method::PUT,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers(Any)
        .expose_headers(Any);

    // 7. Assemble Axum Router (Compression wraps Cache-Control & CORS cleanly)
    let compression = CompressionLayer::new().compress_when(SafeCompressionPredicate);
    let app = Router::new()
        .nest("/api", api::router(app_state.clone()))
        .nest("/rest", subsonic::router())
        .fallback_service(ServeDir::new(&web_dir).append_index_html_on_directories(true))
        .layer(middleware::from_fn(cache_headers_middleware))
        .layer(compression)
        .layer(cors)
        .with_state(app_state);

    // 8. Bind & Listen
    let addr: SocketAddr = format!("{}:{}", host, port).parse()?;
    info!("KV-Tidal listening on http://{}", addr);
    info!("OpenSubsonic server active on http://{}/rest", addr);
    info!("Serving web assets from: {}", web_dir.display());

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}
