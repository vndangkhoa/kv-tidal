"use client";

import React, { useEffect, useState, Suspense, useMemo, useCallback, useRef, useDeferredValue } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { LibraryAlbum, LibraryArtist, LibraryTrack, MappedFolder, PlayableTrack } from "@/types";
import { usePlayer } from "@/context/PlayerContext";
import { TrackRow } from "@/components/TrackRow";
import { AlphabetScroller } from "@/components/AlphabetScroller";
import { getSortLetter, buildLetterIndexMap } from "@/utils/alphabet";
import {
  readLibrarySummaryCache,
  writeLibrarySummaryCache,
  consumeBootLibraryPromise,
} from "@/lib/homeCache";

const AlbumModal = dynamic(
  () => import("@/components/AlbumModal").then((m) => m.AlbumModal),
  { ssr: false }
);
const ArtistModal = dynamic(
  () => import("@/components/ArtistModal").then((m) => m.ArtistModal),
  { ssr: false }
);
import {
  Library,
  RefreshCw,
  Folder,
  Music2,
  Users,
  Disc,
  Play,
  Sparkles,
  ShieldCheck,
  Award,
  Zap,
  Search,
  ArrowUpDown,
} from "lucide-react";

interface LibraryCache {
  albums: LibraryAlbum[];
  artists: LibraryArtist[];
  tracks: LibraryTrack[];
  mappedFolders: MappedFolder[];
  totalTracks: number;
  totalHires: number;
}

let globalLibraryCache: LibraryCache | null = null;

function normalizeVi(s: string): string {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase();
}

function getArtistInitial(name: string): string {
  const cleaned = (name || "").replace(/^[^\p{L}\p{N}]+/u, "").trim();
  const ch = cleaned.charAt(0) || (name || "").trim().charAt(0);
  return ch ? ch.toUpperCase() : "♪";
}

function LibraryArtistAvatar({ artistId, name }: { artistId: string; name: string }) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  const src = `/rest/getCoverArt.view?id=artist-${encodeURIComponent(artistId)}`;

  return (
    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full overflow-hidden border border-border/80 bg-primary/12 flex-shrink-0 relative flex items-center justify-center shadow-sm text-primary font-bold text-sm select-none">
      <span aria-hidden="true">{getArtistInitial(name)}</span>
      {!errored && (
        <img
          src={src}
          alt={name}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setErrored(true)}
          className={`w-full h-full object-cover absolute inset-0 transition-opacity duration-200 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
}

function LibraryContent() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");

  const [albums, setAlbums] = useState<LibraryAlbum[]>(() => globalLibraryCache?.albums || []);
  const [artists, setArtists] = useState<LibraryArtist[]>(() => globalLibraryCache?.artists || []);
  const [tracks, setTracks] = useState<LibraryTrack[]>(() => globalLibraryCache?.tracks || []);
  const [mappedFolders, setMappedFolders] = useState<MappedFolder[]>(() => globalLibraryCache?.mappedFolders || []);
  const [totalTracks, setTotalTracks] = useState<number>(() => globalLibraryCache?.totalTracks || 0);
  const [totalHires, setTotalHires] = useState<number>(() => globalLibraryCache?.totalHires || 0);
  const [nasOnline, setNasOnline] = useState<boolean>(true);
  const [activeView, setActiveView] = useState<"albums" | "artists" | "tracks" | "hires" | "dsd">(
    () => (tab && ["albums", "artists", "tracks", "hires", "dsd"].includes(tab) ? (tab as any) : "albums")
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"title" | "artist" | "dr" | "hires">("title");

  const switchTab = useCallback((newTab: "albums" | "artists" | "tracks" | "hires" | "dsd") => {
    setActiveView(newTab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", newTab);
      window.history.replaceState(null, "", url.toString());
    }
  }, []);

  useEffect(() => {
    if (tab && ["albums", "artists", "tracks", "hires", "dsd"].includes(tab)) {
      setActiveView(tab as "albums" | "artists" | "tracks" | "hires" | "dsd");
    }
  }, [tab]);

  // Listen to cross-component tab switch events and popstate for 0ms transitions
  useEffect(() => {
    const handleTabEvent = (e: any) => {
      const target = e.detail;
      if (["albums", "artists", "tracks", "hires", "dsd"].includes(target)) {
        setActiveView(target);
      }
    };
    const handlePopState = () => {
      const p = new URLSearchParams(window.location.search);
      const t = p.get("tab");
      if (t && ["albums", "artists", "tracks", "hires", "dsd"].includes(t)) {
        setActiveView(t as any);
      }
    };
    window.addEventListener("kv-library-tab", handleTabEvent as EventListener);
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("kv-library-tab", handleTabEvent as EventListener);
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  const [loading, setLoading] = useState<boolean>(() => globalLibraryCache === null);
  const [tracksLoading, setTracksLoading] = useState<boolean>(
    () => !(globalLibraryCache && globalLibraryCache.tracks.length > 0)
  );
  const tracksInFlightRef = useRef<Promise<void> | null>(null);
  const [rescanning, setRescanning] = useState(false);
  const [selectedAlbum, setSelectedAlbum] = useState<{
    id: string;
    title: string;
    artist: string;
    coverUrl?: string;
    releaseDate?: string;
    trackCount?: number;
  } | null>(null);
  const [selectedArtist, setSelectedArtist] = useState<{
    name: string;
    avatar?: string;
  } | null>(null);

  const [displayLimit, setDisplayLimit] = useState(60);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const deferredQueryNorm = useMemo(
    () => normalizeVi(deferredSearchQuery.trim()),
    [deferredSearchQuery]
  );

  // Reset windowing limit on tab switch, deferred search, or sort change
  useEffect(() => {
    setDisplayLimit(60);
  }, [activeView, deferredQueryNorm, sortBy]);

  // Infinite scroll observer: load next batch when sentinel enters viewport (with 600px buffer)
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setDisplayLimit((prev) => prev + 60);
        }
      },
      { rootMargin: "600px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [activeView, deferredQueryNorm, sortBy, loading]);

  const fetchLibraryTracks = useCallback(async (force = false) => {
    if (!force && globalLibraryCache && globalLibraryCache.tracks.length > 0) {
      setTracksLoading(false);
      return;
    }
    if (tracksInFlightRef.current && !force) {
      return tracksInFlightRef.current;
    }

    const promise = (async () => {
      if (!globalLibraryCache || globalLibraryCache.tracks.length === 0) {
        setTracksLoading(true);
      }
      try {
        const tracksResp = await fetch("/api/library/tracks", {
          cache: force ? "no-cache" : "default",
        });
        if (tracksResp.ok) {
          const tData = await tracksResp.json();
          const newTracks: LibraryTrack[] = tData.tracks || [];
          setTracks(newTracks);
          if (globalLibraryCache) {
            globalLibraryCache = { ...globalLibraryCache, tracks: newTracks };
          } else {
            globalLibraryCache = {
              albums: [],
              artists: [],
              tracks: newTracks,
              mappedFolders: [],
              totalTracks: newTracks.length,
              totalHires: 0,
            };
          }
        }
      } catch (e) {
        console.error("Library tracks fetch failed:", e);
      } finally {
        setTracksLoading(false);
        tracksInFlightRef.current = null;
      }
    })();

    tracksInFlightRef.current = promise;
    return promise;
  }, []);

  const fetchLibrary = async (isBackground = false, forceFresh = false) => {
    const lsCache = !globalLibraryCache ? readLibrarySummaryCache() : null;
    const hasWarmSummary =
      Boolean(globalLibraryCache && globalLibraryCache.albums.length > 0) ||
      Boolean(lsCache && lsCache.albums.length > 0);

    if (!isBackground && !hasWarmSummary) {
      setLoading(true);
    }

    try {
      // 1. Consume early boot /api/library prefetch if present, otherwise fetch /api/library
      let data: Record<string, any> | null = !forceFresh
        ? await consumeBootLibraryPromise()
        : null;

      if (!data) {
        const resp = await fetch("/api/library", {
          cache: forceFresh ? "no-cache" : "default",
        });
        if (resp.ok) {
          data = await resp.json();
        }
      }

      if (data) {
        const newAlbums: LibraryAlbum[] = data.albums || [];
        const newArtists: LibraryArtist[] = data.artists || [];
        const newFolders: MappedFolder[] = data.mapped_folders || [];
        const newTotalTracks: number = data.total_tracks || 0;
        const newTotalHires: number = data.total_hires || 0;
        const isOnline: boolean = typeof data.nas_online === "boolean" ? data.nas_online : true;

        setAlbums(newAlbums);
        setArtists(newArtists);
        setMappedFolders(newFolders);
        setTotalTracks(newTotalTracks);
        setTotalHires(newTotalHires);
        setNasOnline(isOnline);
        setLoading(false);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("kv-nas-status", { detail: { nasOnline: isOnline } }));
        }

        writeLibrarySummaryCache({
          albums: newAlbums,
          artists: newArtists,
          mappedFolders: newFolders,
          totalTracks: newTotalTracks,
          totalHires: newTotalHires,
          nasOnline: isOnline,
        });

        // Verify live NAS reachability cleanly in case /api/library came from browser/SW cache
        fetch("/api/library/status", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((st) => {
            if (st && typeof st.nas_online === "boolean") {
              setNasOnline(st.nas_online);
              window.dispatchEvent(
                new CustomEvent("kv-nas-status", { detail: { nasOnline: st.nas_online } })
              );
            }
          })
          .catch(() => {});

        globalLibraryCache = {
          albums: newAlbums,
          artists: newArtists,
          tracks: globalLibraryCache?.tracks || [],
          mappedFolders: newFolders,
          totalTracks: newTotalTracks,
          totalHires: newTotalHires,
        };
      }
    } catch (e) {
      console.error("Library summary fetch failed:", e);
    } finally {
      setLoading(false);
    }

    // 2. Load full tracklist independently without blocking Albums/Artists paint
    if (activeView === "tracks" || activeView === "hires" || activeView === "dsd" || forceFresh) {
      fetchLibraryTracks(forceFresh);
    } else if (typeof window !== "undefined") {
      const scheduleTracks = () => fetchLibraryTracks(false);
      if ("requestIdleCallback" in window) {
        (window as any).requestIdleCallback(scheduleTracks, { timeout: 1200 });
      } else {
        setTimeout(scheduleTracks, 250);
      }
    }
  };

  useEffect(() => {
    // Hydrate summary synchronously on client mount from persistent cache for 0ms repeat load
    if (!globalLibraryCache) {
      const lsCache = readLibrarySummaryCache();
      if (lsCache) {
        globalLibraryCache = {
          albums: lsCache.albums,
          artists: lsCache.artists,
          tracks: [],
          mappedFolders: lsCache.mappedFolders,
          totalTracks: lsCache.totalTracks,
          totalHires: lsCache.totalHires,
        };
        setAlbums(lsCache.albums);
        setArtists(lsCache.artists);
        setMappedFolders(lsCache.mappedFolders);
        setTotalTracks(lsCache.totalTracks);
        setTotalHires(lsCache.totalHires);
        setLoading(false);
      }
    }
    fetchLibrary(globalLibraryCache !== null);
  }, []);

  // Ensure tracks fetch immediately if user switches into a track-list tab
  useEffect(() => {
    if (
      (activeView === "tracks" || activeView === "hires" || activeView === "dsd") &&
      tracks.length === 0
    ) {
      fetchLibraryTracks(false);
    }
  }, [activeView, tracks.length, fetchLibraryTracks]);

  const handleRescan = async (deep: boolean = false) => {
    setRescanning(true);
    try {
      await fetch(`/api/library/scan${deep ? "?deep=true" : ""}`, { method: "POST" });
      setTimeout(async () => {
        await fetchLibrary(false, true);
        setRescanning(false);
      }, 2000);
    } catch (e) {
      setRescanning(false);
    }
  };

  const { playTrack } = usePlayer();

  const handlePlayAlbumDirect = async (album: LibraryAlbum, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();

    let albumTracks = tracks.filter(
      (t) =>
        t.album.toLowerCase() === album.name.toLowerCase() &&
        (album.artist ? t.artist.toLowerCase() === album.artist.toLowerCase() : true)
    );

    if (albumTracks.length === 0) {
      try {
        const resp = await fetch(`/api/library/album?id=${encodeURIComponent(album.id)}`);
        if (resp.ok) {
          const data = await resp.json();
          albumTracks = data.tracks || [];
        }
      } catch (err) {
        console.error("Failed to fetch album tracks:", err);
      }
    }

    if (albumTracks.length === 0) return;

    albumTracks.sort((a, b) => (a.track_number || 0) - (b.track_number || 0));

    const queueItems: PlayableTrack[] = albumTracks.map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      album: t.album,
      coverUrl: `/rest/getCoverArt.view?id=album-${album.id}`,
      streamUrl: `/api/stream?id=${encodeURIComponent(t.id)}&artist=${encodeURIComponent(t.artist || "")}&title=${encodeURIComponent(t.title || "")}`,
      duration: t.duration,
      bitDepth: t.bit_depth || 24,
      sampleRate: t.sample_rate || 96000,
      format: t.format?.toUpperCase() || "FLAC",
      hires: t.hires,
      source: "local",
      drScore: t.dr_score || 12,
      isDsd: t.is_dsd,
      filePath: t.file_path,
      fileName: t.file_path ? t.file_path.split("/").pop() : undefined,
    }));

    playTrack(queueItems[0], queueItems);
  };

  // Dynamic DR average (memoized across 8,000+ tracks)
  const avgDr = useMemo(() => {
    const tracksWithDr = tracks.filter((t) => t.dr_score && t.dr_score > 0);
    return tracksWithDr.length > 0
      ? (tracksWithDr.reduce((acc, t) => acc + (t.dr_score || 0), 0) / tracksWithDr.length).toFixed(1)
      : "13.0";
  }, [tracks]);

  // Pre-compute normalized search & sort keys ONCE when library loads (zero per-keystroke sorting!)
  const indexedTracks = useMemo(() => {
    return tracks.map((t) => {
      const titleNorm = normalizeVi(t.title);
      const artistNorm = normalizeVi(t.artist);
      const albumNorm = normalizeVi(t.album);
      const isHiresTrack =
        Boolean(t.hires) ||
        (t.bit_depth ? t.bit_depth > 16 : false) ||
        (t.sample_rate ? t.sample_rate > 44100 : false);
      const isDsdTrack =
        Boolean(t.is_dsd) ||
        t.format?.toLowerCase() === "dsf" ||
        t.format?.toLowerCase() === "dff";
      return {
        track: t,
        titleNorm,
        artistNorm,
        searchBlob: `${titleNorm} ${artistNorm} ${albumNorm}`,
        isHiresTrack,
        isDsdTrack,
      };
    });
  }, [tracks]);

  const sortedIndexedTracks = useMemo(() => {
    return [...indexedTracks].sort((a, b) => {
      if (sortBy === "dr") return (b.track.dr_score || 0) - (a.track.dr_score || 0);
      if (sortBy === "artist") {
        return a.artistNorm < b.artistNorm ? -1 : a.artistNorm > b.artistNorm ? 1 : 0;
      }
      if (sortBy === "hires") {
        const aVal = (a.track.bit_depth || 16) * 1000000 + (a.track.sample_rate || 44100);
        const bVal = (b.track.bit_depth || 16) * 1000000 + (b.track.sample_rate || 44100);
        return bVal - aVal;
      }
      return a.titleNorm < b.titleNorm ? -1 : a.titleNorm > b.titleNorm ? 1 : 0;
    });
  }, [indexedTracks, sortBy]);

  const indexedSortedAlbums = useMemo(() => {
    return albums
      .map((alb) => {
        const nameNorm = normalizeVi(alb.name);
        return {
          album: alb,
          nameNorm,
          searchBlob: `${nameNorm} ${normalizeVi(alb.artist)}`,
        };
      })
      .sort((a, b) => (a.nameNorm < b.nameNorm ? -1 : a.nameNorm > b.nameNorm ? 1 : 0));
  }, [albums]);

  const indexedSortedArtists = useMemo(() => {
    return artists
      .map((art) => {
        const nameNorm = normalizeVi(art.name);
        return { artist: art, nameNorm };
      })
      .sort((a, b) => (a.nameNorm < b.nameNorm ? -1 : a.nameNorm > b.nameNorm ? 1 : 0));
  }, [artists]);

  const hiresTracks = useMemo(() => {
    const res: LibraryTrack[] = [];
    for (let i = 0; i < sortedIndexedTracks.length; i++) {
      const item = sortedIndexedTracks[i];
      if (!item.isHiresTrack) continue;
      if (deferredQueryNorm && !item.searchBlob.includes(deferredQueryNorm)) continue;
      res.push(item.track);
    }
    return res;
  }, [sortedIndexedTracks, deferredQueryNorm]);

  const dsdTracks = useMemo(() => {
    const res: LibraryTrack[] = [];
    for (let i = 0; i < sortedIndexedTracks.length; i++) {
      const item = sortedIndexedTracks[i];
      if (!item.isDsdTrack) continue;
      if (deferredQueryNorm && !item.searchBlob.includes(deferredQueryNorm)) continue;
      res.push(item.track);
    }
    return res;
  }, [sortedIndexedTracks, deferredQueryNorm]);

  const allFilteredTracks = useMemo(() => {
    if (!deferredQueryNorm) {
      return sortedIndexedTracks.map((item) => item.track);
    }
    const res: LibraryTrack[] = [];
    for (let i = 0; i < sortedIndexedTracks.length; i++) {
      const item = sortedIndexedTracks[i];
      if (item.searchBlob.includes(deferredQueryNorm)) {
        res.push(item.track);
      }
    }
    return res;
  }, [sortedIndexedTracks, deferredQueryNorm]);

  const filteredAlbums = useMemo(() => {
    if (!deferredQueryNorm) {
      return indexedSortedAlbums.map((item) => item.album);
    }
    const res: LibraryAlbum[] = [];
    for (let i = 0; i < indexedSortedAlbums.length; i++) {
      const item = indexedSortedAlbums[i];
      if (item.searchBlob.includes(deferredQueryNorm)) {
        res.push(item.album);
      }
    }
    return res;
  }, [indexedSortedAlbums, deferredQueryNorm]);

  const filteredArtists = useMemo(() => {
    if (!deferredQueryNorm) {
      return indexedSortedArtists.map((item) => item.artist);
    }
    const res: LibraryArtist[] = [];
    for (let i = 0; i < indexedSortedArtists.length; i++) {
      const item = indexedSortedArtists[i];
      if (item.nameNorm.includes(deferredQueryNorm)) {
        res.push(item.artist);
      }
    }
    return res;
  }, [indexedSortedArtists, deferredQueryNorm]);

  const alphabetData = useMemo(() => {
    const isAlphabetical =
      activeView === "albums" ||
      activeView === "artists" ||
      sortBy === "title" ||
      sortBy === "artist";

    if (!isAlphabetical) {
      return { availableLetters: new Set<string>(), letterIndexMap: {} };
    }

    let names: string[] = [];
    if (activeView === "albums") {
      names = filteredAlbums.map((a) => a.name);
    } else if (activeView === "artists") {
      names = filteredArtists.map((a) => a.name);
    } else if (activeView === "hires") {
      names = hiresTracks.map((t) => (sortBy === "artist" ? t.artist : t.title));
    } else if (activeView === "dsd") {
      names = dsdTracks.map((t) => (sortBy === "artist" ? t.artist : t.title));
    } else {
      names = allFilteredTracks.map((t) => (sortBy === "artist" ? t.artist : t.title));
    }

    return buildLetterIndexMap(names);
  }, [
    activeView,
    sortBy,
    filteredAlbums,
    filteredArtists,
    hiresTracks,
    dsdTracks,
    allFilteredTracks,
  ]);

  const handleSelectLetter = useCallback(
    (letter: string) => {
      const targetIndex = alphabetData.letterIndexMap[letter];
      if (targetIndex === undefined) return;

      if (targetIndex >= displayLimit) {
        setDisplayLimit(targetIndex + 60);
      }

      requestAnimationFrame(() => {
        const el = document.getElementById(`letter-anchor-${letter}`);
        const container = document.getElementById("main-content");
        if (el && container) {
          const containerRect = container.getBoundingClientRect();
          const elRect = el.getBoundingClientRect();
          const relativeTop = elRect.top - containerRect.top + container.scrollTop - 20;
          container.scrollTo({
            top: Math.max(0, relativeTop),
            behavior: "smooth",
          });
        }
      });
    },
    [alphabetData.letterIndexMap, displayLimit]
  );

  // Progressive windowing slices (only renders top N elements into the DOM)
  const visibleAlbums = useMemo(() => filteredAlbums.slice(0, displayLimit), [filteredAlbums, displayLimit]);
  const visibleArtists = useMemo(() => filteredArtists.slice(0, displayLimit), [filteredArtists, displayLimit]);
  const visibleHires = useMemo(() => hiresTracks.slice(0, displayLimit), [hiresTracks, displayLimit]);
  const visibleDsd = useMemo(() => dsdTracks.slice(0, displayLimit), [dsdTracks, displayLimit]);
  const visibleTracks = useMemo(() => allFilteredTracks.slice(0, displayLimit), [allFilteredTracks, displayLimit]);

  const currentTotal =
    activeView === "albums"
      ? filteredAlbums.length
      : activeView === "artists"
      ? filteredArtists.length
      : activeView === "hires"
      ? hiresTracks.length
      : activeView === "dsd"
      ? dsdTracks.length
      : allFilteredTracks.length;

  const currentCount = Math.min(displayLimit, currentTotal);
  const hasMore = currentCount < currentTotal;

  return (
    <div className={`space-y-4 sm:space-y-6 pb-12 ${currentTotal >= 15 ? "pr-5 sm:pr-8" : "pr-0 sm:pr-4"}`}>
      {/* Header & Rescan Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-textPrimary">Library</h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-emerald-500/12 text-accent border border-emerald-500/30">
              NAS Vault
            </span>
          </div>
          <p className="text-xs sm:text-sm text-textSecondary mt-0.5">
            Bit-perfect studio master audio files stored on Synology NAS
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => handleRescan(false)}
            disabled={rescanning}
            className="flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold text-textPrimary bg-card hover:bg-cardHover border border-border rounded-full transition-colors cursor-pointer shadow-sm"
            title="Fast Inotify scan for newly added tracks"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${rescanning ? "animate-spin text-primary" : "text-primary"}`} />
            <span>Fast Scan</span>
          </button>
          <button
            type="button"
            onClick={() => handleRescan(true)}
            disabled={rescanning}
            className="flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold text-onPrimary bg-primary hover:brightness-110 rounded-full transition-all cursor-pointer shadow-sm"
            title="Deep audio audit: Recalculate DR scores and verify FLAC checksums"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Deep Audit</span>
          </button>
        </div>
      </div>

      {/* Mobile Single-Row Telemetry Strip (< 640px) */}
      <div className="sm:hidden flex items-center space-x-2 overflow-x-auto no-scrollbar py-0.5">
        <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-card border border-border flex-shrink-0 text-xs font-mono">
          <Music2 className="w-3.5 h-3.5 text-primary" />
          <span className="font-bold text-textPrimary">{totalTracks}</span>
          <span className="text-[11px] text-textSecondary">Tracks</span>
        </div>
        <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-card border border-border flex-shrink-0 text-xs font-mono">
          <Sparkles className="w-3.5 h-3.5 text-badgeMax" />
          <span className="font-bold text-badgeMax">{totalHires}</span>
          <span className="text-[11px] text-textSecondary">Hi-Res</span>
        </div>
        <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-card border border-border flex-shrink-0 text-xs font-mono">
          <Disc className="w-3.5 h-3.5 text-primary" />
          <span className="font-bold text-textPrimary">{albums.length}</span>
          <span className="text-[11px] text-textSecondary">Albums</span>
        </div>
        <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-card border border-border flex-shrink-0 text-xs font-mono">
          <Award className="w-3.5 h-3.5 text-accent" />
          <span className="font-bold text-accent">DR{avgDr}</span>
        </div>
        <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-card border border-border flex-shrink-0 text-xs font-mono">
          <Folder className="w-3.5 h-3.5 text-accent" />
          <span className="font-bold text-textPrimary">{mappedFolders.length}</span>
          <span className="text-[11px] text-textSecondary">Shares</span>
        </div>
      </div>

      {/* Tablet & Desktop Telemetry Grid (>= 640px) */}
      <div className="hidden sm:grid sm:grid-cols-4 lg:grid-cols-5 gap-3">
        <div className="apple-grouped-card p-3.5">
          <div className="flex items-center space-x-2 text-textSecondary text-xs">
            <Music2 className="w-4 h-4 text-primary" />
            <span>Total Tracks</span>
          </div>
          <p className="text-xl font-bold text-textPrimary mt-1 tabular-nums">{totalTracks}</p>
          <span className="text-[11px] font-mono text-textSecondary">Lossless</span>
        </div>

        <div className="apple-grouped-card p-3.5">
          <div className="flex items-center space-x-2 text-textSecondary text-xs">
            <Sparkles className="w-4 h-4 text-badgeMax" />
            <span>Hi-Res Master</span>
          </div>
          <p className="text-xl font-bold text-badgeMax mt-1 tabular-nums">{totalHires}</p>
          <span className="text-[11px] font-mono text-textSecondary">≥ 24b / 96kHz</span>
        </div>

        <div className="apple-grouped-card p-3.5">
          <div className="flex items-center space-x-2 text-textSecondary text-xs">
            <Disc className="w-4 h-4 text-primary" />
            <span>Albums</span>
          </div>
          <p className="text-xl font-bold text-textPrimary mt-1 tabular-nums">{albums.length}</p>
          <span className="text-[11px] font-mono text-textSecondary">Pressings</span>
        </div>

        <div className="apple-grouped-card p-3.5">
          <div className="flex items-center space-x-2 text-textSecondary text-xs">
            <Award className="w-4 h-4 text-accent" />
            <span>Dynamics</span>
          </div>
          <p className="text-xl font-bold text-accent mt-1 tabular-nums">DR{avgDr}</p>
          <span className="text-[11px] font-mono text-textSecondary">Crest Avg</span>
        </div>

        <div className="apple-grouped-card p-3.5 hidden lg:block">
          <div className="flex items-center space-x-2 text-textSecondary text-xs">
            <Folder className="w-4 h-4 text-accent" />
            <span>Mapped Shares</span>
          </div>
          <p className="text-xl font-bold text-textPrimary mt-1 tabular-nums">{mappedFolders.length}</p>
          <span className="text-[11px] font-mono text-textSecondary">Inotify Watched</span>
        </div>
      </div>

      {/* Cloud Fallback Notice when NAS is Offline */}
      {!nasOnline && (
        <div
          role="status"
          className="apple-grouped-card px-4 py-3 border border-amber-500/35 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center space-x-2.5 text-amber-600 dark:text-amber-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0" />
            <span>
              <strong>NAS Storage Offline</strong> — Showing cached catalog ({albums.length} albums). Playback automatically streams from{" "}
              <strong>Tidal</strong> &amp; <strong>YouTube Music</strong>.
            </span>
          </div>
          <span className="text-[11px] font-mono text-textSecondary flex-shrink-0">
            Cloud Fallback Active
          </span>
        </div>
      )}

      {/* Apple Segmented Tab Switcher */}
      <div className="flex items-center space-x-2 border-b border-border pb-3 overflow-x-auto no-scrollbar whitespace-nowrap">
        <button
          type="button"
          onClick={() => switchTab("albums")}
          className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer flex-shrink-0 ${
            activeView === "albums"
              ? "bg-primary text-onPrimary"
              : "text-textSecondary hover:text-textPrimary bg-card border border-border"
          }`}
        >
          Albums ({filteredAlbums.length !== albums.length ? `${filteredAlbums.length}/${albums.length}` : albums.length})
        </button>
        <button
          type="button"
          onClick={() => switchTab("artists")}
          className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer flex-shrink-0 ${
            activeView === "artists"
              ? "bg-primary text-onPrimary"
              : "text-textSecondary hover:text-textPrimary bg-card border border-border"
          }`}
        >
          Artists ({filteredArtists.length !== artists.length ? `${filteredArtists.length}/${artists.length}` : artists.length})
        </button>
        <button
          type="button"
          onClick={() => switchTab("tracks")}
          className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer flex-shrink-0 ${
            activeView === "tracks"
              ? "bg-primary text-onPrimary"
              : "text-textSecondary hover:text-textPrimary bg-card border border-border"
          }`}
        >
          Tracks ({allFilteredTracks.length !== tracks.length ? `${allFilteredTracks.length}/${tracks.length}` : tracks.length})
        </button>
        <button
          type="button"
          onClick={() => switchTab("hires")}
          className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer flex items-center space-x-1.5 flex-shrink-0 ${
            activeView === "hires"
              ? "bg-badgeMax text-white"
              : "text-badgeMax bg-badgeMaxBg border border-badgeMax/35"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Masters ({hiresTracks.length})</span>
        </button>
        <button
          type="button"
          onClick={() => switchTab("dsd")}
          className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer flex-shrink-0 ${
            activeView === "dsd"
              ? "bg-purple-600 text-white"
              : "text-purple-600 dark:text-purple-300 bg-purple-500/12 border border-purple-500/30"
          }`}
        >
          DSD ({dsdTracks.length})
        </button>
      </div>

      {/* Filter & Sort Bar */}
      <div className="apple-grouped-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-textSecondary absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter vault tracks, artists, albums..."
            className="w-full bg-background border border-border rounded-xl pl-9 pr-8 py-2 text-xs text-textPrimary placeholder:text-textSecondary/70 focus:outline-none focus:border-primary transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-textSecondary hover:text-textPrimary cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex items-center space-x-2">
          <span className="text-xs text-textSecondary flex items-center space-x-1">
            <ArrowUpDown className="w-3.5 h-3.5 text-primary" />
            <span className="font-mono text-[11px]">Sort:</span>
          </span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "title" | "artist" | "dr" | "hires")}
            aria-label="Sort library items"
            className="bg-background border border-border rounded-xl px-3 py-2 text-xs text-textPrimary focus:outline-none focus:border-primary transition-colors cursor-pointer"
          >
            <option value="title">Title (A–Z)</option>
            <option value="artist">Artist (A–Z)</option>
            <option value="dr">Dynamic Range</option>
            <option value="hires">Hi-Res First</option>
          </select>
        </div>
      </div>

      {/* Content Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-5 gap-4">
          {[...Array(10)].map((_, i) => (
            <div
              key={i}
              className="aspect-square bg-card rounded-2xl animate-pulse border border-border"
            />
          ))}
        </div>
      ) : activeView === "albums" ? (
        filteredAlbums.length === 0 ? (
          <div className="apple-grouped-card text-center py-16">
            <Library className="w-10 h-10 text-textSecondary mx-auto mb-2 opacity-60" />
            <p className="text-textSecondary text-sm">
              {searchQuery ? `No albums matching "${searchQuery}"` : "No albums indexed yet. Map folders in Settings."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-5 gap-4">
            {visibleAlbums.map((album, idx) => {
              const letter = getSortLetter(album.name);
              const isFirstOfLetter = alphabetData.letterIndexMap[letter] === idx;

              return (
                <div
                  key={album.id}
                  id={isFirstOfLetter ? `letter-anchor-${letter}` : undefined}
                  onClick={() =>
                    setSelectedAlbum({
                      id: album.id,
                      title: album.name,
                      artist: album.artist,
                      coverUrl: `/rest/getCoverArt.view?id=album-${album.id}`,
                      releaseDate: album.year ? String(album.year) : undefined,
                      trackCount: album.track_count,
                    })
                  }
                  className="group apple-grouped-card hover:border-borderHover p-3 transition-all cursor-pointer scroll-mt-4"
                >
                <div className="relative aspect-square rounded-xl bg-background border border-border mb-2.5 overflow-hidden flex items-center justify-center">
                  <img
                    src={`/rest/getCoverArt.view?id=album-${album.id}`}
                    alt={album.name}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                      const fallback = e.currentTarget.parentElement?.querySelector(".fallback-disc");
                      if (fallback) fallback.classList.remove("hidden");
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="fallback-disc hidden absolute inset-0 flex items-center justify-center bg-background">
                    <Disc className="w-10 h-10 text-textSecondary group-hover:text-primary transition-colors" />
                  </div>

                  <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-black/75 text-[#F5B82E] border border-white/15 pointer-events-none">
                    24/96
                  </span>

                  <button
                    type="button"
                    aria-label={`Play ${album.name}`}
                    onClick={(e) => handlePlayAlbumDirect(album, e)}
                    title={`Play ${album.name}`}
                    className="absolute right-2.5 bottom-2.5 w-10 h-10 rounded-full bg-primary text-onPrimary flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 group-hover:scale-105 active:scale-95 transition-all duration-200 z-10 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </button>
                </div>
                <h4 className="text-sm font-semibold text-textPrimary truncate group-hover:text-primary">
                  {album.name}
                </h4>
                <p className="text-xs text-textSecondary truncate mt-0.5">{album.artist}</p>
                <div className="flex items-center justify-between mt-1.5 text-[11px] font-mono text-textSecondary">
                  <span>{album.track_count} tracks</span>
                  <span className="text-accent font-semibold">DR13</span>
                </div>
              </div>
            );
          })}
        </div>
        )
      ) : activeView === "artists" ? (
        filteredArtists.length === 0 ? (
          <div className="apple-grouped-card text-center py-16">
            <Users className="w-10 h-10 text-textSecondary mx-auto mb-2 opacity-60" />
            <p className="text-textSecondary text-sm">
              {searchQuery ? `No artists matching "${searchQuery}"` : "No artists indexed yet."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {visibleArtists.map((artist, idx) => {
              const letter = getSortLetter(artist.name);
              const isFirstOfLetter = alphabetData.letterIndexMap[letter] === idx;

              return (
                <div
                  key={artist.id}
                  id={isFirstOfLetter ? `letter-anchor-${letter}` : undefined}
                  onClick={() =>
                    setSelectedArtist({
                      name: artist.name,
                      avatar: `/rest/getCoverArt.view?id=artist-${encodeURIComponent(artist.id)}`,
                    })
                  }
                  className="apple-grouped-card hover:border-primary/40 p-3.5 flex items-center space-x-3 transition-colors cursor-pointer group scroll-mt-4"
                >
                  <LibraryArtistAvatar artistId={artist.id} name={artist.name} />
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-semibold text-textPrimary truncate group-hover:text-primary transition-colors">{artist.name}</h4>
                    <p className="text-xs text-textSecondary truncate">
                      {artist.album_count} albums · {artist.track_count} tracks
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : activeView === "hires" ? (
        /* Studio Masters 24/96+ View */
        <div className="apple-grouped-card p-2 space-y-1">
          {tracksLoading && tracks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-xs text-textSecondary font-mono gap-2.5">
              <RefreshCw className="w-5 h-5 animate-spin text-primary" />
              <span>Loading Hi-Res track catalog...</span>
            </div>
          ) : hiresTracks.length === 0 ? (
            <div className="text-center py-16 text-sm text-textSecondary">
              No ≥ 24-bit / 96kHz tracks found in NAS library yet.
            </div>
          ) : (
            visibleHires.map((track, idx) => {
              const name = sortBy === "artist" ? track.artist : track.title;
              const letter = getSortLetter(name);
              const isFirstOfLetter = alphabetData.letterIndexMap[letter] === idx;

              return (
                <React.Fragment key={track.id}>
                  {isFirstOfLetter && (
                    <div
                      id={`letter-anchor-${letter}`}
                      className="sticky top-0 z-10 px-3 py-1.5 my-1 text-xs font-mono font-bold text-primary bg-card/95 backdrop-blur-md border-b border-border flex items-center justify-between scroll-mt-4"
                    >
                      <div className="flex items-center space-x-2">
                        <span className="w-5 h-5 rounded bg-primary/12 border border-primary/30 flex items-center justify-center text-[11px] text-primary">
                          {letter}
                        </span>
                        <span className="text-[11px] text-textSecondary uppercase tracking-wider font-semibold">
                          {sortBy === "artist" ? "Artist" : "Title"} · {letter}
                        </span>
                      </div>
                    </div>
                  )}
                  <TrackRow
                    title={track.title}
                    artist={track.artist}
                    album={track.album}
                    coverUrl={`/rest/getCoverArt.view?id=cover-${track.id}`}
                    duration={track.duration}
                    streamId={track.id}
                    source="local"
                    hires={true}
                    bitDepth={track.bit_depth || 24}
                    sampleRate={track.sample_rate || 96000}
                    bitrate={track.bitrate || 2800}
                    format={track.format?.toUpperCase() || "FLAC"}
                    drScore={track.dr_score || 13}
                  />
                </React.Fragment>
              );
            })
          )}
        </div>
      ) : activeView === "dsd" ? (
        /* DSD / SACD Vault View */
        <div className="apple-grouped-card p-2 space-y-1">
          {tracksLoading && tracks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-xs text-textSecondary font-mono gap-2.5">
              <RefreshCw className="w-5 h-5 animate-spin text-primary" />
              <span>Loading DSD vault tracks...</span>
            </div>
          ) : dsdTracks.length === 0 ? (
            <div className="text-center py-16 text-sm text-textSecondary">
              No DSD (.dsf / .dff) files mapped in NAS library. Add DSD shares in Settings.
            </div>
          ) : (
            visibleDsd.map((track, idx) => {
              const name = sortBy === "artist" ? track.artist : track.title;
              const letter = getSortLetter(name);
              const isFirstOfLetter = alphabetData.letterIndexMap[letter] === idx;

              return (
                <React.Fragment key={track.id}>
                  {isFirstOfLetter && (
                    <div
                      id={`letter-anchor-${letter}`}
                      className="sticky top-0 z-10 px-3 py-1.5 my-1 text-xs font-mono font-bold text-primary bg-card/95 backdrop-blur-md border-b border-border flex items-center justify-between scroll-mt-4"
                    >
                      <div className="flex items-center space-x-2">
                        <span className="w-5 h-5 rounded bg-primary/12 border border-primary/30 flex items-center justify-center text-[11px] text-primary">
                          {letter}
                        </span>
                        <span className="text-[11px] text-textSecondary uppercase tracking-wider font-semibold">
                          {sortBy === "artist" ? "Artist" : "Title"} · {letter}
                        </span>
                      </div>
                    </div>
                  )}
                  <TrackRow
                    title={track.title}
                    artist={track.artist}
                    album={track.album}
                    coverUrl={`/rest/getCoverArt.view?id=cover-${track.id}`}
                    duration={track.duration}
                    streamId={track.id}
                    source="local"
                    hires={true}
                    bitDepth={1}
                    sampleRate={2822400}
                    bitrate={5644}
                    format="DSD64"
                    isDsd={true}
                    drScore={track.dr_score || 14}
                  />
                </React.Fragment>
              );
            })
          )}
        </div>
      ) : (
        /* All Tracks View */
        <div className="apple-grouped-card p-2 space-y-1">
          {tracksLoading && tracks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-xs text-textSecondary font-mono gap-2.5">
              <RefreshCw className="w-5 h-5 animate-spin text-primary" />
              <span>Loading NAS track index...</span>
            </div>
          ) : allFilteredTracks.length === 0 ? (
            <div className="text-center py-16 text-sm text-textSecondary">
              {searchQuery ? `No tracks matching "${searchQuery}"` : "No tracks found in NAS library."}
            </div>
          ) : (
            visibleTracks.map((track, idx) => {
              const name = sortBy === "artist" ? track.artist : track.title;
              const letter = getSortLetter(name);
              const isFirstOfLetter = alphabetData.letterIndexMap[letter] === idx;

              return (
                <React.Fragment key={track.id}>
                  {isFirstOfLetter && (
                    <div
                      id={`letter-anchor-${letter}`}
                      className="sticky top-0 z-10 px-3 py-1.5 my-1 text-xs font-mono font-bold text-primary bg-card/95 backdrop-blur-md border-b border-border flex items-center justify-between scroll-mt-4"
                    >
                      <div className="flex items-center space-x-2">
                        <span className="w-5 h-5 rounded bg-primary/12 border border-primary/30 flex items-center justify-center text-[11px] text-primary">
                          {letter}
                        </span>
                        <span className="text-[11px] text-textSecondary uppercase tracking-wider font-semibold">
                          {sortBy === "artist" ? "Artist" : "Title"} · {letter}
                        </span>
                      </div>
                    </div>
                  )}
                  <TrackRow
                    title={track.title}
                    artist={track.artist}
                    album={track.album}
                    coverUrl={`/rest/getCoverArt.view?id=cover-${track.id}`}
                    duration={track.duration}
                    streamId={track.id}
                    source="local"
                    hires={track.hires}
                    bitDepth={track.bit_depth}
                    sampleRate={track.sample_rate}
                    bitrate={track.bitrate}
                    format={track.format?.toUpperCase()}
                    drScore={track.dr_score || 12}
                  />
                </React.Fragment>
              );
            })
          )}
        </div>
      )}

      {/* Progressive Windowing Infinite Scroll Sentinel */}
      <div ref={sentinelRef} className="h-4 w-full" />

      {/* Progressive Loading Telemetry Status */}
      {hasMore && (
        <div className="flex justify-center items-center py-4 text-xs text-textSecondary font-mono">
          <RefreshCw className="w-3.5 h-3.5 animate-spin mr-2 text-primary" />
          <span>Loading more items... (Showing {currentCount} of {currentTotal})</span>
        </div>
      )}
      {!hasMore && currentTotal > 60 && (
        <div className="text-center py-4 text-xs text-textSecondary/60 font-mono">
          All {currentTotal} items loaded
        </div>
      )}

      {/* Album Modal */}
      {selectedAlbum && (
        <AlbumModal
          isOpen={selectedAlbum !== null}
          onClose={() => setSelectedAlbum(null)}
          album={selectedAlbum}
        />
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

      {/* Right-Hand Side Alphabet Fast Scroller Rail */}
      {currentTotal >= 15 && alphabetData.availableLetters.size > 0 && (
        <AlphabetScroller
          availableLetters={alphabetData.availableLetters}
          onSelectLetter={handleSelectLetter}
        />
      )}
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center p-16 text-textSecondary text-sm">
          Loading Lossless Library...
        </div>
      }
    >
      <LibraryContent />
    </Suspense>
  );
}
