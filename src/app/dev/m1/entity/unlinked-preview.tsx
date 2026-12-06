"use client";

import { useState } from "react";
import { UnlinkedMentions, type UnlinkedRow } from "@/features/lore/unlinked-panel";

/** The unlinked-mentions panel with an in-memory "Link all". */
export function UnlinkedPreview({ worldId, rows: initial }: { worldId: string; rows: UnlinkedRow[] }) {
  const [rows, setRows] = useState(initial);
  return (
    <UnlinkedMentions
      worldId={worldId}
      name="Ysolde Varn"
      rows={rows}
      linkAll={async () => {
        const n = rows.reduce((a, r) => a + r.hits.length, 0);
        setRows([]);
        return n;
      }}
    />
  );
}
