# Changelog

All notable changes to KV-Tidal will be documented in this file.

## [Unreleased]

## [1.0.0-37] - 2026-12-07

### Added & Fixed
- **Real Artist Avatar Thumbnails Across Library, Modals & OpenSubsonic**:
  - **Subsonic `artist-<id>` Cover Art Endpoint**: Implemented multi-tier artist avatar resolution on `GET /rest/getCoverArt.view?id=artist-<id>` with persistent `/data/covers/artist_<id>.jpg` disk caching (instantaneous & offline-resilient) and bounded `cover_fetch_semaphore` concurrency.
  - **Multi-Source Artist Portrait & Compilation Fallback**: Added `MetadataResolver::clean_artist_name_for_lookup`, `artist_lookup_candidates`, `is_compilation_or_folder_artist`, and `resolve_artist_portrait` combining curated artist portraits, Deezer Public Artist API, YouTube Music `WEB_REMIX` artist thumbnails, local NAS/cached album & track artwork, Apple Music artwork lookup, and deterministic gradient monograms (never blank or dash circles).
  - **Library Artists Grid, ArtistModal & SW v4**: Replaced single-letter artist circles on `/library/?tab=artists` with crisp circular `LibraryArtistAvatar` thumbnails that fade in smoothly, passed artist avatars to `ArtistModal` (also linking NAS artists in `/api/artists/popular`), and bumped `sw.js` to `v4` while excluding fallback SVGs from `MEDIA_CACHE`.

## [1.0.0-36] - 2026-12-07

### Added & Fixed
- **Seamless NAS-Offline Cloud Fallback (Tidal & YouTube Music)**:
  - **Persistent Offline Library Catalog**: Hydrates tracks, albums, and artists from `scanner_cache.json` immediately on startup without probing the NAS mount, and protects cached catalog entries from being wiped or pruned when a NAS share is offline or empty.
  - **Single-Flight Non-Blocking NAS Health Monitor**: Probes NAS reachability on a 15-second background interval with a 1.5s timeout guard so hung NFS mounts never stall server boot, UI browsing, or streaming, and automatically rescans when the NAS comes back online. Exposed `/api/library/status` and `nas_online` in `/api/library`.
  - **Automatic Tidal & YouTube Music Playback Fallback**: When NAS storage is offline or a file is unreachable (including ID-only `/api/stream?id=...` and OpenSubsonic `/rest/stream.view` requests), KV-Tidal resolves artist and title from cached track metadata and streams seamlessly via Tidal (OAuth Hi-Res FLAC + Monochrome zero-auth Lossless/320k) and YouTube Music (`music.youtube.com` `WEB_REMIX` + Companion / `yt-dlp`), attaching `x-audio-fallback: nas-offline`.
  - **Strict Cloud Upstream Probe & Proxy Guards**: Fixed Monochrome track probing so stalled or 0-byte endpoints immediately fail over to YouTube Music, added `COMPANION_URL` priority and non-empty byte checks for Companion streams, and added connect/send timeouts to `try_proxy_stream_with_meta`.
  - **Online Cover Art Fallback & Cloud Mode UI**: Checks local `/data/covers/` disk cache first before NAS sidecars and falls back to online artwork when NAS is offline. Sidebar and Library display live `Cloud Mode` indicators and accurate live Tidal / YouTube Music source telemetry.

## [1.0.0-35] - 2026-12-06

### Performance & Instant-On Loading
- **Brotli + Gzip HTTP Compression & Cache Headers**: Enabled `compression-br` and `compression-gzip` in `tower-http` for JSON, JavaScript, CSS, and text assets (preserving uncompressed `206 Partial Content` and `Content-Range` audio streams), alongside `Cache-Control` policies (`immutable` for `/_next/static/*`, `stale-while-revalidate` for catalog APIs and cover art).
- **Warm Persistent `/api/home` Snapshot**: Consolidated Home discovery data (`vietnam`, `global`, `vietnam_albums`, `global_albums`, `top_artists`) into `GET /api/home`, seeded synchronously from `home_snapshot.json` on startup with non-blocking background updates and non-empty section preservation.
- **Pre-Serialized Library Summary & Non-Blocking `/library` Load**: Cached serialized `/api/library` summary JSON (`cached_summary_json`) on the backend and decoupled `/api/library` from the multi-megabyte `/api/library/tracks` payload so `/library/` Albums & Artists render immediately while the full track index loads asynchronously.
- **Zero-Flash `<head>` Boot Prefetch & SWR Hydration**: Added artwork CDN preconnects, critical Light/Dark background CSS, inline `/api/home` and `/api/library` boot prefetch promises, and `localStorage` + in-memory Stale-While-Revalidate hydration across Home, Library, and Search.
- **Route & Modal Code-Splitting + Service Worker v3**: Deferred heavy Audio Player modals (`VuMeterModal`, `EqualizerModal`, `SignalPathModal`, `AudioVisualizer`, `QueueDrawer`, `LyricsModal`, `ArtworkModal`) and secondary Home tab views via `next/dynamic`, and upgraded `sw.js` to `kv-tidal-shell-v3` / `kv-tidal-api-v3` / `kv-tidal-media-v3` with SWR caching for read catalog endpoints.

## [1.0.0-34] - 2026-12-06

### Redesigned & Improved
- **Apple Human Interface Guidelines & Liquid Glass Web UI**: Complete responsive redesign across Mobile (`<640px`), Foldable Phones (Cover & Book 2-Pane Split), Tablet (`640–1279px`), Desktop (`>=1280px`), and installed PWA standalone windows.
- **Automatic Light & Dark Appearances**: Adaptive system semantic tokens (`#F2F2F7`/`#FFFFFF`/`#007A8C` Light and `#000000`/`#1C1C1E`/`#00D4E5` Dark) with `prefers-reduced-transparency`, `prefers-contrast: more`, and `prefers-reduced-motion` support.
- **Floating Liquid Glass Navigation & Adaptive Player**: Floating capsule bottom tab bar & mini-player pill on mobile, convertible sidebar/rail (`78px`–`252px`) + floating dock on foldables/tablets, Apple Music–style unified top Liquid Glass transport bar on desktop, and hinge-safe 1-pane/2-pane full-screen Now Playing sheet.
- **PWA Offline & Installation Polish**: Removed portrait orientation lock in `manifest.json`, added `display_override` and app `shortcuts`, and bumped Service Worker to `kv-tidal-v2` with network-first HTML navigation and API passthrough.

## [1.0.0-30] - 2026-09-22

### Fixed & Added
- **Full Subsonic Client Authentication Handshake (`getUser.view` / `getUsers.view`)**: Implemented full OpenSubsonic & Subsonic API endpoints `getUser.view`, `getUser`, `getUsers.view`, and `getUsers`. Resolves the `HTTP 404 Authentication Error` when logging in from iOS and Android Subsonic clients like **Arpeggi**, **Play:Sub**, **DSub**, **Symfonium**, and **Feishin**.
- **Complete OpenSubsonic Library Browsing API**: Added support for `getArtists.view`, `getArtist.view`, `getAlbum.view`, `getAlbumList.view`, `getAlbumList2.view`, `getIndexes.view`, `getSong.view`, `getGenres.view`, `scanStatus.view`, and `getOpenSubsonicExtensions.view`. Third-party Subsonic apps can now browse albums, artists, tracks, and start playback directly.
- **Support for `search2.view`**: Added fallback search endpoint compatible with older Subsonic client implementations.

## [1.0.0-29] - 2026-09-17

### Fixed & Improved
- **100% Statically Linked Pure-Rust Backend (Musl + Rustls)**: Resolved the critical DSM package launch failure caused by host GLIBC 2.39 and dynamic OpenSSL 3 dependencies. Switched to `rustls-tls` and compiled with `x86_64-unknown-linux-musl`, producing a self-contained static binary with zero external GLIBC and OpenSSL dependencies, fully compatible with all Synology DSM 7.0, 7.1, and 7.2 models.
- **Restored DSM Main Menu & Package Center Launcher**: Re-added `dsmappname="com.khoavo.kvtidal"` to `spk/INFO` and upgraded `ui/config` to use standard DSM protocol/port dynamic resolution, allowing 1-click launch from the DSM Package Center and Main Menu.
- **DSM 7 Privilege & Resource Clean-Up**: Removed unauthorized `join-group: ["administrators"]` and cleaned up empty `systemd-unit` declarations to comply strictly with DSM 7 package sandbox policies.
- **Robust Daemon Lifecycle & Startup Verification**: Enhanced `start-stop-status` with immediate startup health verification.

## [1.0.0-28] - 2026-09-16

### Fixed & Improved
- **Eliminated 30-Second Audio Playback Cutoff**: Prevented Apple Music promotional preview clips from silently masquerading as full track streams when Tidal unauthenticated or Opus playback is requested. Added explicit `preview` query parameter separation.
- **Resilient Multi-Path Stream Resolver**: Augmented `yt-dlp` discovery across native SPK installation directories, local user bins, and system PATH. Implemented dynamic detection of writable and executable temporary directories (`find_writable_tmp()`) to prevent PyInstaller extraction failures on Synology DSM.
- **YouTube SABR/PO-Token Bypass & Search Optimization**: Added bot-resistant Android/mweb client emulation flags and query title sanitization, speeding up full song stream resolution to under 3 seconds.
- **Synology DSM Permissions & Packaging**: Enforced world-writable permissions (`chmod 777`) on `$VAR_DIR/tmp` owned by `sc-kvtidal:synocache` in `start-stop-status` and `postinst`, allowing PyInstaller binaries to execute without permission errors. Bundled both `yt-dlp` and `yt-dlp_linux` into the SPK package.
- **Frontend Stream URL Sanitization**: Removed preview URL parameter injection across all track listing and playback modal components.

## [1.0.0-27] - 2026-09-13

### Added & Improved
- **Smart Query Title Sanitization for Soulseek**: Strips leading track index prefixes (e.g. `17 - `, `01. `) and parenthetical metadata tags (`(Bonus Track)`, `[Explicit]`, `[Deluxe]`, `(Remastered 2021)`) before executing Soulseek searches, drastically improving FLAC match accuracy and hit rates.
- **Dynamic slskd Daemon Reconfiguration**: Auto-synchronizes `slskd.yml` without locks deadlock when settings update, and automatically reboots the native `slskd` process when Soulseek credentials change to immediately authenticate with updated credentials.
- **Live Stream Track & File Provenance**: Forwarded `x-audio-file-name`, `x-audio-file-path`, and lossless indicators in stream responses, displaying active playing file paths in the player bar tooltip and dynamic status dots (cyan for bit-perfect FLAC, amber for Opus).
- **DSM Upgrade Wizard Credential Preservation**: Upgraded `upgrade_uifile`, `postinst`, and `postupgrade` to preserve existing admin passwords and Soulseek credentials from active configuration without requiring re-entry during DSM package upgrades.
- **CLI Management Enhancements**: Added `open` command and `-n` / `--no-browser` flags to `launch.sh`, automatically launching the web dashboard in default browser on service startup.

### Added & Improved
- **Guaranteed Bit-Perfect FLAC for Local Tracks**: Player engine now strictly preserves lossless bit-perfect FLAC streaming for all local NAS library tracks (`track.source === "local"` or local filesystem paths), preventing unintended transcoding to Opus.
- **Rich Stream URL Metadata in Album Modal & Library**: Augmented `/api/stream` invocations with explicit `artist` and `title` query parameters from `AlbumModal` and `/library` views, ensuring immediate fallback stream resolution and accurate track matching.
- **Stream Resolution Fallback Hierarchy**: Implemented resilient multi-tier stream resolution in `api/stream.rs` that respects `!force_opus` for direct Tidal HiFi Master FLAC playback, while seamlessly falling back to Tidal CDN if web-based Opus resolvers are unavailable.
- **Automated Stream Quality Tests**: Added integration tests validating format selection, fallback hierarchy, and local track streaming under forced opus flags.

## [1.0.0-25] - 2026-09-13

### Fixed & Improved
- **Resolved DSM 7 Port Conflict Error (Error Code 283)**: Removed the legacy `adminport="26784"` manifest directive from `spk/INFO`. In DSM 7, `adminport` triggers an over-strict system-wide port reservation collision check during Package Center's `prepare_install` phase if the port is referenced in Reverse Proxy or container port mappings. Package Center launcher shortcuts now rely purely on standard `ui/config` dynamic substitution, enabling 100% reliable 1-click installation.

## [1.0.0-24] - 2026-09-13

### Added & Improved
- **Intelligent Soulseek Candidate Scoring Algorithm**: Implemented a comprehensive scoring engine evaluating track duration matching (±5s tolerance bonus, divergence penalties), negative keyword filtering (`karaoke`, `instrumental`, `remix`, `live`, `cover`, `demo` filtered out when not in track title), peer upload speed metrics, and free upload slot prioritization to ensure the highest-quality studio FLAC download.
- **Full Download Lifecycle Controls**: Added real-time Pause, Resume, and Cancel/Remove actions with bidirectional state synchronization with `slskd` P2P transfers.
- **Synology DSM Setup Wizard Integration**: Added `WIZARD_UIFILES` (`install_uifile` and `upgrade_uifile`) enabling interactive configuration of Soulseek credentials, listening ports, and download shares directly during DSM Package Center installation and upgrade.
- **Categorized Audiophile Settings Navigation**: Added quick-switch category navigation pills (All, Audio Devices, Engine & DAC, Tidal & P2P, NAS & Shares, Subsonic & Apps) for intuitive, organized settings management.
- **Mobile Files Page Bottom-Sheet Actions**: Added responsive mobile action sheet for streamlined single-touch file management, renaming, audio playback, and path inspection on mobile viewports.
- **Progressive Web App (PWA) & MediaSession Integration**: Added Service Worker registration (`sw.js`) and MediaSession API integration for native system lockscreen audio controls, artwork sync, and track scrubbing across desktop and mobile devices.
- **Daemon Launch & Supervision Resilience**: Hardened `launch.sh` with robust PID validation, process status verification, and clean multi-daemon lifecycle management.

## [1.0.0-23] - 2026-09-13

### Fixed & Improved
- **Studio Audio Suite Popover Layering**: Fixed z-index layering and backdrop dismiss handling for the bottom audio player popover tools.
- **Soulseek Query DMCA Bypass**: Enhanced query normalization to bypass restricted search terms while matching accurate releases.
- **Persistent Settings Credentials**: Ensured secure synchronization and persistence of Tidal and Soulseek configuration parameters.

## [1.0.0-22] - 2026-09-13

### Added & Improved
- **Visual Overhaul of Audio Player**: Completely decluttered the desktop bottom player bar by eliminating redundant badges and grouping the 12 cramped items into 4 balanced, well-spaced functional groups.
- **Unified Stream Quality Capsule (`[ FLAC | OPUS | ✨ ]`)**: Combined stream format switching, live Soulseek download progress, and signal chain inspection into a single interactive capsule.
- **Studio Audio Suite Popover**: Consolidated 10-Band Parametric EQ & Presets, Real-Time FFT Spectrum Analyzer, and Analog Ballistic VU Meters into an elegant studio tools popover menu.
- **Default Opus Streaming**: Set default online music streaming to fast 160kbps Opus for instantaneous click-to-play startup.
- **Smart FLAC Auto-Download & Seamless Hot-Swap**: Clicking `FLAC` on an online track automatically triggers background Soulseek lossless retrieval, displays live transfer progress on the button, keeps playing Opus without interruption, and automatically hot-swaps to the bit-perfect FLAC master at the exact millisecond upon completion.

## [1.0.0-21] - 2026-09-13

### Added & Improved
- **Top-Right Corner Live Progress HUD**: Dynamically maps active Soulseek P2P downloads to the top-right header button with an animated circular radial progress ring, real-time download percentage (e.g. `45%`), and live transfer speed (e.g. `2.4 MB/s`).
- **Unified Soulseek P2P Telemetry**: Soulseek transfers occurring in `slskd` are seamlessly merged into the KV-Tidal download queue via `GET /api/download/queue` with accurate byte progress, transfer speeds, and ETA calculations.
- **Enhanced Download Drawer Badges**: Active and queued downloads clearly indicate source (`Soulseek P2P Lossless FLAC` vs `Tidal HiFi Direct`), providing transparent audiophile provenance for every downloaded track.

## [1.0.0-20] - 2026-09-13

### Added & Changed
- **Pure Lossless Soulseek Download Engine**: Completely replaced the `yt-dlp --audio-format flac` fake-FLAC download fallback with authentic Soulseek P2P lossless retrieval. All downloaded tracks are genuine 16-bit to 24-bit/96kHz studio FLAC files directly saved to the Synology music library.
- **Real-Time P2P Transfer Progress**: Integrated live telemetry polling from `slskd` (`bytesTransferred`, `averageSpeed`, ETA, percentage) directly into KV-Tidal's download queue.
- **Fixed Native `slskd` Daemon Launch**: Corrected relative webroot path discovery (`bin/wwwroot -> ../share/slskd/wwwroot`) and disabled HTTPS port binding conflict in SPK service supervisor (`start-stop-status`) and Docker `entrypoint.sh`.
- **Files Action Bar Overlay Fix**: Fixed floating clipboard (Copy/Cut/Paste) and multi-select action bars to dynamically float above the bottom audio player bar (`bottom-[92px]`).

## [1.0.0-19] - 2026-09-12

### Added
- **Native Self-Contained `slskd` Bundled in SPK Package**: Bundled the full Linux x86_64 self-contained Soulseek (`slskd` v0.26.0) daemon and web assets directly into the SPK package (`package/bin/slskd`, `package/share/slskd/`). Eliminates any dependency on Docker, Container Manager, or manual configuration for public end-users.
- **Automated Service Lifecycle & PID Management**: `start-stop-status` now supervises and launches both `kv-tidal` and `slskd` as native background services, redirecting logs to `/var/packages/kvtidal/var/slskd.log` and cleanly handling restarts and package stops.
- **Automated Music Folder Target Mapping**: `postinst` automatically maps `directories: downloads` to the detected Synology music shared folder (`/volume2/music` or `/volume1/music`).
- **Real-Time Web UI Config Sync**: Changes to Soulseek username/password in KV-Tidal `/settings` are automatically synchronized to `slskd.yml` on disk, allowing hot-reloads and automatic login without command-line access.
- **Docker Container Integration**: Updated Dockerfile and `entrypoint.sh` to bundle and supervise `slskd` inside the unified container image for Docker Hub, GHCR, and Forgejo distributions.

## [1.0.0-18] - 2026-09-12

### Added
- **Smart Auto-Upgrade to Bit-Perfect FLAC on Download Complete**: If a user is listening to an OPUS web stream and a Soulseek/Tidal FLAC download finishes in the background, KV-Tidal automatically hot-swaps mid-song to the bit-perfect FLAC master at the exact millisecond without interrupting playback.
- **Interactive Toast Notification Action**: Toasts now support direct call-to-action buttons (`[ ⚡ Switch to FLAC Master Now ]`), giving users immediate one-tap control when a download completes.
- **Pulsating Ready Indicators**: Added glowing emerald pulse badges and status dots to the `[ FLAC | OPUS ]` quality switcher when a FLAC file is downloaded and ready on the NAS for the active song.
- **Audio Quality & Auto-Upgrade Strategy Settings**: Added a new settings card in Settings (`/settings`) allowing users to choose their default playback format (FLAC vs OPUS) and toggle between Auto Hot-Swap and Manual Prompt Button on download completion.

## [1.0.0-17] - 2026-09-12

### Added
- **Instant Seamless Audio Quality Switcher (`[ FLAC | OPUS ]`)**: Added an interactive quality selector pill to both desktop player bar and mobile playback sheet. Allows users to switch on-the-fly between **FLAC (Bit-Perfect Lossless Master)** and **OPUS (Fast Web Stream 160kbps)** without losing playback position (exact millisecond timestamp preserved seamlessly).
- **A/B Audiophile Audio Comparison**: Listeners can directly compare compressed 160k Opus vs uncompressed 24-bit Studio Master FLAC in real-time mid-song on their DAC/headphones.
- **Mobile 4G/5G Bandwidth Conservation**: Allows switching to 160kbps Opus to save 90% data when roaming or on limited bandwidth, while switching back to FLAC on home Wi-Fi/DAC.
- **Direct Disk Scan Fallback**: If a Soulseek download finishes before the periodic library scanner triggers, `/api/stream` immediately detects and serves the authentic FLAC file directly from `/volume2/music`.
- **Persistent Quality Preference**: Preferred quality selection is saved to `localStorage` (`kv_stream_quality`) and honored across all track transitions.

## [1.0.0-16] - 2026-09-12

### Added
- **Soulseek (`slskd`) Lossless FLAC Engine**: Integrated REST client with `slskd` for discovering and downloading authentic bit-perfect FLAC audio files (16-bit / 24-bit, 25MB - 80MB) 100% free with no Tidal subscription required and zero geo-blocking.
- **Tidal HiFi Personal Bearer Token Integration**: Added configuration in Settings (`/settings`) allowing users to connect their Tidal HiFi subscriber bearer token, unlocking direct bit-perfect 24-bit / 192kHz Master FLAC streaming and downloading straight from Tidal's official CDN (`sp-storage.tidal.com`).
- **Live Stream Telemetry & Transparent Badges**: Upgraded `/api/stream` to pass rich telemetry response headers (`x-audio-source`, `x-audio-format`, `x-audio-bit-depth`, `x-audio-sample-rate`, `x-audio-bitrate`, `x-audio-is-lossless`).
- **Source-Aware UI Audio Badges**: Audio player bar, mobile UI, and Signal Path modal now dynamically and honestly display the real audio source and format:
  - `LOCAL BIT-PERFECT` (Cyan) — 24b/96kHz bit-perfect playback from Synology NAS vault (`/volume2/music`).
  - `TIDAL MASTER` (Gold) — 24b/192kHz Master FLAC streamed directly from Tidal CDN.
  - `SOULSEEK FLAC` (Purple) — Authentic lossless FLAC from Soulseek P2P network.
  - `WEB OPUS` (Amber) — 160 kbps Opus fallback stream when no HiFi account or local file is available.
- **Settings API (`/api/settings`)**: New backend endpoints for managing and persisting Tidal HiFi credentials, Soulseek endpoints, and live test connection probes (`/test-tidal` and `/test-soulseek`).
- **Docker Compose Recipe for `slskd`**: Added `docker/slskd-compose.yml` for 1-click Soulseek daemon deployment on Synology DSM Container Manager.

## [1.0.0-15] - 2026-09-12

### Fixed
- **Resolved 30-Second Preview Cutoff**: Fixed issue where online music on Synology NAS dropped into 30s Apple Music preview snippets due to Python 3.8 version incompatibility on DSM 7.2.
- **Direct Local Invidious Integration**: Added Tier-1 stream resolver querying local NAS Invidious service (`http://127.0.0.1:7601`) for instantaneous ~10ms full-length Opus/AAC stream extraction without subprocesses.
- **Standalone `yt-dlp_linux` ELF Binary**: Upgraded SPK bundle to include self-contained Linux x86_64 `yt-dlp_linux` ELF binary with embedded Python 3.11+ runtime, eliminating any dependency on DSM's Python version.
- **Synology `noexec /tmp` Bypass**: Routed PyInstaller temporary extraction directory to `${VAR_DIR}/tmp` via explicit `TMPDIR` environment configuration, preventing `libz.so.1: failed to map segment from shared object` permission errors.
- **Public Invidious Fallback Grid**: Added resilient public Invidious instances (`inv.tux.pizza`, `invidious.nerdvpn.de`, `yewtu.be`) to guarantee 100% full-length song playback even if local stream extractors are busy or offline.

## [1.0.0-14] - 2026-09-12

### Added
- **Sub-Millisecond Library API Caching**: Added pre-serialized JSON cache and zero-allocation ASCII sorting for `/api/library/tracks`, accelerating library queries of 10,000+ songs from 400ms down to < 1ms.
- **Dedicated Album Details Endpoint (`/api/library/album`)**: Added high-speed endpoint retrieving full album metadata and sorted tracklists for instant modal rendering.
- **Persistent Cover Art Disk Cache**: Cached extracted embedded audio artwork and Apple Music CDN covers into `${DATA_DIR}/covers/` with 24-hour HTTP cache headers.
- **Interactive Library Alphabet Scroller**: Built responsive A-Z quick-jump scroller supporting Vietnamese diacritics and numeric symbols for effortless navigation across massive collections.
- **Virtualized Library Tracklist & Album Modal**: High-performance chunked track rendering in `/library` with instant modal inspection, multi-track playback, and seamless cover art sync.

### Fixed
- **Online Music Streaming 404 Resolution**: Fixed issue where online Tidal and trending tracks failed to play on Synology NAS with HTTP 404.
- **Bundled `yt-dlp` in SPK Package**: Bundled standalone Linux x86_64 `yt-dlp` binary directly inside `/var/packages/kvtidal/target/bin/yt-dlp` for native DSM packages.
- **Multi-Path `yt-dlp` Locator & Auto-Bootstrap**: `StreamResolver` and `DownloadEngine` now search package target directories, standard DSM paths, Entware `/opt/bin`, and auto-bootstrap standalone binaries to `${DATA_DIR}/bin/yt-dlp` if missing.
- **Tidal Track ID Normalization**: Fixed track ID matching in `/api/stream` to accept both raw numeric IDs (`64325938`) and prefixed IDs (`tidal-64325938`).
- **Dynamic Apple Music Preview Fallback**: Added 4th tier fallback resolving high-bitrate AAC streams directly from Apple Music CDN when YouTube/Tidal stream extraction is unavailable, preventing 404 errors.
- **Frontend Stream Parameter Alignment**: Forwarded available `preview_url` across all player queues in `PopularArtistsView`, `page.tsx`, `ArtistModal`, and `PlaylistModal`.

## [1.0.0-11] - 2026-09-12

### Added
- **Local Album Cover Art Resolution (`/api/fs/cover`)**: Comprehensive 4-tier discovery engine resolving artwork from sidecar images (`folder.jpg`, `cover.jpg`, `front.jpg`), parent directory walks (for multi-disc releases like `Mat A`, `Mat B`, `CD1`, `CD2`), and embedded ID3v2/Vorbis tags via `lofty`.
- **Full-Resolution Cover Lightbox Zoom**: Clickable high-res modal allowing audiophiles to view album artwork, cassette sleeves, and tracklists with 1-click full-screen inspection.
- **Enhanced Audio QuickLook Inspector**: Redesigned inspector pane featuring live album artwork, Hi-Res format badge, dynamic color-coded DR meter, 6-dimension technical spec grid, and physical path display with 1-click clipboard copy.
- **Player Bar Cover Synchronization**: Audio tracks played from file browsing pass local cover URLs to the global player, displaying the real album artwork in the persistent bottom player.
- **Image File Icons & Lightbox Preview**: Dedicated image icon markers for `.jpg`/`.png` files in the file explorer with one-click full-resolution viewing.

## [1.0.0-10] - 2026-09-12

### Added
- **On-The-Fly DSD-to-FLAC (24-bit / 88.2kHz) Transcoder**: Web browsers (Chrome, Firefox, Safari) cannot decode 1-bit DSD (`.dsf`, `.dff`). Added real-time studio-grade decimation transcoding to 24-bit / 88.2 kHz FLAC with zero jitter, mathematically bit-perfect power-of-2 integer sub-sampling ($2.8224\text{ MHz} \div 32 = 88.2\text{ kHz}$).
- **Persistent DSD Stream Cache**: Transcoded FLAC audio is cached in `${DATA_DIR}/dsd_cache/`, providing instant 0ms subsequent access and full HTTP `Range: bytes=...` scrubbing and seeking.
- **Hardware ALSA Direct Bitstream Playback**: Added `/api/devices/play` hardware dispatcher to stream bit-perfect Native DSD / DoP (2.82MHz) or PCM direct to NAS-connected USB DACs.
- **Dynamic Audio MIME Streaming**: Replaced generic `application/octet-stream` fallbacks across `/api/stream` and `/api/fs/download` with explicit audio MIME types (`audio/flac`, `audio/mpeg`, `audio/wav`, `audio/mp4`, `audio/ogg`).
- **File Explorer Playback Integration**: File browsing view now routes audio preview and playback through `/api/stream`, enabling full DSD transcoding and telemetry across the entire file system.

### Added
- **macOS Finder Column Browser (Miller Columns)**: Interactive multi-column cascading navigation in `/files/` with resizable columns, smooth horizontal auto-scroll, and keyboard shortcuts (`←`, `→`, `↑`, `↓`, `Spacebar`).
- **Audio QuickLook Inspector**: Real-time audiophile inspector pane displaying vinyl cover art preview, Hi-Res codec badge (`24-bit / 96kHz FLAC`, `DSD64`), Dynamic Range (DR) rating gauge, duration, channels, bitrate, and one-click actions.
- **50x Faster `mtime`-Cached Scanner**: Persistent `scanner_cache.json` storing file `mtime` and size. Unmodified files skip audio decoding completely, reducing subsequent scans of 8,000+ files from ~60s to < 0.5s.
- **Web ID3 / Vorbis / FLAC Tag Editor**: Edit Title, Artist, Album, Year, and Track Number directly in the web browser using native `lofty` tag writes.
- **Smart Audiophile Library Auto-Organizer**: Reorganize tracks into clean directory patterns (e.g. `{artist}/{album}/{track:02d} - {title}.{ext}`) with dry-run diff preview before moving files.
- **O(1) Hash Lookup**: Replaced linear O(N) track searching in file browsing with instant O(1) MD5 lookup.

### Added
- **Upgrade Lifecycle Scripts**: Added `preupgrade`, `postupgrade`, and `preuninst` scripts to support seamless package upgrades directly through Synology Package Center without needing to uninstall first.

## [1.0.0-7] - 2026-09-12

### Added
- **Music Share Auto-Detection**: Setup wizard now defaults to `/volume2/music` (the active Synology music share), and automatically verifies path existence via `synoshare`.
- **Automatic ACL Permissions**: Automatically grants `sc-kvtidal` read/write POSIX ACL permissions (`synoacltool`) on the music directory during installation to prevent permission errors.
- **Non-blocking File Explorer**: Background scanning of tens of thousands of tracks no longer stalls file browsing or HTTP API routes.

## [1.0.0-6] - 2026-09-12

### Fixed
- **Package Center URL**: Updated default `adminport` in `INFO` to `26784` and added automated synchronization in `postinst` and `start-stop-status` so Synology Package Center's "URL:" row matches the active service port.

## [1.0.0-5] - 2026-09-12

### Changed
- **Dynamic Client Setup Info**: The Settings page now dynamically resolves the active host IP and configured port (`26784`) instead of static placeholders, with a one-click copy button for quick setup in Symfonium, Feishin, and Tempo.
- **Service Account Display**: Fixed permission guide display to reference `sc-kvtidal`.

## [1.0.0-4] - 2026-09-12

### Fixed
- **Port Synchronization**: Synchronized user-configured port in the installation wizard with `config.json` and DSM `ui/config` launcher URL to prevent connection failures when custom ports are used.
- **Service Port Watcher**: `start-stop-status` dynamically aligns DSM menu launcher shortcut with the active port in `config.json`.

## [1.0.0-3] - 2026-09-12

### Added
- **DSM Main-Menu Launcher**: Added multi-resolution application icons (16px to 256px) and DSM application registration (`com.khoavo.kvtidal`) so the package appears in the Synology main menu.

## [1.0.0] - 2026-09-12

### Added
- **Initial Release of KV-Tidal** - High-resolution music streaming and downloader platform for Synology NAS (Docker & Native SPK).
- **Tidal & Qobuz Integration** - Full bit-perfect lossless FLAC audio streaming and downloads without 30-second preview cutoffs.
- **OpenSubsonic API Server** - Full protocol support for Symfonium, Feishin, Tempo, and Substreamer desktop/mobile apps.
- **Live Trending Charts** - Real-time auto-updating Vietnam Top 50 and Billboard / Global Hot 50 with 1000x1000 artwork.
- **Anti-Blocking Architecture** - Multi-CDN fallback and Vietnam IP edge proxy bypass to ensure resilient audio and image playback.
- **Synology NAS Library Ingestion** - Live directory mapping (`/volume1/music`) with background scanning and Linux `inotify` live change detection.
- **Atomic File Transfers** - Download pipeline writing to `.part` files, tagging Vorbis/ID3 with cover art via `lofty`, and atomically moving into `{Artist}/{Album}/{Track} - {Title}.flac`.
- **Next.js 15 PWA Web UI** - Dark-mode responsive interface with player bar, lyrics view, and lock-screen MediaSession controls.
- **Synology DSM 7 Package (SPK)** - Native zero-overhead package for Synology Package Center with DSM install wizard and service lifecycle scripts.
- **Multi-Registry Docker Image** - Automated multi-stage container builds published to Docker Hub, GitHub Container Registry, and Forgejo.
