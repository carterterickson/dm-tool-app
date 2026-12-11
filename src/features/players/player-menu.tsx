"use client";

import Link from "next/link";
import { Popover } from "@/components/ui/popover";
import { OPEN_FEEDBACK } from "@/features/feedback/feedback-button";

const item = "flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm hover:bg-surface-2";

/**
 * Phone top bar (Carter's pick C, Dec 7): one ⋯ button holds Send feedback, Your tables and Sign out,
 * so the campaign name gets the whole bar. Laptops keep the words in the bar.
 */
export function PlayerMenu({ signOut, feedback, preview = false }: { signOut: (form: FormData) => void | Promise<void>; feedback: boolean; preview?: boolean }) {
  return (
    <Popover
      label="Menu"
      align="end"
      triggerClassName="grid size-11 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text"
      trigger={
        <>
          <span className="sr-only">Menu</span>
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="5" cy="12" r="2" />
            <circle cx="12" cy="12" r="2" />
            <circle cx="19" cy="12" r="2" />
          </svg>
        </>
      }
    >
      {(close) => (
        <div className="flex w-52 flex-col p-1">
          {feedback && (
            <button type="button" className={item} onClick={() => { close(); window.dispatchEvent(new Event(OPEN_FEEDBACK)); }}>
              Send feedback
            </button>
          )}
          <Link href="/play" className={item} onClick={close}>
            Your tables
          </Link>
          {preview ? (
            <button type="button" disabled title="Preview: exit it from the bar above" className={`${item} cursor-not-allowed opacity-60`}>
              Sign out
            </button>
          ) : (
            <form action={signOut}>
              <button className={item}>Sign out</button>
            </form>
          )}
        </div>
      )}
    </Popover>
  );
}
