"use client";

import React, { Suspense, useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import {
  Home,
  Search,
  Compass,
  Heart,
  Disc,
  Users,
  FolderArchive,
  Sparkles,
  Zap,
  Sliders,
  ShieldCheck,
  Activity,
  ListMusic,
  HardDrive,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { usePlayer } from "@/context/PlayerContext";

interface NavItemProps {
  href?: string;
  onClick?: () => void;
  icon: React.ElementType;
  label: string;
  badge?: string | number;
  badgeColor?: "primary" | "amber" | "emerald";
  active?: boolean;
  collapsed?: boolean;
}

function NavItem({
  href,
  onClick,
  icon: Icon,
  label,
  badge,
  badgeColor = "primary",
  active,
  collapsed = false,
}: NavItemProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  let isActive = active;
  if (isActive === undefined && href) {
    if (href.includes("?")) {
      const [path, query] = href.split("?");
      const currentTab = searchParams.get("tab");
      const targetTab = new URLSearchParams(query).get("tab");
      isActive =
        (pathname === path || pathname === path.replace(/\/$/, "")) &&
        currentTab === targetTab;
    } else {
      const hasTabParam = Boolean(searchParams.get("tab"));
      const normalizedHref = href === "/" ? "/" : href.replace(/\/$/, "");
      const normalizedPath = pathname === "/" ? "/" : pathname?.replace(/\/$/, "");
      isActive =
        (normalizedPath === normalizedHref ||
          (normalizedHref !== "/" && normalizedPath?.startsWith(normalizedHref))) &&
        !hasTabParam;
    }
  }

  const content = (
    <div
      title={collapsed ? label : undefined}
      className={`group relative flex items-center ${
        collapsed ? "justify-center px-2 py-2" : "justify-between px-3 py-1.5"
      } rounded-xl text-[13px] font-medium transition-all select-none cursor-pointer min-h-[36px] ${
        isActive
          ? "bg-primary/14 text-primary font-semibold"
          : "text-textSecondary hover:text-textPrimary hover:bg-cardHover/60"
      }`}
    >
      <div className={`flex items-center ${collapsed ? "" : "space-x-3"} min-w-0`}>
        <Icon
          className={`w-[18px] h-[18px] flex-shrink-0 transition-transform group-hover:scale-105 ${
            isActive ? "text-primary stroke-[2.3]" : "text-textSecondary group-hover:text-textPrimary"
          }`}
        />
        {!collapsed && <span className="truncate">{label}</span>}
      </div>

      {!collapsed && badge !== undefined && (
        <span
          className={`text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded-md border flex-shrink-0 ${
            badgeColor === "amber"
              ? "bg-amber-500/12 text-badgeMax border-amber-500/30"
              : badgeColor === "emerald"
              ? "bg-emerald-500/12 text-accent border-emerald-500/30"
              : "bg-primary/12 text-primary border-primary/25"
          }`}
        >
          {badge}
        </span>
      )}
    </div>
  );

  const handleLinkClick = (e: React.MouseEvent) => {
    if (href && (pathname === "/library" || pathname === "/library/")) {
      const [path, query] = href.split("?");
      if (path === "/library" || path === "/library/") {
        e.preventDefault();
        const targetTab = new URLSearchParams(query || "").get("tab") || "albums";
        window.dispatchEvent(new CustomEvent("kv-library-tab", { detail: targetTab }));
        const url = new URL(window.location.href);
        if (targetTab) {
          url.searchParams.set("tab", targetTab);
        } else {
          url.searchParams.delete("tab");
        }
        window.history.replaceState(null, "", url.toString());
      }
    }
  };

  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-label={label} className="w-full text-left">
        {content}
      </button>
    );
  }

  return (
    <Link
      href={href || "#"}
      onClick={handleLinkClick}
      aria-label={label}
      aria-current={isActive ? "page" : undefined}
      className="block"
    >
      {content}
    </Link>
  );
}

function SidebarNavList({ collapsed }: { collapsed: boolean }) {
  const {
    setIsSignalPathOpen,
    setIsEqOpen,
    setIsVuMeterOpen,
    setIsQueueOpen,
    bitPerfectMode,
    queue,
  } = usePlayer();

  return (
    <div className="space-y-3.5">
      {/* Main Discover */}
      <div className="space-y-1">
        <NavItem href="/" icon={Home} label="Home" collapsed={collapsed} />
        <NavItem href="/search/" icon={Search} label="Search" collapsed={collapsed} />
        <NavItem
          href="/library/"
          icon={Compass}
          label="Explore NAS"
          badge="Hi-Res"
          collapsed={collapsed}
        />
      </div>

      {/* My Collection */}
      <div className="space-y-1">
        {!collapsed && (
          <h3 className="px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-textSecondary/80">
            Collection
          </h3>
        )}
        <div className="space-y-0.5">
          <NavItem href="/library/?tab=albums" icon={Disc} label="Albums" collapsed={collapsed} />
          <NavItem href="/library/?tab=artists" icon={Users} label="Artists" collapsed={collapsed} />
          <NavItem href="/library/?tab=tracks" icon={Heart} label="Tracks" collapsed={collapsed} />
          <NavItem href="/files/" icon={FolderArchive} label="NAS Files" collapsed={collapsed} />
        </div>
      </div>

      {/* Audiophile Vaults */}
      <div className="space-y-1">
        {!collapsed && (
          <h3 className="px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-textSecondary/80">
            Vaults
          </h3>
        )}
        <div className="space-y-0.5">
          <NavItem
            href="/library/?tab=hires"
            icon={Sparkles}
            label="Hi-Res Masters"
            badge="24b"
            badgeColor="amber"
            collapsed={collapsed}
          />
          <NavItem
            href="/library/?tab=dsd"
            icon={Zap}
            label="DSD Direct"
            badge="DSD"
            badgeColor="emerald"
            collapsed={collapsed}
          />
        </div>
      </div>

      {/* Studio Tools */}
      <div className="space-y-1">
        {!collapsed && (
          <h3 className="px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-textSecondary/80">
            Studio
          </h3>
        )}
        <div className="space-y-0.5">
          <NavItem
            onClick={() => setIsSignalPathOpen(true)}
            icon={ShieldCheck}
            label="Signal Path"
            badge="Direct"
            badgeColor="amber"
            collapsed={collapsed}
          />
          <NavItem
            onClick={() => setIsEqOpen(true)}
            icon={Sliders}
            label="Parametric EQ"
            badge={bitPerfectMode ? "Bypass" : "DSP"}
            badgeColor={bitPerfectMode ? "primary" : "emerald"}
            collapsed={collapsed}
          />
          <NavItem
            onClick={() => setIsVuMeterOpen(true)}
            icon={Activity}
            label="VU Meters"
            collapsed={collapsed}
          />
          <NavItem
            onClick={() => setIsQueueOpen(true)}
            icon={ListMusic}
            label="Play Queue"
            badge={queue.length > 0 ? queue.length : undefined}
            collapsed={collapsed}
          />
        </div>
      </div>

      {/* System */}
      <div className="space-y-1 pt-1 border-t border-border">
        <NavItem href="/settings/" icon={Settings} label="Settings" collapsed={collapsed} />
      </div>
    </div>
  );
}

export function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const { setIsSignalPathOpen, bitPerfectMode, deviceTelemetry } = usePlayer();

  // Foldable/Tablet (640-1023px) defaults to compact vertical rail; Desktop (>=1024px) defaults to expanded sidebar
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [hasInitialized, setHasInitialized] = useState<boolean>(false);
  const [quickQuery, setQuickQuery] = useState<string>("");
  const [nasOnline, setNasOnline] = useState<boolean>(true);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const manualPinRef = useRef<boolean>(false);

  useEffect(() => {
    let active = true;
    fetch("/api/library/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && typeof d.nas_online === "boolean") {
          setNasOnline(d.nas_online);
        }
      })
      .catch(() => {});

    const onStatus = (e: any) => {
      if (typeof e?.detail?.nasOnline === "boolean") {
        setNasOnline(e.detail.nasOnline);
      }
    };
    window.addEventListener("kv-nas-status", onStatus as EventListener);
    return () => {
      active = false;
      window.removeEventListener("kv-nas-status", onStatus as EventListener);
    };
  }, []);

  useEffect(() => {
    const syncResponsive = () => {
      if (typeof window === "undefined") return;
      if (!manualPinRef.current) {
        setCollapsed(window.innerWidth < 1024);
      }
    };
    try {
      const saved = localStorage.getItem("kvtidal_sidebar_collapsed");
      if (saved !== null) {
        manualPinRef.current = true;
        setCollapsed(saved === "true");
      } else {
        syncResponsive();
      }
    } catch {
      syncResponsive();
    }
    setHasInitialized(true);
    window.addEventListener("resize", syncResponsive);
    return () => window.removeEventListener("resize", syncResponsive);
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.style.setProperty(
      "--kv-sidebar-offset",
      collapsed ? "88px" : "262px"
    );
  }, [collapsed]);

  const toggleCollapsed = () => {
    const next = !collapsed;
    manualPinRef.current = true;
    setCollapsed(next);
    try {
      localStorage.setItem("kvtidal_sidebar_collapsed", String(next));
    } catch {}
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if ((e.metaKey || e.ctrlKey) && e.key === "\\") {
        e.preventDefault();
        toggleCollapsed();
      }
      if (pathname !== "/search" && pathname !== "/search/") {
        if (e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
          e.preventDefault();
          if (collapsed) {
            router.push("/search/");
          } else {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
          }
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickQuery.trim();
    if (trimmed) {
      try {
        sessionStorage.setItem("kvtidal_pending_search", trimmed);
      } catch {}
      setQuickQuery("");
      router.push(`/search/?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/search/");
    }
  };

  // Before hydration completes, avoid layout flash by matching CSS breakpoints cleanly
  const widthClass = hasInitialized
    ? collapsed
      ? "w-[78px]"
      : "w-[252px]"
    : "w-[78px] lg:w-[252px]";

  return (
    <aside
      aria-label="Sidebar navigation"
      className={`hidden sm:flex flex-col ${widthClass} h-full p-2.5 pr-0 flex-shrink-0 z-30 transition-[width] duration-200 select-none`}
    >
      <div className="liquid-glass rounded-2xl h-full flex flex-col overflow-hidden">
        {/* Brand Header + Sidebar Collapse Toggle */}
        <div
          className={`h-14 flex items-center ${
            collapsed ? "justify-center px-2" : "justify-between px-4"
          } border-b border-border/60 shrink-0`}
        >
          {!collapsed && (
            <Link href="/" className="flex items-center space-x-2.5 group min-w-0">
              <Logo className="w-6 h-4 text-textPrimary group-hover:text-primary transition-colors flex-shrink-0" />
              <span className="font-bold tracking-[0.12em] text-sm text-textPrimary group-hover:text-primary transition-colors truncate">
                KV-TIDAL
              </span>
            </Link>
          )}

          <div className="flex items-center space-x-1.5">
            {!collapsed && (
              <button
                type="button"
                onClick={() => setIsSignalPathOpen(true)}
                title="Inspect Bit-Perfect Signal Path"
                className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-badgeMaxBg text-badgeMax border border-badgeMax/30 hover:brightness-110 transition-all cursor-pointer"
              >
                MAX
              </button>
            )}
            <button
              type="button"
              onClick={toggleCollapsed}
              title={collapsed ? "Expand Sidebar (⌘\\)" : "Collapse to Rail (⌘\\)"}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-textSecondary hover:text-textPrimary hover:bg-cardHover/60 transition-colors cursor-pointer"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Spotlight Search Field (Expanded Sidebar) */}
        {!collapsed && (
          <div className="px-3 pt-3 pb-1 shrink-0">
            <form
              onSubmit={handleQuickSearch}
              className="relative flex items-center bg-background/60 border border-border focus-within:border-primary rounded-xl px-2.5 py-1.5 transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-textSecondary mr-2 flex-shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search..."
                aria-label="Quick search"
                className="w-full bg-transparent text-[13px] text-textPrimary placeholder-textSecondary/70 focus:outline-none pr-8"
              />
              <span className="absolute right-2 text-[11px] font-mono text-textSecondary/70 px-1 rounded border border-border/60">
                ⌘K
              </span>
            </form>
          </div>
        )}

        {/* Navigation Scroll Area */}
        <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5 no-scrollbar">
          <Suspense fallback={null}>
            <SidebarNavList collapsed={collapsed} />
          </Suspense>
        </div>

        {/* Passive Ambient NAS Telemetry (Non-critical info only) */}
        {!collapsed && (
          <div className="px-3 pb-3 pt-2 shrink-0 border-t border-border/50 bg-card/75 backdrop-blur-md">
            <div className="p-2.5 rounded-xl bg-background/80 border border-border/80">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-textSecondary flex items-center space-x-1.5">
                  <HardDrive className={`w-3.5 h-3.5 ${nasOnline ? "text-primary" : "text-amber-500"}`} />
                  <span>Synology NAS</span>
                </span>
                <span
                  className={`inline-flex items-center space-x-1 text-[11px] font-medium ${
                    nasOnline ? "text-accent" : "text-amber-500"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      nasOnline ? "bg-accent" : "bg-amber-500"
                    }`}
                  />
                  <span>{nasOnline ? "Online" : "Cloud Mode"}</span>
                </span>
              </div>
              <p className="text-[11px] text-textSecondary mt-1 truncate">
                {!nasOnline
                  ? "NAS offline • Tidal & YT Music"
                  : deviceTelemetry?.active_device_name
                  ? deviceTelemetry.active_device_name
                  : bitPerfectMode
                  ? "Bit-Perfect Engine Ready"
                  : "Studio DSP Active"}
              </p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
