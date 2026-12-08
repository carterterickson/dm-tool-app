"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";

function Listen({ onStep }: { onStep: (key: string) => void }) {
  const step = useSearchParams().get("step");
  const cb = useRef(onStep);
  useEffect(() => {
    cb.current = onStep;
  });
  useEffect(() => {
    if (step) cb.current(step);
  }, [step]);
  return null;
}

/**
 * Opens the step a link names in ?step=… even when the page is already open (a Review panel link
 * to another step of the same page changes only the query, so nothing remounts).
 */
export function StepListener({ onStep }: { onStep: (key: string) => void }) {
  return (
    <Suspense>
      <Listen onStep={onStep} />
    </Suspense>
  );
}
