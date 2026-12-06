export const siteName = "DM Tool";

export function pageTitle(section?: string): string {
  return section ? `${section} · ${siteName}` : siteName;
}

/** Where the public source code lives (AGPL-3.0 asks that users of a network app can get it). */
export const SOURCE_URL = "https://github.com/carterterickson/dm-tool-app";
