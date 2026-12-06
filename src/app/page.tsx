import Link from "next/link";
import { button } from "@/components/ui/styles";

// Signed-in visitors are sent to /worlds by the proxy.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">DM Tool</h1>
      <p className="text-lg text-muted">
        Prep, run and remember your campaigns in one place.
      </p>
      <Link href="/login" className={`${button} self-start`}>
        Sign in
      </Link>
      <Link href="/privacy" className="text-sm text-muted underline">
        Privacy
      </Link>
    </main>
  );
}
