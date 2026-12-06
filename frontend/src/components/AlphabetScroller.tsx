"use client";

import React, { useState, useRef, useCallback, useEffect } from "react";
import { ALPHABET } from "@/utils/alphabet";

interface AlphabetScrollerProps {
  availableLetters: Set<string>;
  activeLetter?: string | null;
  onSelectLetter: (letter: string) => void;
}

export function AlphabetScroller({
  availableLetters,
  activeLetter,
  onSelectLetter,
}: AlphabetScrollerProps) {
  const [scrubbingLetter, setScrubbingLetter] = useState<string | null>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const getLetterFromClientY = useCallback((clientY: number): string | null => {
    if (!railRef.current) return null;
    const rect = railRef.current.getBoundingClientRect();
    const relativeY = clientY - rect.top;
    const clampedPercent = Math.max(0, Math.min(1, relativeY / rect.height));
    const index = Math.floor(clampedPercent * ALPHABET.length);
    const safeIndex = Math.min(index, ALPHABET.length - 1);
    return ALPHABET[safeIndex] || null;
  }, []);

  const handlePointerAction = useCallback(
    (clientY: number) => {
      const letter = getLetterFromClientY(clientY);
      if (letter && availableLetters.has(letter)) {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        setScrubbingLetter(letter);
        onSelectLetter(letter);
      }
    },
    [getLetterFromClientY, availableLetters, onSelectLetter]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    handlePointerAction(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons > 0) {
      handlePointerAction(e.clientY);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    timeoutRef.current = setTimeout(() => {
      setScrubbingLetter(null);
    }, 350);
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const displayLetter = scrubbingLetter || activeLetter;

  return (
    <div className="fixed right-1.5 sm:right-3 top-1/2 -translate-y-1/2 z-30 flex items-center select-none pointer-events-auto">
      {scrubbingLetter && (
        <div className="absolute right-11 flex items-center justify-center w-14 h-14 rounded-2xl liquid-glass-elevated border-primary text-primary text-2xl font-bold pointer-events-none">
          <span>{scrubbingLetter}</span>
        </div>
      )}

      <div
        ref={railRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="liquid-glass flex flex-col items-center py-1.5 px-1 rounded-full touch-none"
        title="Quick jump by letter (A-Z)"
      >
        {ALPHABET.map((char) => {
          const isAvailable = availableLetters.has(char);
          const isSelected = displayLetter === char;

          return (
            <button
              key={char}
              type="button"
              tabIndex={-1}
              disabled={!isAvailable}
              onClick={() => {
                if (isAvailable) {
                  onSelectLetter(char);
                }
              }}
              className={`w-4 h-3.5 text-[10px] leading-none font-mono font-semibold flex items-center justify-center transition-all ${
                isSelected
                  ? "text-primary scale-125 font-bold"
                  : isAvailable
                  ? "text-textSecondary hover:text-textPrimary"
                  : "text-textSecondary/25 pointer-events-none"
              }`}
            >
              {char}
            </button>
          );
        })}
      </div>
    </div>
  );
}
