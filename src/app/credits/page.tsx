import type { Metadata } from "next";
import Link from "next/link";
import { pageTitle, SOURCE_URL } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Credits") };

const SRD_ATTRIBUTION =
  'This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.';

const ext = "text-accent underline";

// License, source link and third-party credits. Public, so it works signed out too.
export default function CreditsPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Credits and license</h1>

      <h2 className="text-xl font-semibold">DM Tool is open source</h2>
      <p>
        DM Tool is free software under the{" "}
        <a href="https://www.gnu.org/licenses/agpl-3.0.html" target="_blank" rel="noreferrer" className={ext}>
          GNU Affero General Public License v3.0
        </a>
        . You can use, change and share it. If you run a changed copy for other people, share your changes the same way.
      </p>
      <p>
        <a href={SOURCE_URL} target="_blank" rel="noreferrer" className={ext} data-testid="source-link">
          Source code on GitHub
        </a>
      </p>

      <h2 className="text-xl font-semibold">Rules content</h2>
      <p className="text-sm wrap-break-word" data-testid="srd-attribution">{SRD_ATTRIBUTION}</p>
      <p className="text-sm text-muted">
        DM Tool is not made, approved or endorsed by Wizards of the Coast. Rules from other books are never included: you can
        only add them yourself, to your own copy.
      </p>
      <p className="text-sm">
        The SRD data is loaded from the{" "}
        <a href="https://github.com/5e-bits/5e-database" target="_blank" rel="noreferrer" className={ext}>
          5e-bits database
        </a>
        .
      </p>

      <h2 className="text-xl font-semibold">Pictures and fonts</h2>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>
          Homebrew icons by Lorc, Delapouite and other artists at{" "}
          <a href="https://game-icons.net" target="_blank" rel="noreferrer" className={ext}>
            game-icons.net
          </a>
          , under{" "}
          <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer" className={ext}>
            CC BY 3.0
          </a>
          .
        </li>
        <li data-testid="portrait-credit">
          Homebrew artwork: painted portraits from{" "}
          <a href="https://www.wesnoth.org" target="_blank" rel="noreferrer" className={ext}>
            Battle for Wesnoth
          </a>{" "}
          by the{" "}
          <a href="https://www.wesnoth.org/#credits" target="_blank" rel="noreferrer" className={ext}>
            Wesnoth artists
          </a>
          , under the{" "}
          <a href="https://www.gnu.org/licenses/old-licenses/gpl-2.0.html" target="_blank" rel="noreferrer" className={ext}>
            GNU GPL v2 or later
          </a>{" "}
          or{" "}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer" className={ext}>
            CC BY-SA 4.0
          </a>
          . Resized for DM Tool; the files and their sources are listed in{" "}
          <code className="font-mono wrap-anywhere">public/art/portraits/CREDITS.md</code>.
        </li>
        <li>Figtree, Literata and Geist Mono fonts, under the SIL Open Font License 1.1.</li>
        <li>Text reading from scans by Tesseract.js and PDF.js (Apache 2.0).</li>
      </ul>

      <p className="text-sm text-muted">
        Every other open-source package DM Tool uses is listed in <code className="font-mono wrap-anywhere">package.json</code> with its own license.
      </p>

      <Link href="/" className="text-accent underline">
        Back to DM Tool
      </Link>
    </main>
  );
}
