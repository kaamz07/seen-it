"use client";

import { motion } from "motion/react";
import { spring } from "@/lib/motion";
import { Icon, Pressable, Thumb } from "../ui";
import {
  DescribeInput,
  EXAMPLES,
  exampleLabel,
  exampleMeta,
  ImageError,
  LoopSlider,
  TONE_DOT,
  type CaptureControls,
  type Example,
} from "./shared";

const half = Math.ceil(EXAMPLES.length / 2);
const ROWS = [EXAMPLES.slice(0, half), EXAMPLES.slice(half)];

function Poster({ e, thumb, onOpen }: { e: Example; thumb: number; onOpen: () => void }) {
  return (
    <Pressable
      onClick={onOpen}
      aria-label={`Try ${exampleLabel(e)}`}
      className="relative aspect-[3/4] h-[clamp(104px,20dvh,184px)] shrink-0 overflow-hidden rounded-[20px] bg-surface text-left"
    >
      <Thumb src={e.thumbs[thumb] ?? e.thumbs[0] ?? null} alt="" className="absolute inset-0 size-full" />
      <span className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/85 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 p-2.5 text-white">
        <span className="block truncate text-label">{exampleLabel(e)}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-4 text-white/75">
          {e.tone && e.chip.kind !== "describe" ? <span className={`size-1.5 rounded-full ${TONE_DOT[e.tone]}`} /> : null}
          <span className="truncate">{exampleMeta(e)}</span>
        </span>
      </span>
    </Pressable>
  );
}

/** A: a dark wall of real videos drifting behind the question. */
export function VariantA({ c }: { c: CaptureControls }) {
  return (
    <main className="no-scrollbar flex flex-1 flex-col overflow-y-auto bg-bg pb-[max(1rem,env(safe-area-inset-bottom))] text-ink">
      <section className="relative pt-[max(1rem,env(safe-area-inset-top))]" aria-label="Try one">
        <div className="flex flex-col gap-2.5">
          {ROWS.map((row, r) => (
            <LoopSlider key={r} reverse={r === 1} speed={r === 0 ? 22 : 16} gap={10}>
              {row.map((e) => (
                <Poster key={e.chip.id} e={e} thumb={r} onOpen={() => c.onChip(e.chip)} />
              ))}
            </LoopSlider>
          ))}
        </div>
        <p className="mt-3 flex items-center gap-2 px-5 text-caption text-ink-2">
          <span className="size-1.5 animate-pulse rounded-full bg-accent" />
          Tap one to try it
        </p>
      </section>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring.smooth}
        className="px-5 pt-5"
      >
        <h1 className="text-[2.875rem] font-semibold leading-[0.98] tracking-[-0.04em]">
          What did
          <br />
          you{" "}
          <em className="font-normal text-accent" style={{ fontFamily: "var(--font-serif)" }}>
            see?
          </em>
        </h1>
        <p className="mt-3 max-w-[30ch] text-body text-ink-2">
          Show it or describe it. See the videos, and whether it&apos;s worth it.
        </p>
      </motion.div>

      <div className="mt-auto flex flex-col gap-3 px-5 pt-6">
        <ImageError show={c.imageError} />
        <div className="flex gap-3">
          <Pressable
            onClick={c.openCamera}
            disabled={c.busy}
            className="relative flex h-16 flex-1 items-center justify-center gap-2.5 overflow-hidden rounded-chip bg-accent text-heading text-on-accent"
          >
            <span className="sheen absolute inset-y-0 w-1/3" />
            <Icon name="camera" size={24} />
            Scan it
          </Pressable>
          <Pressable
            onClick={c.openUpload}
            disabled={c.busy}
            aria-label="Upload a photo or screenshot"
            className="flex size-16 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-e1"
          >
            <Icon name="image" size={24} />
          </Pressable>
        </div>
        <DescribeInput c={c} className="rounded-chip bg-surface shadow-e1" buttonClassName="bg-ink text-bg" />
      </div>
    </main>
  );
}
