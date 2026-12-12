"use client";

import { AnimatePresence, motion } from "motion/react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import type { Platform, VideoMatch } from "@/lib/contract";
import { USE_MOCK } from "@/lib/client/api";
import { formatCount, formatTime, PLATFORM_LABEL } from "@/lib/client/format";
import type { ErrorKind, SearchState } from "@/lib/client/useSearch";
import { fade, spring, STAGGER_SECONDS } from "@/lib/motion";
import { DetailSheet } from "./DetailSheet";
import { CurrentStep, Steps } from "./Steps";
import { Icon, MatchBadge, Pressable, Skeleton, SponsoredTag, StateCard, Thumb } from "./ui";
import { VerdictView } from "./Verdict";

type Tab = "videos" | "verdict";

interface Props {
  state: SearchState;
  onBack: () => void;
  onRetry: () => void;
  onRename: (name: string) => void;
}

export function errorCopy(kind: ErrorKind, message: string | null): { title: string; body: string } {
  switch (kind) {
    case "network":
      return { title: "Can't reach Seen It", body: "Check your connection and try again." };
    case "rate_limited":
      return { title: "Too many searches right now", body: message ?? "Give it a minute and try again." };
    case "bad_input":
      return { title: "Nothing to search for", body: message ?? "Add a photo or tell us what you saw." };
    case "not_found":
      return { title: "This example isn't ready yet", body: "Its saved results haven't been added. Try a photo or a description instead." };
    default:
      return { title: "The search didn't finish", body: message ?? "Something went wrong on our side. Try again." };
  }
}

export function Results({ state, onBack, onRetry, onRename }: Props) {
  const [tab, setTabState] = useState<Tab>("videos");
  const scroller = useRef<HTMLDivElement>(null);
  const setTab = (next: Tab) => {
    if (next === tab) return;
    setTabState(next);
    scroller.current?.scrollTo({ top: 0 });
  };
  const [open, setOpen] = useState<VideoMatch | null>(null);
  const [hidePaidOn, setHidePaid] = useState(false);
  // The switch is only on a full verdict; without one there is no way to turn it off.
  const hidePaid = hidePaidOn && state.verdict?.status === "ok";
  const failedEarly = state.phase === "error" && !state.hasResults;

  return (
    <>
      <header className="z-10 shrink-0 px-5 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <Pressable
            onClick={onBack}
            aria-label="Back to search"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-e1"
          >
            <Icon name="back" />
          </Pressable>
          <QueryPill state={state} onRename={onRename} />
        </div>
        <div className="mt-3 grid grid-cols-2 rounded-chip bg-surface-2 p-1" role="tablist">
          {(["videos", "verdict"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`relative h-9 rounded-chip text-label transition-colors ${tab === t ? "text-ink" : "text-ink-2"}`}
            >
              {tab === t ? (
                <motion.span
                  layoutId="tab-pill"
                  transition={spring.snappy}
                  className="absolute inset-0 rounded-chip bg-surface shadow-e1"
                />
              ) : null}
              <span className="relative">{t === "videos" ? "Videos" : "Verdict"}</span>
            </button>
          ))}
        </div>
      </header>

      <div ref={scroller} className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-5 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {USE_MOCK ? (
          <p className="mb-3 rounded-control border border-dashed border-line px-3 py-2 text-caption text-ink-2">
            Mock data: sample videos for &ldquo;Stanley Quencher&rdquo;, whatever you searched.
          </p>
        ) : null}
        {failedEarly && state.error ? (
          <StateCard
            icon="alert"
            {...errorCopy(state.error.kind, state.error.message)}
            action={{ label: "Try again", onClick: onRetry }}
            secondary={{ label: "Search for something else", onClick: onBack }}
          />
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={tab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
              {tab === "videos" ? (
                <Videos state={state} hidePaid={hidePaid} onOpen={setOpen} onBack={onBack} onRetry={onRetry} />
              ) : (
                <VerdictView
                  state={state}
                  hidePaid={hidePaid}
                  onHidePaid={setHidePaid}
                  onRetry={onRetry}
                  onSeeVideos={() => setTab("videos")}
                />
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      <AnimatePresence>{open ? <DetailSheet key={open.id} video={open} onClose={() => setOpen(null)} /> : null}</AnimatePresence>
    </>
  );
}

function QueryPill({ state, onRename }: { state: SearchState; onRename: (name: string) => void }) {
  const name = state.understanding?.name ?? null;
  const [draft, setDraft] = useState<string | null>(null);
  const editing = draft !== null;
  const fallback = state.query.text ?? (state.query.imagePreviewUrl ? "Your photo" : "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = draft?.trim();
    setDraft(null);
    if (value && value !== name) onRename(value);
  };

  return (
    <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-chip bg-surface pl-1.5 pr-1.5 shadow-e1">
      {state.query.imagePreviewUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- local object URL of the person's own photo
        <img src={state.query.imagePreviewUrl} alt="Your photo" className="size-8 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="flex size-8 shrink-0 items-center justify-center text-ink-3">
          <Icon name="search" size={18} />
        </span>
      )}
      {editing ? (
        <form onSubmit={submit} className="flex min-w-0 flex-1 items-center gap-1">
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => setDraft(null)}
            onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
            aria-label="Name of the thing"
            enterKeyHint="search"
            maxLength={80}
            className="min-w-0 flex-1 bg-transparent text-label text-ink outline-none"
          />
          <Pressable
            type="submit"
            onMouseDown={(e) => e.preventDefault()}
            aria-label="Search this name"
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-bg"
          >
            <Icon name="arrow-up" size={16} />
          </Pressable>
        </form>
      ) : name ? (
        <>
          <Pressable
            onClick={() => setDraft(name)}
            aria-label={`Detected name: ${name}. Edit`}
            className="flex h-8 min-w-0 items-center gap-1.5 rounded-chip bg-accent/12 pl-3 pr-2.5 text-label text-accent"
          >
            <span className="truncate">{name}</span>
            <Icon name="pencil" size={14} className="shrink-0" />
          </Pressable>
          <span className="min-w-0 flex-1" />
        </>
      ) : !state.understanding && state.phase === "loading" && state.mode === "live" && !state.query.text ? (
        <Skeleton className="h-4 w-28 rounded-chip" />
      ) : (
        <span className="min-w-0 flex-1 truncate pr-3 text-label text-ink">{fallback}</span>
      )}
    </div>
  );
}

function Videos({
  state,
  hidePaid,
  onOpen,
  onBack,
  onRetry,
}: {
  state: SearchState;
  /** Set by the "Hide paid videos" switch on the verdict. */
  hidePaid: boolean;
  onOpen: (v: VideoMatch) => void;
  onBack: () => void;
  onRetry: () => void;
}) {
  const [filter, setFilter] = useState<Platform | "all">("all");
  const hasAny = state.pinned != null || state.matches.length > 0;
  const pinned = hidePaid && state.pinned?.sponsored ? null : state.pinned;
  const matches = useMemo(
    () => (hidePaid ? state.matches.filter((m) => !m.sponsored) : state.matches),
    [hidePaid, state.matches],
  );
  const hidden = (state.pinned ? 1 : 0) + state.matches.length - (pinned ? 1 : 0) - matches.length;

  const platforms = useMemo(() => {
    const counts = new Map<Platform, number>();
    for (const m of matches) counts.set(m.platform, (counts.get(m.platform) ?? 0) + 1);
    return counts;
  }, [matches]);
  const shown = filter === "all" ? matches : matches.filter((m) => m.platform === filter);

  if (!state.hasResults) {
    return (
      <div className="flex flex-col gap-4">
        {state.mode === "live" ? <Steps steps={state.steps} /> : null}
        <ResultsSkeleton />
      </div>
    );
  }

  if (!hasAny) {
    return (
      <StateCard
        icon="search"
        title="No videos matched"
        body="Nothing on TikTok, Instagram or YouTube showed or mentioned this. Try another photo, or describe it differently."
        action={{ label: "Search for something else", onClick: onBack }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {state.phase === "loading" ? <CurrentStep steps={state.steps} /> : null}
      {state.phase === "error" && state.error ? (
        <div className="flex items-center gap-3 rounded-control bg-surface p-3 pl-4 shadow-e1" role="alert">
          <p className="min-w-0 flex-1 text-label font-normal text-ink-2">
            These are the videos we found, but the verdict didn&apos;t finish.
          </p>
          <Pressable onClick={onRetry} className="h-9 shrink-0 rounded-chip bg-ink px-4 text-label text-bg">
            Try again
          </Pressable>
        </div>
      ) : null}

      {hidden > 0 ? (
        <p className="rounded-control bg-surface px-4 py-3 text-label font-normal text-ink-2 shadow-e1" role="status">
          {hidden} paid {hidden === 1 ? "video is" : "videos are"} hidden. Turn off &ldquo;Hide paid videos&rdquo; under Verdict to see{" "}
          {hidden === 1 ? "it" : "them"}.
        </p>
      ) : null}

      {pinned ? <PinnedCard video={pinned} onOpen={() => onOpen(pinned)} /> : null}

      {matches.length > 0 ? (
        <section>
          <div className="flex items-baseline justify-between">
            <h2 className="text-heading text-ink">{pinned ? "Other matches" : "Matches"}</h2>
            <span className="tabular font-mono text-caption text-ink-3">{matches.length}</span>
          </div>
          <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5" role="group" aria-label="Filter by platform">
            <FilterPill active={filter === "all"} onClick={() => setFilter("all")} label="All" />
            {(["tiktok", "instagram", "youtube"] as const).map((p) => (
              <FilterPill
                key={p}
                active={filter === p}
                onClick={() => setFilter(p)}
                label={PLATFORM_LABEL[p]}
                count={platforms.get(p) ?? 0}
              />
            ))}
          </div>
          {shown.length === 0 && filter !== "all" ? (
            <div className="mt-4">
              <StateCard
                icon="film"
                title={`No ${PLATFORM_LABEL[filter]} videos in these matches`}
                action={{ label: "Show all platforms", onClick: () => setFilter("all") }}
              />
            </div>
          ) : (
            <ul className="mt-4 grid grid-cols-2 gap-3">
              {shown.map((m, i) => (
                <motion.li
                  key={m.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...spring.smooth, delay: Math.min(i, 8) * STAGGER_SECONDS }}
                >
                  <GridCard video={m} onOpen={() => onOpen(m)} />
                </motion.li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}

function FilterPill({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count?: number }) {
  return (
    <Pressable
      onClick={onClick}
      aria-pressed={active}
      className={`flex h-9 shrink-0 items-center gap-1.5 rounded-chip px-3.5 text-label transition-colors ${
        active ? "bg-ink text-bg" : "bg-surface text-ink shadow-e1"
      }`}
    >
      {label}
      {count != null ? <span className="tabular font-mono text-caption opacity-60">{count}</span> : null}
    </Pressable>
  );
}

function kindOf(video: VideoMatch) {
  return video.match.includes("seen") ? "seen" : "mentioned";
}

function PinnedCard({ video, onOpen }: { video: VideoMatch; onOpen: () => void }) {
  const line = video.matchLine;
  const views = formatCount(video.viewsCount);
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.smooth}
      className="rounded-card bg-surface p-3 shadow-e1"
    >
      <h2 className="px-2 pb-3 pt-1 text-heading text-ink">Is this the one you saw?</h2>
      <motion.button
        type="button"
        onClick={onOpen}
        whileTap={{ scale: 0.97 }}
        transition={spring.snappy}
        aria-label={`Open video by @${video.profileHandle}`}
        className="relative block w-full text-left"
      >
        <motion.div layoutId={`media-${video.id}`} transition={spring.smooth} className="overflow-hidden rounded-media">
          <Thumb src={video.thumbnailUrl} alt={`Video by @${video.profileHandle}`} className="aspect-[4/3] w-full" />
        </motion.div>
        <span className="absolute left-2 top-2 flex gap-1.5">
          {video.match.map((k) => (
            <MatchBadge key={k} kind={k} />
          ))}
        </span>
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md">
            <Icon name="play" size={24} />
          </span>
        </span>
      </motion.button>

      {video.frames.length > 0 ? (
        <ul className="no-scrollbar -mx-3 mt-3 flex gap-2 overflow-x-auto px-3" aria-label="Frames from this video">
          {video.frames.map((f) => (
            <li key={f.url} className="relative shrink-0">
              <Thumb src={f.url} alt={`Frame at ${formatTime(f.timestampSeconds)}`} className="h-[84px] w-[60px] rounded-tile" />
              <span className="tabular absolute bottom-1 left-1 rounded-[6px] bg-black/60 px-1 font-mono text-[10px] leading-4 text-white">
                {formatTime(f.timestampSeconds)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {line ? (
        <div className="mt-3 rounded-media bg-surface-2 p-3">
          <p className="text-caption text-ink-3">
            {line.source === "transcript" ? "They say" : line.source === "caption" ? "In the caption" : "Text on screen"}
            {line.startSeconds != null ? (
              <span className="tabular font-mono"> at {formatTime(line.startSeconds)}</span>
            ) : null}
          </p>
          <p className="mt-1 line-clamp-3 text-label font-normal text-ink">&ldquo;{line.text}&rdquo;</p>
        </div>
      ) : null}

      <div className="flex items-center gap-2 px-2 pb-1 pt-3">
        <p className="min-w-0 flex-1 truncate text-label text-ink">
          @{video.profileHandle}
          <span className="font-normal text-ink-2">
            {" "}
            · {PLATFORM_LABEL[video.platform]}
            {views ? <span className="tabular"> · {views} views</span> : null}
          </span>
        </p>
        {video.sponsored ? <SponsoredTag /> : null}
      </div>
    </motion.section>
  );
}

function GridCard({ video, onOpen }: { video: VideoMatch; onOpen: () => void }) {
  const views = formatCount(video.viewsCount);
  return (
    <motion.button
      type="button"
      onClick={onOpen}
      whileTap={{ scale: 0.97 }}
      transition={spring.snappy}
      aria-label={`Open video by @${video.profileHandle}`}
      className="block w-full text-left"
    >
      <div className="relative">
        <motion.div layoutId={`media-${video.id}`} transition={spring.smooth} className="overflow-hidden rounded-media">
          <Thumb src={video.thumbnailUrl} alt={`Video by @${video.profileHandle}`} className="aspect-[3/4] w-full" />
        </motion.div>
        <span className="absolute left-2 top-2">
          <MatchBadge kind={kindOf(video)} />
        </span>
      </div>
      <p className="mt-2 truncate text-label text-ink">@{video.profileHandle}</p>
      <p className="flex flex-wrap items-center gap-x-1.5 whitespace-nowrap text-caption text-ink-2">
        {PLATFORM_LABEL[video.platform]}
        {views ? <span className="tabular">· {views} views</span> : null}
        {video.sponsored ? <span className="basis-full text-sponsored">Sponsored</span> : null}
      </p>
    </motion.button>
  );
}

/** Same boxes as the loaded layout, so results replace it without a jump. */
function ResultsSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-hidden>
      <div className="rounded-card bg-surface p-3 shadow-e1">
        <Skeleton className="mx-2 mb-3 mt-1 h-6 w-48 rounded-chip" />
        <Skeleton className="aspect-[4/3] w-full rounded-media" />
        <div className="mt-3 flex gap-2 overflow-hidden">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-[84px] w-[60px] shrink-0 rounded-tile" />
          ))}
        </div>
        <Skeleton className="mt-3 h-[72px] w-full rounded-media" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i}>
            <Skeleton className="aspect-[3/4] w-full rounded-media" />
            <Skeleton className="mt-2 h-4 w-24 rounded-chip" />
          </div>
        ))}
      </div>
    </div>
  );
}
