"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Popover } from "@/components/ui/popover";
import { button, buttonQuiet, label, select, textarea } from "@/components/ui/styles";
import { Tabs } from "@/components/ui/tabs";
import { ToastProvider, useToast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";

/** Live demo of the base components (T-00.07.01) for /dev/ui and its e2e test. */
export function KitDemo() {
  return (
    <ToastProvider>
      <Demo />
    </ToastProvider>
  );
}

function Demo() {
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const toast = useToast();
  return (
    <section className="flex flex-col gap-4" aria-labelledby="kit-h">
      <h2 id="kit-h" className="text-lg font-semibold">
        Components
      </h2>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={button} onClick={() => setDialog(true)}>
          Open dialog
        </button>
        <button type="button" className={buttonQuiet} onClick={() => setSheet(true)}>
          Open sheet
        </button>
        <Popover label="Quick roll" trigger="Popover" triggerClassName={buttonQuiet}>
          {(close) => (
            <div className="flex flex-col gap-2">
              <p>Roll a quick d20?</p>
              <button
                type="button"
                className={button}
                onClick={() => {
                  toast("Rolled 14");
                  close();
                }}
              >
                Roll d20
              </button>
            </div>
          )}
        </Popover>
        <button type="button" className={buttonQuiet} onClick={() => toast("Saved")}>
          Show toast
        </button>
        <Tooltip label="Passive Perception">
          <button type="button" className={`${buttonQuiet} font-mono`}>
            PP 14
          </button>
        </Tooltip>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>
          Select
          <select className={select} defaultValue="rare">
            <option>common</option>
            <option>uncommon</option>
            <option>rare</option>
          </select>
        </label>
        <label className={label}>
          Textarea
          <textarea className={textarea} rows={2} placeholder="Read-aloud text…" />
        </label>
      </div>

      <Tabs
        label="Sample tabs"
        tabs={[
          { key: "agenda", label: "Agenda", content: <p className="text-sm">Strong start: the mill is on fire.</p> },
          { key: "combat", label: "Combat", content: <p className="text-sm">Round 2. Rook&apos;s turn.</p> },
          { key: "notes", label: "Notes", content: <p className="text-sm">Party agreed to work for Ysolde.</p> },
        ]}
      />

      <Dialog
        open={dialog}
        onClose={() => setDialog(false)}
        title="Archive this NPC?"
        footer={
          <>
            <button type="button" className={buttonQuiet} onClick={() => setDialog(false)}>
              Cancel
            </button>
            <button
              type="button"
              className={button}
              onClick={() => {
                setDialog(false);
                toast("Archived");
              }}
            >
              Archive
            </button>
          </>
        }
      >
        <p className="text-sm">Archived NPCs leave the library but keep their links. You can restore them later.</p>
      </Dialog>
      <Dialog open={sheet} onClose={() => setSheet(false)} title="Pinned: Goblin Warrior" side="right">
        <p className="text-sm">A sheet slides in from the right on a laptop and up from the bottom on a phone.</p>
      </Dialog>
    </section>
  );
}
