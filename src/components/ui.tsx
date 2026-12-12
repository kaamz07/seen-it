"use client";

import { motion, type HTMLMotionProps } from "motion/react";
import { useState, type ReactNode, type SVGProps } from "react";
import type { MatchKind, Platform } from "@/lib/contract";
import { PLATFORM_LABEL } from "@/lib/client/format";
import { press, spring } from "@/lib/motion";

export function Pressable({ scale = press.scale, ...props }: HTMLMotionProps<"button"> & { scale?: number }) {
  return <motion.button type="button" whileTap={{ scale }} transition={spring.snappy} {...props} />;
}

type IconName =
  | "camera"
  | "image"
  | "arrow-up"
  | "back"
  | "close"
  | "play"
  | "external"
  | "search"
  | "pencil"
  | "plus"
  | "minus"
  | "alert"
  | "film"
  | "check"
  | "eye"
  | "quote";

const PATHS: Record<IconName, ReactNode> = {
  camera: (
    <>
      <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1-1.6A1 1 0 0 1 9.6 4h4.8a1 1 0 0 1 .9.4l1 1.6h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z" />
      <circle cx="12" cy="12.5" r="3.2" />
    </>
  ),
  image: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3.5" />
      <circle cx="9" cy="9.5" r="1.4" />
      <path d="m5 17 4.5-4.5 3 3L15 13l4 4" />
    </>
  ),
  "arrow-up": <path d="M12 19V5m0 0-6 6m6-6 6 6" />,
  back: <path d="M15 5l-7 7 7 7" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  play: <path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none" />,
  external: <path d="M10 6H6v12h12v-4M13 5h6v6M19 5l-8 8" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="m16 16 4 4" />
    </>
  ),
  pencil: <path d="M5 19h3l10-10-3-3L5 16zM13.5 7.5l3 3" />,
  plus: <path d="M12 6v12M6 12h12" />,
  minus: <path d="M6 12h12" />,
  alert: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 8v5M12 16.2v.1" />
    </>
  ),
  film: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="3" />
      <path d="M10 9.5v5l4.5-2.5z" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  quote: <path d="M5 17v-5a5 5 0 0 1 5-5M14 17v-5a5 5 0 0 1 5-5" />,
};

export function Icon({ name, size = 20, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}

/** Remote thumbnail with a designed fallback when the URL is missing or fails to load. */
export function Thumb({ src, alt, className = "" }: { src: string | null; alt: string; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) {
    return (
      <div className={`flex items-center justify-center bg-surface-2 text-ink-3 ${className}`} role="img" aria-label={alt}>
        <Icon name="film" size={24} />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- remote CDN thumbnails, see task brief
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(src)}
      className={`bg-surface-2 object-cover ${className}`}
    />
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />;
}

const KIND_LABEL: Record<MatchKind, string> = { seen: "Seen", mentioned: "Mentioned" };

/** Dot + word badge. Sits on top of thumbnails, so it carries its own dark scrim. */
export function MatchBadge({ kind }: { kind: MatchKind }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-chip bg-black/60 px-2 py-1 text-caption text-white backdrop-blur-md">
      <span className={`size-1.5 rounded-full ${kind === "seen" ? "bg-[#8478ff]" : "bg-[#f0a54a]"}`} />
      {KIND_LABEL[kind]}
    </span>
  );
}

export function SponsoredTag() {
  return (
    <span className="inline-flex items-center rounded-chip border border-line px-2 py-0.5 text-caption text-sponsored">
      Sponsored
    </span>
  );
}

export function PlatformName({ platform }: { platform: Platform }) {
  return <>{PLATFORM_LABEL[platform]}</>;
}

/** Empty and error states: one card with a glyph, one line, one sentence, one action. */
export function StateCard({
  icon,
  title,
  body,
  action,
  secondary,
}: {
  icon: IconName;
  title: string;
  body?: string | null;
  action?: { label: string; onClick: () => void };
  secondary?: { label: string; onClick: () => void };
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.smooth}
      className="flex flex-col items-center rounded-card bg-surface px-6 py-10 text-center shadow-e1"
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-surface-2 text-ink-2">
        <Icon name={icon} size={22} />
      </span>
      <h2 className="mt-4 text-heading text-ink">{title}</h2>
      {body ? <p className="mt-2 text-label font-normal text-ink-2">{body}</p> : null}
      {action ? (
        <Pressable
          onClick={action.onClick}
          className="mt-6 h-12 rounded-chip bg-ink px-6 text-label text-bg"
        >
          {action.label}
        </Pressable>
      ) : null}
      {secondary ? (
        <Pressable onClick={secondary.onClick} className="mt-2 h-11 rounded-chip px-5 text-label text-ink-2">
          {secondary.label}
        </Pressable>
      ) : null}
    </motion.div>
  );
}
