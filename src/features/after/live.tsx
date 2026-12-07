"use client";

import type { ComponentProps } from "react";
import { markRecapShared, saveRecap } from "@/features/memory/actions";
import { answerUpdate, draftAfterRecap, finishAfter, saveAfter } from "./actions";
import { AfterFlow } from "./after-flow";

// The After flow wired to the real server actions. The /dev preview passes fakes instead.
const api = { save: saveAfter, answer: answerUpdate, draft: draftAfterRecap, saveRecap, share: markRecapShared, finish: finishAfter };

export function LiveAfter(props: Omit<ComponentProps<typeof AfterFlow>, "api">) {
  return <AfterFlow {...props} api={api} />;
}
