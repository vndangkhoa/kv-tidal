"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import {
  SearchResultItem,
  SearchSuggestion,
  PreSearchTrendingData,
  RecentSearchItem,
  PlayableTrack,
} from "@/types";
import { TrackRow } from "@/components/TrackRow";
import { usePlayer } from "@/context/PlayerContext";
import {
  readSearchTrendingCache,
  writeSearchTrendingCache,
} from "@/lib/homeCache";

const ArtistModal = dynamic(
  () => import("@/components/ArtistModal").then((m) => m.ArtistModal),
  { ssr: false }
);
const AlbumModal = dynamic(
  () => import("@/components/AlbumModal").then((m) => m.AlbumModal),
  { ssr: false }
);
import {
  Search,
  Loader2,
  Disc3,
  Flame,
  Clock,
  X,
  User,
  Music,
  Sparkles,
  Play,
  RotateCcw,
  ShieldCheck,
  Award,
  Zap,
  Headphones,
  Activity,
  Link2,
  ArrowUpDown,
  Compass,
} from "lucide-react";

const RECENT_SEARCHES_KEY = "kv_recent_searches_v1";
const MAX_RECENTS = 8;

// Audiophile Reference Benchmarks with semantic telemetry metadata
const AUDIOPHILE_BENCHMARKS = [
  {
    title: "Acoustic Dynamics",
    badge: "DR14+ Ref",
    query: "Acoustic Vocal Reference",
    description: "Uncompressed micro-dynamics & natural vocal decay",
    telemetry: "DR ≥ 14 dB • Peak Uncompressed",
    icon: Activity,
    accent: "text-accent",
  },
  {
    title: "Binaural 3D Soundstage",
    badge: "Spatial",
    query: "Binaural Recording",
    description: "Headphone pinna cues & holographic 360° instrument placement",
    telemetry: "Dummy Head • 3D Acoustic Space",
    icon: Headphones,
    accent: "text-primary",
  },
  {
    title: "Sub-Bass 20Hz Linear",
    badge: "Subwoofer",
    query: "Sub-Bass Test",
    description: "Deep low-frequency extension & room resonance boundary test",
    telemetry: "20–60 Hz Linear • Fast Transient",
    icon: Zap,
    accent: "text-purple-500 dark:text-purple-400",
  },
  {
    title: "Jazz Live Separation",
    badge: "Soundstage",
    query: "Jazz Fusion Live",
    description: "Multi-instrument live soundstage width, depth & brass attack",
    telemetry: "Studio Live Room • Stereo Feed",
    icon: Music,
    accent: "text-badgeMax",
  },
  {
    title: "Direct-to-Disc Vinyl",
    badge: "Analog Master",
    query: "Direct to Disc",
    description: "Pure analog lacquer mastering with extended air & headroom",
    telemetry: "Non-RIAA Master • Wide Air",
    icon: Disc3,
    accent: "text-rose-500 dark:text-rose-400",
  },
  {
    title: "Classical Uncompressed",
    badge: "Symphonic",
    query: "Orchestral Symphony Reference",
    description: "100-piece orchestral crescendo without dynamic compression",
    telemetry: "Full Orchestra • 120 dB Span",
    icon: ShieldCheck,
    accent: "text-indigo-500 dark:text-indigo-400",
  },
];

export default function SearchPage() {
  const { playTrack } = usePlayer();

  const [query, setQuery] = useState("");
  const [source, setSource] = useState("all");
  const [formatFilter, setFormatFilter] = useState<"all" | "masters" | "dsd" | "dr12">("all");
  const [sortBy, setSortBy] = useState<"relevance" | "quality" | "dr" | "duration">("relevance");
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  // Pre-search & Trending state
  const [trendingData, setTrendingData] = useState<PreSearchTrendingData | null>(null);
  const [loadingTrending, setLoadingTrending] = useState(true);
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>([]);

  // Instant Typeahead / Autocomplete state
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState<number>(-1);

  // Modals state
  const [selectedArtist, setSelectedArtist] = useState<{ name: string; coverUrl?: string } | null>(null);
  const [selectedAlbum, setSelectedAlbum] = useState<{
    id: string;
    title: string;
    artist: string;
    coverUrl?: string;
    releaseDate?: string;
    trackCount?: number;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const autoSearchTimerRef = useRef<NodeJS.Timeout | null>(null);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const searchReqIdRef = useRef<number>(0);
  const lastExecutedSearchRef = useRef<string>("");
  const isComposingRef = useRef<boolean>(false);

  // Auto-focus search input on mount + handle keyboard shortcut (Cmd+K / Ctrl+K or /)
  useEffect(() => {
    const timer = setTimeout(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    }, 30);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") return;

      if (e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
      suggestAbortRef.current?.abort();
      searchAbortRef.current?.abort();
    };
  }, []);

  // 1. Load Recent Searches from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(RECENT_SEARCHES_KEY);
      if (stored) {
        setRecentSearches(JSON.parse(stored));
      }
    } catch (e) {
      console.error("Failed to load recent searches:", e);
    }
  }, []);

  // 2. Fetch Zero-State Trending & Discovery Data on mount (instant SWR from cache)
  useEffect(() => {
    const cached = readSearchTrendingCache();
    if (cached) {
      setTrendingData(cached);
      setLoadingTrending(false);
    }

    const fetchTrending = async () => {
      try {
        if (!cached) setLoadingTrending(true);
        const resp = await fetch("/api/search/trending");
        if (resp.ok) {
          const data: PreSearchTrendingData = await resp.json();
          setTrendingData(data);
          writeSearchTrendingCache(data);
        }
      } catch (err) {
        console.error("Failed to fetch pre-search trending:", err);
      } finally {
        setLoadingTrending(false);
      }
    };
    fetchTrending();
  }, []);

  // 3. Save a query to Recent Searches
  const saveRecentSearch = useCallback((term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;

    setRecentSearches((prev) => {
      const filtered = prev.filter(
        (item) => item.query.toLowerCase() !== trimmed.toLowerCase()
      );
      const updated = [{ query: trimmed, timestamp: Date.now() }, ...filtered].slice(
        0,
        MAX_RECENTS
      );
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
      } catch (e) {
        console.error("Failed to save recent search:", e);
      }
      return updated;
    });
  }, []);

  const removeRecentSearch = (e: React.MouseEvent, term: string) => {
    e.stopPropagation();
    setRecentSearches((prev) => {
      const updated = prev.filter((item) => item.query !== term);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
      } catch (e) {
        console.error("Failed to update recent searches:", e);
      }
      return updated;
    });
  };

  const clearAllRecents = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch (e) {
      console.error("Failed to clear recent searches:", e);
    }
  };

  // 4. Debounced Typeahead Autocomplete fetcher with AbortController & IME guard
  const fetchSuggestions = useCallback((rawInput: string) => {
    const trimmed = rawInput.trim();
    if (trimmed.length < 1) {
      suggestAbortRef.current?.abort();
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(async () => {
      if (isComposingRef.current) return;
      suggestAbortRef.current?.abort();
      const controller = new AbortController();
      suggestAbortRef.current = controller;

      try {
        const resp = await fetch(`/api/search/suggestions?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (resp.ok && !controller.signal.aborted) {
          const data = await resp.json();
          setSuggestions(data.suggestions || []);
          setShowSuggestions(true);
          setActiveSuggestionIdx(-1);
        }
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.error("Typeahead error:", err);
        }
      }
    }, 160);
  }, []);

  useEffect(() => {
    if (isComposingRef.current) return;
    fetchSuggestions(query);
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [query, fetchSuggestions]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const executeSearch = useCallback(
    async (
      searchTerm: string,
      selectedSource = source,
      syncInput = false,
      saveHistory = true
    ) => {
      const trimmed = searchTerm.trim();
      if (!trimmed) return;

      if (syncInput) {
        setQuery(trimmed);
      }
      setShowSuggestions(false);
      setLoading(true);
      setSearched(true);
      lastExecutedSearchRef.current = `${selectedSource}:${trimmed.toLowerCase()}`;
      if (saveHistory) {
        saveRecentSearch(trimmed);
      }

      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      const reqId = ++searchReqIdRef.current;

      try {
        const resp = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&source=${selectedSource}`,
          { signal: controller.signal }
        );
        if (resp.ok && reqId === searchReqIdRef.current) {
          const data = await resp.json();
          setResults(data.results || []);
        }
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.error("Search error:", err);
        }
      } finally {
        if (reqId === searchReqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [source, saveRecentSearch]
  );

  // Pick up initial query from Header quick-search or ?q= URL parameter
  useEffect(() => {
    let initialQ = "";
    try {
      const pending = sessionStorage.getItem("kvtidal_pending_search");
      if (pending) {
        initialQ = pending;
        sessionStorage.removeItem("kvtidal_pending_search");
      }
    } catch {}

    if (!initialQ && typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      initialQ = params.get("q") || "";
    }

    if (initialQ.trim()) {
      setQuery(initialQ.trim());
      executeSearch(initialQ.trim(), source, true, true);
    }
    // Run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live auto-debounced search while typing (once >=2 chars & not composing IME)
  useEffect(() => {
    const trimmed = query.trim();
    const lower = trimmed.toLowerCase();
    const looksLikeUrl =
      lower.startsWith("http://") ||
      lower.startsWith("https://") ||
      lower.includes("tidal.com") ||
      lower.includes("qobuz.com") ||
      lower.includes("spotify.com");

    if (trimmed.length < 2 || looksLikeUrl || isComposingRef.current) {
      if (autoSearchTimerRef.current) clearTimeout(autoSearchTimerRef.current);
      return;
    }

    const sig = `${source}:${lower}`;
    if (lastExecutedSearchRef.current === sig) return;

    if (autoSearchTimerRef.current) clearTimeout(autoSearchTimerRef.current);
    autoSearchTimerRef.current = setTimeout(() => {
      if (isComposingRef.current) return;
      executeSearch(query, source, false, false);
    }, 400);

    return () => {
      if (autoSearchTimerRef.current) clearTimeout(autoSearchTimerRef.current);
    };
  }, [query, source, executeSearch]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (autoSearchTimerRef.current) clearTimeout(autoSearchTimerRef.current);
    if (activeSuggestionIdx >= 0 && suggestions[activeSuggestionIdx]) {
      selectSuggestion(suggestions[activeSuggestionIdx]);
    } else {
      executeSearch(query, source, false, true);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || isComposingRef.current || e.keyCode === 229) {
      return;
    }
    if (!showSuggestions || suggestions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveSuggestionIdx((prev) =>
        prev < suggestions.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveSuggestionIdx((prev) =>
        prev > 0 ? prev - 1 : suggestions.length - 1
      );
    } else if (e.key === "Enter" && activeSuggestionIdx >= 0) {
      e.preventDefault();
      selectSuggestion(suggestions[activeSuggestionIdx]);
    } else if (e.key === "Escape") {
      setShowSuggestions(false);
    }
  };

  const selectSuggestion = (suggestion: SearchSuggestion) => {
    if (autoSearchTimerRef.current) clearTimeout(autoSearchTimerRef.current);
    executeSearch(suggestion.text, source, true, true);
  };

  const handleClear = () => {
    if (autoSearchTimerRef.current) clearTimeout(autoSearchTimerRef.current);
    suggestAbortRef.current?.abort();
    searchAbortRef.current?.abort();
    searchReqIdRef.current++;
    lastExecutedSearchRef.current = "";
    setQuery("");
    setResults([]);
    setLoading(false);
    setSearched(false);
    setShowSuggestions(false);
    searchInputRef.current?.focus();
  };

  // Check if current query is a direct streaming URL
  const isDirectUrl = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (
      q.startsWith("http://") ||
      q.startsWith("https://") ||
      q.includes("tidal.com") ||
      q.includes("qobuz.com") ||
      q.includes("spotify.com")
    );
  }, [query]);

  // Filter results by format
  const filteredResults = useMemo(() => {
    return results.filter((item) => {
      if (formatFilter === "masters") {
        return item.hires || (item.bit_depth && item.bit_depth > 16) || (item.sample_rate && item.sample_rate > 44100);
      }
      if (formatFilter === "dsd") {
        return item.is_dsd || item.format?.toLowerCase() === "dsf" || item.format?.toLowerCase() === "dff";
      }
      if (formatFilter === "dr12") {
        return (item.dr_score || 12) >= 12;
      }
      return true;
    });
  }, [results, formatFilter]);

  // Sort filtered results
  const sortedResults = useMemo(() => {
    const list = [...filteredResults];
    if (sortBy === "quality") {
      return list.sort((a, b) => {
        const aQ = (a.bit_depth || 16) * (a.sample_rate || 44100);
        const bQ = (b.bit_depth || 16) * (b.sample_rate || 44100);
        return bQ - aQ;
      });
    }
    if (sortBy === "dr") {
      return list.sort((a, b) => (b.dr_score || 10) - (a.dr_score || 10));
    }
    if (sortBy === "duration") {
      return list.sort((a, b) => (b.duration || 0) - (a.duration || 0));
    }
    return list;
  }, [filteredResults, sortBy]);

  // Transform SearchResultItem into PlayableTrack
  const toPlayableTrack = useCallback((item: SearchResultItem): PlayableTrack => {
    let streamUrl = `/api/stream?artist=${encodeURIComponent(item.artist)}&title=${encodeURIComponent(
      item.title
    )}`;
    if (item.stream_id) streamUrl += `&id=${encodeURIComponent(item.stream_id)}`;

    return {
      id: item.stream_id || item.id,
      title: item.title,
      artist: item.artist,
      album: item.album,
      coverUrl: item.cover_url,
      streamUrl,
      duration: item.duration,
      bitDepth: item.bit_depth || (item.hires ? 24 : 16),
      sampleRate: item.sample_rate || (item.hires ? 96000 : 44100),
      bitrate: item.bitrate || 2800,
      format: item.format || (item.hires ? "FLAC" : "MP3"),
      hires: item.hires,
      source: item.source,
      drScore: item.dr_score || (item.hires ? 13 : 11),
    };
  }, []);

  const searchQueue = useMemo(
    () => sortedResults.map(toPlayableTrack),
    [sortedResults, toPlayableTrack]
  );

  const handleArtistClick = useCallback((artName: string, coverUrl?: string) => {
    setSelectedArtist({ name: artName, coverUrl });
  }, []);

  const handleAlbumClick = useCallback(
    (albName: string, artName: string, covUrl?: string, trackId?: string) => {
      setSelectedAlbum({
        id: trackId || `${artName}-${albName}`,
        title: albName,
        artist: artName,
        coverUrl: covUrl,
      });
    },
    []
  );

  const handlePlaySingle = (item: SearchResultItem, contextList: SearchResultItem[]) => {
    const track = toPlayableTrack(item);
    const queue = contextList.map(toPlayableTrack);
    playTrack(track, queue);
  };

  const topMatch = sortedResults.length > 0 ? sortedResults[0] : null;

  return (
    <div className="space-y-6 pb-12">
      {/* Apple Large Title Header */}
      <div>
        <div className="flex items-center space-x-2.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-textPrimary">
            Search
          </h1>
          <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-primary/12 text-primary border border-primary/30 whitespace-nowrap">
            Bit-Perfect
          </span>
        </div>
        <p className="text-xs sm:text-sm text-textSecondary mt-0.5">
          Tidal Master, Qobuz Studio, Apple CDN, and Synology NAS FLAC storage
        </p>
      </div>

      {/* Search Input Bar with Attached Typeahead */}
      <div ref={searchContainerRef} className="relative space-y-3">
        <form onSubmit={handleSubmit} className="relative">
          <div className="relative flex items-center">
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              autoFocus
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={(e) => {
                isComposingRef.current = false;
                fetchSuggestions((e.target as HTMLInputElement).value);
              }}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => {
                if (suggestions.length > 0) setShowSuggestions(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Search tracks, artists, albums, or paste URL..."
              className="w-full bg-card border border-border rounded-2xl px-4 py-3 pl-11 pr-28 sm:pr-36 text-sm text-textPrimary placeholder-textSecondary/70 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all shadow-sm"
            />
            <Search className="w-5 h-5 text-textSecondary absolute left-3.5 top-1/2 -translate-y-1/2" />

            {!query && (
              <span className="hidden sm:inline-flex items-center absolute right-24 text-[11px] font-mono text-textSecondary bg-background px-2 py-0.5 rounded-md border border-border pointer-events-none">
                ⌘K
              </span>
            )}

            {query.length > 0 && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear search"
                className="absolute right-20 sm:right-24 text-textSecondary hover:text-textPrimary p-1.5 rounded-full hover:bg-cardHover transition-colors cursor-pointer"
                title="Clear input"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            <button
              type="submit"
              className="absolute right-1.5 px-4 py-1.5 bg-primary text-onPrimary font-semibold rounded-xl text-xs hover:brightness-110 active:scale-95 transition-all flex items-center space-x-1.5 shadow-sm cursor-pointer min-h-[34px]"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Search</span>}
            </button>
          </div>
        </form>

        {/* URL Detection Banner */}
        {isDirectUrl && (
          <div className="flex items-center space-x-2 px-3.5 py-2.5 rounded-2xl bg-primary/12 border border-primary/30 text-xs text-primary">
            <Link2 className="w-4 h-4 flex-shrink-0" />
            <span className="font-semibold">Direct URL Detected:</span>
            <span className="text-textSecondary truncate">
              Press Enter or Search to resolve bit-perfect audio stream.
            </span>
          </div>
        )}

        {/* Source Pills & Quality Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 pb-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-textSecondary mr-1 hidden sm:inline">
              Source:
            </span>
            {["all", "tidal", "qobuz", "local"].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setSource(s);
                  if (query.trim()) {
                    executeSearch(query, s, false, false);
                  }
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                  source === s
                    ? "bg-primary text-onPrimary shadow-sm"
                    : "bg-card border border-border text-textSecondary hover:text-textPrimary"
                }`}
              >
                {s === "local" ? "NAS" : s}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
            <button
              type="button"
              onClick={() => setFormatFilter("all")}
              className={`px-3 py-1.5 rounded-full border transition-colors cursor-pointer whitespace-nowrap ${
                formatFilter === "all"
                  ? "bg-textPrimary text-background border-textPrimary font-semibold"
                  : "bg-card border-border text-textSecondary hover:text-textPrimary"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFormatFilter("masters")}
              className={`px-3 py-1.5 rounded-full border transition-colors cursor-pointer flex items-center space-x-1 whitespace-nowrap ${
                formatFilter === "masters"
                  ? "bg-badgeMax text-white border-badgeMax font-semibold"
                  : "bg-badgeMaxBg border-badgeMax/35 text-badgeMax"
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>24/96+</span>
            </button>
            <button
              type="button"
              onClick={() => setFormatFilter("dr12")}
              className={`px-3 py-1.5 rounded-full border transition-colors cursor-pointer flex items-center space-x-1 whitespace-nowrap ${
                formatFilter === "dr12"
                  ? "bg-accent text-white border-accent font-semibold"
                  : "bg-emerald-500/12 border-emerald-500/30 text-accent"
              }`}
            >
              <Award className="w-3 h-3" />
              <span>DR12+</span>
            </button>

            {searched && results.length > 0 && (
              <div className="flex items-center space-x-1 ml-1 border-l border-border pl-2">
                <ArrowUpDown className="w-3.5 h-3.5 text-textSecondary" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "relevance" | "quality" | "dr" | "duration")}
                  aria-label="Sort search results by"
                  className="bg-card border border-border rounded-xl px-2.5 py-1.5 text-xs text-textPrimary focus:outline-none focus:border-primary cursor-pointer"
                >
                  <option value="relevance">Relevance</option>
                  <option value="quality">Hi-Res</option>
                  <option value="dr">DR Score</option>
                  <option value="duration">Duration</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Floating Liquid Glass Typeahead Suggestions Dropdown */}
        {showSuggestions && suggestions.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-2 liquid-glass-elevated rounded-2xl z-50 overflow-hidden divide-y divide-border">
            <div className="px-3.5 py-2 text-[11px] font-semibold text-textSecondary uppercase tracking-wider flex items-center justify-between">
              <span>Suggestions</span>
              <span className="text-[11px] text-textSecondary">↑↓ • Enter</span>
            </div>
            <div className="py-1 max-h-80 overflow-y-auto">
              {suggestions.map((item, idx) => {
                const isActive = idx === activeSuggestionIdx;
                return (
                  <button
                    key={`${item.type}-${item.text}-${idx}`}
                    type="button"
                    onClick={() => selectSuggestion(item)}
                    onMouseEnter={() => setActiveSuggestionIdx(idx)}
                    className={`w-full px-3.5 py-2.5 flex items-center space-x-3 text-left transition-colors cursor-pointer ${
                      isActive ? "bg-primary/14 text-primary" : "hover:bg-cardHover/60 text-textPrimary"
                    }`}
                  >
                    <div className="w-9 h-9 rounded-lg bg-background border border-border flex items-center justify-center flex-shrink-0 overflow-hidden">
                      {item.cover_url ? (
                        <img
                          src={item.cover_url}
                          alt={item.text}
                          className="w-full h-full object-cover"
                        />
                      ) : item.type === "artist" ? (
                        <User className="w-4 h-4 text-primary" />
                      ) : item.type === "track" ? (
                        <Music className="w-4 h-4 text-accent" />
                      ) : (
                        <Search className="w-4 h-4 text-textSecondary" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{item.text}</div>
                      {item.subtext && (
                        <div className="text-xs text-textSecondary truncate">{item.subtext}</div>
                      )}
                    </div>

                    <span className="text-[11px] uppercase font-semibold px-2 py-0.5 rounded-md bg-background border border-border text-textSecondary">
                      {item.type}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* CONDITIONAL CONTENT */}
      {loading && results.length === 0 ? (
        <div className="space-y-4">
          <div className="flex items-center space-x-2 text-sm text-textSecondary mb-2">
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
            <span>Searching lossless catalog and Synology NAS...</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="h-44 bg-card rounded-2xl animate-pulse border border-border col-span-1" />
            <div className="h-44 bg-card rounded-2xl animate-pulse border border-border col-span-2" />
          </div>
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-16 bg-card rounded-2xl animate-pulse border border-border" />
          ))}
        </div>
      ) : searched ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center space-x-2 min-w-0">
              <span className="text-sm text-textSecondary">Results for</span>
              <span className="text-sm font-bold text-textPrimary truncate">"{query}"</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-card border border-border text-textSecondary font-mono flex-shrink-0">
                {sortedResults.length}
              </span>
              {loading && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-primary flex-shrink-0" />
              )}
            </div>
            <button
              type="button"
              onClick={handleClear}
              className="text-xs font-semibold text-primary hover:underline flex items-center space-x-1 cursor-pointer flex-shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>

          {sortedResults.length > 0 ? (
            <div className="space-y-6">
              {/* Featured Top Match Inset Card */}
              {topMatch && (
                <div className="apple-grouped-card p-4 sm:p-6 flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
                  <div className="relative w-28 h-28 sm:w-36 sm:h-36 rounded-2xl overflow-hidden bg-background border border-border flex-shrink-0 group">
                    {topMatch.cover_url ? (
                      <img
                        src={topMatch.cover_url}
                        alt={topMatch.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Disc3 className="w-12 h-12 text-textSecondary" />
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label={`Play ${topMatch.title}`}
                      onClick={() => handlePlaySingle(topMatch, sortedResults)}
                      className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer"
                    >
                      <div className="w-12 h-12 rounded-full bg-primary text-onPrimary flex items-center justify-center shadow-lg">
                        <Play className="w-6 h-6 fill-current ml-0.5" />
                      </div>
                    </button>
                  </div>

                  <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
                    <div className="flex items-center justify-center sm:justify-start space-x-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-primary/12 text-primary border border-primary/30">
                        Top Match
                      </span>
                      <span className="text-xs text-textSecondary uppercase font-mono">
                        {topMatch.source === "local" ? "NAS" : topMatch.source}
                      </span>
                    </div>

                    <h2 className="text-xl sm:text-2xl font-bold text-textPrimary truncate">
                      {topMatch.title}
                    </h2>

                    <div className="flex items-center justify-center sm:justify-start space-x-2 text-sm text-textSecondary">
                      <button
                        type="button"
                        onClick={() => setSelectedArtist({ name: topMatch.artist, coverUrl: topMatch.cover_url })}
                        className="hover:text-primary hover:underline transition-colors font-medium truncate cursor-pointer"
                      >
                        {topMatch.artist}
                      </button>
                      <span>•</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedAlbum({
                            id: topMatch.id,
                            title: topMatch.album,
                            artist: topMatch.artist,
                            coverUrl: topMatch.cover_url,
                          })
                        }
                        className="hover:text-textPrimary hover:underline transition-colors truncate cursor-pointer"
                      >
                        {topMatch.album}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 pt-1 font-mono text-[11px]">
                      <span className="px-2 py-0.5 rounded-md bg-background border border-border text-primary font-semibold">
                        {topMatch.format || (topMatch.hires ? "FLAC 24b" : "FLAC 16b")}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-background border border-border text-badgeMax font-semibold">
                        {((topMatch.sample_rate || 96000) / 1000).toFixed(1)} kHz
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/12 border border-emerald-500/30 text-accent font-semibold">
                        DR{topMatch.dr_score || 13}
                      </span>
                    </div>

                    <div className="pt-2 flex items-center justify-center sm:justify-start space-x-2.5">
                      <button
                        type="button"
                        onClick={() => handlePlaySingle(topMatch, sortedResults)}
                        className="px-5 py-2.5 rounded-full bg-primary text-onPrimary font-semibold text-xs hover:brightness-110 active:scale-95 transition-all flex items-center space-x-2 shadow-sm cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>Play Master</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedArtist({ name: topMatch.artist, coverUrl: topMatch.cover_url })}
                        className="px-4 py-2.5 rounded-full bg-background hover:bg-cardHover border border-border text-xs font-semibold text-textPrimary transition-colors cursor-pointer"
                      >
                        Artist
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Results Inset Card */}
              <div className="apple-grouped-card p-2 space-y-0.5">
                <div className="flex items-center justify-between px-3 py-2 text-[11px] font-semibold text-textSecondary uppercase tracking-wider border-b border-border mb-1">
                  <span>Tracks</span>
                  <span>Specs</span>
                </div>
                {sortedResults.map((item) => (
                  <TrackRow
                    key={item.id}
                    title={item.title}
                    artist={item.artist}
                    album={item.album}
                    coverUrl={item.cover_url}
                    previewUrl={item.preview_url}
                    duration={item.duration}
                    source={item.source}
                    hires={item.hires}
                    streamId={item.stream_id}
                    bitDepth={item.bit_depth || (item.hires ? 24 : 16)}
                    sampleRate={item.sample_rate || (item.hires ? 96000 : 44100)}
                    bitrate={item.bitrate || 2800}
                    format={item.format || (item.hires ? "FLAC" : "MP3")}
                    drScore={item.dr_score || (item.hires ? 13 : 11)}
                    queueContext={searchQueue}
                    onArtistClick={handleArtistClick}
                    onAlbumClick={handleAlbumClick}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="apple-grouped-card text-center py-16 px-4">
              <Disc3 className="w-10 h-10 text-textSecondary mx-auto mb-2 opacity-60" />
              <p className="text-textSecondary text-sm font-medium">
                No tracks found matching "{query}" under current filter.
              </p>
              <button
                type="button"
                onClick={handleClear}
                className="mt-4 px-5 py-2 rounded-full bg-primary text-onPrimary font-semibold text-xs cursor-pointer"
              >
                Reset Search
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Zero-State Discovery */
        <div className="space-y-8">
          {trendingData && trendingData.quick_picks && trendingData.quick_picks.length > 0 && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-textPrimary flex items-center space-x-2">
                    <Sparkles className="w-4 h-4 text-badgeMax" />
                    <span>Quick Hi-Res Picks</span>
                  </h2>
                  <p className="text-xs text-textSecondary mt-0.5">
                    Studio masters ready for immediate playback
                  </p>
                </div>
                <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-accent border border-emerald-500/30">
                  Ready
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-6 gap-3.5">
                {trendingData.quick_picks.map((pick) => (
                  <div
                    key={pick.id}
                    onClick={() => handlePlaySingle(pick, trendingData.quick_picks)}
                    className="group apple-grouped-card p-3 hover:border-primary/50 transition-all duration-200 cursor-pointer flex flex-col justify-between"
                  >
                    <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-background border border-border mb-2.5">
                      {pick.cover_url ? (
                        <img
                          src={pick.cover_url}
                          alt={pick.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Music className="w-8 h-8 text-textSecondary" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <div className="w-10 h-10 rounded-full bg-primary text-onPrimary flex items-center justify-center shadow-lg">
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </div>
                      </div>
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-black/75 text-[#00D4E5] border border-white/15">
                        24/96
                      </span>
                    </div>

                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-textPrimary truncate group-hover:text-primary transition-colors">
                        {pick.title}
                      </div>
                      <div className="text-[11px] text-textSecondary truncate mt-0.5">
                        {pick.artist}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {trendingData && trendingData.top_artists && trendingData.top_artists.length > 0 && (
            <div className="space-y-3.5">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-textPrimary flex items-center space-x-2">
                  <User className="w-4 h-4 text-primary" />
                  <span>Trending Artists</span>
                </h2>
                <p className="text-xs text-textSecondary mt-0.5">
                  Top streamed across lossless charts
                </p>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-8 gap-3">
                {trendingData.top_artists.map((artist) => (
                  <div
                    key={artist.name}
                    onClick={() =>
                      setSelectedArtist({ name: artist.name, coverUrl: artist.cover_url })
                    }
                    className="group flex flex-col items-center text-center cursor-pointer"
                  >
                    <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden bg-card border border-border group-hover:border-primary transition-all duration-200 mb-2">
                      {artist.cover_url ? (
                        <img
                          src={artist.cover_url}
                          alt={artist.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <User className="w-7 h-7 text-textSecondary" />
                        </div>
                      )}
                    </div>
                    <span className="text-xs font-semibold text-textPrimary truncate max-w-full group-hover:text-primary transition-colors">
                      {artist.name}
                    </span>
                    <span className="text-[11px] text-textSecondary font-mono">
                      {artist.track_count} trk
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Audiophile Reference Benchmarks */}
          <div className="space-y-3.5">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-textPrimary flex items-center space-x-2">
                <ShieldCheck className="w-4 h-4 text-accent" />
                <span>Reference Benchmarks</span>
              </h2>
              <p className="text-xs text-textSecondary mt-0.5">
                Evaluate DAC transient speed, soundstage, and dynamic headroom
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {AUDIOPHILE_BENCHMARKS.map((bm) => {
                const Icon = bm.icon;
                return (
                  <div
                    key={bm.title}
                    onClick={() => executeSearch(bm.query, source, true, true)}
                    className="group apple-grouped-card p-4 hover:border-primary/50 transition-all duration-200 cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center space-x-2 min-w-0">
                          <div className="p-2 rounded-xl bg-background border border-border">
                            <Icon className={`w-4 h-4 ${bm.accent}`} />
                          </div>
                          <span className="text-sm font-bold text-textPrimary group-hover:text-primary transition-colors truncate">
                            {bm.title}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-background text-textSecondary border border-border flex-shrink-0 ml-2">
                          {bm.badge}
                        </span>
                      </div>

                      <p className="text-xs text-textSecondary leading-relaxed mb-3">
                        {bm.description}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-border flex items-center justify-between text-[11px] font-mono">
                      <span className="text-textSecondary truncate">{bm.telemetry}</span>
                      <span className={`${bm.accent} font-semibold flex-shrink-0 ml-2`}>
                        Test →
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {trendingData && trendingData.genres && trendingData.genres.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-base sm:text-lg font-bold text-textPrimary flex items-center space-x-2">
                <Compass className="w-4 h-4 text-primary" />
                <span>Vaults & Genres</span>
              </h2>
              <div className="flex flex-wrap gap-2">
                {trendingData.genres.map((genre) => (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => executeSearch(genre, source, true, true)}
                    className="px-3.5 py-2 rounded-full bg-card hover:bg-cardHover border border-border hover:border-primary/40 text-xs font-medium text-textPrimary transition-colors cursor-pointer flex items-center space-x-1.5 shadow-sm"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                    <span>{genre}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Recent & Trending Searches */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-1">
            <div className="apple-grouped-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-textSecondary flex items-center space-x-1.5">
                  <Clock className="w-4 h-4 text-primary" />
                  <span>Recent Searches</span>
                </h3>
                {recentSearches.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllRecents}
                    className="text-xs font-medium text-primary hover:underline cursor-pointer"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {recentSearches.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {recentSearches.map((item) => (
                    <button
                      key={item.query}
                      type="button"
                      onClick={() => executeSearch(item.query, source, true, true)}
                      className="group px-3 py-1.5 rounded-full bg-background hover:bg-cardHover border border-border text-xs text-textPrimary flex items-center space-x-2 transition-colors cursor-pointer"
                    >
                      <Clock className="w-3 h-3 text-textSecondary" />
                      <span>{item.query}</span>
                      <span
                        onClick={(e) => removeRecentSearch(e, item.query)}
                        className="text-textSecondary hover:text-textPrimary p-0.5 rounded-full"
                        title="Remove"
                      >
                        <X className="w-3 h-3" />
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-textSecondary">No recent searches yet.</p>
              )}
            </div>

            {trendingData && trendingData.trending_keywords.length > 0 && (
              <div className="apple-grouped-card p-4 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-textSecondary flex items-center space-x-1.5">
                  <Flame className="w-4 h-4 text-primary" />
                  <span>Trending Searches</span>
                </h3>
                <div className="flex flex-wrap gap-2">
                  {trendingData.trending_keywords.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => executeSearch(kw, source, true, true)}
                      className="px-3 py-1.5 rounded-full bg-background hover:bg-cardHover border border-border text-xs text-textPrimary transition-colors cursor-pointer flex items-center space-x-1.5"
                    >
                      <Flame className="w-3 h-3 text-badgeMax" />
                      <span>{kw}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modals for Direct Discovery Inspection */}
      {selectedArtist && (
        <ArtistModal
          isOpen={selectedArtist !== null}
          artistName={selectedArtist.name}
          artistAvatar={selectedArtist.coverUrl}
          onClose={() => setSelectedArtist(null)}
          onAlbumClick={(alb) =>
            setSelectedAlbum({
              id: alb.id,
              title: alb.title,
              artist: alb.artist,
              coverUrl: alb.coverUrl,
              releaseDate: alb.releaseDate,
            })
          }
        />
      )}

      {selectedAlbum && (
        <AlbumModal
          isOpen={selectedAlbum !== null}
          album={selectedAlbum}
          onClose={() => setSelectedAlbum(null)}
        />
      )}
    </div>
  );
}
