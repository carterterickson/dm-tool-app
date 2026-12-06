"use client";

import { useState } from "react";
import { buttonQuiet } from "@/components/ui/styles";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={buttonQuiet}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          // Clipboard blocked: the link is selectable in the field next to the button.
        }
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}
