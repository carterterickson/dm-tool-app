"use client";

import { useLayoutEffect, type RefObject } from "react";

/**
 * Closes a modal <dialog> when its page is hidden or unmounted.
 *
 * Next.js keeps the last pages in the document, hidden by React's <Activity>, instead of
 * unmounting them. A <dialog> opened with showModal() stays modal while hidden, and a modal
 * dialog makes the rest of the document inert: nothing on the new page can be clicked until a
 * reload. Following a link out of an open dialog (New map → Crypt) froze the app that way.
 * The layout cleanup runs as the page is hidden, before the next one shows.
 */
export function useCloseWhenHidden(ref: RefObject<HTMLDialogElement | null>) {
  useLayoutEffect(() => {
    const d = ref.current;
    return () => {
      if (d?.open) d.close();
    };
  }, [ref]);
}
