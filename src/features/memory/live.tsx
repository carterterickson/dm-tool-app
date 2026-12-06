"use client";

import type { ComponentProps } from "react";
import { finishDebrief, markRecapShared, rateCard, saveDebrief, saveRecap } from "./actions";
import { DebriefForm } from "./debrief-form";
import { Quiz } from "./quiz";
import { RecapEditor } from "./recap-editor";

// M2 client screens wired to the real server actions. /dev previews pass fakes instead.
const debriefApi = { save: saveDebrief, finish: finishDebrief };
const recapApi = { save: saveRecap, shared: markRecapShared };
const quizApi = { rate: rateCard };

export function LiveDebrief(props: Omit<ComponentProps<typeof DebriefForm>, "api">) {
  return <DebriefForm {...props} api={debriefApi} />;
}
export function LiveRecap(props: Omit<ComponentProps<typeof RecapEditor>, "api">) {
  return <RecapEditor {...props} api={recapApi} />;
}
export function LiveQuiz(props: Omit<ComponentProps<typeof Quiz>, "api">) {
  return <Quiz {...props} api={quizApi} />;
}
