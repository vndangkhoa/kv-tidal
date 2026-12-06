"use client";

import React from "react";
import { CheckCircle2, AlertCircle, X, ExternalLink, HardDrive } from "lucide-react";
import Link from "next/link";

export interface ToastItem {
  id: string;
  type: "success" | "error" | "info";
  title: string;
  artist?: string;
  message: string;
  savedPath?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

interface ToastNotificationProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastNotificationContainer({
  toasts,
  onDismiss,
}: ToastNotificationProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-40 sm:bottom-24 xl:bottom-6 right-4 sm:right-6 z-50 flex flex-col space-y-2.5 max-w-sm w-[calc(100%-2rem)] pointer-events-none select-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto liquid-glass-elevated flex items-start space-x-3 p-3.5 rounded-2xl text-xs text-textPrimary"
        >
          <div className="flex-shrink-0 mt-0.5">
            {toast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-accent" />
            ) : toast.type === "error" ? (
              <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400" />
            ) : (
              <HardDrive className="w-4 h-4 text-primary" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="font-semibold text-textPrimary truncate">{toast.title}</div>
            {toast.artist && (
              <div className="text-textSecondary truncate text-[11px]">{toast.artist}</div>
            )}
            <div
              className={`text-[11px] mt-0.5 ${
                toast.type === "success"
                  ? "text-accent"
                  : toast.type === "error"
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-textSecondary"
              }`}
            >
              {toast.message}
            </div>

            {toast.action && (
              <div className="mt-2 pt-2 border-t border-border flex items-center">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toast.action?.onClick();
                    onDismiss(toast.id);
                  }}
                  className="px-3 py-1.5 rounded-full bg-primary hover:bg-primaryHover text-onPrimary font-semibold text-[11px] transition-all cursor-pointer shadow-sm"
                >
                  {toast.action.label}
                </button>
              </div>
            )}

            {toast.savedPath && (
              <div className="mt-2 pt-2 border-t border-border flex items-center justify-between">
                <span className="text-[11px] font-mono text-textSecondary truncate max-w-[190px]">
                  {toast.savedPath.split("/").slice(-2).join("/")}
                </span>
                <Link
                  href="/files/"
                  className="flex items-center space-x-1 text-[11px] font-medium text-primary hover:underline ml-2 flex-shrink-0"
                >
                  <span>Open Files</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
            className="flex-shrink-0 p-1.5 text-textSecondary hover:text-textPrimary transition-colors cursor-pointer rounded-lg hover:bg-cardHover/60"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
