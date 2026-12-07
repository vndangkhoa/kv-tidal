import type {
  TrendingTrack,
  TrendingAlbum,
  TrendingArtist,
  LibraryAlbum,
  LibraryArtist,
  MappedFolder,
  PreSearchTrendingData,
} from "@/types";

export interface HomeSnapshotData {
  vietnam: TrendingTrack[];
  global: TrendingTrack[];
  vietnam_albums: TrendingAlbum[];
  global_albums: TrendingAlbum[];
  top_artists: TrendingArtist[];
  last_updated?: string | null;
  cachedAt?: number;
}

export interface LibrarySummaryCacheData {
  albums: LibraryAlbum[];
  artists: LibraryArtist[];
  mappedFolders: MappedFolder[];
  totalTracks: number;
  totalHires: number;
  nasOnline?: boolean;
  cachedAt?: number;
}

export interface SearchTrendingCacheData extends PreSearchTrendingData {
  cachedAt?: number;
}

const HOME_CACHE_KEY = "kv_tidal_home_snapshot_v1";
const LIBRARY_SUMMARY_CACHE_KEY = "kv_tidal_library_summary_v1";
const SEARCH_TRENDING_CACHE_KEY = "kv_tidal_search_trending_v1";

let memHomeCache: HomeSnapshotData | null = null;
let memLibrarySummaryCache: LibrarySummaryCacheData | null = null;
let memSearchTrendingCache: SearchTrendingCacheData | null = null;

declare global {
  interface Window {
    __KV_TIDAL_HOME_PROMISE__?: Promise<Partial<HomeSnapshotData> | null> | null;
    __KV_TIDAL_LIBRARY_PROMISE__?: Promise<Record<string, any> | null> | null;
  }
}

export function hasHomeContent(data: Partial<HomeSnapshotData> | null | undefined): boolean {
  if (!data) return false;
  return (
    (Array.isArray(data.vietnam) && data.vietnam.length > 0) ||
    (Array.isArray(data.global) && data.global.length > 0) ||
    (Array.isArray(data.vietnam_albums) && data.vietnam_albums.length > 0) ||
    (Array.isArray(data.global_albums) && data.global_albums.length > 0) ||
    (Array.isArray(data.top_artists) && data.top_artists.length > 0)
  );
}

export function mergeHomeSnapshot(
  prev: HomeSnapshotData | null,
  incoming: Partial<HomeSnapshotData> | null | undefined
): HomeSnapshotData {
  const vn = Array.isArray(incoming?.vietnam) && incoming.vietnam.length > 0
    ? incoming.vietnam
    : prev?.vietnam || [];
  const gl = Array.isArray(incoming?.global) && incoming.global.length > 0
    ? incoming.global
    : prev?.global || [];
  const vnAlb = Array.isArray(incoming?.vietnam_albums) && incoming.vietnam_albums.length > 0
    ? incoming.vietnam_albums
    : prev?.vietnam_albums || [];
  const glAlb = Array.isArray(incoming?.global_albums) && incoming.global_albums.length > 0
    ? incoming.global_albums
    : prev?.global_albums || [];
  const artists = Array.isArray(incoming?.top_artists) && incoming.top_artists.length > 0
    ? incoming.top_artists
    : prev?.top_artists || [];

  return {
    vietnam: vn,
    global: gl,
    vietnam_albums: vnAlb,
    global_albums: glAlb,
    top_artists: artists,
    last_updated: incoming?.last_updated ?? prev?.last_updated ?? null,
    cachedAt: Date.now(),
  };
}

export function readHomeSnapshotCache(): HomeSnapshotData | null {
  if (memHomeCache && hasHomeContent(memHomeCache)) {
    return memHomeCache;
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(HOME_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HomeSnapshotData;
    if (hasHomeContent(parsed)) {
      memHomeCache = parsed;
      return parsed;
    }
  } catch {
    // Ignore storage parse / quota errors
  }
  return null;
}

export function writeHomeSnapshotCache(snapshot: HomeSnapshotData): void {
  if (!hasHomeContent(snapshot)) return;
  memHomeCache = snapshot;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HOME_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore private browsing / quota errors
  }
}

export async function consumeBootHomePromise(): Promise<Partial<HomeSnapshotData> | null> {
  if (typeof window === "undefined") return null;
  const pending = window.__KV_TIDAL_HOME_PROMISE__;
  if (!pending) return null;
  window.__KV_TIDAL_HOME_PROMISE__ = null;
  try {
    return await pending;
  } catch {
    return null;
  }
}

export async function fetchHomeSnapshotWithFallback(
  forceFresh = false
): Promise<HomeSnapshotData | null> {
  const prev = readHomeSnapshotCache();
  let merged: HomeSnapshotData | null = prev;

  if (!forceFresh) {
    const bootData = await consumeBootHomePromise();
    if (bootData && hasHomeContent(bootData)) {
      merged = mergeHomeSnapshot(prev, bootData);
      writeHomeSnapshotCache(merged);
    }
  }

  // If boot promise didn't supply all sections (or forced refresh), hit consolidated /api/home
  const needsHomeFetch =
    forceFresh ||
    !merged ||
    merged.vietnam.length === 0 ||
    merged.global.length === 0 ||
    merged.top_artists.length === 0;

  if (needsHomeFetch) {
    try {
      const homeResp = await fetch("/api/home", {
        cache: forceFresh ? "no-cache" : "default",
      });
      if (homeResp.ok) {
        const homeData = (await homeResp.json()) as Partial<HomeSnapshotData>;
        merged = mergeHomeSnapshot(merged, homeData);
        writeHomeSnapshotCache(merged);
      }
    } catch {
      // Fall through to legacy endpoints below
    }
  }

  // Guarantee complete hydration if /api/home lacked tracks or artists on a cold boot
  const missingTracks =
    !merged || (merged.vietnam.length === 0 && merged.global.length === 0);
  const missingArtists = !merged || merged.top_artists.length === 0;

  if (missingTracks || missingArtists) {
    const [trRes, artRes] = await Promise.allSettled([
      missingTracks ? fetch("/api/trending") : Promise.resolve(null),
      missingArtists ? fetch("/api/search/trending") : Promise.resolve(null),
    ]);

    const fallbackPatch: Partial<HomeSnapshotData> = {};
    if (trRes.status === "fulfilled" && trRes.value && trRes.value.ok) {
      const trJson = await trRes.value.json();
      fallbackPatch.vietnam = trJson.vietnam || [];
      fallbackPatch.global = trJson.global || [];
      fallbackPatch.vietnam_albums = trJson.vietnam_albums || [];
      fallbackPatch.global_albums = trJson.global_albums || [];
      fallbackPatch.last_updated = trJson.last_updated;
    }
    if (artRes.status === "fulfilled" && artRes.value && artRes.value.ok) {
      const artJson = await artRes.value.json();
      fallbackPatch.top_artists = artJson.top_artists || [];
    }

    if (hasHomeContent(fallbackPatch)) {
      merged = mergeHomeSnapshot(merged, fallbackPatch);
      writeHomeSnapshotCache(merged);
    }
  }

  return merged;
}

export function readLibrarySummaryCache(): LibrarySummaryCacheData | null {
  if (memLibrarySummaryCache) return memLibrarySummaryCache;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LIBRARY_SUMMARY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LibrarySummaryCacheData;
    if (parsed && Array.isArray(parsed.albums)) {
      memLibrarySummaryCache = parsed;
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function writeLibrarySummaryCache(data: LibrarySummaryCacheData): void {
  memLibrarySummaryCache = { ...data, cachedAt: Date.now() };
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(memLibrarySummaryCache);
    // Guard localStorage quota (skip persisting if > 1.8 MB)
    if (serialized.length < 1_800_000) {
      window.localStorage.setItem(LIBRARY_SUMMARY_CACHE_KEY, serialized);
    }
  } catch {
    // Ignore quota errors
  }
}

export async function consumeBootLibraryPromise(): Promise<Record<string, any> | null> {
  if (typeof window === "undefined") return null;
  const pending = window.__KV_TIDAL_LIBRARY_PROMISE__;
  if (!pending) return null;
  window.__KV_TIDAL_LIBRARY_PROMISE__ = null;
  try {
    return await pending;
  } catch {
    return null;
  }
}

export function readSearchTrendingCache(): SearchTrendingCacheData | null {
  if (memSearchTrendingCache) return memSearchTrendingCache;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SEARCH_TRENDING_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SearchTrendingCacheData;
      if (parsed && (parsed.top_artists?.length || parsed.quick_picks?.length)) {
        memSearchTrendingCache = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore storage errors
  }

  // Fallback synthesis from cached home snapshot so first search visit also paints fast
  const home = readHomeSnapshotCache();
  if (home && (home.top_artists.length > 0 || home.vietnam.length > 0)) {
    return {
      trending_keywords: [
        ...home.top_artists.slice(0, 6).map((a) => a.name),
        ...home.vietnam.slice(0, 4).map((t) => t.title),
      ],
      top_artists: home.top_artists,
      quick_picks: home.vietnam.slice(0, 6).map((t) => ({
        id: `trending-vn-${t.id}`,
        title: t.title,
        artist: t.artist,
        album: t.album,
        cover_url: t.cover_url,
        preview_url: t.preview_url || undefined,
        duration: 210,
        source: "tidal",
        hires: true,
        bit_depth: 24,
        sample_rate: 96000,
        bitrate: 2500,
        format: "FLAC",
        dr_score: 12,
      })),
      genres: [
        "Hi-Res 24-bit",
        "Acoustic & Vocal",
        "V-Pop",
        "Audiophile Jazz",
        "Classical",
        "Electronic",
      ],
    };
  }
  return null;
}

export function writeSearchTrendingCache(data: PreSearchTrendingData): void {
  const stamped: SearchTrendingCacheData = { ...data, cachedAt: Date.now() };
  memSearchTrendingCache = stamped;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SEARCH_TRENDING_CACHE_KEY, JSON.stringify(stamped));
  } catch {
    // Ignore quota errors
  }
}
