use crate::api::search_tracker::normalize_diacritics;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResolvedMetadata {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub year: Option<u32>,
    pub track_number: Option<u32>,
    pub cover_url: Option<String>,
    pub preview_url: Option<String>,
}

pub struct MetadataResolver {
    client: reqwest::Client,
}

impl MetadataResolver {
    pub fn new() -> Self {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(8))
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
            .build()
            .unwrap_or_default();
        Self { client }
    }

    /// Resolve 1000x1000 artwork and song info from Apple Music CDN (unblocked in Vietnam)
    pub async fn resolve_apple_music(&self, query: &str) -> Option<ResolvedMetadata> {
        let url = format!(
            "https://itunes.apple.com/search?term={}&entity=song&limit=1",
            urlencoding::encode(query)
        );

        let resp = self.client.get(&url).send().await.ok()?;
        if !resp.status().is_success() {
            return None;
        }

        let json: serde_json::Value = resp.json().await.ok()?;
        let results = json.get("results")?.as_array()?;
        let item = results.first()?;

        let title = item.get("trackName")?.as_str()?.to_string();
        let artist = item.get("artistName")?.as_str()?.to_string();
        let album = item
            .get("collectionName")
            .and_then(|v| v.as_str())
            .unwrap_or(&title)
            .to_string();

        let raw_cover = item.get("artworkUrl100").and_then(|v| v.as_str());
        let cover_url = raw_cover.map(|c| c.replace("100x100bb.jpg", "1000x1000bb.jpg"));

        let preview_url = item
            .get("previewUrl")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        let track_number = item
            .get("trackNumber")
            .and_then(|v| v.as_u64())
            .map(|n| n as u32);

        let year = item
            .get("releaseDate")
            .and_then(|v| v.as_str())
            .and_then(|d| d.get(0..4))
            .and_then(|y| y.parse::<u32>().ok());

        Some(ResolvedMetadata {
            title,
            artist,
            album,
            year,
            track_number,
            cover_url,
            preview_url,
        })
    }

    /// Format Tidal cover UUID into CDN URL
    pub fn format_tidal_cover(uuid: &str, size: u32) -> String {
        let formatted = uuid.replace('-', "/");
        format!("https://resources.tidal.com/images/{}/{}x{}.jpg", formatted, size, size)
    }

    /// Download image bytes for embedding into FLAC Vorbis comments
    pub async fn download_image_bytes(&self, url: &str) -> Result<Vec<u8>, Box<dyn std::error::Error + Send + Sync>> {
        let resp = self.client.get(url).send().await?;
        if !resp.status().is_success() {
            return Err(format!("Failed to download image: HTTP {}", resp.status()).into());
        }
        let bytes = resp.bytes().await?;
        Ok(bytes.to_vec())
    }

    /// Clean NAS folder/tag noise from an artist name before metadata or portrait lookup.
    pub fn clean_artist_name_for_lookup(raw: &str) -> String {
        // 1. Strip bracketed format tags like [WAV], [FLAC], [DSD], [Hi-Res]
        let mut no_brackets = String::with_capacity(raw.len());
        let mut depth = 0usize;
        for ch in raw.chars() {
            match ch {
                '[' => depth += 1,
                ']' => depth = depth.saturating_sub(1),
                _ if depth == 0 => no_brackets.push(ch),
                _ => {}
            }
        }

        // 2. Strip trailing parenthetical format/bit-depth tags like (FLAC), (24bit), (WAV)
        let mut s = collapse_whitespace(&trim_decorative_punct(&no_brackets));
        loop {
            let trimmed = s.trim_end();
            if trimmed.ends_with(')') {
                if let Some(open_idx) = trimmed.rfind('(') {
                    let inner = trimmed[open_idx + 1..trimmed.len() - 1].to_ascii_lowercase();
                    let is_format_tag = inner.contains("flac")
                        || inner.contains("wav")
                        || inner.contains("dsd")
                        || inner.contains("bit")
                        || inner.contains("khz")
                        || inner.contains("hi-res")
                        || inner.contains("hires")
                        || (!inner.is_empty() && inner.chars().all(|c| c.is_ascii_digit()));
                    if is_format_tag {
                        s = collapse_whitespace(&trim_decorative_punct(&trimmed[..open_idx]));
                        continue;
                    }
                }
            }
            break;
        }

        // 3. Strip trailing album-count/release annotations after " - " or " – "
        loop {
            let trimmed = trim_decorative_punct(&s);
            let mut stripped = None;
            for sep in [" - ", " – ", " — "] {
                if let Some(idx) = trimmed.rfind(sep) {
                    let suffix = trim_decorative_punct(&trimmed[idx + sep.len()..]);
                    if is_release_annotation_suffix(suffix) {
                        stripped = Some(collapse_whitespace(&trim_decorative_punct(&trimmed[..idx])));
                        break;
                    }
                }
            }
            match stripped {
                Some(next) if next != s => s = next,
                _ => break,
            }
        }

        collapse_whitespace(&trim_decorative_punct(&s))
    }

    /// Generate ordered lookup candidates for an artist name (cleaned full name,
    /// hyphen-split bilingual/annotated sides, and primary collaboration artist).
    pub fn artist_lookup_candidates(raw: &str) -> Vec<String> {
        let cleaned = Self::clean_artist_name_for_lookup(raw);
        let mut out: Vec<String> = Vec::new();
        let mut seen: HashSet<String> = HashSet::new();

        fn push_cand(out: &mut Vec<String>, seen: &mut HashSet<String>, val: &str) {
            let c = collapse_whitespace(&trim_decorative_punct(val));
            if c.chars().count() >= 2 {
                let key = c.to_lowercase();
                if seen.insert(key) {
                    out.push(c);
                }
            }
        }

        push_cand(&mut out, &mut seen, &cleaned);

        for sep in [" - ", " – ", " — "] {
            if let Some((left, right)) = cleaned.split_once(sep) {
                let left = trim_decorative_punct(left);
                let right = trim_decorative_punct(right);
                push_cand(&mut out, &mut seen, left);
                let starts_with_digit = right.chars().next().map(|c| c.is_ascii_digit()).unwrap_or(false);
                if !right.is_empty() && !starts_with_digit && !is_release_annotation_suffix(right) {
                    push_cand(&mut out, &mut seen, right);
                }
            }
        }

        // Primary collaborator split on the first candidate/left side
        let base_list = out.clone();
        for item in base_list {
            if let Some(primary) = split_primary_collaborator(&item) {
                push_cand(&mut out, &mut seen, primary);
            }
        }

        // Fallback for leading symbol artists like "*NSYNC" -> "NSYNC"
        let star_list = out.clone();
        for item in star_list {
            if item.starts_with('*') {
                push_cand(&mut out, &mut seen, item.trim_start_matches('*'));
            }
        }

        out
    }

    /// Identify folder/collection pseudo-artists that represent genre compilations rather than a solo artist.
    pub fn is_compilation_or_folder_artist(raw: &str) -> bool {
        let cleaned = Self::clean_artist_name_for_lookup(raw);
        let norm = collapse_whitespace(&normalize_diacritics(&cleaned));
        if norm.is_empty() {
            return true;
        }
        if norm.starts_with("nhac ") {
            return true;
        }
        const FOLDER_PATTERNS: &[&str] = &[
            "top jazz",
            "7x 8x",
            "80-90",
            "truoc 75",
            "thanh ca",
            "xuan hai ngoai",
            "giao huong",
            "huyen thoai",
            "boxset",
            "ultimate collection",
            "country greats",
            "various artists",
            "compilation",
            "greatest hits",
            "soundtrack",
            "esoteric",
            "long chi huong van",
            "nhac tq",
            "tuyen chon",
            "lien khuc",
            "nhac khong loi",
            "nhac vang",
            "nhac tre",
            "audiophile",
        ];
        FOLDER_PATTERNS.iter().any(|pat| norm.contains(pat))
    }

    /// Resolve a genuine artist portrait URL via Deezer Artist API with YouTube Music WEB_REMIX fallback.
    pub async fn resolve_artist_portrait(&self, raw_name: &str) -> Option<String> {
        let candidates = Self::artist_lookup_candidates(raw_name);
        for candidate in candidates.into_iter().take(3) {
            if let Some(url) = self.fetch_deezer_artist_photo(&candidate).await {
                return Some(url);
            }
            if let Some(url) = self.fetch_innertube_artist_photo(&candidate).await {
                return Some(url);
            }
        }
        None
    }

    async fn fetch_deezer_artist_photo(&self, candidate: &str) -> Option<String> {
        let url = format!(
            "https://api.deezer.com/search/artist?q={}&limit=5",
            urlencoding::encode(candidate)
        );
        let resp = self
            .client
            .get(&url)
            .timeout(Duration::from_secs(4))
            .send()
            .await
            .ok()?;
        if !resp.status().is_success() {
            return None;
        }
        let json: serde_json::Value = resp.json().await.ok()?;
        let data = json.get("data")?.as_array()?;

        for item in data {
            let item_name = item.get("name").and_then(|v| v.as_str()).unwrap_or("");
            if !artist_names_loosely_match(candidate, item_name) {
                continue;
            }
            for field in ["picture_big", "picture_xl", "picture_medium"] {
                if let Some(pic) = item.get(field).and_then(|v| v.as_str()) {
                    if is_valid_deezer_artist_pic(pic) {
                        return Some(pic.to_string());
                    }
                }
            }
        }
        None
    }

    async fn fetch_innertube_artist_photo(&self, candidate: &str) -> Option<String> {
        let body = serde_json::json!({
            "context": {
                "client": {
                    "clientName": "WEB_REMIX",
                    "clientVersion": "1.20260808.01.00",
                    "hl": "en"
                }
            },
            "query": candidate,
            "params": "EgWKAQIgAWoMEA4QChADEAQQCRAF"
        });

        let resp = self
            .client
            .post("https://music.youtube.com/youtubei/v1/search?prettyPrint=false")
            .timeout(Duration::from_millis(3500))
            .header("Content-Type", "application/json")
            .header("Origin", "https://music.youtube.com")
            .json(&body)
            .send()
            .await
            .ok()?;
        if !resp.status().is_success() {
            return None;
        }
        let json: serde_json::Value = res_json_safe(resp).await?;

        fn find_first_artist_thumb(v: &serde_json::Value, candidate: &str) -> Option<String> {
            match v {
                serde_json::Value::Array(arr) => arr.iter().find_map(|el| find_first_artist_thumb(el, candidate)),
                serde_json::Value::Object(map) => {
                    if let Some(renderer) = map.get("musicResponsiveListItemRenderer") {
                        let rendered_title = renderer
                            .get("flexColumns")
                            .and_then(|fc| fc.as_array())
                            .and_then(|arr| arr.first())
                            .and_then(|c| c.pointer("/musicResponsiveListItemFlexColumnRenderer/text/runs/0/text"))
                            .and_then(|t| t.as_str())
                            .unwrap_or("");
                        if rendered_title.is_empty() || artist_names_loosely_match(candidate, rendered_title) {
                            if let Some(url) = renderer
                                .pointer("/thumbnail/musicThumbnailRenderer/thumbnail/thumbnails")
                                .and_then(|arr| arr.as_array())
                                .and_then(|arr| arr.last())
                                .and_then(|t| t.get("url"))
                                .and_then(|u| u.as_str())
                            {
                                if url.starts_with("http") {
                                    return Some(url.to_string());
                                }
                            }
                        }
                    }
                    map.values().find_map(|el| find_first_artist_thumb(el, candidate))
                }
                _ => None,
            }
        }

        find_first_artist_thumb(&json, candidate).map(|u| {
            if u.contains("googleusercontent.com/") && (u.contains("=w60-h60") || u.contains("=w120-h120")) {
                if let Some((base, _)) = u.split_once('=') {
                    return format!("{}=w544-h544-l90-rj", base);
                }
            }
            u
        })
    }
}

async fn res_json_safe(resp: reqwest::Response) -> Option<serde_json::Value> {
    resp.json().await.ok()
}

fn trim_decorative_punct(s: &str) -> &str {
    s.trim_matches(|c: char| c.is_whitespace() || matches!(c, '-' | '–' | '—' | '_' | '.' | '~' | '•'))
}

fn collapse_whitespace(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn is_release_annotation_suffix(suffix: &str) -> bool {
    let lower = suffix.to_ascii_lowercase();
    if lower.is_empty() {
        return true;
    }
    lower.contains("album")
        || lower.contains("number ones")
        || lower.contains("greatest hits")
        || lower.contains("best of")
        || lower.contains("collection")
        || lower.contains("discography")
        || lower.ends_with("cd")
        || lower.ends_with("cds")
}

fn split_primary_collaborator(s: &str) -> Option<&str> {
    let lower = s.to_ascii_lowercase();
    let seps = [
        " feat. ",
        " feat ",
        " ft. ",
        " ft ",
        " featuring ",
        " with ",
        " vs. ",
        " vs ",
        " & ",
        " × ",
        " x ",
        ",",
    ];
    let mut earliest: Option<usize> = None;
    for sep in seps {
        if let Some(idx) = lower.find(sep) {
            earliest = Some(match earliest {
                Some(prev) => prev.min(idx),
                None => idx,
            });
        }
    }
    earliest.map(|idx| s[..idx].trim())
}

fn norm_alnum(s: &str) -> String {
    normalize_diacritics(s)
        .chars()
        .filter(|c| c.is_alphanumeric())
        .collect()
}

fn artist_names_loosely_match(candidate: &str, found: &str) -> bool {
    let a = norm_alnum(candidate);
    let b = norm_alnum(found);
    if a.is_empty() || b.is_empty() {
        return false;
    }
    if a == b {
        return true;
    }
    let min_len = a.chars().count().min(b.chars().count());
    if min_len >= 3 && (a.contains(&b) || b.contains(&a)) {
        return true;
    }
    let a_first = normalize_diacritics(candidate).split_whitespace().next().unwrap_or("").to_string();
    let b_first = normalize_diacritics(found).split_whitespace().next().unwrap_or("").to_string();
    a_first.chars().count() >= 3 && a_first == b_first
}

fn is_valid_deezer_artist_pic(pic: &str) -> bool {
    pic.starts_with("http")
        && !pic.contains("images/artist//")
        && !pic.contains("d41d8cd98f00b204e9800998ecf8427e")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_clean_artist_name_for_lookup() {
        assert_eq!(MetadataResolver::clean_artist_name_for_lookup(" - NHẠC Country"), "NHẠC Country");
        assert_eq!(
            MetadataResolver::clean_artist_name_for_lookup(" - Yao Si Ting - 25 Album - [WAV]"),
            "Yao Si Ting"
        );
        assert_eq!(
            MetadataResolver::clean_artist_name_for_lookup("- Willie Nelson - 13 Album"),
            "Willie Nelson"
        );
        assert_eq!(
            MetadataResolver::clean_artist_name_for_lookup("- Lưu Đức Hoa - 刘德华"),
            "Lưu Đức Hoa - 刘德华"
        );
        assert_eq!(MetadataResolver::clean_artist_name_for_lookup("- TOP JAZZ --"), "TOP JAZZ");
        assert_eq!(MetadataResolver::clean_artist_name_for_lookup("*NSYNC"), "*NSYNC");
    }

    #[test]
    fn test_artist_lookup_candidates() {
        let c1 = MetadataResolver::artist_lookup_candidates("- Lưu Đức Hoa - 刘德华");
        assert!(c1.contains(&"Lưu Đức Hoa".to_string()));
        assert!(c1.contains(&"刘德华".to_string()));

        let c2 = MetadataResolver::artist_lookup_candidates("Alan Walker & Ava Max");
        assert_eq!(c2, vec!["Alan Walker & Ava Max", "Alan Walker"]);

        let c3 = MetadataResolver::artist_lookup_candidates("14 Casper, Bon Nghiêm, buitruonglinh");
        assert_eq!(c3, vec!["14 Casper, Bon Nghiêm, buitruonglinh", "14 Casper"]);

        let c4 = MetadataResolver::artist_lookup_candidates("*NSYNC");
        assert!(c4.contains(&"*NSYNC".to_string()));
        assert!(c4.contains(&"NSYNC".to_string()));
    }

    #[test]
    fn test_is_compilation_or_folder_artist() {
        assert!(MetadataResolver::is_compilation_or_folder_artist(" - NHẠC Country"));
        assert!(MetadataResolver::is_compilation_or_folder_artist("- TOP JAZZ --"));
        assert!(MetadataResolver::is_compilation_or_folder_artist("- Nhạc THÁNH CA - 10 Album"));
        assert!(MetadataResolver::is_compilation_or_folder_artist("- XUÂN HẢI NGOẠI - 9 Album"));
        assert!(MetadataResolver::is_compilation_or_folder_artist("- ESOTERIC Boxset Symphony -"));
        assert!(!MetadataResolver::is_compilation_or_folder_artist("Adele"));
        assert!(!MetadataResolver::is_compilation_or_folder_artist("- HÀ ANH TUẤN"));
        assert!(!MetadataResolver::is_compilation_or_folder_artist("- Lân Nhã"));
        assert!(!MetadataResolver::is_compilation_or_folder_artist("- Yao Si Ting - 25 Album - [WAV]"));
    }
}
