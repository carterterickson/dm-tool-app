"use client";

import { buttonQuiet } from "./styles";

/** Opens the browser's print dialog (save as PDF works too). Hidden on the printout. */
export function PrintButton({ label = "Print" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={`${buttonQuiet} min-h-9 print:hidden`}>
      {label}
    </button>
  );
}
