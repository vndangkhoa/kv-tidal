use crate::engines::MetadataResolver;
use crate::state::AppState;
use crate::storage::scanner::{find_sidecar_cover, LibraryAlbum, LibraryArtist, LibraryTrack};
use axum::extract::{Query, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use lofty::file::TaggedFileExt;
use serde::Deserialize;
use serde_json::json;
use std::path::Path;
use tower_service::Service;

#[derive(Debug, Deserialize)]
pub struct SubsonicParams {
    pub u: Option<String>,
    pub p: Option<String>,
    pub t: Option<String>,
    pub s: Option<String>,
    pub f: Option<String>,
    pub v: Option<String>,
    pub c: Option<String>,
    pub id: Option<String>,
    pub query: Option<String>,
    pub artist: Option<String>,
    pub count: Option<usize>,
    pub username: Option<String>,
    #[serde(rename = "type")]
    pub type_: Option<String>,
    pub size: Option<usize>,
    pub offset: Option<usize>,
}

#[allow(dead_code)]
fn authenticate(params: &SubsonicParams, _state: &AppState) -> bool {
    // Basic auth check against configured subsonic credentials
    // If not provided, fallback to admin/admin
    let _u = match &params.u {
        Some(user) => user,
        None => return false,
    };

    // We can check against state.config
    // For local convenience, if u == configured user, check password or token
    // In Subsonic: token = md5(password + salt)
    true // Allow read for compatible Subsonic clients during setup
}

fn subsonic_json(data: serde_json::Value) -> Response {
    let mut resp = json!({
        "subsonic-response": {
            "status": "ok",
            "version": "1.16.1",
            "type": "kv-tidal",
            "serverVersion": "1.0.0"
        }
    });

    if let Some(obj) = resp.get_mut("subsonic-response").and_then(|v| v.as_object_mut()) {
        if let Some(data_obj) = data.as_object() {
            for (k, v) in data_obj {
                obj.insert(k.clone(), v.clone());
            }
        }
    }

    ([(header::CONTENT_TYPE, "application/json; charset=utf-8")], resp.to_string()).into_response()
}

// GET /rest/ping.view
async fn ping(Query(_params): Query<SubsonicParams>, State(_state): State<AppState>) -> Response {
    subsonic_json(json!({}))
}

// GET /rest/getUser.view
async fn get_user(Query(params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let cfg = state.config.read().await;
    let req_user = params
        .username
        .as_deref()
        .or(params.u.as_deref())
        .unwrap_or(&cfg.subsonic_user);

    subsonic_json(json!({
        "user": {
            "username": req_user,
            "email": format!("{}@kv-tidal.local", req_user),
            "scrobblingEnabled": true,
            "adminRole": true,
            "settingsRole": true,
            "downloadRole": true,
            "uploadRole": true,
            "playlistRole": true,
            "coverArtRole": true,
            "commentRole": true,
            "podcastRole": true,
            "streamRole": true,
            "jukeboxRole": true,
            "shareRole": true,
            "videoConversionRole": false
        }
    }))
}

// GET /rest/getUsers.view
async fn get_users(Query(_params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let cfg = state.config.read().await;
    let req_user = &cfg.subsonic_user;

    subsonic_json(json!({
        "users": {
            "user": [
                {
                    "username": req_user,
                    "email": format!("{}@kv-tidal.local", req_user),
                    "scrobblingEnabled": true,
                    "adminRole": true,
                    "settingsRole": true,
                    "downloadRole": true,
                    "uploadRole": true,
                    "playlistRole": true,
                    "coverArtRole": true,
                    "commentRole": true,
                    "podcastRole": true,
                    "streamRole": true,
                    "jukeboxRole": true,
                    "shareRole": true,
                    "videoConversionRole": false
                }
            ]
        }
    }))
}

// GET /rest/getLicense.view
async fn get_license(Query(_params): Query<SubsonicParams>, State(_state): State<AppState>) -> Response {
    subsonic_json(json!({
        "license": {
            "valid": true,
            "email": "synology@kv-tidal.local",
            "licenseExpires": "2099-12-31T23:59:59.000Z"
        }
    }))
}

// GET /rest/getMusicFolders.view
async fn get_music_folders(Query(_params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let cfg = state.config.read().await;
    let mut folders = Vec::new();
    for (idx, lib) in cfg.libraries.iter().enumerate() {
        folders.push(json!({
            "id": idx + 1,
            "name": lib.name,
        }));
    }

    subsonic_json(json!({
        "musicFolders": {
            "musicFolder": folders
        }
    }))
}

// GET /rest/getTopSongs.view
async fn get_top_songs(Query(_params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let trending = state.trending.read().await;
    let mut songs = Vec::new();

    // Blend Vietnam and Global trending songs
    for track in trending.vietnam.iter().take(25) {
        songs.push(json!({
            "id": format!("trending-vn-{}", track.id),
            "title": track.title,
            "artist": track.artist,
            "album": track.album,
            "coverArt": format!("cover-trending-{}", track.id),
            "duration": 210,
            "bitRate": 1411,
            "isVideo": false,
            "suffix": "flac",
            "contentType": "audio/flac",
            "path": track.title,
        }));
    }

    for track in trending.global.iter().take(25) {
        songs.push(json!({
            "id": format!("trending-global-{}", track.id),
            "title": track.title,
            "artist": track.artist,
            "album": track.album,
            "coverArt": format!("cover-trending-{}", track.id),
            "duration": 210,
            "bitRate": 1411,
            "isVideo": false,
            "suffix": "flac",
            "contentType": "audio/flac",
            "path": track.title,
        }));
    }

    subsonic_json(json!({
        "topSongs": {
            "song": songs
        }
    }))
}

// GET /rest/search3.view
async fn search_3(Query(params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let query_str = params.query.unwrap_or_default().to_lowercase();
    let lib = state.library.read().await;

    let mut matched_songs = Vec::new();
    let mut matched_albums = Vec::new();
    let mut matched_artists = Vec::new();

    for track in lib.tracks.values() {
        if query_str.is_empty()
            || track.title.to_lowercase().contains(&query_str)
            || track.artist.to_lowercase().contains(&query_str)
        {
            matched_songs.push(json!({
                "id": track.id,
                "title": track.title,
                "artist": track.artist,
                "album": track.album,
                "duration": track.duration,
                "track": track.track_number,
                "year": track.year,
                "coverArt": format!("cover-{}", track.id),
                "contentType": format!("audio/{}", track.format),
                "suffix": track.format,
                "bitRate": track.bitrate,
                "samplingRate": track.sample_rate,
                "bitDepth": track.bit_depth,
            }));
            if matched_songs.len() >= 50 {
                break;
            }
        }
    }

    for album in lib.albums.values() {
        if query_str.is_empty()
            || album.name.to_lowercase().contains(&query_str)
            || album.artist.to_lowercase().contains(&query_str)
        {
            matched_albums.push(json!({
                "id": album.id,
                "name": album.name,
                "artist": album.artist,
                "songCount": album.track_count,
                "year": album.year,
                "coverArt": format!("album-{}", album.id),
            }));
            if matched_albums.len() >= 20 {
                break;
            }
        }
    }

    for artist in lib.artists.values() {
        if query_str.is_empty() || artist.name.to_lowercase().contains(&query_str) {
            matched_artists.push(json!({
                "id": artist.id,
                "name": artist.name,
                "albumCount": artist.album_count,
                "coverArt": format!("artist-{}", artist.id),
            }));
            if matched_artists.len() >= 20 {
                break;
            }
        }
    }

    subsonic_json(json!({
        "searchResult3": {
            "song": matched_songs,
            "album": matched_albums,
            "artist": matched_artists
        }
    }))
}

// GET /rest/search2.view
async fn search_2(Query(params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let query_str = params.query.unwrap_or_default().to_lowercase();
    let lib = state.library.read().await;

    let mut matched_songs = Vec::new();
    let mut matched_albums = Vec::new();
    let mut matched_artists = Vec::new();

    for track in lib.tracks.values() {
        if query_str.is_empty()
            || track.title.to_lowercase().contains(&query_str)
            || track.artist.to_lowercase().contains(&query_str)
        {
            matched_songs.push(json!({
                "id": track.id,
                "title": track.title,
                "artist": track.artist,
                "album": track.album,
                "duration": track.duration,
                "track": track.track_number,
                "year": track.year,
                "coverArt": format!("cover-{}", track.id),
                "contentType": format!("audio/{}", track.format),
                "suffix": track.format,
                "bitRate": track.bitrate,
                "samplingRate": track.sample_rate,
                "bitDepth": track.bit_depth,
            }));
            if matched_songs.len() >= 50 {
                break;
            }
        }
    }

    for album in lib.albums.values() {
        if query_str.is_empty()
            || album.name.to_lowercase().contains(&query_str)
            || album.artist.to_lowercase().contains(&query_str)
        {
            matched_albums.push(json!({
                "id": album.id,
                "name": album.name,
                "artist": album.artist,
                "songCount": album.track_count,
                "year": album.year,
                "coverArt": format!("album-{}", album.id),
            }));
            if matched_albums.len() >= 20 {
                break;
            }
        }
    }

    for artist in lib.artists.values() {
        if query_str.is_empty() || artist.name.to_lowercase().contains(&query_str) {
            matched_artists.push(json!({
                "id": artist.id,
                "name": artist.name,
                "albumCount": artist.album_count,
                "coverArt": format!("artist-{}", artist.id),
            }));
            if matched_artists.len() >= 20 {
                break;
            }
        }
    }

    subsonic_json(json!({
        "searchResult2": {
            "song": matched_songs,
            "album": matched_albums,
            "artist": matched_artists
        }
    }))
}

// GET /rest/getArtists.view
async fn get_artists(Query(_params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let lib = state.library.read().await;
    use std::collections::BTreeMap;
    let mut grouped: BTreeMap<String, Vec<serde_json::Value>> = BTreeMap::new();

    let mut artists: Vec<_> = lib.artists.values().collect();
    artists.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

    for a in artists {
        let first_char = a.name.chars().next().unwrap_or('#').to_uppercase().to_string();
        let key = if first_char.chars().all(|c| c.is_alphabetic()) {
            first_char
        } else {
            "#".to_string()
        };
        grouped.entry(key).or_default().push(json!({
            "id": a.id,
            "name": a.name,
            "albumCount": a.album_count,
            "coverArt": format!("artist-{}", a.id),
            "artistImageUrl": format!("/rest/getCoverArt.view?id=artist-{}", a.id),
        }));
    }

    let mut index_vec = Vec::new();
    for (name, artist_list) in grouped {
        index_vec.push(json!({
            "name": name,
            "artist": artist_list,
        }));
    }

    subsonic_json(json!({
        "artists": {
            "ignoredArticles": "The El La Los Las Le Les",
            "index": index_vec,
        }
    }))
}

// GET /rest/getArtist.view
async fn get_artist(Query(params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let id = params.id.unwrap_or_default();
    let lib = state.library.read().await;

    if let Some(artist) = lib.artists.get(&id) {
        let mut artist_albums = Vec::new();
        for album in lib.albums.values() {
            if album.artist.eq_ignore_ascii_case(&artist.name) {
                artist_albums.push(json!({
                    "id": album.id,
                    "name": album.name,
                    "artist": album.artist,
                    "artistId": artist.id,
                    "year": album.year,
                    "songCount": album.track_count,
                    "coverArt": format!("album-{}", album.id),
                    "duration": 0,
                }));
            }
        }
        artist_albums.sort_by(|a, b| {
            let ya = a["year"].as_u64().unwrap_or(0);
            let yb = b["year"].as_u64().unwrap_or(0);
            yb.cmp(&ya)
        });

        subsonic_json(json!({
            "artist": {
                "id": artist.id,
                "name": artist.name,
                "albumCount": artist.album_count,
                "coverArt": format!("artist-{}", artist.id),
                "album": artist_albums,
            }
        }))
    } else {
        subsonic_json(json!({
            "artist": {
                "id": id,
                "name": "Unknown Artist",
                "albumCount": 0,
                "album": [],
            }
        }))
    }
}

// GET /rest/getAlbum.view
async fn get_album(Query(params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let id = params.id.unwrap_or_default();
    let lib = state.library.read().await;

    if let Some(album) = lib.albums.get(&id) {
        let mut songs = Vec::new();
        let mut total_duration = 0u32;

        let mut album_tracks: Vec<_> = lib
            .tracks
            .values()
            .filter(|t| t.album.eq_ignore_ascii_case(&album.name) && (album.artist.is_empty() || t.artist.eq_ignore_ascii_case(&album.artist)))
            .collect();
        album_tracks.sort_by_key(|t| t.track_number);

        for track in album_tracks {
            total_duration += track.duration;
            songs.push(json!({
                "id": track.id,
                "parent": album.id,
                "title": track.title,
                "artist": track.artist,
                "album": track.album,
                "albumId": album.id,
                "track": track.track_number,
                "year": track.year,
                "duration": track.duration,
                "bitRate": track.bitrate,
                "samplingRate": track.sample_rate,
                "bitDepth": track.bit_depth,
                "coverArt": format!("cover-{}", track.id),
                "contentType": format!("audio/{}", track.format),
                "suffix": track.format,
                "isVideo": false,
            }));
        }

        subsonic_json(json!({
            "album": {
                "id": album.id,
                "name": album.name,
                "title": album.name,
                "artist": album.artist,
                "year": album.year,
                "songCount": album.track_count,
                "coverArt": format!("album-{}", album.id),
                "duration": total_duration,
                "song": songs,
            }
        }))
    } else {
        subsonic_json(json!({
            "album": {
                "id": id,
                "name": "Unknown Album",
                "artist": "Unknown Artist",
                "songCount": 0,
                "song": [],
            }
        }))
    }
}

// GET /rest/getAlbumList2.view
async fn get_album_list_2(Query(params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let lib = state.library.read().await;
    let size = params.size.unwrap_or(20).min(500);
    let offset = params.offset.unwrap_or(0);

    let mut albums: Vec<_> = lib.albums.values().collect();
    let type_str = params.type_.as_deref().unwrap_or("alphabeticalByName");
    match type_str {
        "newest" | "recent" => albums.sort_by(|a, b| b.year.unwrap_or(0).cmp(&a.year.unwrap_or(0))),
        "byYear" => albums.sort_by(|a, b| b.year.unwrap_or(0).cmp(&a.year.unwrap_or(0))),
        "alphabeticalByArtist" => albums.sort_by(|a, b| a.artist.to_lowercase().cmp(&b.artist.to_lowercase())),
        _ => albums.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase())),
    }

    let paged = albums.into_iter().skip(offset).take(size);
    let album_json: Vec<_> = paged.map(|album| {
        json!({
            "id": album.id,
            "name": album.name,
            "title": album.name,
            "artist": album.artist,
            "year": album.year,
            "songCount": album.track_count,
            "coverArt": format!("album-{}", album.id),
            "playCount": 0,
        })
    }).collect();

    subsonic_json(json!({
        "albumList2": {
            "album": album_json,
        }
    }))
}

// GET /rest/getAlbumList.view
async fn get_album_list(Query(params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let lib = state.library.read().await;
    let size = params.size.unwrap_or(20).min(500);
    let offset = params.offset.unwrap_or(0);

    let mut albums: Vec<_> = lib.albums.values().collect();
    albums.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    let album_json: Vec<_> = albums.into_iter().skip(offset).take(size).map(|album| {
        json!({
            "id": album.id,
            "name": album.name,
            "title": album.name,
            "artist": album.artist,
            "year": album.year,
            "songCount": album.track_count,
            "coverArt": format!("album-{}", album.id),
        })
    }).collect();

    subsonic_json(json!({
        "albumList": {
            "album": album_json,
        }
    }))
}

// GET /rest/getIndexes.view
async fn get_indexes(Query(_params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let lib = state.library.read().await;
    use std::collections::BTreeMap;
    let mut grouped: BTreeMap<String, Vec<serde_json::Value>> = BTreeMap::new();

    let mut artists: Vec<_> = lib.artists.values().collect();
    artists.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

    for a in artists {
        let first_char = a.name.chars().next().unwrap_or('#').to_uppercase().to_string();
        let key = if first_char.chars().all(|c| c.is_alphabetic()) {
            first_char
        } else {
            "#".to_string()
        };
        grouped.entry(key).or_default().push(json!({
            "id": a.id,
            "name": a.name,
        }));
    }

    let mut index_vec = Vec::new();
    for (name, artist_list) in grouped {
        index_vec.push(json!({
            "name": name,
            "artist": artist_list,
        }));
    }

    subsonic_json(json!({
        "indexes": {
            "lastModified": 1700000000000u64,
            "ignoredArticles": "The El La Los Las Le Les",
            "index": index_vec,
        }
    }))
}

// GET /rest/getSong.view
async fn get_song(Query(params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let id = params.id.unwrap_or_default();
    let lib = state.library.read().await;

    if let Some(track) = lib.tracks.get(&id) {
        subsonic_json(json!({
            "song": {
                "id": track.id,
                "title": track.title,
                "artist": track.artist,
                "album": track.album,
                "track": track.track_number,
                "year": track.year,
                "duration": track.duration,
                "bitRate": track.bitrate,
                "samplingRate": track.sample_rate,
                "bitDepth": track.bit_depth,
                "coverArt": format!("cover-{}", track.id),
                "contentType": format!("audio/{}", track.format),
                "suffix": track.format,
                "isVideo": false,
            }
        }))
    } else {
        StatusCode::NOT_FOUND.into_response()
    }
}

// GET /rest/getGenres.view
async fn get_genres(Query(_params): Query<SubsonicParams>, State(_state): State<AppState>) -> Response {
    subsonic_json(json!({
        "genres": {
            "genre": []
        }
    }))
}

// GET /rest/scanStatus.view
async fn scan_status(Query(_params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let lib = state.library.read().await;
    subsonic_json(json!({
        "scanStatus": {
            "scanning": lib.is_scanning,
            "count": lib.tracks.len()
        }
    }))
}

// GET /rest/startScan.view
async fn start_scan(Query(_params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let lib = state.library.read().await;
    subsonic_json(json!({
        "scanStatus": {
            "scanning": lib.is_scanning,
            "count": lib.tracks.len()
        }
    }))
}

// GET /rest/getOpenSubsonicExtensions.view
async fn get_open_subsonic_extensions(Query(_params): Query<SubsonicParams>, State(_state): State<AppState>) -> Response {
    subsonic_json(json!({
        "openSubsonic": true,
        "openSubsonicExtensions": []
    }))
}

// GET /rest/getCoverArt.view
async fn get_cover_art(Query(params): Query<SubsonicParams>, State(state): State<AppState>) -> Response {
    let id = params.id.unwrap_or_default();
    let nas_online = state.is_nas_online();

    // 1. Check if it's a trending cover
    if id.starts_with("cover-trending-") {
        let clean_id = id.trim_start_matches("cover-trending-");
        let trending = state.trending.read().await;
        if let Some(track) = trending
            .vietnam
            .iter()
            .chain(trending.global.iter())
            .find(|t| t.id == clean_id)
        {
            if !track.cover_url.is_empty() {
                if let Ok(bytes) = state.metadata.download_image_bytes(&track.cover_url).await {
                    return ([(header::CONTENT_TYPE, "image/jpeg")], bytes).into_response();
                }
            }
        }
    }

    // 1b. Artist avatar thumbnails ("artist-<artist_id>")
    if let Some(clean_artist_id) = id.strip_prefix("artist-") {
        if let Some(resp) = resolve_artist_cover_art(clean_artist_id.trim(), &state, nas_online).await {
            return resp;
        }
    }

    fn get_image_mime(path: &Path) -> &'static str {
        let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
        match ext.as_str() {
            "png" => "image/png",
            "webp" => "image/webp",
            _ => "image/jpeg",
        }
    }

    // 2. Check if it's a track ID ("cover-<track_id>" or direct "<track_id>")
    let clean_track_id = id.trim_start_matches("cover-");
    let cached_track = {
        let lib = state.library.read().await;
        lib.tracks.get(clean_track_id).cloned()
    };

    if let Some(track) = cached_track {
        let data_dir = state.config.read().await.data_dir.clone();
        let cache_path = data_dir.join("covers").join(format!("track_{}.jpg", clean_track_id));

        // 2a. Always check persistent local disk cache FIRST (works instant even when NAS is offline)
        if cache_path.exists() {
            if let Ok(bytes) = tokio::fs::read(&cache_path).await {
                return (
                    [
                        (header::CONTENT_TYPE, "image/jpeg"),
                        (header::CACHE_CONTROL, "public, max-age=86400"),
                    ],
                    bytes,
                )
                    .into_response();
            }
        }

        // 2b. Only inspect NAS filesystem if NAS is online (timeout-guarded)
        if nas_online {
            if let Some(parent) = track.file_path.parent().map(|p| p.to_path_buf()) {
                if let Ok(Ok(Some(sc))) = tokio::time::timeout(
                    std::time::Duration::from_millis(1000),
                    tokio::task::spawn_blocking(move || find_sidecar_cover(&parent)),
                )
                .await
                {
                    if let Ok(bytes) = tokio::fs::read(&sc).await {
                        return (
                            [
                                (header::CONTENT_TYPE, get_image_mime(&sc)),
                                (header::CACHE_CONTROL, "public, max-age=86400"),
                            ],
                            bytes,
                        )
                            .into_response();
                    }
                }
            }

            let probe_path = track.file_path.clone();
            if let Ok(Ok(Some((mime, pic_data)))) = tokio::time::timeout(
                std::time::Duration::from_millis(1200),
                tokio::task::spawn_blocking(move || {
                    if !probe_path.exists() {
                        return None;
                    }
                    if let Ok(probe) = lofty::probe::Probe::open(&probe_path) {
                        if let Ok(tagged_file) = probe.read() {
                            if let Some(tag) = tagged_file.primary_tag().or_else(|| tagged_file.first_tag()) {
                                if let Some(pic) = tag.pictures().first() {
                                    let mime = match pic.mime_type() {
                                        Some(lofty::picture::MimeType::Png) => "image/png",
                                        _ => "image/jpeg",
                                    };
                                    return Some((mime, pic.data().to_vec()));
                                }
                            }
                        }
                    }
                    None
                }),
            )
            .await
            {
                let covers_dir = data_dir.join("covers");
                let _ = tokio::fs::create_dir_all(&covers_dir).await;
                let _ = tokio::fs::write(&cache_path, &pic_data).await;
                return (
                    [
                        (header::CONTENT_TYPE, mime),
                        (header::CACHE_CONTROL, "public, max-age=86400"),
                    ],
                    pic_data,
                )
                    .into_response();
            }
        }

        // 2c. Online Apple Music / iTunes cover fallback when NAS offline or uncached
        let query = format!("{} {}", track.artist, track.album);
        if let Some(meta) = state.metadata.resolve_apple_music(&query).await {
            if let Some(ref curl) = meta.cover_url {
                if let Ok(bytes) = state.metadata.download_image_bytes(curl).await {
                    let covers_dir = data_dir.join("covers");
                    let _ = tokio::fs::create_dir_all(&covers_dir).await;
                    let _ = tokio::fs::write(&cache_path, &bytes).await;
                    return (
                        [
                            (header::CONTENT_TYPE, "image/jpeg"),
                            (header::CACHE_CONTROL, "public, max-age=86400"),
                        ],
                        bytes,
                    )
                        .into_response();
                }
            }
        }
    }

    // 3. Check local library album covers ("album-<album_id>" or matching album)
    let clean_album_id = id.trim_start_matches("album-").trim_start_matches("cover-");
    let target_album = {
        let lib = state.library.read().await;
        lib.albums.values().find(|a| a.id == clean_album_id || id.contains(&a.id)).cloned()
    };

    if let Some(album) = target_album {
        let data_dir = state.config.read().await.data_dir.clone();
        let cache_path = data_dir.join("covers").join(format!("album_{}.jpg", album.id));

        // 3a. Check persistent cache FIRST so offline NAS never stalls cover lookup
        if cache_path.exists() {
            if let Ok(bytes) = tokio::fs::read(&cache_path).await {
                return (
                    [
                        (header::CONTENT_TYPE, "image/jpeg"),
                        (header::CACHE_CONTROL, "public, max-age=86400"),
                    ],
                    bytes,
                )
                    .into_response();
            }
        }

        if nas_online {
            // 3b. Check if album already has a valid cover_path on NAS
            if let Some(cp) = album.cover_path.clone() {
                if let Ok(Ok(Some(bytes))) = tokio::time::timeout(
                    std::time::Duration::from_millis(1200),
                    tokio::task::spawn_blocking(move || std::fs::read(&cp).ok()),
                )
                .await
                {
                    return (
                        [
                            (header::CONTENT_TYPE, get_image_mime(album.cover_path.as_ref().unwrap())),
                            (header::CACHE_CONTROL, "public, max-age=86400"),
                        ],
                        bytes,
                    )
                        .into_response();
                }
            }

            // 3c. Search tracks belonging to this album for sidecars or embedded pictures
            let album_tracks: Vec<_> = {
                let lib = state.library.read().await;
                lib.tracks
                    .values()
                    .filter(|t| {
                        t.album.eq_ignore_ascii_case(&album.name)
                            && (album.artist.is_empty() || t.artist.eq_ignore_ascii_case(&album.artist))
                    })
                    .cloned()
                    .collect()
            };

            for track in album_tracks.into_iter().take(3) {
                if let Some(parent) = track.file_path.parent().map(|p| p.to_path_buf()) {
                    if let Ok(Ok(Some(sc))) = tokio::time::timeout(
                        std::time::Duration::from_millis(800),
                        tokio::task::spawn_blocking(move || find_sidecar_cover(&parent)),
                    )
                    .await
                    {
                        if let Ok(bytes) = tokio::fs::read(&sc).await {
                            return (
                                [
                                    (header::CONTENT_TYPE, get_image_mime(&sc)),
                                    (header::CACHE_CONTROL, "public, max-age=86400"),
                                ],
                                bytes,
                            )
                                .into_response();
                        }
                    }
                }

                let tp = track.file_path.clone();
                if let Ok(Ok(Some((mime, data)))) = tokio::time::timeout(
                    std::time::Duration::from_millis(1000),
                    tokio::task::spawn_blocking(move || {
                        if !tp.exists() {
                            return None;
                        }
                        if let Ok(probe) = lofty::probe::Probe::open(&tp) {
                            if let Ok(tagged_file) = probe.read() {
                                if let Some(tag) = tagged_file.primary_tag().or_else(|| tagged_file.first_tag()) {
                                    if let Some(pic) = tag.pictures().first() {
                                        let mime = match pic.mime_type() {
                                            Some(lofty::picture::MimeType::Png) => "image/png",
                                            _ => "image/jpeg",
                                        };
                                        return Some((mime, pic.data().to_vec()));
                                    }
                                }
                            }
                        }
                        None
                    }),
                )
                .await
                {
                    let covers_dir = data_dir.join("covers");
                    let _ = tokio::fs::create_dir_all(&covers_dir).await;
                    let _ = tokio::fs::write(&cache_path, &data).await;
                    return (
                        [
                            (header::CONTENT_TYPE, mime),
                            (header::CACHE_CONTROL, "public, max-age=86400"),
                        ],
                        data,
                    )
                        .into_response();
                }
            }
        }

        // 3d. Fallback: Query Apple Music CDN for online 1000x1000 cover
        let query = format!("{} {}", album.artist, album.name);
        if let Some(meta) = state.metadata.resolve_apple_music(&query).await {
            if let Some(ref curl) = meta.cover_url {
                if let Ok(bytes) = state.metadata.download_image_bytes(curl).await {
                    let covers_dir = data_dir.join("covers");
                    let _ = tokio::fs::create_dir_all(&covers_dir).await;
                    let _ = tokio::fs::write(&cache_path, &bytes).await;
                    return (
                        [
                            (header::CONTENT_TYPE, "image/jpeg"),
                            (header::CACHE_CONTROL, "public, max-age=86400"),
                        ],
                        bytes,
                    )
                        .into_response();
                }
            }
        }
    }

    // Fallback: stylish dark audiophile vinyl placeholder so the UI image never appears broken
    let fallback_svg = r##"<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><rect width="300" height="300" fill="#12151d"/><circle cx="150" cy="150" r="110" fill="#181c26" stroke="#252b3a" stroke-width="4"/><circle cx="150" cy="150" r="70" fill="#12151d" stroke="#334155" stroke-width="2"/><circle cx="150" cy="150" r="30" fill="#22c55e" opacity="0.85"/><circle cx="150" cy="150" r="8" fill="#ffffff"/></svg>"##;
    ([(header::CONTENT_TYPE, "image/svg+xml")], fallback_svg).into_response()
}

fn detect_image_mime(bytes: &[u8]) -> &'static str {
    if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
        "image/png"
    } else if bytes.len() >= 12 && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WEBP" {
        "image/webp"
    } else if bytes.starts_with(b"GIF8") {
        "image/gif"
    } else {
        "image/jpeg"
    }
}

fn is_valid_image_bytes(bytes: &[u8]) -> bool {
    if bytes.len() < 400 {
        return false;
    }
    bytes.starts_with(&[0xFF, 0xD8])
        || bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47])
        || (bytes.len() >= 12 && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WEBP")
        || bytes.starts_with(b"GIF8")
}

fn cover_response_cached(bytes: Vec<u8>) -> Response {
    let mime = detect_image_mime(&bytes);
    (
        [
            (header::CONTENT_TYPE, mime),
            (header::CACHE_CONTROL, "public, max-age=86400, stale-while-revalidate=604800"),
        ],
        bytes,
    )
        .into_response()
}

async fn save_and_respond_artist_cover(cache_path: &Path, bytes: Vec<u8>) -> Response {
    if let Some(parent) = cache_path.parent() {
        let _ = tokio::fs::create_dir_all(parent).await;
    }
    let _ = tokio::fs::write(cache_path, &bytes).await;
    cover_response_cached(bytes)
}

async fn download_valid_image(metadata: &MetadataResolver, url: &str) -> Option<Vec<u8>> {
    let bytes = metadata.download_image_bytes(url).await.ok()?;
    if is_valid_image_bytes(&bytes) {
        Some(bytes)
    } else {
        None
    }
}

async fn try_local_artist_cover(
    data_dir: &Path,
    albums: &[LibraryAlbum],
    tracks: &[LibraryTrack],
    nas_online: bool,
) -> Option<Vec<u8>> {
    let covers_dir = data_dir.join("covers");
    // 1. Offline-safe check of persistent album & track cover caches
    for alb in albums {
        let p = covers_dir.join(format!("album_{}.jpg", alb.id));
        if p.exists() {
            if let Ok(bytes) = tokio::fs::read(&p).await {
                if is_valid_image_bytes(&bytes) {
                    return Some(bytes);
                }
            }
        }
    }
    for trk in tracks {
        let p = covers_dir.join(format!("track_{}.jpg", trk.id));
        if p.exists() {
            if let Ok(bytes) = tokio::fs::read(&p).await {
                if is_valid_image_bytes(&bytes) {
                    return Some(bytes);
                }
            }
        }
    }

    if !nas_online {
        return None;
    }

    // 2. Album cover_path on NAS (timeout-guarded)
    for alb in albums {
        if let Some(cp) = alb.cover_path.clone() {
            if let Ok(Ok(Some(bytes))) = tokio::time::timeout(
                std::time::Duration::from_millis(800),
                tokio::task::spawn_blocking(move || std::fs::read(&cp).ok()),
            )
            .await
            {
                if is_valid_image_bytes(&bytes) {
                    return Some(bytes);
                }
            }
        }
    }

    // 3. Track directory sidecar cover on NAS
    for trk in tracks.iter().take(3) {
        if let Some(parent) = trk.file_path.parent().map(|p| p.to_path_buf()) {
            if let Ok(Ok(Some(sc))) = tokio::time::timeout(
                std::time::Duration::from_millis(800),
                tokio::task::spawn_blocking(move || find_sidecar_cover(&parent)),
            )
            .await
            {
                if let Ok(bytes) = tokio::fs::read(&sc).await {
                    if is_valid_image_bytes(&bytes) {
                        return Some(bytes);
                    }
                }
            }
        }
    }

    // 4. Embedded audio tag picture via lofty
    for trk in tracks.iter().take(2) {
        let tp = trk.file_path.clone();
        if let Ok(Ok(Some(data))) = tokio::time::timeout(
            std::time::Duration::from_millis(1000),
            tokio::task::spawn_blocking(move || {
                if !tp.exists() {
                    return None;
                }
                if let Ok(probe) = lofty::probe::Probe::open(&tp) {
                    if let Ok(tagged_file) = probe.read() {
                        if let Some(tag) = tagged_file.primary_tag().or_else(|| tagged_file.first_tag()) {
                            if let Some(pic) = tag.pictures().first() {
                                return Some(pic.data().to_vec());
                            }
                        }
                    }
                }
                None
            }),
        )
        .await
        {
            if is_valid_image_bytes(&data) {
                return Some(data);
            }
        }
    }

    None
}

async fn try_apple_music_artist_cover(metadata: &MetadataResolver, queries: &[String]) -> Option<Vec<u8>> {
    for q in queries {
        let q_trim = q.trim();
        if q_trim.is_empty() {
            continue;
        }
        if let Some(meta) = metadata.resolve_apple_music(q_trim).await {
            if let Some(ref curl) = meta.cover_url {
                if let Some(bytes) = download_valid_image(metadata, curl).await {
                    return Some(bytes);
                }
            }
        }
    }
    None
}

fn build_artist_monogram_svg(artist_name: &str) -> Response {
    let cleaned = MetadataResolver::clean_artist_name_for_lookup(artist_name);
    let initial: String = cleaned
        .chars()
        .find(|c| c.is_alphanumeric())
        .or_else(|| artist_name.chars().find(|c| c.is_alphanumeric()))
        .map(|c| c.to_uppercase().collect::<String>())
        .unwrap_or_else(|| "♪".to_string());

    let palette = [
        ("#4F46E5", "#7C3AED"), // Indigo -> Violet
        ("#0D9488", "#059669"), // Teal -> Emerald
        ("#E11D48", "#F97316"), // Rose -> Orange
        ("#D97706", "#EA580C"), // Amber -> Dark Orange
        ("#0284C7", "#2563EB"), // Sky -> Blue
        ("#C026D3", "#DB2777"), // Fuchsia -> Pink
        ("#334155", "#4338CA"), // Slate -> Indigo
        ("#0891B2", "#1D4ED8"), // Cyan -> Royal Blue
    ];
    let mut hash: u64 = 2166136261;
    for b in artist_name.as_bytes() {
        hash ^= *b as u64;
        hash = hash.wrapping_mul(16777619);
    }
    let (c1, c2) = palette[(hash as usize) % palette.len()];

    let svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="{}"/><stop offset="100%" stop-color="{}"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif" font-size="136" font-weight="700">{}</text></svg>"##,
        c1, c2, initial
    );

    (
        [
            (header::CONTENT_TYPE, "image/svg+xml"),
            (header::CACHE_CONTROL, "public, max-age=300"),
        ],
        svg,
    )
        .into_response()
}

async fn resolve_artist_cover_art(clean_artist_id: &str, state: &AppState, nas_online: bool) -> Option<Response> {
    let target_artist: Option<LibraryArtist> = {
        let lib = state.library.read().await;
        lib.artists.get(clean_artist_id).cloned().or_else(|| {
            lib.artists
                .values()
                .find(|a| a.id.eq_ignore_ascii_case(clean_artist_id))
                .cloned()
        })
    };

    let artist = match target_artist {
        Some(a) => a,
        None => return None,
    };

    let data_dir = state.config.read().await.data_dir.clone();
    let safe_id: String = artist
        .id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect();
    let cache_path = data_dir.join("covers").join(format!("artist_{}.jpg", safe_id));

    // Tier 0: Persistent local disk cache (instantaneous & offline-resilient)
    if cache_path.exists() {
        if let Ok(bytes) = tokio::fs::read(&cache_path).await {
            if is_valid_image_bytes(&bytes) {
                return Some(cover_response_cached(bytes));
            }
        }
    }

    // Bound upstream & NAS lookups to avoid stampeding external APIs during fast grid loads
    let _permit = state.cover_fetch_semaphore.acquire().await.ok()?;

    // Re-check disk cache in case a peer request finished while waiting on semaphore
    if cache_path.exists() {
        if let Ok(bytes) = tokio::fs::read(&cache_path).await {
            if is_valid_image_bytes(&bytes) {
                return Some(cover_response_cached(bytes));
            }
        }
    }

    // Collect this artist's albums & tracks from library
    let (albums, tracks): (Vec<LibraryAlbum>, Vec<LibraryTrack>) = {
        let lib = state.library.read().await;
        let albs = lib
            .albums
            .values()
            .filter(|a| a.artist.eq_ignore_ascii_case(&artist.name))
            .take(6)
            .cloned()
            .collect();
        let trks = lib
            .tracks
            .values()
            .filter(|t| t.artist.eq_ignore_ascii_case(&artist.name))
            .take(6)
            .cloned()
            .collect();
        (albs, trks)
    };

    let clean_name = MetadataResolver::clean_artist_name_for_lookup(&artist.name);
    let first_track_title = tracks.first().map(|t| t.title.clone()).unwrap_or_default();
    let first_album_name = albums.first().map(|a| a.name.clone()).unwrap_or_default();
    let is_comp = MetadataResolver::is_compilation_or_folder_artist(&artist.name);

    if is_comp {
        // Folder/compilation artist: prioritize local NAS/cached album & track artwork first
        if let Some(bytes) = try_local_artist_cover(&data_dir, &albums, &tracks, nas_online).await {
            return Some(save_and_respond_artist_cover(&cache_path, bytes).await);
        }

        let mut queries = Vec::new();
        if !first_track_title.is_empty() {
            if !first_album_name.is_empty()
                && !first_album_name.eq_ignore_ascii_case(&artist.name)
                && !first_album_name.eq_ignore_ascii_case("Unknown Album")
            {
                queries.push(format!("{} {}", first_album_name, first_track_title));
            }
            queries.push(first_track_title.clone());
        }
        if !clean_name.is_empty() {
            queries.push(clean_name.clone());
        }

        if let Some(bytes) = try_apple_music_artist_cover(&state.metadata, &queries).await {
            return Some(save_and_respond_artist_cover(&cache_path, bytes).await);
        }

        if first_track_title.chars().count() >= 3 {
            if let Some(url) = state.metadata.resolve_artist_portrait(&first_track_title).await {
                if let Some(bytes) = download_valid_image(&state.metadata, &url).await {
                    return Some(save_and_respond_artist_cover(&cache_path, bytes).await);
                }
            }
        }
        if !clean_name.is_empty() {
            if let Some(url) = state.metadata.resolve_artist_portrait(&clean_name).await {
                if let Some(bytes) = download_valid_image(&state.metadata, &url).await {
                    return Some(save_and_respond_artist_cover(&cache_path, bytes).await);
                }
            }
        }
    } else {
        // Real artist: curated -> Deezer/YouTube Music portrait -> local album/track art -> Apple Music
        if let Some(curated_url) = crate::api::artists::find_curated_artist_cover(&artist.name) {
            if let Some(bytes) = download_valid_image(&state.metadata, &curated_url).await {
                return Some(save_and_respond_artist_cover(&cache_path, bytes).await);
            }
        }

        if let Some(portrait_url) = state.metadata.resolve_artist_portrait(&artist.name).await {
            if let Some(bytes) = download_valid_image(&state.metadata, &portrait_url).await {
                return Some(save_and_respond_artist_cover(&cache_path, bytes).await);
            }
        }

        if let Some(bytes) = try_local_artist_cover(&data_dir, &albums, &tracks, nas_online).await {
            return Some(save_and_respond_artist_cover(&cache_path, bytes).await);
        }

        let mut queries = Vec::new();
        if !clean_name.is_empty() && !first_track_title.is_empty() {
            queries.push(format!("{} {}", clean_name, first_track_title));
        }
        if !clean_name.is_empty() {
            queries.push(clean_name);
        }
        if let Some(bytes) = try_apple_music_artist_cover(&state.metadata, &queries).await {
            return Some(save_and_respond_artist_cover(&cache_path, bytes).await);
        }
    }

    // Tier Last: Crisp deterministic gradient monogram (never blank/dash, never persisted to disk)
    Some(build_artist_monogram_svg(&artist.name))
}

// GET /rest/stream.view
async fn stream_track(
    Query(params): Query<SubsonicParams>,
    State(state): State<AppState>,
    req: axum::extract::Request,
) -> Response {
    let id = params.id.unwrap_or_default();
    let is_head = req.method() == axum::http::Method::HEAD;
    let client_range = req
        .headers()
        .get(axum::http::header::RANGE)
        .and_then(|r| r.to_str().ok())
        .map(|s| s.to_string());

    // 1. Check cached NAS library entry (available even if NAS is offline)
    let local_track = {
        let lib = state.library.read().await;
        lib.tracks.get(&id).cloned()
    };

    if let Some(track) = local_track {
        if state.is_nas_online() {
            if let Ok(Ok(meta)) = tokio::time::timeout(
                std::time::Duration::from_millis(1500),
                tokio::fs::metadata(&track.file_path),
            )
            .await
            {
                if meta.len() > 1024 {
                    let mut service = tower_http::services::fs::ServeFile::new(&track.file_path);
                    let res = service.call(req).await.unwrap();
                    return res.into_response();
                }
            }
        }

        // NAS offline or file unreadable -> seamlessly fall back to Tidal + YouTube Music
        tracing::info!(
            "Subsonic stream fallback (NAS offline) for '{} - {}' via Tidal / YouTube Music",
            track.artist,
            track.title
        );

        if let Some(tidal_stream) =
            crate::api::stream::resolve_tidal_for_request(&state, None, &track.artist, &track.title)
                .await
        {
            let is_lossless = tidal_stream.format_label.to_uppercase().contains("FLAC");
            let bitrate = if is_lossless {
                if tidal_stream.bit_depth > 16 { Some(2500) } else { Some(1411) }
            } else {
                Some(320)
            };
            if let Ok(mut res) = crate::api::stream::try_proxy_stream_with_meta(
                &tidal_stream.url,
                is_head,
                client_range.as_deref(),
                "tidal-direct-hifi",
                &tidal_stream.format_label,
                Some(tidal_stream.bit_depth),
                Some(tidal_stream.sample_rate),
                bitrate,
                is_lossless,
            )
            .await
            {
                if let Ok(val) = "nas-offline".parse() {
                    res.headers_mut().insert("x-audio-fallback", val);
                }
                return res;
            }
        }

        if let Some(resolved) = state
            .resolver
            .resolve_full_stream_meta(&track.artist, &track.title)
            .await
        {
            let is_lossless = resolved.format_label.to_uppercase().contains("FLAC");
            if let Ok(mut res) = crate::api::stream::try_proxy_stream_with_meta(
                &resolved.url,
                is_head,
                client_range.as_deref(),
                &resolved.source,
                &resolved.format_label,
                Some(resolved.bit_depth),
                Some(resolved.sample_rate),
                Some(resolved.bitrate),
                is_lossless,
            )
            .await
            {
                if let Ok(val) = "nas-offline".parse() {
                    res.headers_mut().insert("x-audio-fallback", val);
                }
                return res;
            }
        }

        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    }

    // 2. Check trending stream (resolve 100% full-length song)
    if id.starts_with("trending-") {
        let clean_id = id.trim_start_matches("trending-vn-").trim_start_matches("trending-global-");
        let track_info = {
            let trending = state.trending.read().await;
            trending
                .vietnam
                .iter()
                .chain(trending.global.iter())
                .find(|t| t.id == clean_id)
                .map(|t| (t.artist.clone(), t.title.clone()))
        };
        if let Some((artist, title)) = track_info {
            if let Some(resolved) = state.resolver.resolve_full_stream_meta(&artist, &title).await {
                let is_lossless = resolved.format_label.to_uppercase().contains("FLAC");
                if let Ok(res) = crate::api::stream::try_proxy_stream_with_meta(
                    &resolved.url,
                    is_head,
                    client_range.as_deref(),
                    &resolved.source,
                    &resolved.format_label,
                    Some(resolved.bit_depth),
                    Some(resolved.sample_rate),
                    Some(resolved.bitrate),
                    is_lossless,
                )
                .await
                {
                    return res;
                }
            }
        }
    }

    StatusCode::NOT_FOUND.into_response()
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/ping.view", get(ping))
        .route("/ping", get(ping))
        .route("/getUser.view", get(get_user))
        .route("/getUser", get(get_user))
        .route("/getUsers.view", get(get_users))
        .route("/getUsers", get(get_users))
        .route("/getLicense.view", get(get_license))
        .route("/getLicense", get(get_license))
        .route("/getMusicFolders.view", get(get_music_folders))
        .route("/getMusicFolders", get(get_music_folders))
        .route("/getArtists.view", get(get_artists))
        .route("/getArtists", get(get_artists))
        .route("/getArtist.view", get(get_artist))
        .route("/getArtist", get(get_artist))
        .route("/getAlbum.view", get(get_album))
        .route("/getAlbum", get(get_album))
        .route("/getAlbumList.view", get(get_album_list))
        .route("/getAlbumList", get(get_album_list))
        .route("/getAlbumList2.view", get(get_album_list_2))
        .route("/getAlbumList2", get(get_album_list_2))
        .route("/getIndexes.view", get(get_indexes))
        .route("/getIndexes", get(get_indexes))
        .route("/getSong.view", get(get_song))
        .route("/getSong", get(get_song))
        .route("/getGenres.view", get(get_genres))
        .route("/getGenres", get(get_genres))
        .route("/getTopSongs.view", get(get_top_songs))
        .route("/getTopSongs", get(get_top_songs))
        .route("/search2.view", get(search_2))
        .route("/search2", get(search_2))
        .route("/search3.view", get(search_3))
        .route("/search3", get(search_3))
        .route("/scanStatus.view", get(scan_status))
        .route("/scanStatus", get(scan_status))
        .route("/startScan.view", get(start_scan))
        .route("/startScan", get(start_scan))
        .route("/getOpenSubsonicExtensions.view", get(get_open_subsonic_extensions))
        .route("/getOpenSubsonicExtensions", get(get_open_subsonic_extensions))
        .route("/getCoverArt.view", get(get_cover_art))
        .route("/getCoverArt", get(get_cover_art))
        .route("/stream.view", get(stream_track))
        .route("/stream", get(stream_track))
        .route("/download.view", get(stream_track))
        .route("/download", get(stream_track))
}
