"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, Library, FolderArchive, Settings } from "lucide-react";

const TABS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/search/", label: "Search", icon: Search },
  { href: "/library/", label: "Library", icon: Library },
  { href: "/files/", label: "Files", icon: FolderArchive },
  { href: "/settings/", label: "Settings", icon: Settings },
];

export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <div className="sm:hidden fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-1 pointer-events-none select-none">
      <nav
        aria-label="Primary navigation"
        className="pointer-events-auto liquid-glass rounded-[28px] px-1.5 py-1 flex items-center justify-around"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive =
            tab.href === "/"
              ? pathname === "/"
              : pathname === tab.href || pathname?.startsWith(tab.href);

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={isActive ? "page" : undefined}
              className={`flex flex-col items-center justify-center flex-1 min-h-[48px] py-1 px-1 rounded-[22px] transition-all ${
                isActive
                  ? "bg-primary/14 text-primary font-semibold"
                  : "text-textSecondary hover:text-textPrimary font-medium"
              }`}
            >
              <Icon
                className={`w-5 h-5 transition-transform ${
                  isActive ? "scale-105 stroke-[2.3]" : "stroke-[1.9]"
                }`}
              />
              <span className="text-[11px] leading-tight mt-0.5 tracking-tight">
                {tab.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
