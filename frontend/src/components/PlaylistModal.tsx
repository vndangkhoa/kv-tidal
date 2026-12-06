"use client";

import React, { useEffect, useState, useMemo } from "react";
import {
  X,
  Play,
  Shuffle,
  Download,
  Loader2,
  Sparkles,
  Music2,
  Check,
  Radio,
  Clock,
  ListMusic,
  Search,
} from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { SearchResultItem, PlayableTrack } from "@/types";
import { TrackRow } from "./TrackRow";

interface PlaylistModalProps {
  isOpen: boolean;
  onClose: () => void;
  playlist: {
    id: string;
    title: string;
    subtitle: string;
    coverUrl?: string;
    searchQuery: string;
  } | null;
}

export function PlaylistModal({ isOpen, onClose, playlist }: PlaylistModalProps) {
  const { playTrack } = usePlayer();
  const [tracks, setTracks] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [searchFilter, setSearchFilter] = useState("");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !playlist) {
      setTracks([]);
      setSearchFilter("");
      setToastMessage(null);
      return;
    }

    const fetchPlaylistTracks = async () => {
      setLoading(true);
      try {
        const resp = await fetch(`/api/search?q=${encodeURIComponent(playlist.searchQuery)}`);
        if (resp.ok) {
          const data = await resp.json();
          setTracks(data.results || []);
        }
      } catch (err) {
        console.error("Failed fetching playlist tracks:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchPlaylistTracks();
  }, [isOpen, playlist]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const resolveStreamId = (t: SearchResultItem): string | undefined => {
    if (t.stream_id) return t.stream_id;
    if (t.id && (t.id.startsWith("tidal-") || /^\d+$/.test(t.id))) return t.id;
    return undefined;
  };

  const queueItems: PlayableTrack[] = useMemo(() => {
    return tracks.map((t) => {
      const sid = resolveStreamId(t);
      return {
        id: sid || `pl-${t.artist}-${t.title}`,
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
        drScore: t.dr_score || 13,
      };
    });
  }, [tracks]);

  const filteredTracks = useMemo(() => {
    if (!searchFilter.trim()) return tracks;
    const q = searchFilter.toLowerCase();
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.album && t.album.toLowerCase().includes(q))
    );
  }, [tracks, searchFilter]);

  if (!isOpen || !playlist) return null;

  const totalDurationSecs = tracks.reduce((acc, t) => acc + (t.duration || 210), 0);
  const totalMins = Math.round(totalDurationSecs / 60);
  const durationFormatted =
    totalMins >= 60
      ? `${Math.floor(totalMins / 60)} hr ${totalMins % 60} min`
      : `${totalMins} min`;

  // Lossless ~2500 kbps (312.5 KB/s) estimate for 24-bit/96kHz bit-perfect FLAC
  const estimatedMb = Math.round((totalDurationSecs * 2500 * 125) / (1024 * 1024));
  const estimatedSize =
    estimatedMb >= 1024 ? `${(estimatedMb / 1024).toFixed(1)} GB` : `${estimatedMb} MB`;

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

    for (const t of tracks.slice(0, 20)) {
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
    setToastMessage(`Queued ${successCount} bit-perfect FLAC tracks to Synology NAS`);
    setTimeout(() => {
      setDownloadSuccess(false);
      setToastMessage(null);
    }, 4500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-6 select-none"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={playlist.title}
        className="liquid-glass-elevated rounded-t-3xl sm:rounded-3xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh] relative text-textPrimary"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-borderHover mx-auto mt-2.5 sm:hidden" />

        {toastMessage && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 liquid-glass-elevated border-accent/40 text-accent text-xs px-4 py-2 rounded-full shadow-lg flex items-center space-x-2">
            <Check className="w-4 h-4 text-accent" />
            <span className="font-semibold">{toastMessage}</span>
          </div>
        )}

        {/* Hero Banner */}
        <div className="relative p-5 sm:p-7 bg-card/70 border-b border-border flex-shrink-0">
          {playlist.coverUrl && (
            <div
              className="absolute inset-0 bg-cover bg-center blur-3xl opacity-15 pointer-events-none scale-125"
              style={{ backgroundImage: `url(${playlist.coverUrl})` }}
            />
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close playlist"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-card/85 border border-border hover:bg-cardHover text-textSecondary hover:text-textPrimary flex items-center justify-center transition-colors cursor-pointer z-10"
            title="Close (Esc)"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="relative z-10 flex flex-col sm:flex-row items-center sm:items-start space-y-4 sm:space-y-0 sm:space-x-6 text-center sm:text-left">
            <div className="relative w-32 h-32 sm:w-40 sm:h-40 rounded-2xl overflow-hidden border border-border shadow-md flex-shrink-0 bg-background flex items-center justify-center">
              {playlist.coverUrl ? (
                <img
                  src={playlist.coverUrl}
                  alt={playlist.title}
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                    const fallback = e.currentTarget.parentElement?.querySelector(".playlist-fallback");
                    if (fallback) fallback.classList.remove("hidden");
                  }}
                  className="w-full h-full object-cover"
                />
              ) : null}
              <div className={`playlist-fallback ${playlist.coverUrl ? "hidden" : ""} w-full h-full flex items-center justify-center`}>
                <ListMusic className="w-12 h-12 text-textSecondary" />
              </div>
            </div>

            <div className="min-w-0 flex-1 flex flex-col justify-between self-stretch sm:pr-10">
              <div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-primary/12 text-primary border border-primary/30">
                    Curated Mix
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-badgeMaxBg text-badgeMax border border-badgeMax/35">
                    DR13+
                  </span>
                </div>

                <h1 className="text-xl sm:text-2xl font-bold text-textPrimary tracking-tight mt-2 truncate">
                  {playlist.title}
                </h1>

                <p className="text-xs text-textSecondary mt-1 line-clamp-2">
                  {playlist.subtitle}
                </p>

                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1 text-xs text-textSecondary mt-2.5 font-mono">
                  <span>{tracks.length} tracks</span>
                  <span>•</span>
                  <span>~{durationFormatted}</span>
                  <span>•</span>
                  <span className="text-accent font-medium">24/96 FLAC</span>
                  <span>•</span>
                  <span>~{estimatedSize}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-4">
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

        {/* Search Filter Bar */}
        <div className="px-4 sm:px-6 py-2.5 bg-card/40 border-b border-border flex items-center justify-between gap-4 flex-shrink-0">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-textSecondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter tracks or artists..."
              className="w-full bg-background border border-border rounded-xl pl-8 pr-7 py-1.5 text-xs text-textPrimary placeholder:text-textSecondary/70 focus:outline-none focus:border-primary transition-colors"
            />
            {searchFilter && (
              <button
                type="button"
                onClick={() => setSearchFilter("")}
                aria-label="Clear filter"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-textSecondary hover:text-textPrimary text-xs p-0.5 cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <div className="text-xs font-mono text-textSecondary hidden sm:block">
            {filteredTracks.length} of {tracks.length} tracks
          </div>
        </div>

        {/* Track List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-1 bg-background/60">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
              <Loader2 className="w-8 h-8 text-primary animate-spin" />
              <p className="text-xs text-textSecondary font-mono">
                Loading bit-perfect tracks for {playlist.title}...
              </p>
            </div>
          ) : filteredTracks.length === 0 ? (
            <div className="text-center py-12 text-textSecondary text-xs">
              {searchFilter
                ? `No tracks found matching "${searchFilter}"`
                : "No tracks available in this playlist."}
            </div>
          ) : (
            filteredTracks.map((t, idx) => (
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
                drScore={t.dr_score || 13}
                queueContext={queueItems}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
