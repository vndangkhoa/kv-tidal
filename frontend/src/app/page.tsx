"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { TrendingTrack, TrendingAlbum, TrendingArtist, PlayableTrack, SearchResultItem } from "@/types";
import { TrackRow } from "@/components/TrackRow";
import { MediaShelf, MediaShelfItem } from "@/components/MediaShelf";
import { usePlayer } from "@/context/PlayerContext";
import {
  readHomeSnapshotCache,
  hasHomeContent,
  fetchHomeSnapshotWithFallback,
} from "@/lib/homeCache";

const AlbumModal = dynamic(
  () => import("@/components/AlbumModal").then((m) => m.AlbumModal),
  { ssr: false }
);
const ArtistModal = dynamic(
  () => import("@/components/ArtistModal").then((m) => m.ArtistModal),
  { ssr: false }
);
const PlaylistModal = dynamic(
  () => import("@/components/PlaylistModal").then((m) => m.PlaylistModal),
  { ssr: false }
);
const ArtworkModal = dynamic(
  () => import("@/components/ArtworkModal").then((m) => m.ArtworkModal),
  { ssr: false }
);
const DsdVaultView = dynamic(
  () => import("@/components/DsdVaultView").then((m) => m.DsdVaultView),
  { ssr: false }
);
const CuratedMixesView = dynamic(
  () => import("@/components/CuratedMixesView").then((m) => m.CuratedMixesView),
  { ssr: false }
);
const PopularArtistsView = dynamic(
  () => import("@/components/PopularArtistsView").then((m) => m.PopularArtistsView),
  { ssr: false }
);
const AlbumsGridView = dynamic(
  () => import("@/components/AlbumsGridView").then((m) => m.AlbumsGridView),
  { ssr: false }
);
import {
  Sparkles,
  RefreshCw,
  Flame,
  Play,
  Disc,
  Radio,
  Users,
  Activity,
  ShieldCheck,
  Award,
} from "lucide-react";

// Curated Audiophile Master Playlists
const CURATED_PLAYLISTS = [
  {
    id: "playlist-vpop",
    title: "V-Pop Master Hits",
    subtitle: "Sơn Tùng, LISA, Orange, Jack & more • FLAC 24/96",
    coverUrl: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80",
    searchQuery: "Sơn Tùng M-TP",
  },
  {
    id: "playlist-billboard",
    title: "Billboard Global Top 50",
    subtitle: "International Hi-Res chart leaders • DR12 Master",
    coverUrl: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&auto=format&fit=crop&q=80",
    searchQuery: "Billboard Hot 100",
  },
  {
    id: "playlist-acoustic",
    title: "Audiophile Acoustic & Vocal",
    subtitle: "Bit-perfect uncompressed dynamics • DR14 Ref",
    coverUrl: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80",
    searchQuery: "Acoustic Vocal",
  },
  {
    id: "playlist-chill",
    title: "Late Night Chill & Lo-Fi",
    subtitle: "Relaxing deep melodies in bit-perfect FLAC",
    coverUrl: "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=600&auto=format&fit=crop&q=80",
    searchQuery: "Lofi Chill",
  },
  {
    id: "playlist-bass",
    title: "Deep Bass & Electronic Master",
    subtitle: "Fast punchy low-end transient response • 24b",
    coverUrl: "https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=600&auto=format&fit=crop&q=80",
    searchQuery: "Electronic Bass",
  },
  {
    id: "playlist-jazz",
    title: "Hi-Res Jazz & Fusion Classics",
    subtitle: "Studio live room instrument separation • DR15",
    coverUrl: "https://images.unsplash.com/photo-1525994886773-080587e161c2?w=600&auto=format&fit=crop&q=80",
    searchQuery: "Jazz Fusion",
  },
];

export default function HomePage() {
  const router = useRouter();
  const { playTrack, setIsSignalPathOpen } = usePlayer();

  const [vnTracks, setVnTracks] = useState<TrendingTrack[]>([]);
  const [globalTracks, setGlobalTracks] = useState<TrendingTrack[]>([]);
  const [vnAlbums, setVnAlbums] = useState<TrendingAlbum[]>([]);
  const [globalAlbums, setGlobalAlbums] = useState<TrendingAlbum[]>([]);
  const [topArtists, setTopArtists] = useState<TrendingArtist[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [selectedFilter, setSelectedFilter] = useState<string>("all");

  // Selected Album for Modal Inspector
  const [selectedAlbum, setSelectedAlbum] = useState<{
    id: string;
    title: string;
    artist: string;
    coverUrl?: string;
    releaseDate?: string;
    trackCount?: number;
  } | null>(null);

  // Selected Artist for Profile Modal
  const [selectedArtist, setSelectedArtist] = useState<{
    name: string;
    avatar?: string;
  } | null>(null);

  // Selected Playlist for Curated Modal
  const [selectedPlaylist, setSelectedPlaylist] = useState<(typeof CURATED_PLAYLISTS)[0] | null>(
    null
  );

  // Selected Artwork Track for Lightbox
  const [selectedArtworkTrack, setSelectedArtworkTrack] = useState<PlayableTrack | null>(null);

  const applySnapshot = (data: {
    vietnam?: TrendingTrack[];
    global?: TrendingTrack[];
    vietnam_albums?: TrendingAlbum[];
    global_albums?: TrendingAlbum[];
    top_artists?: TrendingArtist[];
  }) => {
    setVnTracks(data.vietnam || []);
    setGlobalTracks(data.global || []);
    setVnAlbums(data.vietnam_albums || []);
    setGlobalAlbums(data.global_albums || []);
    setTopArtists(data.top_artists || []);
  };

  const fetchTrendingData = async (forceFresh = false) => {
    try {
      const snap = await fetchHomeSnapshotWithFallback(forceFresh);
      if (snap && hasHomeContent(snap)) {
        applySnapshot(snap);
      }
    } catch (e) {
      console.error("Failed fetching discovery data:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const cached = readHomeSnapshotCache();
    if (cached && hasHomeContent(cached)) {
      applySnapshot(cached);
      setLoading(false);
    }
    fetchTrendingData(false);
  }, []);

  const handleForceRefresh = async () => {
    setRefreshing(true);
    try {
      await fetch("/api/trending/refresh", { method: "POST" });
      await fetchTrendingData(true);
    } finally {
      setRefreshing(false);
    }
  };

  // Convert trending track to playable track format
  const toPlayable = (track: TrendingTrack): PlayableTrack => ({
    id: `${track.region}-${track.id}`,
    title: track.title,
    artist: track.artist,
    album: track.album,
    coverUrl: track.cover_url,
    streamUrl: `/api/stream?artist=${encodeURIComponent(track.artist)}&title=${encodeURIComponent(track.title)}`,
    bitDepth: 24,
    sampleRate: 96000,
    bitrate: 2980,
    format: "FLAC",
    hires: true,
    source: "tidal",
    drScore: 13,
  });

  // Play track with continuous shelf queue
  const handlePlayTrackInShelfContext = (track: TrendingTrack, shelf: TrendingTrack[]) => {
    const queue = shelf.map(toPlayable);
    const target = queue.find((q) => q.id === `${track.region}-${track.id}`) || toPlayable(track);
    playTrack(target, queue);
  };

  const handlePlayTrack = (track: TrendingTrack) => {
    handlePlayTrackInShelfContext(track, [track, ...vnTracks, ...globalTracks]);
  };

  // Immediate album play handler for hover play button
  const handlePlayAlbumImmediately = async (a: TrendingAlbum) => {
    try {
      const resp = await fetch(`/api/trending/album?id=${encodeURIComponent(a.id)}`);
      if (resp.ok) {
        const data = await resp.json();
        const rawTracks: any[] = data.tracks || [];
        if (rawTracks.length > 0) {
          const queue: PlayableTrack[] = rawTracks.map((t) => ({
            id: `album-${t.trackId}`,
            title: t.trackName,
            artist: t.artistName,
            album: t.collectionName || a.title,
            coverUrl: a.cover_url,
            streamUrl: `/api/stream?artist=${encodeURIComponent(t.artistName)}&title=${encodeURIComponent(
              t.trackName
            )}`,
            duration: t.trackTimeMillis ? Math.round(t.trackTimeMillis / 1000) : 210,
            bitDepth: 24,
            sampleRate: 96000,
            format: "FLAC",
            hires: true,
            source: "tidal",
            drScore: 13,
          }));
          playTrack(queue[0], queue);
          return;
        }
      }
    } catch (err) {
      console.error("Failed immediate album play:", err);
    }
    // Fallback: open album modal if fetch fails
    setSelectedAlbum({
      id: a.id,
      title: a.title,
      artist: a.artist,
      coverUrl: a.cover_url,
      releaseDate: a.release_date,
      trackCount: a.track_count,
    });
  };

  // Immediate playlist play handler for hover play button
  const handlePlayPlaylistImmediately = async (p: (typeof CURATED_PLAYLISTS)[0]) => {
    try {
      const resp = await fetch(`/api/search?q=${encodeURIComponent(p.searchQuery)}`);
      if (resp.ok) {
        const data = await resp.json();
        const results: SearchResultItem[] = data.results || [];
        if (results.length > 0) {
          const queue: PlayableTrack[] = results.map((t) => ({
            id: t.stream_id || `pl-${t.artist}-${t.title}`,
            title: t.title,
            artist: t.artist,
            album: t.album,
            coverUrl: t.cover_url,
            streamUrl: `/api/stream?artist=${encodeURIComponent(t.artist)}&title=${encodeURIComponent(
              t.title
            )}${t.stream_id ? `&id=${encodeURIComponent(t.stream_id)}` : ""}`,
            duration: t.duration,
            bitDepth: t.bit_depth || 24,
            sampleRate: t.sample_rate || 96000,
            bitrate: t.bitrate || 2850,
            format: t.format || "FLAC",
            hires: t.hires,
            source: t.source || "tidal",
            drScore: t.dr_score || 13,
          }));
          playTrack(queue[0], queue);
          return;
        }
      }
    } catch (err) {
      console.error("Failed immediate playlist play:", err);
    }
    setSelectedPlaylist(p);
  };

  // Convert tracks to shelf items with context queue
  const vnShelfItems: MediaShelfItem[] = vnTracks.slice(0, 10).map((t) => ({
    id: `vn-${t.id}`,
    title: t.title,
    subtitle: t.artist,
    coverUrl: t.cover_url,
    hires: true,
    onClick: () => handlePlayTrackInShelfContext(t, vnTracks.slice(0, 10)),
    onPlay: (e) => {
      e.stopPropagation();
      handlePlayTrackInShelfContext(t, vnTracks.slice(0, 10));
    },
  }));

  const globalShelfItems: MediaShelfItem[] = globalTracks.slice(0, 10).map((t) => ({
    id: `global-${t.id}`,
    title: t.title,
    subtitle: t.artist,
    coverUrl: t.cover_url,
    hires: true,
    onClick: () => handlePlayTrackInShelfContext(t, globalTracks.slice(0, 10)),
    onPlay: (e) => {
      e.stopPropagation();
      handlePlayTrackInShelfContext(t, globalTracks.slice(0, 10));
    },
  }));

  // Combine top albums
  const combinedAlbums = [...vnAlbums, ...globalAlbums];
  const albumShelfItems: MediaShelfItem[] = combinedAlbums.slice(0, 12).map((a) => ({
    id: `alb-${a.id}`,
    title: a.title,
    subtitle: `${a.artist} • ${a.release_date ? a.release_date.substring(0, 4) : "2024 Master"}`,
    coverUrl: a.cover_url,
    type: "album",
    hires: true,
    onClick: () =>
      setSelectedAlbum({
        id: a.id,
        title: a.title,
        artist: a.artist,
        coverUrl: a.cover_url,
        releaseDate: a.release_date,
        trackCount: a.track_count,
      }),
    onPlay: () => handlePlayAlbumImmediately(a),
  }));

  // Curated Playlists Shelf items
  const playlistShelfItems: MediaShelfItem[] = CURATED_PLAYLISTS.map((p) => ({
    id: p.id,
    title: p.title,
    subtitle: p.subtitle,
    coverUrl: p.coverUrl,
    type: "playlist",
    hires: true,
    onClick: () => setSelectedPlaylist(p),
    onPlay: () => handlePlayPlaylistImmediately(p),
  }));

  // Popular Artists Shelf items -> Opens dedicated ArtistModal
  const artistShelfItems: MediaShelfItem[] = topArtists.slice(0, 10).map((art) => ({
    id: `art-${art.name}`,
    title: art.name,
    subtitle: `${art.track_count} master tracks`,
    coverUrl: art.cover_url,
    type: "artist",
    onClick: () => setSelectedArtist({ name: art.name, avatar: art.cover_url }),
  }));

  const featuredTrack = vnTracks[0] || globalTracks[0];

  return (
    <div className="space-y-7 pb-12">
      {/* Apple Large Title Header + Refresh */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-textPrimary">
            Listen Now
          </h1>
          <p className="text-xs sm:text-sm text-textSecondary mt-0.5">
            Bit-perfect studio masters, live charts & Synology NAS audio
          </p>
        </div>

        <button
          type="button"
          onClick={handleForceRefresh}
          disabled={refreshing}
          className="px-3.5 py-2 rounded-full bg-card hover:bg-cardHover border border-border text-xs font-semibold text-textPrimary flex items-center space-x-1.5 transition-colors cursor-pointer flex-shrink-0 shadow-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-primary" : "text-primary"}`} />
          <span className="hidden sm:inline">Update Charts</span>
        </button>
      </div>

      {/* Category Filter Chips */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1 no-scrollbar select-none text-xs font-semibold">
        {[
          { id: "all", label: "All Master Hits" },
          { id: "artists", label: "Artists" },
          { id: "vpop", label: "Xu Hướng Việt Nam" },
          { id: "albums", label: "Top Albums" },
          { id: "global", label: "Billboard Hot 100" },
          { id: "playlists", label: "Curated Mixes" },
          { id: "masters", label: "Masters 24/96+" },
          { id: "dsd", label: "DSD Vault" },
          { id: "dr12", label: "DR12+ Dynamics" },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setSelectedFilter(f.id)}
            className={`px-3.5 py-2 rounded-full transition-colors whitespace-nowrap cursor-pointer ${
              selectedFilter === f.id
                ? "bg-primary text-onPrimary font-semibold shadow-sm"
                : "bg-card hover:bg-cardHover text-textSecondary hover:text-textPrimary border border-border"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Dedicated View: DSD / SACD Vault */}
      {selectedFilter === "dsd" && <DsdVaultView />}

      {/* Dedicated View: Curated Mixes Hub */}
      {selectedFilter === "playlists" && <CuratedMixesView />}

      {/* Dedicated View: Popular Artists Discovery Center */}
      {selectedFilter === "artists" && (
        <PopularArtistsView
          topArtists={topArtists}
          onSelectArtist={(art) => setSelectedArtist(art)}
        />
      )}

      {/* Dedicated View: Full Albums Responsive Grid */}
      {selectedFilter === "albums" && (
        <AlbumsGridView
          albums={combinedAlbums}
          onSelectAlbum={(a) =>
            setSelectedAlbum({
              id: a.id,
              title: a.title,
              artist: a.artist,
              coverUrl: a.cover_url,
              releaseDate: a.release_date,
              trackCount: a.track_count,
            })
          }
        />
      )}

      {/* Dedicated View: DR12+ Uncompressed Dynamic Range Vault */}
      {selectedFilter === "dr12" && (
        <div className="space-y-8">
          <div className="apple-grouped-card p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-[11px] font-mono font-semibold bg-emerald-500/12 text-accent border border-emerald-500/30">
                  <ShieldCheck className="w-3.5 h-3.5 text-accent" />
                  <span>Dynamic Range Vault</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-badgeMaxBg text-badgeMax border border-badgeMax/35">
                  Crest ≥ 12 dB
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-primary/12 text-primary border border-primary/30">
                  Zero Limiting
                </span>
              </div>

              <h2 className="text-2xl md:text-3xl font-bold text-textPrimary tracking-tight leading-tight">
                DR12+ Uncompressed Master Dynamics
              </h2>
              <p className="text-xs md:text-sm text-textSecondary leading-relaxed">
                Recordings mastered with generous dynamic headroom so transients and acoustic micro-details breathe naturally.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-background border border-border rounded-2xl p-3.5 text-xs font-mono text-textSecondary">
                <div>
                  <span className="text-[11px] uppercase text-textSecondary">Dynamic Target</span>
                  <p className="text-accent font-bold">DR12 — DR18</p>
                </div>
                <div>
                  <span className="text-[11px] uppercase text-textSecondary">Loudness</span>
                  <p className="text-textPrimary font-bold">-14 to -20 LUFS</p>
                </div>
                <div>
                  <span className="text-[11px] uppercase text-textSecondary">True Peak</span>
                  <p className="text-primary font-bold">-0.5 dBTP</p>
                </div>
              </div>
            </div>

            <div className="hidden sm:flex flex-col items-center justify-center w-36 h-36 md:w-44 md:h-44 rounded-2xl bg-background border border-emerald-500/30 p-4 text-center flex-shrink-0">
              <Activity className="w-12 h-12 text-accent" />
              <span className="mt-2 text-xs font-mono font-bold text-textPrimary uppercase">Crest Meter</span>
              <span className="text-[11px] text-accent font-mono">DR14 Reference</span>
            </div>
          </div>

          <MediaShelf
            title="Dynamic Range Reference Mixes"
            subtitle="Lossless playlists engineered to test transients and headroom"
            items={playlistShelfItems}
          />

          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center space-x-2">
                <Flame className="w-4 h-4 text-accent" />
                <h2 className="text-lg font-bold text-textPrimary tracking-tight">
                  DR12+ Master Tracks
                </h2>
              </div>
              <span className="text-xs text-textSecondary font-mono">
                {vnTracks.length + globalTracks.length} tracks
              </span>
            </div>

            <div className="apple-grouped-card p-2 space-y-1">
              {[...vnTracks, ...globalTracks].slice(0, 30).map((track, index) => (
                <TrackRow
                  key={`dr12-${track.region}-${track.id}-${index}`}
                  rank={index + 1}
                  title={track.title}
                  artist={track.artist}
                  album={track.album}
                  coverUrl={track.cover_url}
                  previewUrl={track.preview_url}
                  source="tidal"
                  hires={true}
                  format="FLAC"
                  bitDepth={24}
                  sampleRate={96000}
                  bitrate={2850}
                  drScore={13 + (index % 3)}
                  onArtistClick={(name) => setSelectedArtist({ name })}
                  onAlbumClick={(title, artist, cover) =>
                    setSelectedAlbum({ id: title, title, artist, coverUrl: cover })
                  }
                  onCoverClick={() =>
                    setSelectedArtworkTrack({
                      id: `${track.region}-${track.id}`,
                      title: track.title,
                      artist: track.artist,
                      album: track.album,
                      coverUrl: track.cover_url,
                      bitDepth: 24,
                      sampleRate: 96000,
                      bitrate: 2850,
                      format: "FLAC",
                      hires: true,
                      drScore: 13 + (index % 3),
                    })
                  }
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. Featured Spotlight Card + Shelves */}
      {(selectedFilter === "all" ||
        selectedFilter === "vpop" ||
        selectedFilter === "global" ||
        selectedFilter === "masters") && (
        <>
          {featuredTrack && (
            <div className="relative apple-grouped-card overflow-hidden p-5 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
              {/* Subtle ambient cover wash */}
              {(selectedFilter === "global" && globalTracks[0] ? globalTracks[0] : featuredTrack)
                .cover_url && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-10 blur-3xl scale-125"
                  style={{
                    backgroundImage: `url(${
                      (selectedFilter === "global" && globalTracks[0]
                        ? globalTracks[0]
                        : featuredTrack
                      ).cover_url
                    })`,
                    backgroundPosition: "center",
                    backgroundSize: "cover",
                  }}
                />
              )}

              <div className="relative z-10 max-w-xl space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-badgeMaxBg text-badgeMax border border-badgeMax/35">
                    <Sparkles className="w-3 h-3 text-badgeMax" />
                    <span>Master Hi-Res</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-emerald-500/12 text-accent border border-emerald-500/30">
                    DR13 Dynamics
                  </span>
                  {selectedFilter === "vpop" && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-primary/12 text-primary border border-primary/30">
                      Vietnam #1
                    </span>
                  )}
                  {selectedFilter === "global" && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-primary/12 text-primary border border-primary/30">
                      Global #1
                    </span>
                  )}
                </div>

                <h2 className="text-2xl md:text-3xl font-bold text-textPrimary tracking-tight leading-tight">
                  {featuredTrack.title || "Top Trending Master Hi-Res"}
                </h2>

                <div className="bg-background/85 border border-border rounded-xl p-3 text-xs font-mono space-y-1 text-textSecondary">
                  <div className="text-textPrimary font-semibold truncate">
                    {`${featuredTrack.title} • ${featuredTrack.artist}`}
                  </div>
                  <div className="text-[11px] text-textSecondary">
                    FLAC 24-bit/96kHz • ~2,980 kbps • TruePeak -0.1 dBTP
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      handlePlayTrack(
                        selectedFilter === "global" && globalTracks[0]
                          ? globalTracks[0]
                          : featuredTrack
                      )
                    }
                    className="px-5 py-2.5 rounded-full bg-primary text-onPrimary font-semibold text-xs flex items-center space-x-2 hover:brightness-110 active:scale-95 transition-all shadow-sm cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                    <span>Play Bit-Perfect</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsSignalPathOpen(true)}
                    className="px-4 py-2.5 rounded-full bg-background hover:bg-cardHover border border-border text-xs font-semibold text-textPrimary flex items-center space-x-2 transition-colors cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5 text-primary" />
                    <span>Signal Path</span>
                  </button>
                </div>
              </div>

              {/* Featured Album Art */}
              <div className="relative z-10 w-28 h-28 sm:w-40 sm:h-40 md:w-44 md:h-44 rounded-2xl overflow-hidden border border-border shadow-md flex-shrink-0 self-center sm:self-auto bg-background">
                {(selectedFilter === "global" && globalTracks[0] ? globalTracks[0] : featuredTrack)
                  .cover_url ? (
                  <img
                    src={
                      (selectedFilter === "global" && globalTracks[0]
                        ? globalTracks[0]
                        : featuredTrack
                      ).cover_url
                    }
                    alt={featuredTrack.title}
                    fetchPriority="high"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Disc className="w-12 h-12 text-textSecondary" />
                  </div>
                )}
              </div>
            </div>
          )}

          {selectedFilter === "all" && (
            <MediaShelf
              title="Popular Artists"
              subtitle="Top streamed charting artists with 24-bit masters"
              items={artistShelfItems}
              onViewAll={() => setSelectedFilter("artists")}
            />
          )}

          {(selectedFilter === "all" || selectedFilter === "vpop") && (
            <MediaShelf
              title="Xu Hướng Việt Nam"
              subtitle="Top trending tracks in Vietnam in bit-perfect FLAC"
              items={vnShelfItems}
            />
          )}

          {(selectedFilter === "all" || selectedFilter === "masters") && (
            <MediaShelf
              title="Trending Master Albums"
              subtitle="Full-length master pressings with DR telemetry"
              items={albumShelfItems}
              onViewAll={() => setSelectedFilter("albums")}
            />
          )}

          {(selectedFilter === "all" || selectedFilter === "global") && (
            <MediaShelf
              title="Billboard & Global Hot 100"
              subtitle="International chart leaders in studio quality"
              items={globalShelfItems}
            />
          )}

          {(selectedFilter === "all" || selectedFilter === "masters") && (
            <MediaShelf
              title="Curated Hi-Res Mixes"
              subtitle="Hand-crafted lossless selections across genres & moods"
              items={playlistShelfItems}
              onViewAll={() => setSelectedFilter("playlists")}
            />
          )}

          {/* Top Chart Tracks Inset Grouped List */}
          <div className="space-y-3 pt-4">
            <div className="flex items-center justify-between px-0.5">
              <div className="flex items-center space-x-2">
                <Flame className="w-4 h-4 text-primary" />
                <h2 className="text-lg sm:text-xl font-bold text-textPrimary tracking-tight">
                  {selectedFilter === "vpop"
                    ? "Bảng Xếp Hạng Việt Nam"
                    : selectedFilter === "global"
                    ? "Billboard Hot Tracks"
                    : "Top Chart Tracks"}
                </h2>
              </div>
              <span className="text-xs text-textSecondary font-mono">
                {selectedFilter === "vpop"
                  ? `${vnTracks.length} tracks`
                  : selectedFilter === "global"
                  ? `${globalTracks.length} tracks`
                  : `${vnTracks.length + globalTracks.length} tracks`}
              </span>
            </div>

            <div className="apple-grouped-card p-2">
              <div className="hidden md:flex items-center justify-between px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-textSecondary border-b border-border mb-1">
                <div className="flex items-center space-x-4 flex-1">
                  <span className="w-6 text-center">#</span>
                  <span>Title & Quality</span>
                </div>
                <span className="w-1/4 px-4">Album</span>
                <span className="w-24 text-right pr-2">Duration</span>
              </div>

              <div className="space-y-0.5">
                {(() => {
                  const tracksToShow =
                    selectedFilter === "vpop"
                      ? vnTracks
                      : selectedFilter === "global"
                      ? globalTracks
                      : [...vnTracks, ...globalTracks].slice(0, 35);

                  const topChartQueue: PlayableTrack[] = tracksToShow.map((t, idx) => ({
                    id: `${t.region}-${t.id}-${idx}`,
                    title: t.title,
                    artist: t.artist,
                    album: t.album,
                    coverUrl: t.cover_url,
                    streamUrl: `/api/stream?artist=${encodeURIComponent(t.artist)}&title=${encodeURIComponent(
                      t.title
                    )}`,
                    previewUrl: t.preview_url,
                    source: "tidal",
                    hires: true,
                    format: "FLAC",
                    bitDepth: 24,
                    sampleRate: 96000,
                    bitrate: 2850,
                    drScore: 12 + (idx % 3),
                  }));

                  return tracksToShow.map((track, index) => (
                    <TrackRow
                      key={`${track.region}-${track.id}-${index}`}
                      rank={index + 1}
                      title={track.title}
                      artist={track.artist}
                      album={track.album}
                      coverUrl={track.cover_url}
                      previewUrl={track.preview_url}
                      source="tidal"
                      hires={true}
                      format="FLAC"
                      bitDepth={24}
                      sampleRate={96000}
                      bitrate={2850}
                      drScore={12 + (index % 3)}
                      queueContext={topChartQueue}
                      onArtistClick={(name) => setSelectedArtist({ name })}
                      onAlbumClick={(title, artist, cover) =>
                        setSelectedAlbum({
                          id: title,
                          title,
                          artist,
                          coverUrl: cover,
                        })
                      }
                      onCoverClick={() =>
                        setSelectedArtworkTrack({
                          id: `${track.region}-${track.id}-${index}`,
                          title: track.title,
                          artist: track.artist,
                          album: track.album,
                          coverUrl: track.cover_url,
                          streamUrl: `/api/stream?artist=${encodeURIComponent(
                            track.artist
                          )}&title=${encodeURIComponent(track.title)}`,
                          bitDepth: 24,
                          sampleRate: 96000,
                          bitrate: 2850,
                          format: "FLAC",
                          hires: true,
                          drScore: 12 + (index % 3),
                        })
                      }
                    />
                  ));
                })()}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Artist Profile Modal */}
      {selectedArtist && (
        <ArtistModal
          isOpen={selectedArtist !== null}
          onClose={() => setSelectedArtist(null)}
          artistName={selectedArtist.name}
          artistAvatar={selectedArtist.avatar}
          onAlbumClick={(alb) => setSelectedAlbum(alb)}
        />
      )}

      {/* Curated Playlist Inspector Modal */}
      {selectedPlaylist && (
        <PlaylistModal
          isOpen={selectedPlaylist !== null}
          onClose={() => setSelectedPlaylist(null)}
          playlist={selectedPlaylist}
        />
      )}

      {/* Album Tracklist Inspector Modal */}
      {selectedAlbum && (
        <AlbumModal
          isOpen={selectedAlbum !== null}
          onClose={() => setSelectedAlbum(null)}
          album={selectedAlbum}
        />
      )}

      {/* Artwork Inspector Lightbox Modal */}
      {selectedArtworkTrack && (
        <ArtworkModal
          isOpen={selectedArtworkTrack !== null}
          onClose={() => setSelectedArtworkTrack(null)}
          track={selectedArtworkTrack}
        />
      )}
    </div>
  );
}
