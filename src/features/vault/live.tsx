"use client";

import type { ComponentProps } from "react";
import { importNotes, relinkImported } from "./actions";
import { ImportNotes } from "./import-notes";

const api = { importNotes, relinkImported };

export function LiveImportNotes(props: Omit<ComponentProps<typeof ImportNotes>, "api">) {
  return <ImportNotes {...props} api={api} />;
}
