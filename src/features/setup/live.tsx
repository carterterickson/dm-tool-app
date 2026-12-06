"use client";

import type { ComponentProps } from "react";
import { suggestSetup } from "@/features/ai/setup-suggest";
import { applySetupStep } from "./actions";
import { SetupWizard } from "./setup-wizard";

const api = { applySetupStep, suggest: suggestSetup };

export function LiveSetupWizard(props: Omit<ComponentProps<typeof SetupWizard>, "api">) {
  return <SetupWizard {...props} api={api} />;
}
