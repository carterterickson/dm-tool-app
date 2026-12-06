"use client";

import type { SelectHTMLAttributes } from "react";

/** A select that saves its form the moment you pick, so rows don't each need a Save button. */
export function AutoSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
