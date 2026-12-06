"use client";

import React, { useState } from "react";
import { TrendingAlbum } from "@/types";
import { Disc, Play } from "lucide-react";

interface AlbumsGridViewProps {
  albums: TrendingAlbum[];
  onSelectAlbum: (album: TrendingAlbum) => void;
}

export function AlbumsGridView({ albums, onSelectAlbum }: AlbumsGridViewProps) {
  const [regionFilter, setRegionFilter] = useState<"all" | "vn" | "global">("all");

  const filtered = albums.filter((a) => {
    if (regionFilter === "all") return true;
    return a.region === regionFilter;
  });

  return (
    <div className="space-y-6">
      {/* Header & Region Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-textPrimary">
              Top Studio Master Albums
            </h1>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-badgeMaxBg text-badgeMax border border-badgeMax/30">
              Full LP Masters
            </span>
          </div>
          <p className="text-xs text-textSecondary mt-1">
            Uncompressed full-length master releases — select any album to inspect tracklists and DR scores
          </p>
        </div>

        <div className="flex items-center space-x-1.5 text-xs bg-card border border-border p-1 rounded-full self-start sm:self-auto">
          {[
            { id: "all", label: "All" },
            { id: "vn", label: "Vietnam" },
            { id: "global", label: "Global" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRegionFilter(tab.id as "all" | "vn" | "global")}
              className={`px-3.5 py-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
                regionFilter === tab.id
                  ? "bg-primary text-onPrimary"
                  : "text-textSecondary hover:text-textPrimary"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Even-Column Hinge-Safe Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-6 gap-4">
        {filtered.map((album, idx) => (
          <div
            key={`grid-alb-${album.id}-${idx}`}
            onClick={() => onSelectAlbum(album)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectAlbum(album);
              }
            }}
            className="group apple-grouped-card p-3 hover:border-borderHover transition-all duration-200 cursor-pointer flex flex-col justify-between select-none"
          >
            <div>
              <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-background border border-border mb-2.5">
                {album.cover_url ? (
                  <img
                    src={album.cover_url}
                    alt={album.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Disc className="w-10 h-10 text-textSecondary" />
                  </div>
                )}

                <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-black/75 text-[#F5B82E] border border-white/15 backdrop-blur-sm">
                  MAX
                </span>

                <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-black/75 text-white border border-white/15 backdrop-blur-sm">
                  #{idx + 1}
                </span>

                <div className="absolute right-2.5 bottom-2.5 w-9 h-9 rounded-full bg-primary text-onPrimary flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 group-hover:scale-105 transition-all duration-200">
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </div>
              </div>

              <h3 className="text-[13px] sm:text-sm font-semibold text-textPrimary truncate group-hover:text-primary transition-colors">
                {album.title}
              </h3>
              <p className="text-xs text-textSecondary truncate mt-0.5">{album.artist}</p>
            </div>

            <div className="mt-3 pt-2 border-t border-border flex items-center justify-between text-[11px] font-mono text-textSecondary">
              <span>{album.release_date ? album.release_date.substring(0, 4) : "Master"}</span>
              <span className="text-primary font-semibold">
                {album.track_count ? `${album.track_count} tracks` : "LP"}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
