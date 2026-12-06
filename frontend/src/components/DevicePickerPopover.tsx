"use client";

import React, { useState, useEffect, useRef } from "react";
import { usePlayer } from "@/context/PlayerContext";
import { AudioOutputDevice } from "@/types";
import {
  Laptop,
  Headphones,
  Speaker,
  Tv,
  CheckCircle2,
  RefreshCw,
  Sliders,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Pencil,
  Check,
  X,
  ShieldCheck,
  Disc,
} from "lucide-react";
import Link from "next/link";

interface DevicePickerPopoverProps {
  className?: string;
  placement?: "top" | "bottom";
}

export function DevicePickerPopover({
  className = "",
  placement = "top",
}: DevicePickerPopoverProps) {
  const {
    outputDevices,
    activeDeviceId,
    selectOutputDevice,
    fetchOutputDevices,
    deviceTelemetry,
    setIsSignalPathOpen,
  } = usePlayer();

  const [isOpen, setIsOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showHdmiGroup, setShowHdmiGroup] = useState(false);
  const [editingDeviceId, setEditingDeviceId] = useState<string | null>(null);
  const [editNickname, setEditNickname] = useState("");
  const [deviceAliases, setDeviceAliases] = useState<Record<string, string>>({});

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("kv_audio_device_aliases");
      if (saved) {
        setDeviceAliases(JSON.parse(saved));
      }
    } catch {
      // ignore
    }
  }, []);

  const saveAlias = (deviceId: string, alias: string) => {
    const next = { ...deviceAliases, [deviceId]: alias.trim() };
    if (!alias.trim()) {
      delete next[deviceId];
    }
    setDeviceAliases(next);
    try {
      localStorage.setItem("kv_audio_device_aliases", JSON.stringify(next));
    } catch {
      // ignore
    }
    setEditingDeviceId(null);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        setEditingDeviceId(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        setEditingDeviceId(null);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleRefresh = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsRefreshing(true);
    try {
      await fetchOutputDevices();
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  const activeDevice = outputDevices.find((d) => d.id === activeDeviceId);

  const browserDevices = outputDevices.filter((d) => d.id === "browser" || d.category === "browser");
  const bitPerfectDevices = outputDevices.filter(
    (d) => d.id !== "browser" && d.category !== "browser" && d.category !== "hdmi"
  );
  const hdmiDevices = outputDevices.filter((d) => d.category === "hdmi");

  const getDeviceIcon = (device: AudioOutputDevice) => {
    if (device.id === "browser" || device.category === "browser") {
      return <Laptop className="w-4 h-4 text-primary" />;
    }
    if (device.category === "usb_dac") {
      return <Headphones className="w-4 h-4 text-accent" />;
    }
    if (device.category === "digital") {
      return <Disc className="w-4 h-4 text-purple-500 dark:text-purple-400" />;
    }
    if (device.category === "hdmi") {
      return <Tv className="w-4 h-4 text-badgeMax" />;
    }
    return <Speaker className="w-4 h-4 text-accent" />;
  };

  const getTriggerIcon = () => {
    if (!activeDevice || activeDevice.id === "browser") {
      return <Laptop className="w-4 h-4" />;
    }
    if (activeDevice.category === "usb_dac") {
      return <Headphones className="w-4 h-4" />;
    }
    if (activeDevice.category === "hdmi") {
      return <Tv className="w-4 h-4" />;
    }
    return <Speaker className="w-4 h-4" />;
  };

  const isBitPerfectActive =
    deviceTelemetry?.is_exclusive_bit_perfect ?? activeDevice?.is_bit_perfect ?? false;

  const renderDeviceRow = (dev: AudioOutputDevice) => {
    const isSelected = activeDeviceId === dev.id;
    const isEditing = editingDeviceId === dev.id;
    const customName = deviceAliases[dev.id];
    const displayName = customName || dev.name;

    return (
      <div
        key={dev.id}
        onClick={() => {
          if (!isEditing) {
            selectOutputDevice(dev.id);
          }
        }}
        className={`group relative p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between space-x-3 ${
          isSelected
            ? "bg-card border-primary ring-1 ring-primary/35 shadow-sm"
            : "bg-card hover:bg-cardHover/60 border-border text-textSecondary hover:text-textPrimary"
        }`}
      >
        <div className="flex items-start space-x-2.5 min-w-0 flex-1">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 ${
              isSelected ? "bg-primary/14 border border-primary/30" : "bg-background border border-border"
            }`}
          >
            {getDeviceIcon(dev)}
          </div>

          <div className="min-w-0 flex-1">
            {isEditing ? (
              <div
                className="flex items-center space-x-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="text"
                  value={editNickname}
                  onChange={(e) => setEditNickname(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveAlias(dev.id, editNickname);
                    if (e.key === "Escape") setEditingDeviceId(null);
                  }}
                  autoFocus
                  placeholder="Device nickname..."
                  className="bg-background border border-primary text-xs font-semibold text-textPrimary rounded-lg px-2 py-1 w-full focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => saveAlias(dev.id, editNickname)}
                  className="p-1.5 rounded-lg bg-accent/15 text-accent hover:bg-accent/25 cursor-pointer"
                  title="Save Nickname"
                  aria-label="Save nickname"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingDeviceId(null)}
                  className="p-1.5 rounded-lg bg-cardHover text-textSecondary hover:text-textPrimary cursor-pointer"
                  title="Cancel"
                  aria-label="Cancel rename"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center space-x-1.5">
                <span
                  className="text-xs font-semibold text-textPrimary truncate"
                  title={displayName}
                >
                  {displayName}
                </span>

                {customName && (
                  <span className="text-[11px] text-textSecondary font-mono truncate hidden sm:inline">
                    ({dev.name})
                  </span>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingDeviceId(dev.id);
                    setEditNickname(customName || dev.name);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 hover:text-primary transition-opacity text-textSecondary cursor-pointer"
                  title="Rename device"
                  aria-label="Rename device"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              </div>
            )}

            <div className="flex items-center space-x-2 mt-0.5 text-[11px] font-mono text-textSecondary">
              <span className="truncate">{dev.hardware_id}</span>
              <span>•</span>
              <span>{(dev.max_sample_rate / 1000).toFixed(0)} kHz</span>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2 flex-shrink-0">
          <span
            className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold ${
              dev.is_bit_perfect
                ? "bg-emerald-500/12 text-accent border border-emerald-500/30"
                : "bg-background text-textSecondary border border-border"
            }`}
          >
            {dev.is_bit_perfect ? "Direct" : "Resampled"}
          </span>

          {isSelected ? (
            <CheckCircle2 className="w-4 h-4 text-primary flex-shrink-0" />
          ) : (
            <div className="w-4 h-4 rounded-full border border-borderHover group-hover:border-primary/60 transition-colors" />
          )}
        </div>
      </div>
    );
  };

  const desktopPositionClass =
    placement === "bottom"
      ? "sm:top-full sm:bottom-auto sm:mt-3"
      : "sm:bottom-full sm:top-auto sm:mb-3";

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Select audio output device"
        aria-expanded={isOpen}
        title={`Audio Output: ${
          activeDevice ? deviceAliases[activeDevice.id] || activeDevice.name : "Web Browser"
        }`}
        className={`min-w-[36px] min-h-[36px] p-2 rounded-xl transition-all cursor-pointer relative group flex items-center justify-center space-x-1.5 ${
          isOpen
            ? "text-primary bg-primary/14 ring-1 ring-primary/40"
            : isBitPerfectActive
            ? "text-accent bg-emerald-500/10 hover:bg-emerald-500/18"
            : "text-textSecondary hover:text-textPrimary hover:bg-cardHover/60"
        }`}
      >
        {getTriggerIcon()}
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            isBitPerfectActive ? "bg-accent" : "bg-primary"
          }`}
        />
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 sm:hidden"
            onClick={() => {
              setIsOpen(false);
              setEditingDeviceId(null);
            }}
          />

          <div
            ref={popoverRef}
            className={`fixed inset-x-3 bottom-4 z-50 sm:absolute sm:inset-x-auto sm:right-0 ${desktopPositionClass} w-auto sm:w-[390px] max-w-[calc(100vw-24px)] liquid-glass-elevated rounded-2xl p-4 select-none space-y-3.5 max-h-[82vh] flex flex-col text-textPrimary`}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-2.5 border-b border-border shrink-0">
              <div className="flex items-center space-x-2">
                <span className="text-xs font-bold uppercase tracking-wider text-textPrimary">
                  Audio Output
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold border ${
                    isBitPerfectActive
                      ? "bg-emerald-500/12 text-accent border-emerald-500/30"
                      : "bg-primary/12 text-primary border-primary/30"
                  }`}
                >
                  {isBitPerfectActive ? "Bit-Perfect" : "Web Audio"}
                </span>
              </div>

              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={handleRefresh}
                  title="Scan for connected audio devices"
                  aria-label="Scan audio devices"
                  className="p-2 rounded-lg hover:bg-cardHover/60 text-textSecondary hover:text-textPrimary transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-primary" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close device picker"
                  className="p-2 rounded-lg hover:bg-cardHover/60 text-textSecondary hover:text-textPrimary transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Device Lists */}
            <div className="space-y-3 max-h-[360px] overflow-y-auto pr-0.5 flex-1 min-h-0">
              <div className="space-y-1.5">
                <div className="flex items-center space-x-1.5 text-[11px] font-semibold uppercase tracking-wider text-textSecondary px-1">
                  <Laptop className="w-3.5 h-3.5 text-primary" />
                  <span>This Device</span>
                </div>
                <div className="space-y-1.5">{browserDevices.map(renderDeviceRow)}</div>
              </div>

              {bitPerfectDevices.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-textSecondary px-1">
                    <span className="flex items-center space-x-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-accent" />
                      <span>Direct Hardware</span>
                    </span>
                    <span className="text-[11px] font-mono text-accent">ALSA Direct</span>
                  </div>
                  <div className="space-y-1.5">{bitPerfectDevices.map(renderDeviceRow)}</div>
                </div>
              )}

              {hdmiDevices.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowHdmiGroup(!showHdmiGroup)}
                    className="w-full flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-textSecondary px-1 py-1 hover:text-textPrimary transition-colors cursor-pointer"
                  >
                    <span className="flex items-center space-x-1.5">
                      <Tv className="w-3.5 h-3.5 text-badgeMax" />
                      <span>Display & HDMI ({hdmiDevices.length})</span>
                    </span>
                    {showHdmiGroup ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>

                  {showHdmiGroup && <div className="space-y-1.5 pl-1">{hdmiDevices.map(renderDeviceRow)}</div>}
                </div>
              )}
            </div>

            {/* Footer Shortcuts */}
            <div className="pt-2.5 border-t border-border flex items-center justify-between text-xs font-medium text-textSecondary shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setIsSignalPathOpen(true);
                }}
                className="flex items-center space-x-1.5 hover:text-primary transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                <span>Signal Path</span>
              </button>

              <Link
                href="/settings/"
                onClick={() => setIsOpen(false)}
                className="flex items-center space-x-1.5 hover:text-accent transition-colors"
              >
                <Sliders className="w-3.5 h-3.5 text-accent" />
                <span>Audio Settings</span>
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
