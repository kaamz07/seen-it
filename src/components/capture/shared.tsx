"use client";

import {
  AnimatePresence,
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import previews from "../../../fixtures/chips/previews.json";
import { CHIPS, type Chip, type Tone } from "@/lib/contract";
import { formatCount } from "@/lib/client/format";
import { spring } from "@/lib/motion";
import { Icon, Pressable } from "../ui";

export type Variant = "classic" | "a" | "b" | "c";

/** Everything a first-screen layout needs; the logic lives in Capture. */
export interface CaptureControls {
  text: string;
  setText: (v: string) => void;
  submit: (e: FormEvent) => void;
  openCamera: () => void;
  openUpload: () => void;
  busy: boolean;
  imageError: boolean;
  onChip: (chip: Chip) => void;
}

export interface Example {
  chip: Chip;
  thumbs: string[];
  tone: Tone | null;
  videos: number | null;
  views: number | null;
}

type Preview = { thumbs: string[]; tone: string | null; videos: number | null; views: number | null };

export const EXAMPLES: Example[] = CHIPS.map((chip) => {
  const p = (previews as Record<string, Preview | undefined>)[chip.id];
  return {
    chip,
    // A video hunt has one right answer, so only its pinned video stands for it.
    thumbs: chip.kind === "describe" ? (p?.thumbs.slice(0, 1) ?? []) : (p?.thumbs ?? []),
    tone: (p?.tone as Tone | null) ?? null,
    videos: p?.videos ?? null,
    views: p?.views ?? null,
  };
});

export const TONE_LABEL: Record<Tone, string> = { good: "Worth it", mixed: "Mixed", bad: "Skip it" };
export const TONE_DOT: Record<Tone, string> = { good: "bg-good", mixed: "bg-mixed", bad: "bg-bad" };

export function exampleLabel(e: Example): string {
  return e.chip.kind === "describe" ? "The cat and the glass" : e.chip.label;
}

export function exampleMeta(e: Example): string {
  if (e.chip.kind === "describe" || !e.tone) return "Find the video";
  const views = formatCount(e.views);
  return views ? `${TONE_LABEL[e.tone]} · ${views} views` : TONE_LABEL[e.tone];
}

export const PLACEHOLDERS = [
  "that pink tumbler everyone has",
  "glasses that record video",
  "the ice cream machine from TikTok",
  "a cat knocking a glass off a table",
  "the chocolate bar with green filling",
];

/**
 * A row that drifts sideways forever and can be flicked by hand. The children
 * are repeated, and the offset wraps by one copy's width, so there is no seam.
 */
export function LoopSlider({
  children,
  speed = 26,
  reverse = false,
  gap = 12,
  className = "",
}: {
  children: ReactNode;
  /** Pixels per second. */
  speed?: number;
  reverse?: boolean;
  gap?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const copy = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const width = useRef(0);
  const dragging = useRef(false);
  const fling = useRef(0);
  const moved = useRef(0);

  useEffect(() => {
    const el = copy.current;
    if (!el) return;
    const measure = () => (width.current = el.offsetWidth + gap);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [gap]);

  useAnimationFrame((_, delta) => {
    const w = width.current;
    if (!w) return;
    let next = x.get();
    if (!dragging.current) {
      const drift = reduced ? 0 : reverse ? speed : -speed;
      fling.current *= Math.pow(0.94, delta / 16.7);
      if (Math.abs(fling.current) < 4) fling.current = 0;
      next += ((drift + fling.current) * Math.min(delta, 64)) / 1000;
    }
    x.set(((next % w) - w) % w);
  });

  return (
    <div
      className={`overflow-hidden ${className}`}
      onPointerDownCapture={() => (moved.current = 0)}
      onClickCapture={(e) => {
        // A flick must not open the card it started on.
        if (moved.current > 8) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
    >
      <motion.div
        className="flex w-max cursor-grab active:cursor-grabbing"
        style={{ x, gap, touchAction: "pan-y" }}
        onPanStart={() => (dragging.current = true)}
        onPan={(_, info) => {
          moved.current += Math.abs(info.delta.x);
          x.set(x.get() + info.delta.x);
        }}
        onPanEnd={(_, info) => {
          dragging.current = false;
          fling.current = info.velocity.x;
        }}
      >
        {[0, 1, 2].map((i) => (
          <div key={i} ref={i === 0 ? copy : undefined} className="flex shrink-0" style={{ gap }} aria-hidden={i > 0}>
            {children}
          </div>
        ))}
      </motion.div>
    </div>
  );
}

/** Swaps between phrases in place, one sliding out as the next slides in. */
export function TextLoop({ items, interval = 2400, className = "" }: { items: string[]; interval?: number; className?: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % items.length), interval);
    return () => clearInterval(t);
  }, [items.length, interval]);
  return (
    <span className={`relative inline-flex overflow-hidden align-bottom ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={i}
          initial={{ y: "100%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "-100%", opacity: 0 }}
          transition={spring.smooth}
          className="whitespace-nowrap"
        >
          {items[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** The describe box. While empty, example phrases cycle where the placeholder would be. */
export function DescribeInput({
  c,
  className = "",
  buttonClassName = "bg-ink text-bg",
  lead,
}: {
  c: CaptureControls;
  className?: string;
  buttonClassName?: string;
  /** Extra controls shown before the text, e.g. camera and upload buttons. */
  lead?: ReactNode;
}) {
  return (
    <form onSubmit={c.submit} className={`flex h-14 items-center gap-2 pl-5 pr-2 focus-within:ring-2 focus-within:ring-accent ${className}`}>
      {lead}
      <div className="relative min-w-0 flex-1">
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
        type="submit"
        disabled={!c.text.trim()}
        aria-label="Search"
        className={`flex size-10 shrink-0 items-center justify-center rounded-full transition-opacity disabled:opacity-30 ${buttonClassName}`}
      >
        <Icon name="arrow-up" size={18} />
      </Pressable>
    </form>
  );
}

export function ImageError({ show }: { show: boolean }) {
  return (
    <AnimatePresence>
      {show ? (
        <motion.p
          role="alert"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="text-center text-label font-normal text-bad"
        >
          That file couldn&apos;t be read as a photo. Try another one.
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
}
