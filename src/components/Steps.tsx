"use client";

import { motion } from "motion/react";
import { STEP_LABELS, type StepId } from "@/lib/contract";
import type { StepStatus } from "@/lib/client/useSearch";
import { fade } from "@/lib/motion";
import { Icon } from "./ui";

const ORDER: StepId[] = ["understand", "asset", "search", "details", "verdict"];

/** Vertical stepper driven by the server's step events. Done steps dim, the current one glows. */
export function Steps({ steps }: { steps: Partial<Record<StepId, StepStatus>> }) {
  const done = ORDER.filter((id) => steps[id] === "done").length;
  return (
    <div className="rounded-card bg-surface p-5 shadow-e1" role="status" aria-live="polite">
      <div className="flex gap-1" aria-hidden>
        {ORDER.map((id, i) => (
          <span key={id} className="h-1 flex-1 overflow-hidden rounded-full bg-surface-2">
            <motion.span
              className="block h-full origin-left rounded-full bg-accent"
              initial={false}
              animate={{ scaleX: i < done ? 1 : steps[id] === "start" ? 0.5 : 0 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
            />
          </span>
        ))}
      </div>
      <ol className="mt-4 flex flex-col gap-3">
        {ORDER.map((id) => {
          const status = steps[id] ?? "pending";
          return (
            <motion.li
              key={id}
              initial={false}
              animate={{ opacity: status === "pending" ? 0.4 : status === "done" ? 0.6 : 1 }}
              transition={fade}
              className="flex items-center gap-3 text-label text-ink"
            >
              <span
                className={`flex size-5 shrink-0 items-center justify-center rounded-full ${
                  status === "done" ? "bg-accent text-on-accent" : "border border-line"
                }`}
              >
                {status === "done" ? <Icon name="check" size={12} strokeWidth={2.6} /> : null}
                {status === "start" ? <span className="step-glow size-2 rounded-full bg-accent" /> : null}
              </span>
              {STEP_LABELS[id]}
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}

/** One-line version shown above results while the verdict is still being worked out. */
export function CurrentStep({ steps }: { steps: Partial<Record<StepId, StepStatus>> }) {
  const current = ORDER.find((id) => steps[id] === "start") ?? ORDER.find((id) => steps[id] !== "done");
  if (!current) return null;
  return (
    <p className="flex items-center gap-2 text-label font-normal text-ink-2" role="status" aria-live="polite">
      <span className="step-glow size-2 rounded-full bg-accent" />
      {STEP_LABELS[current]}
    </p>
  );
}
