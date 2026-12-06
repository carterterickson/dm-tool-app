"use client";

import { useActionState } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { useHydrated } from "@/lib/use-hydrated";
import {
  sendMagicLink,
  verifyEmailCode,
  type CodeState,
  type LoginState,
} from "./actions";

export function LoginForm({
  next,
  withCode = false,
}: {
  next: string;
  withCode?: boolean;
}) {
  const [state, action, pending] = useActionState<LoginState, FormData>(
    sendMagicLink,
    { status: "idle" },
  );
  // Block submits until JavaScript is ready. A submit before that (slow phone)
  // posts the page natively and the result never shows.
  const hydrated = useHydrated();

  if (state.status === "sent" && state.email && withCode) {
    return <CodeForm email={state.email} next={next} message={state.message} />;
  }
  if (state.status === "sent") {
    return (
      <p role="status" className="text-base">
        {state.message} Open it on this device. If the email looks empty in
        Gmail, tap the ••• at the bottom to show the link.
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="next" value={next} />
      <label htmlFor="email" className="text-sm font-medium">
        Email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        required
        placeholder="you@example.com"
        className={input}
      />
      <button type="submit" disabled={pending || !hydrated} className={button}>
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
      {state.status === "error" && (
        <p role="alert" className="text-sm text-dm-only">
          {state.message}
        </p>
      )}
    </form>
  );
}

function CodeForm({
  email,
  next,
  message,
}: {
  email: string;
  next: string;
  message?: string;
}) {
  const [state, action, pending] = useActionState<CodeState, FormData>(
    verifyEmailCode,
    { status: "idle" },
  );
  return (
    <form action={action} className="flex flex-col gap-3">
      <p role="status" className="text-base">
        {message} Tap the link on this device, or type the code from the email
        here. The code works from any device.
      </p>
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="next" value={next} />
      <label htmlFor="code" className="text-sm font-medium">
        Code
      </label>
      <input
        id="code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        placeholder="123456"
        className={`${input} tracking-widest`}
      />
      <button type="submit" disabled={pending} className={button}>
        {pending ? "Signing in…" : "Sign in with code"}
      </button>
      {state.status === "error" && (
        <p role="alert" className="text-sm text-dm-only">
          {state.message}
        </p>
      )}
      <a href={`/login?next=${encodeURIComponent(next)}`} className={buttonQuiet}>
        Use a different email
      </a>
    </form>
  );
}
