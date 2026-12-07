"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Play,
  Shuffle,
  Download,
  Loader2,
  Sparkles,
  Disc,
  User,
  ShieldCheck,
  Music2,
  Check,
} from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { SearchResultItem, PlayableTrack } from "@/types";
import { TrackRow } from "./TrackRow";

interface ArtistModalProps {
  isOpen: boolean;
  onClose: () => void;
  artistName: string | null;
  artistAvatar?: string;
  onAlbumClick?: (album: {
    id: string;
    title: string;
    artist: string;
    coverUrl?: string;
    releaseDate?: string;
  }) => void;
}

export function ArtistModal({
  isOpen,
  onClose,
  artistName,
  artistAvatar,
  onAlbumClick,
}: ArtistModalProps) {
  const { playTrack } = usePlayer();
  const [tracks, setTracks] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [activeTab, setActiveTab] = useState<"tracks" | "discography">("tracks");
  const [avatarError, setAvatarError] = useState(false);

  useEffect(() => {
    setAvatarError(false);
  }, [artistName, artistAvatar]);

  useEffect(() => {
    if (!isOpen || !artistName) {
      setTracks([]);
      return;
    }

    const fetchArtistData = async () => {
      setLoading(true);
      try {
        const resp = await fetch(`/api/search?q=${encodeURIComponent(artistName)}`);
        if (resp.ok) {
          const data = await resp.json();
          const items: SearchResultItem[] = data.results || [];
          // Prioritize tracks matching this artist name
          const artistOnly = items.filter(
            (t) => t.artist.toLowerCase().includes(artistName.toLowerCase())
          );
          setTracks(artistOnly.length > 0 ? artistOnly : items);
        }
      } catch (err) {
        console.error("Failed fetching artist data:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchArtistData();
  }, [isOpen, artistName]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !artistName) return null;

  const resolveStreamId = (t: SearchResultItem): string | undefined => {
    if (t.stream_id) return t.stream_id;
    if (t.id && (t.id.startsWith("tidal-") || /^\d+$/.test(t.id))) return t.id;
    return undefined;
  };

  // Convert SearchResultItem into PlayableTrack list
  const queueItems: PlayableTrack[] = tracks.map((t) => {
    const sid = resolveStreamId(t);
    return {
      id: sid || `art-${t.artist}-${t.title}`,
      title: t.title,
      artist: t.artist,
      album: t.album,
      coverUrl: t.cover_url,
      streamUrl: `/api/stream?artist=${encodeURIComponent(t.artist)}&title=${encodeURIComponent(
        t.title
      )}${sid ? `&id=${encodeURIComponent(sid)}` : ""}`,
      duration: t.duration,
      bitDepth: t.bit_depth || 24,
      sampleRate: t.sample_rate || 96000,
      bitrate: t.bitrate || 2850,
      format: t.format || "FLAC",
      hires: t.hires,
      source: t.source || "tidal",
      drScore: t.dr_score || 12,
    };
  });

  // Group into unique albums for Discography tab
  const albumsMap = new Map<
    string,
    { id: string; title: string; artist: string; coverUrl?: string; trackCount: number }
  >();
  tracks.forEach((t) => {
    if (t.album && !albumsMap.has(t.album)) {
      albumsMap.set(t.album, {
        id: t.stream_id || `alb-${t.album}`,
        title: t.album,
        artist: t.artist,
        coverUrl: t.cover_url,
        trackCount: 1,
      });
    } else if (t.album) {
      const item = albumsMap.get(t.album)!;
      item.trackCount++;
    }
  });
  const discography = Array.from(albumsMap.values());

  const heroAvatar = (!avatarError && artistAvatar) ? artistAvatar : tracks[0]?.cover_url;

  const handlePlayAll = () => {
    if (queueItems.length === 0) return;
    playTrack(queueItems[0], queueItems);
  };

  const handleShuffle = () => {
    if (queueItems.length === 0) return;
    const shuffled = [...queueItems].sort(() => Math.random() - 0.5);
    playTrack(shuffled[0], shuffled);
  };

  const handleDownloadAllToNas = async () => {
    if (tracks.length === 0 || downloadingAll) return;
    setDownloadingAll(true);
    let successCount = 0;

    for (const t of tracks.slice(0, 15)) {
      try {
        await fetch("/api/download", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: t.title,
            artist: t.artist,
            album: t.album,
            cover_url: t.cover_url,
            source: t.source || "tidal",
          }),
        });
        successCount++;
      } catch {
        // continue
      }
    }

    setDownloadingAll(false);
    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 4000);
    alert(`Queued ${successCount} bit-perfect FLAC tracks by ${artistName} to Synology NAS!`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-6 select-none"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={artistName}
        className="liquid-glass-elevated rounded-t-3xl sm:rounded-3xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh] text-textPrimary"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-borderHover mx-auto mt-2.5 sm:hidden" />

        {/* Header Hero Banner */}
        <div className="relative p-5 sm:p-7 bg-card/70 border-b border-border overflow-hidden flex-shrink-0">
          {heroAvatar && (
            <div
              className="absolute inset-0 bg-cover bg-center blur-3xl opacity-15 pointer-events-none scale-150"
              style={{ backgroundImage: `url(${heroAvatar})` }}
            />
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close artist"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-card/85 border border-border hover:bg-cardHover text-textSecondary hover:text-textPrimary flex items-center justify-center transition-colors cursor-pointer z-10"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="relative z-10 flex flex-col sm:flex-row items-center space-y-4 sm:space-y-0 sm:space-x-6 text-center sm:text-left">
            <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-full overflow-hidden border border-border shadow-md flex-shrink-0 bg-card flex items-center justify-center">
              {heroAvatar ? (
                <img
                  src={heroAvatar}
                  alt={artistName}
                  onError={() => {
                    if (heroAvatar === artistAvatar) setAvatarError(true);
                  }}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-12 h-12 text-textSecondary" />
              )}
            </div>

            <div className="min-w-0 flex-1 sm:pr-10">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-primary/12 text-primary border border-primary/30">
                  <ShieldCheck className="w-3 h-3 text-primary" />
                  <span>Master Artist</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-badgeMaxBg text-badgeMax border border-badgeMax/35">
                  24-bit / 96kHz
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold text-textPrimary tracking-tight mt-1.5 truncate">
                {artistName}
              </h1>

              <p className="text-xs text-textSecondary mt-1 font-mono">
                {tracks.length} Master Tracks • {discography.length} Releases
              </p>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-3">
                <button
                  type="button"
                  onClick={handlePlayAll}
                  disabled={tracks.length === 0}
                  className="px-5 py-2.5 rounded-full bg-primary text-onPrimary font-semibold text-xs flex items-center space-x-2 hover:brightness-110 active:scale-95 transition-all shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                  <span>Play All</span>
                </button>

                <button
                  type="button"
                  onClick={handleShuffle}
                  disabled={tracks.length === 0}
                  className="px-4 py-2.5 rounded-full bg-card hover:bg-cardHover border border-border text-xs font-semibold text-textPrimary flex items-center space-x-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Shuffle</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadAllToNas}
                  disabled={tracks.length === 0 || downloadingAll}
                  className="px-4 py-2.5 rounded-full bg-card hover:bg-cardHover border border-border text-xs font-semibold text-textPrimary flex items-center space-x-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {downloadingAll ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                  ) : downloadSuccess ? (
                    <Check className="w-3.5 h-3.5 text-accent" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{downloadingAll ? "Saving..." : "Save to NAS"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center space-x-6 px-6 border-b border-border bg-card/40 text-xs font-semibold flex-shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("tracks")}
            className={`py-3 border-b-2 transition-colors cursor-pointer ${
              activeTab === "tracks"
                ? "border-primary text-primary font-bold"
                : "border-transparent text-textSecondary hover:text-textPrimary"
            }`}
          >
            Popular Tracks ({tracks.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("discography")}
            className={`py-3 border-b-2 transition-colors cursor-pointer ${
              activeTab === "discography"
                ? "border-primary text-primary font-bold"
                : "border-transparent text-textSecondary hover:text-textPrimary"
            }`}
          >
            Discography ({discography.length})
          </button>
        </div>

        {/* Tab Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-3 bg-background/60">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
              <Loader2 className="w-8 h-8 text-primary animate-spin" />
              <p className="text-xs text-textSecondary font-mono">
                Loading discography for {artistName}...
              </p>
            </div>
          ) : activeTab === "tracks" ? (
            tracks.length === 0 ? (
              <div className="text-center py-12 text-textSecondary text-xs">
                No tracks found for {artistName}.
              </div>
            ) : (
              <div className="space-y-1">
                {tracks.map((t, idx) => (
                  <TrackRow
                    key={`${t.id}-${idx}`}
                    rank={idx + 1}
                    title={t.title}
                    artist={t.artist}
                    album={t.album}
                    coverUrl={t.cover_url}
                    previewUrl={t.preview_url}
                    streamId={resolveStreamId(t)}
                    source={t.source}
                    hires={t.hires}
                    bitDepth={t.bit_depth || 24}
                    sampleRate={t.sample_rate || 96000}
                    bitrate={t.bitrate}
                    format={t.format || "FLAC"}
                    duration={t.duration}
                    drScore={t.dr_score || 12}
                    queueContext={queueItems}
                    onAlbumClick={(albumTitle, albumArtist, cover) => {
                      if (onAlbumClick) {
                        onAlbumClick({
                          id: t.stream_id || `alb-${albumTitle}`,
                          title: albumTitle,
                          artist: albumArtist,
                          coverUrl: cover,
                        });
                      }
                    }}
                  />
                ))}
              </div>
            )
          ) : discography.length === 0 ? (
            <div className="text-center py-12 text-textSecondary text-xs">
              No albums found in discography.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {discography.map((album) => (
                <div
                  key={album.id}
                  onClick={() => {
                    if (onAlbumClick) {
                      onAlbumClick({
                        id: album.id,
                        title: album.title,
                        artist: album.artist,
                        coverUrl: album.coverUrl,
                      });
                    }
                  }}
                  className="group apple-grouped-card p-3 cursor-pointer transition-all hover:border-borderHover"
                >
                  <div className="aspect-square w-full rounded-xl overflow-hidden bg-background border border-border mb-2.5 relative">
                    {album.coverUrl ? (
                      <img
                        src={album.coverUrl}
                        alt={album.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Disc className="w-8 h-8 text-textSecondary" />
                      </div>
                    )}
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-black/75 text-[#F5B82E] border border-white/15">
                      MAX
                    </span>
                  </div>
                  <h4 className="text-xs font-semibold text-textPrimary truncate group-hover:text-primary">
                    {album.title}
                  </h4>
                  <p className="text-[11px] text-textSecondary truncate mt-0.5">
                    {album.trackCount} {album.trackCount === 1 ? "track" : "tracks"} • 24b FLAC
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
