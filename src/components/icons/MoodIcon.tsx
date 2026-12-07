"use client";

import React from "react";
import type { PartyMoodSlug } from "@/types/music";

export function MoodIcon({
  mood,
  className = "w-5 h-5",
}: {
  mood: PartyMoodSlug | string;
  className?: string;
}) {
  switch (mood) {
    case "house-party":
    case "new-year-eve":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
          <path d="M12 2v4M4.93 4.93l2.83 2.83M19.07 4.93l-2.83 2.83M8 14a4 4 0 1 1 8 0c0 2-1.5 3.5-1.5 5h-5c0-1.5-1.5-3-1.5-5Z" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10 22h4" strokeLinecap="round" />
        </svg>
      );
    case "diwali-night":
    case "navratri-garba":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
          <path d="M12 3c1.6 2 2.4 3.6 2.4 5a2.4 2.4 0 1 1-4.8 0C9.6 6.6 10.4 5 12 3Z" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 14c0 4 3.6 6 8 6s8-2 8-6H4Z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "holi-party":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
          <circle cx="9" cy="10" r="4" />
          <circle cx="16" cy="9" r="3" />
          <circle cx="13" cy="16" r="3.5" />
          <path d="M4 5l2 2M20 5l-2 2M5 18l2-1.5" strokeLinecap="round" />
        </svg>
      );
    case "ipl-match-night":
    case "workout-session":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
          <path d="M6 4h12v4a6 6 0 0 1-12 0V4Z" />
          <path d="M6 6H3v2a3 3 0 0 0 3 3M18 6h3v2a3 3 0 0 1-3 3M12 14v5M8 21h8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "late-night-drive":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
          <path d="M19 13A7 7 0 1 1 11 5a5.5 5.5 0 0 0 8 8Z" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 19h16" strokeLinecap="round" />
        </svg>
      );
    case "wedding-sangeet":
    case "romantic-evening":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
          <circle cx="9" cy="14" r="5" />
          <circle cx="15" cy="14" r="5" />
          <path d="M12 5l1.5 2.5L12 9.5 10.5 7.5 12 5Z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "retro-night":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
          <rect x="3" y="6" width="18" height="12" rx="2.5" />
          <circle cx="8" cy="12" r="2" />
          <circle cx="16" cy="12" r="2" />
          <path d="M7 18l1-3h8l1 3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "lohri-night":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
          <path d="M12 3c2.5 3 4 5.5 4 8a4 4 0 1 1-8 0c0-1.6.7-3.1 1.6-4.5.3 1.4 1.1 2.2 2.4 2.5C11.7 6.8 11.7 4.9 12 3Z" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5 19l14-3M5 16l14 3" strokeLinecap="round" />
        </svg>
      );
    case "hostel-night":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
          <path d="M15 4l5 5-8.5 8.5a3.5 3.5 0 1 1-5-5L15 4Z" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13 6l5 5M7 15l2 2" strokeLinecap="round" />
        </svg>
      );
    case "bollywood-night":
    case "punjabi-night":
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M12 4v2M12 18v2M4 12h2M18 12h2" strokeLinecap="round" />
        </svg>
      );
  }
}
