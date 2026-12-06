"use client";

import React, { useState } from "react";
import { usePlayer } from "@/context/PlayerContext";
import { useDownloads } from "@/context/DownloadContext";
import { PlayableTrack } from "@/types";
import {
  Play,
  Pause,
  Download,
  Check,
  Loader2,
  Sparkles,
  Plus,
  Heart,
  Disc,
  MoreVertical,
  X,
  User,
} from "lucide-react";

interface TrackRowProps {
  rank?: number;
  title: string;
  artist: string;
  album: string;
  coverUrl?: string;
  previewUrl?: string | null;
  duration?: number;
  streamId?: string;
  source?: string;
  hires?: boolean;
  bitDepth?: number;
  sampleRate?: number;
  bitrate?: number;
  format?: string;
  drScore?: number;
  isDsd?: boolean;
  onArtistClick?: (artist: string, coverUrl?: string) => void;
  onAlbumClick?: (album: string, artist: string, coverUrl?: string, trackId?: string) => void;
  onCoverClick?: () => void;
  queueContext?: PlayableTrack[];
}

export const TrackRow = React.memo(function TrackRow({
  rank,
  title,
  artist,
  album,
  coverUrl,
  streamId,
  source,
  hires,
  bitDepth,
  sampleRate,
  bitrate,
  format,
  duration,
  drScore,
  isDsd,
  onArtistClick,
  onAlbumClick,
  onCoverClick,
  queueContext,
}: TrackRowProps) {
  const { currentTrack, isPlaying, playTrack, togglePlay, addToQueue } = usePlayer();
  const { getTrackDownloadStatus, downloadTrack, setIsManagerOpen } = useDownloads();
  const [isLiked, setIsLiked] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const downloadStatus = getTrackDownloadStatus(title, artist);
  const isCurrent = currentTrack?.title === title && currentTrack?.artist === artist;

  const resolvedBitDepth = bitDepth || (hires ? 24 : 16);
  const resolvedSampleRate = sampleRate || (hires ? 96000 : 44100);
  const resolvedFormat = format || (hires ? "FLAC" : "MP3");
  const sampleRateKhz = (resolvedSampleRate / 1000).toFixed(1);

  const contextMatch = !streamId
    ? queueContext?.find((q) => q.title === title && q.artist === artist)
    : undefined;
  const resolvedStreamId = (() => {
    if (streamId) return streamId;
    if (contextMatch?.streamUrl) {
      try {
        const u = new URL(contextMatch.streamUrl, "http://localhost");
        const qId = u.searchParams.get("id");
        if (qId) return qId;
      } catch {}
    }
    if (
      contextMatch?.id &&
      (contextMatch.id.startsWith("tidal-") || /^\d+$/.test(contextMatch.id))
    ) {
      return contextMatch.id;
    }
    return undefined;
  })();

  const buildPlayableTrack = (): PlayableTrack => {
    let streamUrl = `/api/stream?artist=${encodeURIComponent(artist)}&title=${encodeURIComponent(
      title
    )}`;
    if (resolvedStreamId) {
      streamUrl += `&id=${encodeURIComponent(resolvedStreamId)}`;
    }
    return {
      id: resolvedStreamId || contextMatch?.id || `${artist}-${title}`,
      title,
      artist,
      album,
      coverUrl,
      streamUrl,
      duration,
      bitDepth: resolvedBitDepth,
      sampleRate: resolvedSampleRate,
      bitrate,
      format: resolvedFormat,
      hires,
      source,
      drScore: drScore || (hires ? 12 : 10),
      isDsd: isDsd || format?.toLowerCase() === "dsf" || format?.toLowerCase() === "dff",
    };
  };

  const handlePlay = () => {
    if (isCurrent) {
      togglePlay();
    } else {
      const newTrack = buildPlayableTrack();
      if (queueContext && queueContext.length > 0) {
        playTrack(newTrack, queueContext);
      } else {
        playTrack(newTrack);
      }
    }
  };

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (downloadStatus.isDownloading) {
      setIsManagerOpen(true);
      return;
    }

    await downloadTrack({
      title,
      artist,
      album,
      track_number: rank,
      duration,
      cover_url: coverUrl,
      stream_url: undefined,
      track_id: resolvedStreamId,
      source: source || "tidal",
    });
  };

  const formatDuration = (sec?: number) => {
    if (!sec || isNaN(sec)) return "3:30";
    const mins = Math.floor(sec / 60);
    const secs = Math.floor(sec % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const isHiResMaster = hires || (bitDepth && bitDepth > 16) || (sampleRate && sampleRate > 44100);

  const drRatingColor =
    drScore && drScore >= 12
      ? "bg-emerald-500/12 text-accent border-emerald-500/30"
      : drScore && drScore >= 10
      ? "bg-primary/12 text-primary border-primary/30"
      : drScore && drScore >= 8
      ? "bg-badgeMaxBg text-badgeMax border-badgeMax/30"
      : "bg-rose-500/12 text-rose-600 dark:text-rose-300 border-rose-500/30";

  return (
    <div
      onClick={handlePlay}
      className={`group flex items-center justify-between px-3 py-2.5 min-h-[58px] rounded-xl transition-colors cursor-pointer select-none ${
        isCurrent
          ? "bg-primary/10 border border-primary/30"
          : "hover:bg-cardHover/60 border border-transparent"
      }`}
    >
      {/* 1. Track Index / Play Toggle / Cover / Title */}
      <div className="flex items-center space-x-3 sm:space-x-3.5 min-w-0 flex-1">
        <div className="w-6 flex items-center justify-center text-xs font-mono tabular-nums font-semibold text-textSecondary flex-shrink-0">
          {isCurrent && isPlaying ? (
            <div className="flex items-end space-x-0.5 h-3.5">
              <span className="w-1 bg-primary animate-pulse h-3 rounded-full" />
              <span className="w-1 bg-primary animate-pulse h-2 rounded-full delay-75" />
              <span className="w-1 bg-primary animate-pulse h-3.5 rounded-full delay-150" />
            </div>
          ) : (
            <>
              <span className="group-hover:hidden">{rank !== undefined ? rank : "•"}</span>
              <button
                type="button"
                aria-label={`Play ${title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  handlePlay();
                }}
                className="hidden group-hover:flex items-center justify-center text-textPrimary cursor-pointer"
              >
                {isCurrent && isPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                )}
              </button>
            </>
          )}
        </div>

        {/* Cover thumbnail */}
        <div
          onClick={(e) => {
            if (onCoverClick) {
              e.stopPropagation();
              onCoverClick();
            }
          }}
          title={onCoverClick ? "Inspect ultra-HD artwork" : undefined}
          className={`relative w-11 h-11 rounded-lg bg-background border border-border flex-shrink-0 overflow-hidden flex items-center justify-center ${
            onCoverClick ? "group/cover cursor-pointer hover:border-primary/60 transition-all" : ""
          }`}
        >
          {coverUrl && !imgError ? (
            <img
              src={coverUrl}
              alt={title}
              loading="lazy"
              decoding="async"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-cardHover/50">
              <Disc className="w-4 h-4 text-primary/70" />
            </div>
          )}
          {onCoverClick && (
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/cover:opacity-100 flex items-center justify-center transition-opacity">
              <Sparkles className="w-3 h-3 text-white" />
            </div>
          )}
        </div>

        {/* Title, Artist & Badges */}
        <div className="min-w-0 flex-1">
          <h4
            className={`text-sm font-semibold truncate ${
              isCurrent ? "text-primary" : "text-textPrimary"
            }`}
          >
            {title}
          </h4>

          <div className="flex items-center space-x-1.5 text-xs text-textSecondary truncate mt-0.5">
            {isHiResMaster ? (
              <span
                title={`Bit-Perfect Master: ${resolvedBitDepth}-bit / ${sampleRateKhz}kHz ${resolvedFormat}`}
                className="px-1.5 py-0.2 rounded text-[11px] font-mono font-semibold bg-badgeMaxBg text-badgeMax border border-badgeMax/35 flex-shrink-0"
              >
                MAX
              </span>
            ) : (
              <span
                title="Lossless Stream: 16-bit / 44.1kHz FLAC"
                className="px-1.5 py-0.2 rounded text-[11px] font-mono font-semibold bg-primary/12 text-primary border border-primary/25 flex-shrink-0"
              >
                HIGH
              </span>
            )}

            {drScore && (
              <span
                title={`Dynamic Range: DR${drScore}`}
                className={`hidden sm:inline-flex px-1.5 py-0.2 rounded text-[11px] font-mono font-semibold flex-shrink-0 border ${drRatingColor}`}
              >
                DR{drScore}
              </span>
            )}

            <span
              onClick={(e) => {
                if (onArtistClick) {
                  e.stopPropagation();
                  onArtistClick(artist, coverUrl);
                }
              }}
              className={`truncate ${
                onArtistClick
                  ? "hover:text-primary hover:underline cursor-pointer transition-colors"
                  : ""
              }`}
            >
              {artist}
            </span>
          </div>
        </div>
      </div>

      {/* Album (Tablet/Desktop) */}
      <div className="hidden md:block w-1/4 text-xs text-textSecondary truncate px-4">
        <span
          onClick={(e) => {
            if (onAlbumClick) {
              e.stopPropagation();
              onAlbumClick(album, artist, coverUrl, streamId);
            }
          }}
          className={
            onAlbumClick
              ? "hover:text-textPrimary hover:underline cursor-pointer transition-colors"
              : ""
          }
        >
          {album}
        </span>
      </div>

      {/* Actions & Duration */}
      <div className="flex items-center space-x-1 sm:space-x-2 flex-shrink-0">
        <div className="hidden md:flex items-center space-x-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              addToQueue(buildPlayableTrack());
            }}
            aria-label="Add to Up Next Queue"
            title="Add to Queue"
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-cardHover text-textSecondary opacity-0 group-hover:opacity-100 hover:text-textPrimary transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsLiked(!isLiked);
            }}
            aria-label="Favorite track"
            title="Favorite"
            className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-cardHover transition-colors cursor-pointer ${
              isLiked
                ? "text-primary"
                : "text-textSecondary opacity-0 group-hover:opacity-100 hover:text-textPrimary"
            }`}
          >
            <Heart className={`w-4 h-4 ${isLiked ? "fill-primary" : ""}`} />
          </button>

          <button
            type="button"
            onClick={handleDownload}
            aria-label="Download FLAC to NAS"
            title={
              downloadStatus.isDownloading
                ? `Downloading: ${downloadStatus.progress}%`
                : downloadStatus.isDone
                ? "Saved on Synology NAS"
                : "Download bit-perfect FLAC"
            }
            className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-cardHover transition-colors cursor-pointer ${
              downloadStatus.isDone
                ? "text-accent opacity-100"
                : downloadStatus.isDownloading
                ? "text-primary opacity-100"
                : "text-textSecondary opacity-0 group-hover:opacity-100 hover:text-textPrimary"
            }`}
          >
            {downloadStatus.isDownloading ? (
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
            ) : downloadStatus.isDone ? (
              <Check className="w-4 h-4 text-accent" />
            ) : (
              <Download className="w-4 h-4" />
            )}
          </button>
        </div>

        <span className="text-xs font-mono tabular-nums text-textSecondary w-10 text-right">
          {formatDuration(duration)}
        </span>

        {/* Mobile More Button (44px touch target) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsMobileMenuOpen(true);
          }}
          aria-label="Track options"
          className="md:hidden w-11 h-11 -mr-1 rounded-full flex items-center justify-center text-textSecondary hover:text-textPrimary active:bg-cardHover transition-colors cursor-pointer"
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>

      {/* Mobile Liquid Glass Action Sheet */}
      {isMobileMenuOpen && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setIsMobileMenuOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex flex-col justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-elevated rounded-t-3xl p-5 pb-safe space-y-4 max-w-lg mx-auto w-full text-textPrimary"
          >
            <div className="w-10 h-1 bg-borderHover rounded-full mx-auto -mt-1 mb-1" />

            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3 min-w-0 flex-1">
                <div className="w-12 h-12 rounded-xl bg-card flex-shrink-0 overflow-hidden border border-border">
                  {coverUrl && !imgError ? (
                    <img src={coverUrl} alt={title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Disc className="w-6 h-6 text-textSecondary" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-textPrimary truncate">{title}</h3>
                  <p className="text-xs text-textSecondary truncate">{artist}</p>
                  <div className="flex items-center space-x-1.5 mt-1 text-[11px] font-mono">
                    <span className="px-1.5 py-0.5 rounded bg-badgeMaxBg text-badgeMax border border-badgeMax/35 font-semibold">
                      {isHiResMaster
                        ? `MAX • ${resolvedBitDepth}b/${sampleRateKhz}k`
                        : "HIGH • 16b/44.1k"}
                    </span>
                    {drScore && (
                      <span className={`px-1.5 py-0.5 rounded font-semibold border ${drRatingColor}`}>
                        DR{drScore}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Close options"
                className="w-11 h-11 flex items-center justify-center text-textSecondary hover:text-textPrimary rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="divide-y divide-border text-sm font-medium bg-card rounded-2xl border border-border overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  handlePlay();
                  setIsMobileMenuOpen(false);
                }}
                className="w-full px-4 py-3.5 flex items-center space-x-3 text-textPrimary hover:bg-cardHover/50 transition-colors cursor-pointer text-left"
              >
                {isCurrent && isPlaying ? (
                  <Pause className="w-5 h-5 text-primary fill-current" />
                ) : (
                  <Play className="w-5 h-5 text-primary fill-current ml-0.5" />
                )}
                <span>{isCurrent && isPlaying ? "Pause Playback" : "Play Bit-Perfect"}</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  addToQueue(buildPlayableTrack());
                  setIsMobileMenuOpen(false);
                }}
                className="w-full px-4 py-3.5 flex items-center space-x-3 text-textPrimary hover:bg-cardHover/50 transition-colors cursor-pointer text-left"
              >
                <Plus className="w-5 h-5 text-primary" />
                <span>Add to Queue</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  handleDownload(e);
                  setIsMobileMenuOpen(false);
                }}
                className="w-full px-4 py-3.5 flex items-center space-x-3 text-textPrimary hover:bg-cardHover/50 transition-colors cursor-pointer text-left"
              >
                {downloadStatus.isDownloading ? (
                  <Loader2 className="w-5 h-5 animate-spin text-primary" />
                ) : downloadStatus.isDone ? (
                  <Check className="w-5 h-5 text-accent" />
                ) : (
                  <Download className="w-5 h-5 text-primary" />
                )}
                <span>
                  {downloadStatus.isDone
                    ? "Saved on Synology NAS"
                    : downloadStatus.isDownloading
                    ? `Downloading (${downloadStatus.progress}%)`
                    : "Download FLAC to NAS"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsLiked(!isLiked);
                  setIsMobileMenuOpen(false);
                }}
                className="w-full px-4 py-3.5 flex items-center space-x-3 text-textPrimary hover:bg-cardHover/50 transition-colors cursor-pointer text-left"
              >
                <Heart className={`w-5 h-5 ${isLiked ? "text-primary fill-primary" : "text-textSecondary"}`} />
                <span>{isLiked ? "Remove from Favorites" : "Add to Favorites"}</span>
              </button>

              {onAlbumClick && album && (
                <button
                  type="button"
                  onClick={() => {
                    onAlbumClick(album, artist, coverUrl, streamId);
                    setIsMobileMenuOpen(false);
                  }}
                  className="w-full px-4 py-3.5 flex items-center space-x-3 text-textPrimary hover:bg-cardHover/50 transition-colors cursor-pointer text-left"
                >
                  <Disc className="w-5 h-5 text-textSecondary" />
                  <span className="truncate">View Album: {album}</span>
                </button>
              )}

              {onArtistClick && artist && (
                <button
                  type="button"
                  onClick={() => {
                    onArtistClick(artist, coverUrl);
                    setIsMobileMenuOpen(false);
                  }}
                  className="w-full px-4 py-3.5 flex items-center space-x-3 text-textPrimary hover:bg-cardHover/50 transition-colors cursor-pointer text-left"
                >
                  <User className="w-5 h-5 text-textSecondary" />
                  <span className="truncate">View Artist: {artist}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
