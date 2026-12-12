"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { spring } from "@/lib/motion";
import { Icon, Pressable, Thumb } from "../ui";
import {
  DescribeInput,
  EXAMPLES,
  exampleLabel,
  exampleMeta,
  ImageError,
  TONE_DOT,
  type CaptureControls,
} from "./shared";

const SLIDE_MS = 3600;
const CORNERS = [
  "left-4 top-4 border-l-[3px] border-t-[3px] rounded-tl-[22px]",
  "right-4 top-4 border-r-[3px] border-t-[3px] rounded-tr-[22px]",
  "left-4 bottom-4 border-l-[3px] border-b-[3px] rounded-bl-[22px]",
  "right-4 bottom-4 border-r-[3px] border-b-[3px] rounded-br-[22px]",
] as const;

/** B: the examples play inside a viewfinder, like stories, as if being scanned. */
export function VariantB({ c }: { c: CaptureControls }) {
  const [i, setI] = useState(0);
  const reduced = useReducedMotion();
  const input = useRef<HTMLDivElement>(null);
  const swiped = useRef(false);
  const n = EXAMPLES.length;
  const e = EXAMPLES[i];

  useEffect(() => {
    const t = setTimeout(() => setI((v) => (v + 1) % n), SLIDE_MS);
    return () => clearTimeout(t);
  }, [i, n]);

  const step = (d: number) => setI((v) => (v + d + n) % n);

  return (
    <main className="no-scrollbar flex flex-1 flex-col overflow-y-auto bg-bg px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-ink">
      <p className="text-label text-ink-2">Seen It</p>
      <h1 className="mt-1 text-[3.25rem] leading-[1] tracking-[-0.02em]" style={{ fontFamily: "var(--font-serif)" }}>
        What did you <em className="text-accent">see?</em>
      </h1>

      <motion.div
        role="button"
        tabIndex={0}
        aria-label={`Try ${exampleLabel(e)}`}
        onClick={() => {
          if (swiped.current) return void (swiped.current = false);
          c.onChip(e.chip);
        }}
        onKeyDown={(ev) => ev.key === "Enter" && c.onChip(e.chip)}
        onPanEnd={(_, info) => {
          if (Math.abs(info.offset.x) < 40) return;
          swiped.current = true;
          step(info.offset.x < 0 ? 1 : -1);
        }}
        whileTap={{ scale: 0.985 }}
        transition={spring.snappy}
        style={{ touchAction: "pan-y" }}
        className="relative mt-4 min-h-[280px] flex-1 cursor-pointer overflow-hidden rounded-[36px] bg-black shadow-e1"
      >
        <AnimatePresence initial={false}>
          <motion.div
            key={e.chip.id}
            initial={{ opacity: 0, scale: 1.12 }}
            animate={{ opacity: 1, scale: reduced ? 1 : 1.02 }}
            exit={{ opacity: 0 }}
            transition={{ opacity: { duration: 0.5 }, scale: { duration: SLIDE_MS / 1000 + 0.5, ease: "linear" } }}
            className="absolute inset-0"
          >
            <Thumb src={e.thumbs[0] ?? null} alt="" className="size-full" />
          </motion.div>
        </AnimatePresence>
        <span className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/70" />

        <div className="absolute inset-x-5 top-4 flex gap-1" aria-hidden>
          {EXAMPLES.map((x, k) => (
            <span key={x.chip.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
              <motion.span
                key={k === i ? `on-${i}` : "off"}
                className="block h-full origin-left bg-white"
                initial={{ scaleX: k < i ? 1 : 0 }}
                animate={{ scaleX: k <= i ? 1 : 0 }}
                transition={k === i ? { duration: SLIDE_MS / 1000, ease: "linear" } : { duration: 0 }}
              />
            </span>
          ))}
        </div>

        <span className="absolute inset-x-0 top-8 flex justify-center">
          <span className="rounded-full bg-black/35 px-3 py-1 text-caption text-white backdrop-blur-md">
            Try one · tap to open
          </span>
        </span>

        {CORNERS.map((k) => (
          <span key={k} className={`absolute size-10 border-white/90 ${k}`} aria-hidden />
        ))}
        <span key={`scan-${i}`} className="scan-line absolute inset-x-6 h-16" aria-hidden />

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={e.chip.id}
            initial={{ opacity: 0, y: 14, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ ...spring.smooth, delay: 0.7 }}
            className="absolute inset-x-8 bottom-9 flex items-center gap-3 rounded-[20px] bg-white/95 p-3 text-[#1a1612] shadow-e1 backdrop-blur"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent">
              <Icon name={e.chip.kind === "describe" ? "film" : "check"} size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-label">{exampleLabel(e)}</span>
              <span className="flex items-center gap-1.5 text-caption font-normal text-[#6a6257]">
                {e.tone && e.chip.kind !== "describe" ? <span className={`size-1.5 rounded-full ${TONE_DOT[e.tone]}`} /> : null}
                <span className="truncate">{exampleMeta(e)}</span>
              </span>
            </span>
            <Icon name="arrow-up" size={18} className="rotate-90 text-[#6a6257]" />
          </motion.div>
        </AnimatePresence>
      </motion.div>

      <div className="mt-4 flex flex-col gap-3">
        <ImageError show={c.imageError} />
        <div className="grid grid-cols-3 items-center">
          <Pressable
            onClick={c.openUpload}
            disabled={c.busy}
            className="flex flex-col items-center gap-1 justify-self-start text-caption text-ink-2"
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-surface text-ink shadow-e1">
              <Icon name="image" size={20} />
            </span>
            Upload
          </Pressable>
          <Pressable
            scale={0.9}
            onClick={c.openCamera}
            disabled={c.busy}
            aria-label="Take a photo"
            className="relative flex size-[76px] items-center justify-center justify-self-center rounded-full bg-accent text-on-accent ring-4 ring-accent/25 ring-offset-4 ring-offset-bg"
          >
            <Icon name="camera" size={30} strokeWidth={1.6} />
          </Pressable>
          <Pressable
            onClick={() => input.current?.querySelector("input")?.focus()}
            className="flex flex-col items-center gap-1 justify-self-end text-caption text-ink-2"
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-surface text-ink shadow-e1">
              <Icon name="pencil" size={20} />
            </span>
            Describe
          </Pressable>
        </div>
        <div ref={input}>
          <DescribeInput c={c} className="rounded-chip bg-surface shadow-e1" />
        </div>
      </div>
    </main>
  );
}
