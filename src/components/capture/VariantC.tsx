"use client";

import { AnimatePresence, motion } from "motion/react";
import { spring } from "@/lib/motion";
import { Icon, Pressable, Thumb } from "../ui";
import {
  EXAMPLES,
  exampleLabel,
  ImageError,
  LoopSlider,
  PLACEHOLDERS,
  TextLoop,
  TONE_DOT,
  type CaptureControls,
  type Example,
} from "./shared";

const SAW = ["a pink tumbler", "camera glasses", "a viral dessert", "a cat video", "a glowing mask"];
const ROWS = [EXAMPLES.slice(0, 4), EXAMPLES.slice(4, 7), EXAMPLES.slice(7)];

function Pill({ e, onOpen }: { e: Example; onOpen: () => void }) {
  return (
    <Pressable
      onClick={onOpen}
      className="flex h-[52px] shrink-0 items-center gap-2.5 rounded-chip bg-surface pl-1.5 pr-4 text-label text-ink shadow-e1"
    >
      <Thumb src={e.thumbs[0] ?? null} alt="" className="size-10 rounded-full" />
      {exampleLabel(e)}
      {e.tone && e.chip.kind !== "describe" ? (
        <span className={`size-2 rounded-full ${TONE_DOT[e.tone]}`} />
      ) : (
        <Icon name="film" size={16} className="text-ink-3" />
      )}
    </Pressable>
  );
}

/** C: a conversation opener. Big playful type, the describe box in the middle, pills looping below. */
export function VariantC({ c }: { c: CaptureControls }) {
  return (
    <main className="no-scrollbar relative flex flex-1 flex-col overflow-y-auto overflow-x-hidden bg-bg pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-ink">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <span className="blob absolute -left-24 -top-20 size-[320px] rounded-full bg-[#ff6fb5]" />
        <span className="blob absolute -right-28 top-40 size-[300px] rounded-full bg-[#ffd447] [animation-delay:-6s]" />
        <span className="blob absolute -bottom-24 left-10 size-[340px] rounded-full bg-[#7c5cff] [animation-delay:-11s]" />
      </div>

      <div className="relative px-5">
        <p className="text-label text-ink-2">Seen It</p>
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={spring.smooth}
          className="mt-3 text-[3.5rem] font-extrabold leading-[0.95] tracking-[-0.04em]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          I saw
          <br />
          <span className="-mx-1 inline-block -rotate-2 rounded-[18px] bg-ink px-3 pb-1.5 pt-0.5 text-[2.5rem] leading-[1.15] text-bg">
            <TextLoop items={SAW} />
          </span>
          <br />
          somewhere.
        </motion.h1>
        <p className="mt-4 max-w-[30ch] text-body text-ink-2">
          Show it or describe it. See the videos, and whether it&apos;s worth it.
        </p>

      </div>

      <section className="relative my-auto py-5" aria-label="Try one">
        <p className="px-5 text-caption text-ink-2">Or try one</p>
        <div className="mt-2 flex flex-col gap-2.5 py-1">
          {ROWS.map((row, r) => (
            <LoopSlider key={r} reverse={r === 1} speed={[30, 20, 26][r]} gap={10} className="py-1">
              {row.map((e) => (
                <Pill key={e.chip.id} e={e} onOpen={() => c.onChip(e.chip)} />
              ))}
            </LoopSlider>
          ))}
        </div>
      </section>
      <div className="relative px-5">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...spring.smooth, delay: 0.08 }}
          className="rounded-chip bg-surface p-1 shadow-e1 focus-within:ring-2 focus-within:ring-accent"
        >
          <form onSubmit={c.submit} className="flex h-14 items-center gap-1 px-1">
            <div className="relative ml-4 min-w-0 flex-1">
              <input
                value={c.text}
                onChange={(e) => c.setText(e.target.value)}
                aria-label="Describe what you saw"
                enterKeyHint="search"
                autoComplete="off"
                maxLength={300}
                className="w-full bg-transparent text-body text-ink outline-none"
              />
              {c.text ? null : (
                <span className="pointer-events-none absolute inset-0 flex items-center text-body text-ink-3" aria-hidden>
                  <TextLoop items={PLACEHOLDERS} interval={2800} />
                </span>
              )}
            </div>
            <Pressable
              onClick={c.openUpload}
              disabled={c.busy}
              aria-label="Upload a photo or screenshot"
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2"
            >
              <Icon name="image" size={22} />
            </Pressable>
            <Pressable
              onClick={c.openCamera}
              disabled={c.busy}
              aria-label="Take a photo"
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2"
            >
              <Icon name="camera" size={22} />
            </Pressable>
            <AnimatePresence initial={false}>
              {c.text.trim() ? (
                <motion.span
                  key="send"
                  initial={{ width: 0, scale: 0.5, opacity: 0 }}
                  animate={{ width: 44, scale: 1, opacity: 1 }}
                  exit={{ width: 0, scale: 0.5, opacity: 0 }}
                  transition={spring.snappy}
                  className="shrink-0"
                >
                  <Pressable
                    type="submit"
                    aria-label="Search"
                    className="flex size-11 items-center justify-center rounded-full bg-accent text-on-accent"
                  >
                    <Icon name="arrow-up" size={20} />
                  </Pressable>
                </motion.span>
              ) : null}
            </AnimatePresence>
          </form>
        </motion.div>
        <div className="mt-3">
          <ImageError show={c.imageError} />
        </div>
      </div>
    </main>
  );
}
