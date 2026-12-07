import type { ReactNode } from "react";
import type { AreaKey } from "./nav";

/**
 * Line icons for the area nav, one per page, each picked to say what the page does
 * (sidebar icon pass, Dec 5; options and Carter's picks in the "DM Tool sidebar icons" artifact).
 * Workshop (an anvil) and Inbox (a tray) came with sidebar B on Dec 6.
 * Drawn on a 24px grid with a 1.6 stroke so they sit beside Figtree labels.
 * The same icons serve the laptop rail, the collapsed rail, the phone bar and its More sheet.
 */
export const NAV_ICON_PATHS: Record<AreaKey, ReactNode> = {
  home: <path d="M4 11.5 12 4.5l8 7M6 10v9.5h12V10M10 19.5v-5h4v5" />,
  prep: <path d="M9 4.75H7A1.75 1.75 0 0 0 5.25 6.5v12.75A1.75 1.75 0 0 0 7 21h10a1.75 1.75 0 0 0 1.75-1.75V6.5A1.75 1.75 0 0 0 17 4.75h-2M9.75 3h4.5a.75.75 0 0 1 .75.75v2a.75.75 0 0 1-.75.75h-4.5A.75.75 0 0 1 9 5.75v-2A.75.75 0 0 1 9.75 3zM8.5 11.25l1.5 1.5 2.75-2.75M14.75 11.75h1.5M8.5 16.25l1.5 1.5 2.75-2.75M14.75 16.75h1.5" />,
  run: <path d="M12 2.5 20.2 7.25v9.5L12 21.5l-8.2-4.75v-9.5zM12 7l4.6 8H7.4zM12 7L3.8 7.25M12 7L20.2 7.25M12 7L12 2.5M7.4 15L3.8 7.25M7.4 15L3.8 16.75M7.4 15L12 21.5M16.6 15L20.2 7.25M16.6 15L20.2 16.75M16.6 15L12 21.5" />,
  remember: <path d="M4.98 15.24A8 8 0 1 0 6.84 6.84L5.14 8.54M5.14 4.94V8.54H8.74M12.5 13.5V8.2M12.5 13.5l2.9 1.6" />,
  lore: <><path d="M2.5 8.4v11.2h8.6l.9.9.9-.9h8.6V8.4" /><path d="M4.3 7.2v10.6c2.9-.1 5.6.3 7.7 1.8 2.1-1.5 4.8-1.9 7.7-1.8V7.2" stroke-width="1.1" /><path d="M12 19.6V8.6c1.8-1.7 4.1-2.5 7.7-2.4" /><path d="M12 19.6c-1.6-2.4-3.6-3.9-5.8-4.4V3c3 .4 5 2.3 5.8 5.6" /></>,
  story: <path d="M12 21.5V3M12 5.5h7l2 2-2 2h-7M12 11.5H5l-2 2 2 2h7M9 21.5h6" />,
  maps: <><path d="M9 17.5l-5.5 2v-13L9 4.5l6 2 5.5-2v5.5M9 4.5v13M15 6.5v3M9 17.5l3 1M17 21s-3.2-2.8-3.2-5.3a3.2 3.2 0 0 1 6.4 0C20.2 18.2 17 21 17 21z" /><circle cx="17" cy="15.7" r="1.05" fill="currentColor" stroke="none" /></>,
  assets: <path d="M7.5 7V4.5h13v11H18M3.5 8h14v11.5h-14zM3.5 16.5l4-4 3 3 2-2 5 5" />,
  workshop: <path d="M4 9.5h12.5l3.5-2.5v5h-3.5l-2.5 3V18H9v-2.5L6 12.5H4zM6 21h12" />,
  inbox: <path d="M3.5 13.5 6 5h12l2.5 8.5V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19zM3.5 13.5h5l1 2.2h5l1-2.2h5" />,
  players: <><circle cx="12" cy="8" r="2.6" /><path d="M7 19.5a5 5 0 0 1 10 0" /><circle cx="5.5" cy="10.5" r="1.9" /><path d="M2.5 18.5a3.4 3.4 0 0 1 4.4-3.2" /><circle cx="18.5" cy="10.5" r="1.9" /><path d="M21.5 18.5a3.4 3.4 0 0 0-4.4-3.2" /></>,
  settings: <><path d="M10.05 5.28L10.06 3.01L13.94 3.01L13.95 5.28A7 7 0 0 1 15.37 5.87L16.99 4.27L19.73 7.01L18.13 8.63A7 7 0 0 1 18.72 10.05L20.99 10.06L20.99 13.94L18.72 13.95A7 7 0 0 1 18.13 15.37L19.73 16.99L16.99 19.73L15.37 18.13A7 7 0 0 1 13.95 18.72L13.94 20.99L10.06 20.99L10.05 18.72A7 7 0 0 1 8.63 18.13L7.01 19.73L4.27 16.99L5.87 15.37A7 7 0 0 1 5.28 13.95L3.01 13.94L3.01 10.06L5.28 10.05A7 7 0 0 1 5.87 8.63L4.27 7.01L7.01 4.27L8.63 5.87A7 7 0 0 1 10.05 5.28z" /><circle cx="12" cy="12" r="2.8" /></>,
};

export function NavIcon({ area, className = "size-[18px]" }: { area: AreaKey; className?: string }) {
  return (
    <svg aria-hidden="true" data-icon={area} viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {NAV_ICON_PATHS[area]}
    </svg>
  );
}
