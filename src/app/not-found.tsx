import Link from "next/link";
import { button } from "@/components/ui/styles";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-4 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Not found</h1>
      <p className="text-muted">
        That page doesn&apos;t exist, or it belongs to someone else.
      </p>
      <Link href="/worlds" className={`${button} self-start`}>
        Back to your worlds
      </Link>
    </main>
  );
}
