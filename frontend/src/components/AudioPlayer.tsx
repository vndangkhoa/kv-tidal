"use client";

import React, { useState, useRef, useEffect } from "react";
import dynamic from "next/dynamic";
import { usePlayer, usePlayerProgress } from "@/context/PlayerContext";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Music,
  Download,
  Sliders,
  Activity,
  Mic2,
  ListMusic,
  Heart,
  Shuffle,
  Repeat,
  ChevronDown,
  Sparkles,
  Gauge,
  Maximize2,
  Check,
  Loader2,
  AlertCircle,
  X,
} from "lucide-react";
import { useDownloads } from "@/context/DownloadContext";
import { DevicePickerPopover } from "./DevicePickerPopover";

const SignalPathModal = dynamic(
  () => import("./SignalPathModal").then((m) => m.SignalPathModal),
  { ssr: false }
);
const EqualizerModal = dynamic(
  () => import("./EqualizerModal").then((m) => m.EqualizerModal),
  { ssr: false }
);
const AudioVisualizer = dynamic(
  () => import("./AudioVisualizer").then((m) => m.AudioVisualizer),
  { ssr: false }
);
const LyricsModal = dynamic(
  () => import("./LyricsModal").then((m) => m.LyricsModal),
  { ssr: false }
);
const QueueDrawer = dynamic(
  () => import("./QueueDrawer").then((m) => m.QueueDrawer),
  { ssr: false }
);
const VuMeterModal = dynamic(
  () => import("./VuMeterModal").then((m) => m.VuMeterModal),
  { ssr: false }
);
const ArtworkModal = dynamic(
  () => import("./ArtworkModal").then((m) => m.ArtworkModal),
  { ssr: false }
);

function formatTime(seconds: number) {
  if (isNaN(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

/** Isolated hairline progress bar for Mobile Mini-Player Pill */
function MobileMiniProgressBar() {
  const { progress, duration } = usePlayerProgress();
  const pct = duration > 0 ? Math.min(100, (progress / duration) * 100) : 0;
  return (
    <div className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-border overflow-hidden">
      <div
        className="h-full bg-primary transition-[width] duration-150"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Isolated scrubber for Foldable / Tablet Floating Dock */
function TabletDockScrubber() {
  const { progress, duration } = usePlayerProgress();
  const { seek } = usePlayer();
  const pct = duration > 0 ? Math.min(100, (progress / duration) * 100) : 0;

  return (
    <div className="flex items-center space-x-2 w-full">
      <span className="text-[11px] font-mono tabular-nums text-textSecondary w-9 text-right flex-shrink-0">
        {formatTime(progress)}
      </span>
      <div className="relative flex-1 h-4 flex items-center">
        <div className="w-full h-1 rounded-full bg-border overflow-hidden">
          <div
            className="h-full bg-primary transition-[width] duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>
        <input
          type="range"
          aria-label="Seek track position"
          min={0}
          max={duration || 100}
          value={progress}
          onChange={(e) => seek(parseFloat(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </div>
      <span className="text-[11px] font-mono tabular-nums text-textSecondary w-9 flex-shrink-0">
        {formatTime(duration)}
      </span>
    </div>
  );
}

/** Isolated scrubber for Immersive Full-Screen Now Playing Sheet */
function FullscreenScrubber() {
  const { progress, duration } = usePlayerProgress();
  const { seek } = usePlayer();

  return (
    <div className="space-y-1.5">
      <input
        type="range"
        aria-label="Seek track position"
        min={0}
        max={duration || 100}
        value={progress}
        onChange={(e) => seek(parseFloat(e.target.value))}
        className="w-full h-1.5 bg-white/15 rounded-full appearance-none accent-[#00D4E5] cursor-pointer"
      />
      <div className="flex justify-between text-xs font-mono tabular-nums text-white/70">
        <span>{formatTime(progress)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
}

export function AudioPlayer() {
  const {
    currentTrack,
    isPlaying,
    volume,
    bitPerfectMode,
    togglePlay,
    playNext,
    playPrevious,
    isSignalPathOpen,
    setIsSignalPathOpen,
    isEqOpen,
    setIsEqOpen,
    isVisualizerOpen,
    setIsVisualizerOpen,
    isLyricsOpen,
    setIsLyricsOpen,
    isQueueOpen,
    setIsQueueOpen,
    isVuMeterOpen,
    setIsVuMeterOpen,
    isFullscreenPlayerOpen,
    setIsFullscreenPlayerOpen,
    autoplay,
    suggestedTracks,
    queue,
    currentIndex,
    switchStreamQuality,
    gaplessEnabled,
    setGaplessEnabled,
    crossfadeSeconds,
    setCrossfadeSeconds,
    isNextTrackPrebuffered,
    playbackError,
    clearPlaybackError,
  } = usePlayer();

  const [isLiked, setIsLiked] = useState(false);
  const [isArtworkModalOpen, setIsArtworkModalOpen] = useState(false);
  const [isStudioToolsOpen, setIsStudioToolsOpen] = useState(false);
  const [coverError, setCoverError] = useState(false);
  const studioToolsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCoverError(false);
  }, [currentTrack?.id]);

  useEffect(() => {
    if (!isStudioToolsOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (studioToolsRef.current && !studioToolsRef.current.contains(event.target as Node)) {
        setIsStudioToolsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsStudioToolsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [isStudioToolsOpen]);

  useEffect(() => {
    if (!isFullscreenPlayerOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreenPlayerOpen(false);
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [isFullscreenPlayerOpen, setIsFullscreenPlayerOpen]);

  const { downloadTrack, getTrackDownloadStatus, setIsManagerOpen } = useDownloads();

  const playbackErrorBanner = playbackError ? (
    <div
      role="alert"
      className="fixed bottom-40 sm:bottom-28 xl:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-lg liquid-glass-elevated flex items-start space-x-3 px-4 py-3 rounded-2xl border border-rose-500/40 select-none"
    >
      <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 flex-shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0 text-xs">
        <div className="font-semibold text-rose-600 dark:text-rose-300">Playback Error</div>
        <div className="text-textSecondary mt-0.5 break-words leading-relaxed select-text">
          {playbackError}
        </div>
      </div>
      <button
        type="button"
        onClick={clearPlaybackError}
        title="Dismiss error"
        aria-label="Dismiss playback error"
        className="flex-shrink-0 p-1.5 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-cardHover/60 transition-colors cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  ) : null;

  const modals = (
    <>
      {isArtworkModalOpen && (
        <ArtworkModal
          isOpen={isArtworkModalOpen}
          onClose={() => setIsArtworkModalOpen(false)}
          track={currentTrack}
        />
      )}
      {isSignalPathOpen && <SignalPathModal />}
      {isEqOpen && <EqualizerModal />}
      {isVuMeterOpen && <VuMeterModal />}
      {isVisualizerOpen && <AudioVisualizer />}
      {isLyricsOpen && <LyricsModal />}
      {isQueueOpen && <QueueDrawer />}
    </>
  );

  if (!currentTrack) {
    return (
      <>
        {playbackErrorBanner}
        {modals}
      </>
    );
  }

  const downloadStatus = getTrackDownloadStatus(currentTrack.title, currentTrack.artist);

  const handleDownloadCurrent = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (downloadStatus.isDownloading) {
      setIsManagerOpen(true);
      return;
    }
    await downloadTrack({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album,
      duration: currentTrack.duration,
      stream_url: currentTrack.streamUrl,
      cover_url: currentTrack.coverUrl,
      track_id: currentTrack.id,
      source: currentTrack.source || "tidal",
    });
  };

  const src = currentTrack.source || "";
  const isTidalMaster =
    src === "tidal-direct-hifi" || src === "monochrome-lossless-flac";
  const isTidalCloudAac = src === "monochrome-aac-320";
  const isSoulseek = src === "soulseek-lossless";
  const isYoutubeMusic =
    src.startsWith("youtube-music") ||
    src === "invidious-companion" ||
    src === "invidious-local" ||
    src.startsWith("web-stream");
  const isLocal =
    !isTidalMaster &&
    !isTidalCloudAac &&
    !isSoulseek &&
    !isYoutubeMusic &&
    (src.includes("local") || src === "nas" || currentTrack.id.startsWith("/"));
  const isWebOpus =
    isYoutubeMusic || isTidalCloudAac || (!isLocal && !isTidalMaster && !isSoulseek && !currentTrack.isDsd);
  const isPlayingFlac =
    isTidalMaster ||
    isSoulseek ||
    (isLocal && !isWebOpus) ||
    (!isWebOpus &&
      (!!currentTrack.format?.toUpperCase().includes("FLAC") ||
        !!currentTrack.isDsd));
  const isPlayingOpus = isWebOpus;
  const playingFileName =
    currentTrack.fileName ||
    (currentTrack.filePath ? currentTrack.filePath.split("/").pop() : null);

  const handleQualitySwitch = async (targetQuality: "flac" | "opus") => {
    if (targetQuality === "opus") {
      switchStreamQuality("opus");
      return;
    }
    const hasFlac = isLocal || downloadStatus.isDone || isTidalMaster;
    if (hasFlac) {
      switchStreamQuality("flac");
    } else if (downloadStatus.isDownloading) {
      setIsManagerOpen(true);
    } else {
      await downloadTrack({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album,
        duration: currentTrack.duration,
        stream_url: currentTrack.streamUrl,
        cover_url: currentTrack.coverUrl,
        track_id: currentTrack.id,
        source: currentTrack.source || "tidal",
      });
    }
  };

  const bitDepth = currentTrack.bitDepth || (isWebOpus ? 16 : currentTrack.hires ? 24 : 16);
  const sampleRateKhz = currentTrack.sampleRate
    ? (currentTrack.sampleRate / 1000).toFixed(1)
    : isWebOpus
    ? "48.0"
    : currentTrack.hires
    ? "96.0"
    : "44.1";

  const formatName =
    currentTrack.format || (isWebOpus ? "Opus" : currentTrack.isDsd ? "DSD64" : "FLAC");
  const isHiRes = (bitDepth > 16 || parseFloat(sampleRateKhz) > 44.1) && !isWebOpus;

  const sourceLabel = isLocal
    ? "NAS Vault (Bit-Perfect)"
    : src === "monochrome-lossless-flac"
    ? "Tidal Lossless (Cloud)"
    : isTidalCloudAac
    ? "Tidal AAC 320k (Cloud)"
    : isTidalMaster
    ? "Tidal HiFi Master"
    : isSoulseek
    ? "Soulseek Lossless P2P"
    : isYoutubeMusic
    ? "YouTube Music (Cloud)"
    : "Web Stream (Opus 160k)";

  return (
    <>
      {playbackErrorBanner}

      {/* ========================================================================= */}
      {/* 1. MOBILE FLOATING LIQUID GLASS MINI-PLAYER PILL (<640px)                 */}
      {/* ========================================================================= */}
      <div className="sm:hidden fixed inset-x-3 bottom-[calc(78px+env(safe-area-inset-bottom))] z-40 select-none">
        <div
          onClick={() => setIsFullscreenPlayerOpen(true)}
          role="button"
          tabIndex={0}
          aria-label={`Now playing ${currentTrack.title} by ${currentTrack.artist}. Tap to expand.`}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setIsFullscreenPlayerOpen(true);
            }
          }}
          className="relative liquid-glass rounded-2xl h-14 px-2.5 flex items-center justify-between cursor-pointer overflow-hidden"
        >
          <div className="flex items-center space-x-2.5 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-card flex-shrink-0 overflow-hidden border border-border flex items-center justify-center">
              {currentTrack.coverUrl && !coverError ? (
                <img
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  onError={() => setCoverError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Music className="w-5 h-5 text-textSecondary" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-textPrimary truncate leading-tight">
                {currentTrack.title}
              </div>
              <div className="text-[11px] text-textSecondary truncate mt-0.5">
                {currentTrack.artist} • {formatName} {bitDepth}b/{sampleRateKhz}k
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-1 flex-shrink-0 ml-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePlay();
              }}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="w-11 h-11 rounded-full flex items-center justify-center text-textPrimary hover:text-primary transition-colors cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                playNext();
              }}
              disabled={
                currentIndex >= queue.length - 1 &&
                (!autoplay || suggestedTracks.length === 0)
              }
              aria-label="Next track"
              className="w-11 h-11 rounded-full flex items-center justify-center text-textSecondary hover:text-textPrimary disabled:opacity-30 transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          </div>

          <MobileMiniProgressBar />
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. FOLDABLE & TABLET FLOATING LIQUID GLASS PLAYER DOCK (640px – 1279px)   */}
      {/* ========================================================================= */}
      <div className="hidden sm:flex xl:hidden fixed bottom-3 left-[var(--kv-sidebar-offset,88px)] right-3 z-40 justify-center pointer-events-none select-none transition-[left] duration-200">
        <div className="pointer-events-auto liquid-glass rounded-2xl w-full max-w-3xl h-[68px] px-3.5 flex items-center justify-between gap-3">
          {/* Leading: Artwork & Title */}
          <button
            type="button"
            onClick={() => setIsFullscreenPlayerOpen(true)}
            className="flex items-center space-x-3 min-w-0 max-w-[210px] text-left cursor-pointer group"
          >
            <div className="w-11 h-11 rounded-xl bg-card border border-border overflow-hidden flex items-center justify-center flex-shrink-0 relative">
              {currentTrack.coverUrl && !coverError ? (
                <img
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  onError={() => setCoverError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Music className="w-5 h-5 text-textSecondary" />
              )}
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                <Maximize2 className="w-3.5 h-3.5 text-white" />
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-textPrimary truncate group-hover:text-primary transition-colors">
                {currentTrack.title}
              </div>
              <div className="text-[11px] text-textSecondary truncate">
                {currentTrack.artist}
              </div>
            </div>
          </button>

          {/* Center: Transport + Scrubber */}
          <div className="flex-1 flex flex-col items-center justify-center min-w-0 max-w-sm">
            <div className="flex items-center space-x-3 mb-0.5">
              <button
                type="button"
                onClick={playPrevious}
                disabled={currentIndex <= 0}
                aria-label="Previous track"
                className="p-1.5 text-textSecondary hover:text-textPrimary disabled:opacity-30 cursor-pointer"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? "Pause" : "Play"}
                className="w-8 h-8 rounded-full bg-primary text-onPrimary flex items-center justify-center hover:brightness-110 active:scale-95 transition-all cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={playNext}
                disabled={
                  currentIndex >= queue.length - 1 &&
                  (!autoplay || suggestedTracks.length === 0)
                }
                aria-label="Next track"
                className="p-1.5 text-textSecondary hover:text-textPrimary disabled:opacity-30 cursor-pointer"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>
            </div>
            <TabletDockScrubber />
          </div>

          {/* Trailing: Quality + Studio Suite + Output + Expand */}
          <div className="flex items-center space-x-1 flex-shrink-0">
            <div className="hidden md:flex items-center bg-background/70 border border-border rounded-full p-0.5 text-[11px] font-mono mr-1">
              <button
                type="button"
                onClick={() => handleQualitySwitch("flac")}
                className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer ${
                  isPlayingFlac ? "bg-primary text-onPrimary" : "text-textSecondary hover:text-textPrimary"
                }`}
              >
                {downloadStatus.isDownloading ? `${downloadStatus.progress}%` : "FLAC"}
              </button>
              <button
                type="button"
                onClick={() => handleQualitySwitch("opus")}
                className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer ${
                  isPlayingOpus ? "bg-badgeMax text-white" : "text-textSecondary hover:text-textPrimary"
                }`}
              >
                OPUS
              </button>
            </div>

            <div className="relative" ref={studioToolsRef}>
              <button
                type="button"
                onClick={() => setIsStudioToolsOpen(!isStudioToolsOpen)}
                aria-label="Studio Audio Suite"
                className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
                  isStudioToolsOpen
                    ? "bg-primary/14 text-primary"
                    : "text-textSecondary hover:text-textPrimary hover:bg-cardHover/60"
                }`}
              >
                <Sliders className="w-4 h-4" />
              </button>

              {isStudioToolsOpen && (
                <div className="absolute bottom-full mb-3 right-0 w-72 liquid-glass-elevated rounded-2xl p-3 z-50 space-y-2 text-textPrimary">
                  <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-textSecondary border-b border-border flex items-center justify-between">
                    <span>Studio Audio Suite</span>
                    <span className="text-primary font-mono">DSP</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-card border border-border flex items-center justify-between">
                    <span className="text-xs font-semibold">Gapless ({crossfadeSeconds}s)</span>
                    <button
                      type="button"
                      onClick={() => setGaplessEnabled(!gaplessEnabled)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                        gaplessEnabled ? "bg-accent text-white" : "bg-cardHover text-textSecondary"
                      }`}
                    >
                      {gaplessEnabled ? "On" : "Off"}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEqOpen(true);
                      setIsStudioToolsOpen(false);
                    }}
                    className="w-full flex items-center space-x-2.5 p-2.5 rounded-xl bg-card hover:bg-cardHover/60 border border-border text-xs font-semibold cursor-pointer"
                  >
                    <Sliders className="w-4 h-4 text-purple-500" />
                    <span>Parametric Equalizer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsVisualizerOpen(true);
                      setIsStudioToolsOpen(false);
                    }}
                    className="w-full flex items-center space-x-2.5 p-2.5 rounded-xl bg-card hover:bg-cardHover/60 border border-border text-xs font-semibold cursor-pointer"
                  >
                    <Activity className="w-4 h-4 text-primary" />
                    <span>Spectrum Analyzer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsVuMeterOpen(true);
                      setIsStudioToolsOpen(false);
                    }}
                    className="w-full flex items-center space-x-2.5 p-2.5 rounded-xl bg-card hover:bg-cardHover/60 border border-border text-xs font-semibold cursor-pointer"
                  >
                    <Gauge className="w-4 h-4 text-badgeMax" />
                    <span>VU Meters</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsLyricsOpen(!isLyricsOpen)}
              aria-label="Lyrics"
              className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
                isLyricsOpen
                  ? "text-primary bg-primary/14"
                  : "text-textSecondary hover:text-textPrimary"
              }`}
            >
              <Mic2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setIsQueueOpen(!isQueueOpen)}
              aria-label="Play queue"
              className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
                isQueueOpen
                  ? "text-primary bg-primary/14"
                  : "text-textSecondary hover:text-textPrimary"
              }`}
            >
              <ListMusic className="w-4 h-4" />
            </button>

            <DevicePickerPopover placement="top" />
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. IMMERSIVE FULL-SCREEN "NOW PLAYING" SHEET (1-Pane Mobile | 2-Pane Split) */}
      {/* ========================================================================= */}
      {isFullscreenPlayerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Now Playing"
          className="fixed inset-0 z-50 bg-[#07080B] text-white flex flex-col justify-between p-4 sm:p-8 pb-safe overflow-y-auto select-none"
        >
          {/* Ambient Blurred Album Backdrop */}
          {currentTrack.coverUrl && !coverError && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 opacity-30 blur-3xl scale-125"
              style={{
                backgroundImage: `url(${currentTrack.coverUrl})`,
                backgroundPosition: "center",
                backgroundSize: "cover",
              }}
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 bg-gradient-to-b from-black/55 via-black/70 to-black/90"
          />

          {/* Top Bar with Grabber & Dismiss */}
          <div className="relative z-10 max-w-5xl w-full mx-auto">
            <div className="w-10 h-1 rounded-full bg-white/30 mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsFullscreenPlayerOpen(false)}
                aria-label="Close Now Playing"
                className="w-11 h-11 rounded-full liquid-glass-clear flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
              >
                <ChevronDown className="w-6 h-6" />
              </button>

              <div className="text-center px-3 min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#00D4E5] block truncate">
                  {sourceLabel}
                </span>
                <p
                  className="text-xs font-medium text-white/80 truncate max-w-[240px] sm:max-w-md"
                  title={playingFileName || currentTrack.album || formatName}
                >
                  {playingFileName || currentTrack.album || formatName}
                </p>
              </div>

              <button
                type="button"
                onClick={handleDownloadCurrent}
                aria-label="Download FLAC to NAS"
                className="w-11 h-11 rounded-full liquid-glass-clear flex items-center justify-center cursor-pointer"
              >
                {downloadStatus.isDownloading ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#00D4E5]" />
                ) : downloadStatus.isDone ? (
                  <Check className="w-5 h-5 text-emerald-400" />
                ) : (
                  <Download className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>

          {/* Main Content: 1-Pane Vertical on Mobile, Hinge-Safe 2-Pane Split on Foldable/Tablet/Desktop */}
          <div className="relative z-10 max-w-5xl w-full mx-auto my-auto py-4 grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-10 items-center foldable-two-pane">
            {/* Pane 1: Artwork */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setIsArtworkModalOpen(true)}
                aria-label="Inspect ultra-HD artwork"
                className="w-[74vw] h-[74vw] max-w-[340px] max-h-[340px] sm:w-full sm:h-auto sm:aspect-square sm:max-w-[400px] rounded-2xl overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.85)] border border-white/15 flex items-center justify-center bg-white/5 cursor-pointer group relative"
              >
                {currentTrack.coverUrl && !coverError ? (
                  <img
                    src={currentTrack.coverUrl}
                    alt={currentTrack.title}
                    onError={() => setCoverError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Music className="w-20 h-20 text-white/40" />
                )}
                <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                  <Maximize2 className="w-6 h-6 text-white" />
                </div>
              </button>
            </div>

            {/* Pane 2: Controls & Metadata */}
            <div className="space-y-5 min-w-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl sm:text-2xl font-bold text-white truncate">
                    {currentTrack.title}
                  </h2>
                  <p className="text-sm sm:text-base text-white/75 truncate mt-0.5">
                    {currentTrack.artist}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <span className="text-xs font-mono text-white/70">
                      {formatName} • {bitDepth}b/{sampleRateKhz}kHz • DR{currentTrack.drScore || 12}
                    </span>
                    <div className="inline-flex items-center bg-white/10 border border-white/15 rounded-full p-0.5 text-[11px] font-mono font-semibold">
                      <button
                        type="button"
                        onClick={() => handleQualitySwitch("flac")}
                        className={`px-2.5 py-0.5 rounded-full cursor-pointer ${
                          isPlayingFlac ? "bg-[#00D4E5] text-black" : "text-white/75 hover:text-white"
                        }`}
                      >
                        {downloadStatus.isDownloading ? `${downloadStatus.progress}%` : "FLAC"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQualitySwitch("opus")}
                        className={`px-2.5 py-0.5 rounded-full cursor-pointer ${
                          isPlayingOpus ? "bg-amber-400 text-black" : "text-white/75 hover:text-white"
                        }`}
                      >
                        OPUS
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsLiked(!isLiked)}
                  aria-label={isLiked ? "Remove favorite" : "Favorite track"}
                  className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer ${
                    isLiked ? "text-[#00D4E5]" : "text-white/70 hover:text-white"
                  }`}
                >
                  <Heart className={`w-6 h-6 ${isLiked ? "fill-[#00D4E5]" : ""}`} />
                </button>
              </div>

              <FullscreenScrubber />

              <div className="flex items-center justify-between px-2">
                <button
                  type="button"
                  aria-label="Shuffle"
                  className="w-11 h-11 rounded-full flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                >
                  <Shuffle className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={playPrevious}
                  disabled={currentIndex <= 0}
                  aria-label="Previous track"
                  className="w-12 h-12 rounded-full flex items-center justify-center text-white disabled:opacity-30 cursor-pointer"
                >
                  <SkipBack className="w-7 h-7 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? "Pause" : "Play"}
                  className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center shadow-2xl active:scale-95 transition-transform cursor-pointer"
                >
                  {isPlaying ? (
                    <Pause className="w-7 h-7 fill-current" />
                  ) : (
                    <Play className="w-7 h-7 fill-current ml-1" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={playNext}
                  disabled={
                    currentIndex >= queue.length - 1 &&
                    (!autoplay || suggestedTracks.length === 0)
                  }
                  aria-label="Next track"
                  className="w-12 h-12 rounded-full flex items-center justify-center text-white disabled:opacity-30 cursor-pointer"
                >
                  <SkipForward className="w-7 h-7 fill-current" />
                </button>
                <button
                  type="button"
                  aria-label="Repeat"
                  className="w-11 h-11 rounded-full flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                >
                  <Repeat className="w-5 h-5" />
                </button>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-white/15">
                <button
                  type="button"
                  onClick={() => {
                    setIsFullscreenPlayerOpen(false);
                    setIsSignalPathOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-full text-xs font-mono font-semibold border border-amber-400/40 bg-amber-500/15 text-amber-300 flex items-center space-x-1.5 cursor-pointer min-w-0"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {isHiRes ? "MAX" : "HIGH"} • {bitDepth}b/{sampleRateKhz}k
                  </span>
                </button>

                <div className="flex items-center space-x-1 text-white/80">
                  <DevicePickerPopover placement="top" />
                  <button
                    type="button"
                    onClick={() => {
                      setIsFullscreenPlayerOpen(false);
                      setIsLyricsOpen(true);
                    }}
                    aria-label="Lyrics"
                    className="w-11 h-11 rounded-full flex items-center justify-center hover:text-[#00D4E5] cursor-pointer"
                  >
                    <Mic2 className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsFullscreenPlayerOpen(false);
                      setIsQueueOpen(true);
                    }}
                    aria-label="Play queue"
                    className="w-11 h-11 rounded-full flex items-center justify-center hover:text-[#00D4E5] cursor-pointer"
                  >
                    <ListMusic className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsFullscreenPlayerOpen(false);
                      setIsEqOpen(true);
                    }}
                    aria-label="Parametric Equalizer"
                    className="w-11 h-11 rounded-full flex items-center justify-center hover:text-[#00D4E5] cursor-pointer"
                  >
                    <Sliders className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 h-2 shrink-0" />
        </div>
      )}

      {modals}
    </>
  );
}
