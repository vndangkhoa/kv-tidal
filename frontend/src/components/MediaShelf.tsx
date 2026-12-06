"use client";

import React from "react";
import { Play, Disc, User } from "lucide-react";

export interface MediaShelfItem {
  id: string;
  title: string;
  subtitle: string;
  coverUrl?: string;
  type?: "track" | "album" | "playlist" | "artist";
  hires?: boolean;
  onClick?: () => void;
  onPlay?: (e: React.MouseEvent) => void;
}

interface MediaShelfProps {
  title: string;
  subtitle?: string;
  items: MediaShelfItem[];
  onViewAll?: () => void;
}

export function MediaShelf({ title, subtitle, items, onViewAll }: MediaShelfProps) {
  if (!items || items.length === 0) return null;

  return (
    <section className="space-y-3.5 my-6">
      {/* Section Header */}
      <div className="flex items-end justify-between px-0.5">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-textPrimary truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-textSecondary mt-0.5 truncate">{subtitle}</p>
          )}
        </div>
        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs font-semibold text-primary hover:underline transition-colors cursor-pointer flex-shrink-0 ml-3 py-1 px-2"
          >
            See All
          </button>
        )}
      </div>

      {/* Horizontal Snap Shelf */}
      <div className="flex space-x-3.5 sm:space-x-4 overflow-x-auto pb-2 no-scrollbar snap-x snap-mandatory">
        {items.map((item) => {
          const isArtist = item.type === "artist";

          return (
            <div
              key={item.id}
              onClick={item.onClick}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  item.onClick?.();
                }
              }}
              className="group flex-shrink-0 w-36 sm:w-44 snap-start cursor-pointer select-none focus:outline-none"
            >
              {/* Artwork Container */}
              <div
                className={`relative aspect-square w-full overflow-hidden bg-card border border-border mb-2.5 transition-all shadow-sm group-hover:shadow-md ${
                  isArtist ? "rounded-full" : "rounded-2xl"
                }`}
              >
                {item.coverUrl ? (
                  <img
                    src={item.coverUrl}
                    alt={item.title}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                      const fallback = e.currentTarget.parentElement?.querySelector(".shelf-fallback");
                      if (fallback) fallback.classList.remove("hidden");
                    }}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                ) : null}
                <div
                  className={`shelf-fallback ${
                    item.coverUrl ? "hidden" : ""
                  } w-full h-full flex items-center justify-center bg-card`}
                >
                  {isArtist ? (
                    <User className="w-10 h-10 text-textSecondary" />
                  ) : (
                    <Disc className="w-10 h-10 text-textSecondary" />
                  )}
                </div>

                {/* Clear Liquid Glass Play Button over Media */}
                {!isArtist && (
                  <button
                    type="button"
                    aria-label={`Play ${item.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (item.onPlay) {
                        item.onPlay(e);
                      } else if (item.onClick) {
                        item.onClick();
                      }
                    }}
                    title={`Play ${item.title}`}
                    className="absolute right-2.5 bottom-2.5 w-10 h-10 rounded-full bg-primary text-onPrimary flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </button>
                )}

                {/* MAX Badge over Media */}
                {item.hires && !isArtist && (
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-black/70 text-[#F5B82E] border border-white/15 backdrop-blur-sm">
                    MAX
                  </span>
                )}
              </div>

              {/* Title & Subtitle */}
              <div className={isArtist ? "text-center px-1" : "text-left px-0.5"}>
                <h3 className="text-[13px] sm:text-sm font-semibold text-textPrimary truncate group-hover:text-primary transition-colors">
                  {item.title}
                </h3>
                <p className="text-xs text-textSecondary truncate mt-0.5">{item.subtitle}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
