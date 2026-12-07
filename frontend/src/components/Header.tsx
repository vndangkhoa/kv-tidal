"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Sparkles,
  Download,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Sliders,
  Activity,
  Gauge,
  Mic2,
  ListMusic,
  Volume2,
  VolumeX,
  Lock,
  Unlock,
  Music,
  Maximize2,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { usePlayer, usePlayerProgress } from "@/context/PlayerContext";
import { useDownloads } from "@/context/DownloadContext";
import { DevicePickerPopover } from "@/components/DevicePickerPopover";

function formatTime(seconds: number) {
  if (isNaN(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

/**
 * Isolated 60Hz progress LCD capsule for the Desktop Top Transport Bar
 * so playback ticks never re-render the rest of Header or pages.
 */
function DesktopTopLcdCapsule() {
  const { progress, duration } = usePlayerProgress();
  const {
    currentTrack,
    seek,
    bitPerfectMode,
    setBitPerfectMode,
    setIsFullscreenPlayerOpen,
    setIsSignalPathOpen,
  } = usePlayer();
  const router = useRouter();
  const [timeMode, setTimeMode] = useState<"elapsed" | "remaining" | "frames">("elapsed");
  const [coverError, setCoverError] = useState(false);

  useEffect(() => {
    setCoverError(false);
  }, [currentTrack?.id]);

  if (!currentTrack) {
    return (
      <div className="flex items-center justify-between w-full max-w-[520px] h-12 px-3.5 rounded-2xl bg-card/85 border border-border shadow-sm">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-primary/12 border border-primary/25 flex items-center justify-center flex-shrink-0">
            <Logo className="w-4 h-3 text-primary" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-textPrimary truncate">
              KV-Tidal Studio
            </div>
            <div className="text-[11px] text-textSecondary truncate">
              Select a track or album to start lossless playback
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => setBitPerfectMode(!bitPerfectMode)}
            title="Toggle Bit-Perfect Direct vs Studio DSP"
            className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
              bitPerfectMode
                ? "bg-emerald-500/12 text-accent border-emerald-500/30"
                : "bg-purple-500/12 text-purple-600 dark:text-purple-400 border-purple-500/30"
            }`}
          >
            {bitPerfectMode ? "Bit-Perfect" : "DSP Active"}
          </button>
          <button
            type="button"
            onClick={() => router.push("/search/")}
            className="px-2.5 py-1 rounded-full bg-background/80 hover:bg-cardHover border border-border text-[11px] font-medium text-textSecondary hover:text-textPrimary transition-colors cursor-pointer"
          >
            Search
          </button>
        </div>
      </div>
    );
  }

  const src = currentTrack.source || "";
  const isCloudSource =
    src === "tidal-direct-hifi" ||
    src === "monochrome-lossless-flac" ||
    src === "monochrome-aac-320" ||
    src === "soulseek-lossless" ||
    src.startsWith("youtube-music") ||
    src === "invidious-companion" ||
    src === "invidious-local" ||
    src.startsWith("web-stream");
  const isLocalTrack =
    !isCloudSource &&
    (src.includes("local") || src === "nas" || currentTrack.id.startsWith("/"));
  const isWebOpus =
    src.startsWith("web-stream") ||
    src.startsWith("youtube-music") ||
    src === "invidious-companion" ||
    src === "monochrome-aac-320" ||
    (!isLocalTrack &&
      src !== "tidal-direct-hifi" &&
      src !== "monochrome-lossless-flac" &&
      src !== "soulseek-lossless" &&
      !currentTrack.isDsd);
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

  const renderTime = () => {
    if (timeMode === "remaining") {
      return `-${formatTime(Math.max(0, duration - progress))}`;
    }
    if (timeMode === "frames") {
      const sr = currentTrack.sampleRate || (currentTrack.hires ? 96000 : 44100);
      return `F# ${((progress * sr) / 1000000).toFixed(2)}M`;
    }
    return formatTime(progress);
  };

  const cycleTimeMode = () => {
    setTimeMode((prev) =>
      prev === "elapsed" ? "remaining" : prev === "remaining" ? "frames" : "elapsed"
    );
  };

  const pct = duration > 0 ? Math.min(100, (progress / duration) * 100) : 0;

  return (
    <div className="relative flex items-center w-full max-w-[540px] h-12 px-2.5 rounded-2xl bg-card/90 border border-border shadow-sm overflow-hidden">
      {/* Album Art */}
      <button
        type="button"
        onClick={() => setIsFullscreenPlayerOpen(true)}
        aria-label="Open Now Playing view"
        title="Expand Now Playing"
        className="w-8 h-8 rounded-lg bg-background border border-border overflow-hidden flex items-center justify-center flex-shrink-0 group relative cursor-pointer mr-3"
      >
        {currentTrack.coverUrl && !coverError ? (
          <img
            src={currentTrack.coverUrl}
            alt={currentTrack.title}
            onError={() => setCoverError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <Music className="w-4 h-4 text-textSecondary" />
        )}
        <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
          <Maximize2 className="w-3.5 h-3.5 text-white" />
        </div>
      </button>

      {/* Metadata + Inline Scrubber */}
      <div className="flex-1 min-w-0 pr-2">
        <div className="flex items-center justify-between space-x-2">
          <button
            type="button"
            onClick={() => setIsFullscreenPlayerOpen(true)}
            className="min-w-0 text-left flex items-baseline space-x-1.5 hover:text-primary transition-colors cursor-pointer"
          >
            <span className="text-xs font-semibold text-textPrimary truncate">
              {currentTrack.title}
            </span>
            <span className="text-[11px] text-textSecondary truncate hidden 2xl:inline">
              — {currentTrack.artist}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsSignalPathOpen(true)}
            title="Inspect Signal Path"
            className="text-[11px] font-mono text-primary hover:underline flex-shrink-0 cursor-pointer"
          >
            {bitDepth}b/{sampleRateKhz}k {formatName}
          </button>
        </div>

        <div className="flex items-center space-x-2 mt-0.5">
          <button
            type="button"
            onClick={cycleTimeMode}
            title="Toggle Elapsed / Remaining / Frames"
            className="text-[11px] font-mono tabular-nums text-textSecondary hover:text-textPrimary cursor-pointer flex-shrink-0"
          >
            {renderTime()}
          </button>
          <div className="relative flex-1 flex items-center h-3 group">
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
          <span className="text-[11px] font-mono tabular-nums text-textSecondary flex-shrink-0">
            {formatTime(duration)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [isStudioToolsOpen, setIsStudioToolsOpen] = useState(false);
  const studioToolsRef = useRef<HTMLDivElement>(null);

  const {
    currentTrack,
    isPlaying,
    volume,
    isVolumeLocked,
    toggleVolumeLock,
    bitPerfectMode,
    setBitPerfectMode,
    togglePlay,
    setVolume,
    playNext,
    playPrevious,
    queue,
    currentIndex,
    autoplay,
    suggestedTracks,
    streamQuality,
    switchStreamQuality,
    gaplessEnabled,
    setGaplessEnabled,
    crossfadeSeconds,
    setCrossfadeSeconds,
    isNextTrackPrebuffered,
    setIsSignalPathOpen,
    setIsEqOpen,
    setIsVisualizerOpen,
    setIsVuMeterOpen,
    isLyricsOpen,
    setIsLyricsOpen,
    isQueueOpen,
    setIsQueueOpen,
    getLiveTelemetry,
  } = usePlayer();

  const { activeJobs, setIsManagerOpen, downloadTrack, getTrackDownloadStatus } = useDownloads();
  const [telemetryBitrate, setTelemetryBitrate] = useState<number>(0);

  useEffect(() => {
    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement;
      setScrolled((target?.scrollTop || 0) > 12);
    };
    const mainEl = document.getElementById("main-content");
    if (mainEl) {
      mainEl.addEventListener("scroll", handleScroll, { passive: true });
      return () => mainEl.removeEventListener("scroll", handleScroll);
    }
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      const data = getLiveTelemetry();
      setTelemetryBitrate(data.instantBitrateKbps);
    }, 1000);
    return () => clearInterval(interval);
  }, [getLiveTelemetry]);

  useEffect(() => {
    if (!isStudioToolsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (studioToolsRef.current && !studioToolsRef.current.contains(e.target as Node)) {
        setIsStudioToolsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsStudioToolsOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [isStudioToolsOpen]);

  const pageTitle = (() => {
    if (pathname?.startsWith("/search")) return "Search";
    if (pathname?.startsWith("/library")) return "Library";
    if (pathname?.startsWith("/files")) return "NAS Files";
    if (pathname?.startsWith("/settings")) return "Settings";
    return "Listen Now";
  })();

  const downloadStatus = currentTrack
    ? getTrackDownloadStatus(currentTrack.title, currentTrack.artist)
    : null;

  const isLocal =
    !!currentTrack &&
    (currentTrack.source?.includes("local") ||
      currentTrack.source === "nas" ||
      currentTrack.id.startsWith("/"));
  const isTidalMaster = currentTrack?.source === "tidal-direct-hifi";
  const isSoulseek = currentTrack?.source === "soulseek-lossless";
  const isWebOpus =
    !!currentTrack &&
    (currentTrack.source === "web-stream-opus" ||
      (!isLocal && !isTidalMaster && !isSoulseek && !currentTrack.isDsd));
  const isPlayingFlac =
    !!currentTrack &&
    !isWebOpus &&
    (isLocal ||
      isTidalMaster ||
      isSoulseek ||
      !!currentTrack.format?.toUpperCase().includes("FLAC") ||
      !!currentTrack.isDsd);

  const handleQualitySwitch = async (targetQuality: "flac" | "opus") => {
    if (!currentTrack) return;
    if (targetQuality === "opus") {
      switchStreamQuality("opus");
      return;
    }
    const hasFlac = isLocal || downloadStatus?.isDone || isTidalMaster;
    if (hasFlac) {
      switchStreamQuality("flac");
    } else if (downloadStatus?.isDownloading) {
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

  const renderDownloadButton = () => {
    if (activeJobs.length > 0) {
      const primaryJob = activeJobs[0];
      const pct = Math.min(100, Math.max(0, primaryJob.progress_percent));
      const strokeCircumference = 2 * Math.PI * 9;
      const strokeDashoffset = strokeCircumference - (strokeCircumference * pct) / 100;

      return (
        <button
          type="button"
          onClick={() => setIsManagerOpen(true)}
          aria-label={`Downloads: ${pct}%`}
          title={`${primaryJob.title} (${pct}%) — Open download queue`}
          className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-full bg-primary/14 border border-primary/35 text-primary text-[11px] font-mono font-semibold cursor-pointer min-h-[36px]"
        >
          <div className="relative w-4 h-4 flex items-center justify-center">
            <svg className="w-4 h-4 -rotate-90" viewBox="0 0 24 24">
              <circle
                cx="12"
                cy="12"
                r="9"
                className="text-border"
                strokeWidth="2.5"
                stroke="currentColor"
                fill="transparent"
              />
              <circle
                cx="12"
                cy="12"
                r="9"
                className="text-primary transition-all duration-300"
                strokeWidth="2.5"
                strokeDasharray={strokeCircumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                stroke="currentColor"
                fill="transparent"
              />
            </svg>
            <Download className="w-2.5 h-2.5 text-primary absolute" />
          </div>
          <span>{pct}%</span>
          {activeJobs.length > 1 && (
            <span className="px-1.5 rounded-full bg-primary text-onPrimary text-[11px] font-bold">
              +{activeJobs.length - 1}
            </span>
          )}
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => setIsManagerOpen(true)}
        aria-label="Open NAS Download Pipeline"
        title="NAS Download Pipeline"
        className="w-9 h-9 rounded-full flex items-center justify-center text-textSecondary hover:text-textPrimary hover:bg-cardHover/60 transition-colors cursor-pointer"
      >
        <Download className="w-4 h-4" />
      </button>
    );
  };

  return (
    <header className="sticky top-0 z-30 pt-safe px-3 sm:px-6 lg:px-8 pt-2 pb-1 pointer-events-none select-none">
      {/* ===================================================================== */}
      {/* 1. MOBILE / FOLDABLE / TABLET COMPACT LIQUID GLASS HEADER (<1280px)   */}
      {/* ===================================================================== */}
      <div
        className={`xl:hidden pointer-events-auto liquid-glass rounded-2xl h-13 min-h-[50px] px-3 sm:px-4 flex items-center justify-between transition-all ${
          scrolled ? "shadow-md" : ""
        }`}
      >
        {/* Leading: Mobile Brand or Tablet Back/Forward + Section Title */}
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="hidden sm:flex items-center space-x-1">
            <button
              type="button"
              onClick={() => router.back()}
              aria-label="Go back"
              title="Back"
              className="w-8 h-8 rounded-full flex items-center justify-center text-textSecondary hover:text-textPrimary hover:bg-cardHover/60 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => router.forward()}
              aria-label="Go forward"
              title="Forward"
              className="w-8 h-8 rounded-full flex items-center justify-center text-textSecondary hover:text-textPrimary hover:bg-cardHover/60 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <Link href="/" className="flex sm:hidden items-center space-x-2 flex-shrink-0">
            <Logo className="w-5 h-3.5 text-textPrimary" />
          </Link>

          <span className="text-sm font-semibold text-textPrimary truncate">{pageTitle}</span>
        </div>

        {/* Trailing: Compact Quick Controls */}
        <div className="flex items-center space-x-1.5 flex-shrink-0">
          {currentTrack && (
            <button
              type="button"
              onClick={() => setIsSignalPathOpen(true)}
              aria-label="Inspect audio signal path"
              title="Inspect Bit-Perfect Hardware Signal Chain"
              className="flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-background/70 border border-border text-[11px] font-mono text-primary cursor-pointer"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  bitPerfectMode ? "bg-accent" : "bg-purple-500"
                }`}
              />
              <span className="hidden sm:inline">
                {currentTrack.bitDepth || 24}b/
                {((currentTrack.sampleRate || 96000) / 1000).toFixed(1)}k
              </span>
              <span className="sm:hidden">
                {((currentTrack.sampleRate || 96000) / 1000).toFixed(0)}k
              </span>
              {telemetryBitrate > 0 && (
                <span className="hidden md:inline text-textSecondary">
                  • {telemetryBitrate} kbps
                </span>
              )}
            </button>
          )}

          {pathname !== "/search" && pathname !== "/search/" && (
            <Link
              href="/search/"
              aria-label="Search"
              className="sm:hidden w-9 h-9 rounded-full flex items-center justify-center text-textSecondary hover:text-textPrimary hover:bg-cardHover/60 transition-colors"
            >
              <Search className="w-4 h-4" />
            </Link>
          )}

          {renderDownloadButton()}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 2. DESKTOP TOP LIQUID GLASS TRANSPORT BAR (>=1280px, macOS Apple Music) */}
      {/* ===================================================================== */}
      <div className="hidden xl:flex pointer-events-auto liquid-glass rounded-2xl h-[68px] px-4 items-center justify-between gap-3">
        {/* Group 1 (Leading): History + Transport Controls */}
        <div className="flex items-center space-x-3 flex-shrink-0">
          <div className="flex items-center space-x-1 pr-2 border-r border-border">
            <button
              type="button"
              onClick={() => router.back()}
              aria-label="Go back"
              title="Back"
              className="w-8 h-8 rounded-full flex items-center justify-center text-textSecondary hover:text-textPrimary hover:bg-cardHover/60 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => router.forward()}
              aria-label="Go forward"
              title="Forward"
              className="w-8 h-8 rounded-full flex items-center justify-center text-textSecondary hover:text-textPrimary hover:bg-cardHover/60 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center space-x-1.5">
            <button
              type="button"
              aria-label="Shuffle"
              title="Shuffle"
              className="w-8 h-8 rounded-full flex items-center justify-center text-textSecondary hover:text-textPrimary hover:bg-cardHover/60 transition-colors cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={playPrevious}
              disabled={!currentTrack || currentIndex <= 0}
              aria-label="Previous track"
              title="Previous Track"
              className="w-8 h-8 rounded-full flex items-center justify-center text-textPrimary disabled:opacity-30 hover:bg-cardHover/60 transition-colors cursor-pointer"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              disabled={!currentTrack}
              aria-label={isPlaying ? "Pause" : "Play"}
              title={isPlaying ? "Pause" : "Play"}
              className="w-9 h-9 rounded-full bg-primary text-onPrimary disabled:opacity-35 flex items-center justify-center hover:brightness-110 active:scale-95 transition-all shadow-sm cursor-pointer"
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
                !currentTrack ||
                (currentIndex >= queue.length - 1 &&
                  (!autoplay || suggestedTracks.length === 0))
              }
              aria-label="Next track"
              title={
                isNextTrackPrebuffered
                  ? `Next Track Ready (${crossfadeSeconds > 0 ? `${crossfadeSeconds}s Crossfade` : "0ms Gapless"})`
                  : "Next Track"
              }
              className="relative w-8 h-8 rounded-full flex items-center justify-center text-textPrimary disabled:opacity-30 hover:bg-cardHover/60 transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4 fill-current" />
              {gaplessEnabled && isNextTrackPrebuffered && (
                <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-accent" />
              )}
            </button>
            <button
              type="button"
              aria-label="Repeat"
              title="Repeat"
              className="w-8 h-8 rounded-full flex items-center justify-center text-textSecondary hover:text-textPrimary hover:bg-cardHover/60 transition-colors cursor-pointer"
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Group 2 (Center): Apple Music LCD Now-Playing Capsule */}
        <div className="flex-1 flex justify-center min-w-0 px-2">
          <DesktopTopLcdCapsule />
        </div>

        {/* Group 3 (Trailing): Stream Quality, Studio Suite, Output Device, Volume, Downloads */}
        <div className="flex items-center space-x-1.5 flex-shrink-0">
          {/* Stream Quality Capsule */}
          {currentTrack && (
            <div className="flex items-center bg-background/70 border border-border rounded-full p-0.5 text-[11px] font-mono">
              <button
                type="button"
                onClick={() => handleQualitySwitch("flac")}
                title={
                  isPlayingFlac
                    ? "Bit-Perfect Lossless FLAC Active"
                    : downloadStatus?.isDownloading
                    ? `Downloading FLAC (${downloadStatus.progress}%)`
                    : "Switch to FLAC"
                }
                className={`px-2 py-0.5 rounded-full transition-colors cursor-pointer flex items-center space-x-1 font-semibold ${
                  isPlayingFlac
                    ? "bg-primary text-onPrimary"
                    : downloadStatus?.isDownloading
                    ? "bg-primary/20 text-primary animate-pulse"
                    : "text-textSecondary hover:text-textPrimary"
                }`}
              >
                {downloadStatus?.isDownloading ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>{downloadStatus.progress > 0 ? `${downloadStatus.progress}%` : "FLAC"}</span>
                  </>
                ) : (
                  <span>FLAC</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleQualitySwitch("opus")}
                title="Fast 160kbps Opus Stream"
                className={`px-2 py-0.5 rounded-full transition-colors cursor-pointer font-semibold ${
                  isWebOpus && streamQuality === "opus"
                    ? "bg-badgeMax text-white"
                    : isWebOpus
                    ? "bg-badgeMax/20 text-badgeMax"
                    : "text-textSecondary hover:text-textPrimary"
                }`}
              >
                OPUS
              </button>
              <button
                type="button"
                onClick={() => setIsSignalPathOpen(true)}
                aria-label="Inspect Signal Path"
                title="Inspect Hardware Signal Chain"
                className="px-1.5 py-0.5 text-textSecondary hover:text-primary transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Studio Audio Suite Popover */}
          <div className="relative" ref={studioToolsRef}>
            <button
              type="button"
              onClick={() => setIsStudioToolsOpen(!isStudioToolsOpen)}
              aria-label="Studio Audio Suite"
              aria-expanded={isStudioToolsOpen}
              title="Studio Audio Suite (EQ, Visualizer, VU Meters, Gapless)"
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                isStudioToolsOpen
                  ? "bg-primary/14 text-primary"
                  : "text-textSecondary hover:text-textPrimary hover:bg-cardHover/60"
              }`}
            >
              <Sliders className="w-4 h-4" />
            </button>

            {isStudioToolsOpen && (
              <div className="absolute top-full mt-3 right-0 w-72 liquid-glass-elevated rounded-2xl p-3 z-50 space-y-2 text-textPrimary">
                <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-textSecondary border-b border-border flex items-center justify-between">
                  <span>Studio Audio Suite</span>
                  <button
                    type="button"
                    onClick={() => setBitPerfectMode(!bitPerfectMode)}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono cursor-pointer ${
                      bitPerfectMode
                        ? "bg-emerald-500/12 text-accent"
                        : "bg-purple-500/12 text-purple-500 dark:text-purple-400"
                    }`}
                  >
                    {bitPerfectMode ? "Direct" : "DSP"}
                  </button>
                </div>

                {/* Gapless & Crossfade */}
                <div className="p-2.5 rounded-xl bg-card border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-textPrimary flex items-center space-x-1.5">
                        <span>Gapless & Crossfade</span>
                        {gaplessEnabled && isNextTrackPrebuffered && (
                          <span className="px-1.5 py-0.5 rounded text-[11px] font-mono bg-emerald-500/15 text-accent">
                            Ready
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-textSecondary">
                        {gaplessEnabled
                          ? crossfadeSeconds > 0
                            ? `${crossfadeSeconds}s overlap crossfade`
                            : "0ms seamless dual-deck"
                          : "Standard transition"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGaplessEnabled(!gaplessEnabled)}
                      aria-label="Toggle Gapless Playback"
                      className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        gaplessEnabled ? "bg-accent" : "bg-cardHover"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                          gaplessEnabled ? "translate-x-4" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  {gaplessEnabled && (
                    <div className="grid grid-cols-6 gap-1 pt-1 border-t border-border">
                      {[0, 2, 4, 6, 8, 12].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setCrossfadeSeconds(sec)}
                          className={`py-1 rounded-lg text-[11px] font-mono font-semibold cursor-pointer border ${
                            crossfadeSeconds === sec
                              ? "bg-primary text-onPrimary border-primary"
                              : "bg-background text-textSecondary border-border hover:text-textPrimary"
                          }`}
                        >
                          {sec === 0 ? "0ms" : `${sec}s`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsEqOpen(true);
                    setIsStudioToolsOpen(false);
                  }}
                  className="w-full flex items-center space-x-3 p-2.5 rounded-xl bg-card hover:bg-cardHover/60 border border-border text-left transition-colors cursor-pointer"
                >
                  <Sliders className="w-4 h-4 text-purple-500 dark:text-purple-400 flex-shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-textPrimary">Parametric Equalizer</div>
                    <div className="text-[11px] text-textSecondary">10-band studio EQ & AutoEQ</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsVisualizerOpen(true);
                    setIsStudioToolsOpen(false);
                  }}
                  className="w-full flex items-center space-x-3 p-2.5 rounded-xl bg-card hover:bg-cardHover/60 border border-border text-left transition-colors cursor-pointer"
                >
                  <Activity className="w-4 h-4 text-primary flex-shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-textPrimary">Spectrum Analyzer</div>
                    <div className="text-[11px] text-textSecondary">Real-time FFT visualizer</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsVuMeterOpen(true);
                    setIsStudioToolsOpen(false);
                  }}
                  className="w-full flex items-center space-x-3 p-2.5 rounded-xl bg-card hover:bg-cardHover/60 border border-border text-left transition-colors cursor-pointer"
                >
                  <Gauge className="w-4 h-4 text-badgeMax flex-shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-textPrimary">Ballistic VU Meters</div>
                    <div className="text-[11px] text-textSecondary">Accuphase / McIntosh needles</div>
                  </div>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsLyricsOpen(!isLyricsOpen)}
            aria-label="Toggle lyrics"
            title="Synced Lyrics"
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              isLyricsOpen
                ? "text-primary bg-primary/14"
                : "text-textSecondary hover:text-textPrimary hover:bg-cardHover/60"
            }`}
          >
            <Mic2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsQueueOpen(!isQueueOpen)}
            aria-label="Toggle play queue"
            title="Queue & Up Next"
            className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              isQueueOpen
                ? "text-primary bg-primary/14"
                : "text-textSecondary hover:text-textPrimary hover:bg-cardHover/60"
            }`}
          >
            <ListMusic className="w-4 h-4" />
            {queue.length > 1 && (
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-primary" />
            )}
          </button>

          <DevicePickerPopover placement="bottom" />

          {/* Volume */}
          <div className="flex items-center space-x-1.5 pl-1.5 border-l border-border">
            {bitPerfectMode ? (
              <button
                type="button"
                onClick={toggleVolumeLock}
                aria-label={isVolumeLocked ? "Unlock bit-perfect volume" : "Lock bit-perfect volume"}
                title={
                  isVolumeLocked
                    ? "Bit-Perfect Direct: Locked at 100%. Click to unlock."
                    : "Volume unlocked. Click to lock at 100%."
                }
                className={`p-1.5 rounded-lg cursor-pointer ${
                  isVolumeLocked
                    ? "text-accent bg-emerald-500/12"
                    : "text-badgeMax bg-amber-500/12"
                }`}
              >
                {isVolumeLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setVolume(volume === 0 ? 0.85 : 0)}
                aria-label={volume === 0 ? "Unmute" : "Mute"}
                className="p-1.5 rounded-lg text-textSecondary hover:text-textPrimary cursor-pointer"
              >
                {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            )}
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.01}
              value={bitPerfectMode && isVolumeLocked ? 1.0 : volume}
              disabled={bitPerfectMode && isVolumeLocked}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="w-16 h-1 rounded-full appearance-none cursor-pointer accent-primary bg-border disabled:opacity-50"
            />
          </div>

          {renderDownloadButton()}
        </div>
      </div>
    </header>
  );
}
