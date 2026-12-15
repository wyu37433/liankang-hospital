import React from "react";
import "./icons.css";

// Local SVG/CSS adaptations of pqoqubbw/icons (MIT), via 21st.dev/community/icons.
// Pinned source and license are documented in README.md. No runtime requests.
function icon(name, artwork) {
  function AnimatedIcon({ size = 24 }) {
    return (
      <svg
        aria-hidden="true"
        className={`lk-icon lk-${name}`}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {artwork}
      </svg>
    );
  }
  AnimatedIcon.displayName = name;
  return AnimatedIcon;
}

export const Bell = icon(
  "bell",
  <>
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </>,
);

export const CalendarDays = icon(
  "calendar",
  <>
    <path d="M8 2v4M16 2v4" />
    <rect height="18" rx="2" width="18" x="3" y="4" />
    <path d="M3 10h18" />
    {[8, 12, 16, 8, 12, 16].map((x, i) => (
      <circle
        key={i}
        cx={x}
        cy={i < 3 ? 14 : 18}
        fill="currentColor"
        stroke="none"
        r="1.15"
        style={{ "--step": i }}
      />
    ))}
  </>,
);

function dots(y) {
  return [8, 12, 16].map((x, i) => (
    <path key={x} d={`M${x} ${y}h.01`} style={{ "--step": i }} />
  ));
}
export const MessageSquareMore = icon(
  "message",
  <>
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    {dots(10)}
  </>,
);
export const MessageCircleMore = icon(
  "message",
  <>
    <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
    {dots(12)}
  </>,
);
export const ClipboardCheck = icon(
  "check",
  <>
    <rect height="4" rx="1" width="8" x="8" y="2" />
    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
    <path pathLength="1" d="m9 14 2 2 4-4" />
  </>,
);
export const ShieldCheck = icon(
  "check",
  <>
    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    <path pathLength="1" fill="none" d="m9 12 2 2 4-4" />
  </>,
);
export const Wallet = icon(
  "wallet",
  <>
    <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
    <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
  </>,
);
export const FilePenLine = icon(
  "pen",
  <>
    <path d="m18 5-2.414-2.414A2 2 0 0 0 14.172 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2" />
    <path d="M21.378 12.626a1 1 0 0 0-3.004-3.004l-4.01 4.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" />
    <path d="M8 18h4" pathLength="1" />
  </>,
);
export const FileText = icon(
  "file",
  <>
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    <path d="M10 9H8" pathLength="1" />
    <path d="M16 13H8" pathLength="1" />
    <path d="M16 17H8" pathLength="1" />
  </>,
);
export const ReceiptText = icon(
  "receipt",
  <>
    <path d="M4 3q0-1 1-1l2 1 2.5-1L12 3l2.5-1L17 3l2-1q1 0 1 1v18q0 1-1 1l-2-1-2.5 1L12 21l-2.5 1L7 21l-2 1q-1 0-1-1z" />
    <path d="M8 8H14" pathLength="1" />
    <path d="M8 12H16" pathLength="1" />
    <path d="M8 16H13" pathLength="1" />
  </>,
);
export const Users = icon(
  "users",
  <>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
  </>,
);
export const HeartPulse = icon(
  "heart",
  <>
    <path
      pathLength="1"
      d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"
    />
    <path pathLength="1" d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27" />
  </>,
);
export const Activity = icon(
  "activity",
  <path
    pathLength="1"
    d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"
  />,
);
export const MapPin = icon(
  "pin",
  <>
    <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
    <circle cx="12" cy="10" r="3" pathLength="1" />
  </>,
);
export const BookText = icon(
  "book",
  <>
    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
    <path d="M8 11h8M8 7h6" />
  </>,
);
export const Compass = icon(
  "compass",
  <>
    <circle cx="12" cy="12" r="10" />
    <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88" />
  </>,
);
export const Stethoscope = icon(
  "scope",
  <>
    <path pathLength="1" d="M11 2v2M5 2v2" />
    <path
      pathLength="1"
      d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1"
    />
    <path pathLength="1" d="M8 15a6 6 0 0 0 12 0v-3" />
    <circle pathLength="1" cx="20" cy="10" r="2" />
  </>,
);
export const Search = icon(
  "search",
  <>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </>,
);
export const Download = icon(
  "download",
  <>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <path d="M7 10l5 5 5-5M12 15V3" />
  </>,
);
export const Send = icon(
  "send",
  <>
    <path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11zM21.854 2.147l-10.94 10.939" />
    <path
      opacity="0"
      strokeWidth="1"
      strokeDasharray="2 2"
      d="M-3 28C1.6 25 6 19 4.2 16.1C1.4 12-3 18 1.2 20.4C3.4 21.5 6.4 19.4 9 15.8"
    />
  </>,
);
export const AudioLines = icon(
  "audio",
  <>
    <path d="M2 10v3M22 10v3" />
    <path d="M6 6v11" />
    <path d="M10 3v18" />
    <path d="M14 8v7" />
    <path d="M18 5v13" />
  </>,
);
