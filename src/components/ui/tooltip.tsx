import type { ReactNode } from "react";

/**
 * Tooltip (T-00.07.01): a short label on hover or keyboard focus. CSS only, so it works in
 * server components. Not shown on touch screens; never put essential info only in a tooltip.
 */
export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="ui-tip">
      {children}
      <span role="tooltip" className="ui-tip-label">
        {label}
      </span>
    </span>
  );
}
