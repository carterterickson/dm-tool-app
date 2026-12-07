"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { buttonQuiet, textarea } from "@/components/ui/styles";
import { fileIdea } from "@/features/lore/actions";
import { readPhotoIdea, typePhotoIdea } from "./actions";
import { guessKinds, isLoreKind, kindPhrase } from "./guess";

type IdeaLike = { id: string; name: string; md: string; fields?: Record<string, string>; photoUrl?: string | null; photoFull?: string | null };

/**
 * "Looks like an NPC": the app's guess, with one tap to file it (Stage 9). A hook becomes a block
 * with the Hook job, so Prep's block picking finds it.
 */
export function IdeaGuess({ worldId, idea }: { worldId: string; idea: IdeaLike }) {
  const guesses = guessKinds(`${idea.name}\n${idea.md}`);
  if (!guesses.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="idea-guess">
      <span className="text-muted">Looks like {kindPhrase(guesses[0].label)}:</span>
      {guesses.map((g) =>
        isLoreKind(g.kind) ? (
          <form key={g.kind} action={fileIdea}>
            <input type="hidden" name="id" value={idea.id} />
            <input type="hidden" name="worldId" value={worldId} />
            <input type="hidden" name="type" value={g.kind} />
            <button className={`${buttonQuiet} min-h-9 px-3`}>File as {g.label}</button>
          </form>
        ) : (
          <Link key={g.kind} href={`/w/${worldId}/blocks/new?idea=${idea.id}`} className={`${buttonQuiet} min-h-9 px-3`}>
            Make it a hook block
          </Link>
        ),
      )}
    </div>
  );
}

/** A photo of notes: the picture, then "Read it with AI" or "Type what it says". */
export function PhotoIdea({
  worldId,
  idea,
  ai,
  preview,
  children,
}: {
  worldId: string;
  idea: IdeaLike;
  ai: { ready: boolean; why?: string };
  preview: boolean;
  /** The idea's words, rendered on the server, once someone has read the photo. */
  children?: ReactNode;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const read = () =>
    start(async () => {
      if (preview) return setMsg("Preview: the AI would copy each idea out here.");
      setMsg("Reading the photo…");
      const res = await readPhotoIdea({ worldId, id: idea.id });
      setMsg(res.ok ? `Copied ${res.count === 1 ? "1 idea" : `${res.count} ideas`} into the Inbox.` : res.error);
      if (res.ok) router.refresh();
    });
  return (
    <div className="flex flex-col gap-2">
      {!idea.md && <p className="font-medium">{idea.name}</p>}
      {idea.photoUrl ? (
        <a href={idea.photoFull || idea.photoUrl} target="_blank" rel="noreferrer" className="self-start">
          {/* eslint-disable-next-line @next/next/no-img-element -- signed Storage URL */}
          <img src={idea.photoUrl} alt={`Photo: ${idea.name}`} className="max-h-56 rounded-md border border-border object-contain" />
        </a>
      ) : (
        <p className="text-sm text-muted">The photo is in Assets under Inbox photos.</p>
      )}
      {idea.md && children}
      {/* A caption is not a transcription: the controls stay until the photo has been read. */}
      {idea.fields?.read !== "1" && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!ai.ready || pending} onClick={read} className={`${buttonQuiet} min-h-9 disabled:cursor-not-allowed disabled:opacity-50`} title={ai.ready ? undefined : ai.why}>
              {pending ? "Reading…" : "Read it with AI"}
            </button>
            <span className="text-xs text-muted" role="status">
              {msg || (ai.ready ? "Each idea on the page becomes its own Inbox idea." : ai.why || "AI is off.")}
            </span>
          </div>
          <details className="text-sm">
            <summary className="min-h-9 cursor-pointer py-2 text-muted">Type what it says…</summary>
            <form action={preview ? undefined : typePhotoIdea} className="flex flex-col gap-2 pt-1">
              <input type="hidden" name="worldId" value={worldId} />
              <input type="hidden" name="id" value={idea.id} />
              <label htmlFor={`type-${idea.id}`} className="sr-only">
                What the photo says
              </label>
              <textarea id={`type-${idea.id}`} name="text" required rows={3} maxLength={4000} className={textarea} />
              <button className={`${buttonQuiet} min-h-9 self-start`}>Save words</button>
            </form>
          </details>
        </>
      )}
    </div>
  );
}
