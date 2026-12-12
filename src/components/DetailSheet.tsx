"use client";

import { motion, useDragControls } from "motion/react";
import { useEffect, useState } from "react";
import type { VideoMatch } from "@/lib/contract";
import { formatCount, formatDate, formatTime, PLATFORM_LABEL } from "@/lib/client/format";
import { fade, spring } from "@/lib/motion";
import { Icon, MatchBadge, Pressable, SponsoredTag, Thumb } from "./ui";

export function DetailSheet({ video, onClose }: { video: VideoMatch; onClose: () => void }) {
  const [playing, setPlaying] = useState(false);
  const drag = useDragControls();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const stats = [
    { label: "Views", value: formatCount(video.viewsCount) },
    { label: "Likes", value: formatCount(video.likesCount) },
    { label: "Comments", value: formatCount(video.commentsCount) },
  ].filter((s) => s.value != null);
  const date = formatDate(video.publishedAt);
  const line = video.matchLine;

  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end" role="dialog" aria-modal aria-label={`Video by @${video.profileHandle}`}>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={fade}
        onClick={onClose}
        className="absolute inset-0 bg-black/40"
      />
      <motion.div
        drag="y"
        dragControls={drag}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 120 || info.velocity.y > 600) onClose();
        }}
        className="relative flex max-h-[94%] flex-col"
      >
        {/* The sheet surface fades in; the media above it is the shared element from the grid. */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 40 }}
          transition={spring.smooth}
          className="absolute inset-0 rounded-t-sheet bg-surface shadow-e2"
        />
        <div
          onPointerDown={(e) => drag.start(e)}
          className="relative flex shrink-0 touch-none items-center justify-center pb-2 pt-3"
        >
          <span className="h-1 w-9 rounded-full bg-ink-3/50" />
        </div>
        <div className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <motion.div
            layoutId={`media-${video.id}`}
            transition={spring.smooth}
            className="relative mx-auto aspect-[9/14] max-h-[56dvh] overflow-hidden rounded-media bg-black"
          >
            {playing && video.embedUrl ? (
              <iframe
                src={video.embedUrl}
                title={`Video by @${video.profileHandle} on ${PLATFORM_LABEL[video.platform]}`}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="absolute inset-0 size-full border-0 bg-white"
              />
            ) : (
              <>
                <Thumb src={video.thumbnailUrl} alt={`Video by @${video.profileHandle}`} className="absolute inset-0 size-full" />
                {video.embedUrl ? (
                  <Pressable
                    onClick={() => setPlaying(true)}
                    aria-label="Play video"
                    className="absolute inset-0 flex items-center justify-center"
                  >
                    <span className="flex size-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md">
                      <Icon name="play" size={28} />
                    </span>
                  </Pressable>
                ) : null}
              </>
            )}
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { ...fade, delay: 0.08 } }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
          >
            <div className="mt-4 flex items-center gap-3">
              <Thumb src={video.profilePictureUrl} alt="" className="size-10 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-label text-ink">{video.profileDisplayName ?? `@${video.profileHandle}`}</p>
                <p className="truncate text-caption text-ink-2">
                  @{video.profileHandle} · {PLATFORM_LABEL[video.platform]}
                  {date ? ` · ${date}` : ""}
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {video.match.map((k) => (
                <MatchBadge key={k} kind={k} />
              ))}
              {video.sponsored ? <SponsoredTag /> : null}
              {video.sponsoredReasons.map((r) => (
                <span key={r} className="rounded-chip bg-surface-2 px-2 py-0.5 text-caption text-ink-2">
                  {r}
                </span>
              ))}
            </div>

            {line ? (
              <div className="mt-3 rounded-media bg-surface-2 p-3">
                <p className="text-caption text-ink-3">
                  {line.source === "transcript" ? "They say" : line.source === "caption" ? "In the caption" : "Text on screen"}
                  {line.startSeconds != null ? <span className="tabular font-mono"> at {formatTime(line.startSeconds)}</span> : null}
                </p>
                <p className="mt-1 text-label font-normal text-ink">&ldquo;{line.text}&rdquo;</p>
              </div>
            ) : null}

            {stats.length > 0 ? (
              <dl className="mt-3 grid auto-cols-fr grid-flow-col divide-x divide-line rounded-media border border-line">
                {stats.map((s) => (
                  <div key={s.label} className="px-3 py-2.5">
                    <dd className="tabular font-mono text-body text-ink">{s.value}</dd>
                    <dt className="text-caption text-ink-2">{s.label}</dt>
                  </div>
                ))}
              </dl>
            ) : null}

            {video.title || video.caption ? (
              <p className="mt-3 line-clamp-4 whitespace-pre-line text-label font-normal text-ink-2">
                {video.title ?? video.caption}
              </p>
            ) : null}

            <a
              href={video.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 flex h-12 items-center justify-center gap-2 rounded-chip bg-ink text-label text-bg transition-transform active:scale-[0.97]"
            >
              Open on {PLATFORM_LABEL[video.platform]}
              <Icon name="external" size={16} />
            </a>
          </motion.div>
        </div>
        <Pressable
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 flex size-9 items-center justify-center rounded-full bg-surface-2 text-ink"
        >
          <Icon name="close" size={18} />
        </Pressable>
      </motion.div>
    </div>
  );
}
