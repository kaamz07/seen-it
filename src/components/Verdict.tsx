"use client";

import { AnimatePresence, animate, motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import type { Claim, Meter, ProductInfo, SplitSide, Tone, Verdict } from "@/lib/contract";
import { formatCount, formatPrice, formatTime, PLATFORM_LABEL } from "@/lib/client/format";
import type { SearchState } from "@/lib/client/useSearch";
import { spring, STAGGER_SECONDS } from "@/lib/motion";
import { errorCopy } from "./Results";
import { CurrentStep, Steps } from "./Steps";
import { Icon, Pressable, Skeleton, StateCard } from "./ui";

const TONE: Record<Tone, { label: string; dot: string; text: string }> = {
  good: { label: "Worth it", dot: "bg-good", text: "text-good" },
  mixed: { label: "Mixed", dot: "bg-mixed", text: "text-mixed" },
  bad: { label: "Skip it", dot: "bg-bad", text: "text-bad" },
};

function toneOf(score: number): Tone {
  return score >= 67 ? "good" : score >= 40 ? "mixed" : "bad";
}

export function VerdictView({
  state,
  hidePaid,
  onHidePaid,
  onRetry,
  onSeeVideos,
}: {
  state: SearchState;
  hidePaid: boolean;
  onHidePaid: (hide: boolean) => void;
  onRetry: () => void;
  onSeeVideos: () => void;
}) {
  const { verdict } = state;
  if (!verdict) {
    if (state.phase === "error" && state.error) {
      return (
        <StateCard
          icon="alert"
          {...errorCopy(state.error.kind, state.error.message)}
          title="The verdict didn't finish"
          action={{ label: "Try again", onClick: onRetry }}
          secondary={state.hasResults ? { label: "See the videos", onClick: onSeeVideos } : undefined}
        />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        {state.mode === "live" ? state.hasResults ? <CurrentStep steps={state.steps} /> : <Steps steps={state.steps} /> : null}
        <VerdictSkeleton />
      </div>
    );
  }
  const found = state.matches.length + (state.pinned ? 1 : 0);
  if (verdict.status === "not_applicable" && found === 0) {
    return <Insufficient verdict={{ status: "insufficient", totals: { videos: 0, views: 0 } }} found={0} product={null} onSeeVideos={onSeeVideos} />;
  }
  if (verdict.status === "not_applicable") {
    return (
      <StateCard
        icon="film"
        title="No verdict for this one"
        body="You're looking for one video, not a thing to weigh up. Your matches are under Videos."
        action={{ label: "See the videos", onClick: onSeeVideos }}
      />
    );
  }
  if (verdict.status === "insufficient") {
    return <Insufficient verdict={verdict} found={found} product={state.product} onSeeVideos={onSeeVideos} />;
  }
  return (
    <VerdictOk
      verdict={verdict}
      product={state.product}
      name={state.understanding?.name ?? null}
      paidIds={new Set([state.pinned, ...state.matches].flatMap((v) => (v?.sponsored ? [v.id] : [])))}
      hidePaid={hidePaid}
      onHidePaid={onHidePaid}
    />
  );
}

function Card({ children, className = "", index = 0 }: { children: ReactNode; className?: string; index?: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...spring.smooth, delay: index * STAGGER_SECONDS }}
      className={`rounded-card bg-surface p-5 shadow-e1 ${className}`}
    >
      {children}
    </motion.section>
  );
}

const AVAILABILITY: Record<string, string> = {
  in_stock: "In stock",
  out_of_stock: "Out of stock",
  limited_availability: "Limited stock",
  preorder: "Pre-order",
  backorder: "Back-order",
  discontinued: "Discontinued",
};

/** Link to the product page, with the price when the page states one. */
function ProductCard({ product, index }: { product: ProductInfo; index: number }) {
  const stock = product.availability ? AVAILABILITY[product.availability] : null;
  return (
    <motion.a
      href={product.url}
      target="_blank"
      rel="noopener noreferrer"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...spring.smooth, delay: index * STAGGER_SECONDS }}
      className="flex items-center gap-4 rounded-card bg-surface p-5 shadow-e1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <div className="min-w-0 flex-1">
        <p className="text-caption text-ink-3">{product.official ? "Official page" : "Product page"}</p>
        {product.price != null && product.currency ? (
          <p className="tabular mt-1 flex items-baseline gap-2 font-mono text-heading text-ink">
            {formatPrice(product.price, product.currency)}
            {product.regularPrice != null ? (
              <s className="text-label font-normal text-ink-3">{formatPrice(product.regularPrice, product.currency)}</s>
            ) : null}
          </p>
        ) : (
          <p className="mt-1 truncate text-label text-ink">{product.name ?? product.site}</p>
        )}
        {product.price != null && product.name ? (
          <p className="mt-1 truncate text-label font-normal text-ink">{product.name}</p>
        ) : null}
        <p className="mt-1 truncate text-caption font-normal text-ink-2">
          {product.site}
          {stock ? ` · ${stock}` : ""}
        </p>
      </div>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-bg text-ink">
        <Icon name="external" size={18} />
      </span>
    </motion.a>
  );
}

function Insufficient({
  verdict,
  found,
  product,
  onSeeVideos,
}: {
  verdict: Extract<Verdict, { status: "insufficient" }>;
  product: ProductInfo | null;
  /** Videos shown under Videos, whether or not they count toward a verdict. */
  found: number;
  onSeeVideos: () => void;
}) {
  const n = verdict.totals.videos;
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <p className="flex items-center gap-2 text-label text-ink-2">
          <span className="size-2 rounded-full bg-ink-3" />
          Not enough to judge
        </p>
        <p className="tabular mt-3 font-mono text-display text-ink-3" aria-hidden>
          &ndash;
        </p>
        <p className="mt-3 text-body text-ink">
          {found === 0
            ? "No videos matched, so there is nothing to base a verdict on."
            : n === 0
              ? `${found} ${found === 1 ? "video looks" : "videos look"} like this, but none of them name it, so there is nothing to weigh up. A verdict needs at least 5 that do.`
              : `Only ${n} ${n === 1 ? "video is" : "videos are"} clearly about this. A verdict needs at least 5.`}
        </p>
        <Totals videos={verdict.totals.videos} views={verdict.totals.views} />
      </Card>
      {product ? <ProductCard product={product} index={1} /> : null}
      <div className="flex flex-col gap-4 opacity-50" aria-hidden>
        <Card index={1}>
          <MeterRow label="Creators say" meter={null} />
          <div className="mt-5">
            <MeterRow label="Comments say" meter={null} />
          </div>
        </Card>
      </div>
      {found > 0 ? (
        <Pressable onClick={onSeeVideos} className="h-12 rounded-chip bg-ink text-label text-bg">
          See the videos
        </Pressable>
      ) : null}
    </div>
  );
}

/** A side needs this many videos, and a measured score, before a number is shown for it. */
const MIN_SIDE_VIDEOS = 3;
const sideScore = (side: SplitSide) => (side.videos >= MIN_SIDE_VIDEOS ? side.creatorsScore : null);

/** Rolls from the last number shown to the new one. */
function RollingNumber({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced || shown.current === value) {
      shown.current = value;
      return;
    }
    const controls = animate(shown.current, value, {
      ...spring.gentle,
      onUpdate: (v) => {
        shown.current = v;
        el.textContent = String(Math.round(v));
      },
      onComplete: () => {
        shown.current = value;
        el.textContent = String(value);
      },
    });
    return () => controls.stop();
  }, [value, reduced]);
  return <span ref={ref}>{value}</span>;
}

function GapSide({ label, side, dot, muted = false }: { label: string; side: SplitSide; dot: string; muted?: boolean }) {
  const score = sideScore(side);
  return (
    <div className={muted ? "opacity-40" : ""}>
      <p className="flex items-center gap-2 text-caption text-ink-2">
        <span className={`size-2 shrink-0 rounded-full ${dot}`} />
        {label}
      </p>
      {score != null ? (
        <p className="tabular mt-1 font-mono text-display text-ink">{score}</p>
      ) : (
        <p className="mt-2 text-label font-normal text-ink-2">Too few videos to score</p>
      )}
      <p className="mt-1 text-caption font-normal text-ink-3">
        {side.videos} {side.videos === 1 ? "video" : "videos"}
      </p>
    </div>
  );
}

/** Opens the verdict: what paid creators say against everyone else, and a switch to leave the paid ones out. */
function PaidGap({
  verdict,
  name,
  hidePaid,
  onHidePaid,
}: {
  verdict: Extract<Verdict, { status: "ok" }>;
  name: string | null;
  hidePaid: boolean;
  onHidePaid: (hide: boolean) => void;
}) {
  const { organic, sponsored } = verdict.split;
  const score = hidePaid ? sideScore(organic) : verdict.creators.score;
  const tone = score != null ? TONE[toneOf(score)] : null;
  return (
    <Card>
      {name ? <h2 className="text-heading text-ink">{name}</h2> : null}
      <div className="mt-4 grid grid-cols-2 gap-4">
        <GapSide label="Paid creators" side={sponsored} dot="bg-sponsored" muted={hidePaid} />
        <GapSide label="Everyone else" side={organic} dot="bg-accent" />
      </div>

      <div className="mt-5 border-t border-line pt-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-label text-ink">{hidePaid ? "Score without paid videos" : "Score with all videos"}</p>
          <p className="tabular font-mono text-heading text-ink" aria-live="polite">
            {score != null ? <RollingNumber value={score} /> : <span className="text-ink-3">&ndash;</span>}
            {score != null ? <span className="text-caption text-ink-3"> / 100</span> : null}
          </p>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
          {score != null && tone ? (
            <motion.div
              className={`h-full w-full origin-left rounded-full ${tone.dot}`}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: score / 100 }}
              transition={spring.gentle}
            />
          ) : null}
        </div>
        <AnimatePresence initial={false}>
          {score == null ? (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-2 text-caption font-normal text-ink-2"
            >
              {hidePaid ? "Too few unpaid videos to score." : "No signal in these videos."}
            </motion.p>
          ) : null}
        </AnimatePresence>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={hidePaid}
        onClick={() => onHidePaid(!hidePaid)}
        className="mt-4 flex min-h-12 w-full items-center justify-between gap-3 rounded-control bg-bg px-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span className="text-label text-ink">Hide paid videos</span>
        <span className={`flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors ${hidePaid ? "justify-end bg-ink" : "justify-start bg-line"}`}>
          <motion.span layout transition={spring.snappy} className="size-6 rounded-full bg-surface shadow-e1" />
        </span>
      </button>
    </Card>
  );
}

function VerdictOk({
  verdict,
  product,
  name,
  paidIds,
  hidePaid,
  onHidePaid,
}: {
  verdict: Extract<Verdict, { status: "ok" }>;
  product: ProductInfo | null;
  name: string | null;
  /** Ids of the sponsored videos, so their quotes go when paid videos are hidden. */
  paidIds: Set<string>;
  hidePaid: boolean;
  onHidePaid: (hide: boolean) => void;
}) {
  const tone = TONE[verdict.tone];
  const unpaid = (claims: Claim[]) => (hidePaid ? claims.filter((c) => !paidIds.has(c.videoId)) : claims);
  return (
    <div className="flex flex-col gap-4">
      <PaidGap verdict={verdict} name={name} hidePaid={hidePaid} onHidePaid={onHidePaid} />
      <Card index={1}>
        <p className={`flex items-center gap-2 text-label ${tone.text}`}>
          <span className={`size-2 rounded-full ${tone.dot}`} />
          {tone.label}
        </p>
        <h2 className="mt-3 text-title text-ink">{verdict.line}</h2>
        <Totals videos={verdict.totals.videos} views={verdict.totals.views} />
        <p className="mt-3 text-caption font-normal text-ink-3">
          Written by AI using only the transcripts and comments of these videos.
        </p>
      </Card>

      {product ? <ProductCard product={product} index={1} /> : null}

      <Card index={1}>
        <MeterRow label="Creators say" meter={verdict.creators} />
        <div className="mt-5">
          <MeterRow label="Comments say" meter={verdict.comments} />
        </div>
      </Card>

      <Card index={2} className="!p-0">
        <h3 className="px-5 pt-5 text-heading text-ink">Organic vs sponsored</h3>
        <SplitBar organic={verdict.split.organic.videos} sponsored={hidePaid ? 0 : verdict.split.sponsored.videos} />
        <SplitRow label="Organic" side={verdict.split.organic} dot="bg-accent" />
        {hidePaid ? null : (
          <>
            <div className="mx-5 h-px bg-line" />
            <SplitRow label="Sponsored" side={verdict.split.sponsored} dot="bg-sponsored" />
          </>
        )}
      </Card>

      <ClaimList title="What people liked" kind="pro" claims={unpaid(verdict.pros)} index={3} />
      <ClaimList title="What went wrong" kind="con" claims={unpaid(verdict.cons)} index={4} />
    </div>
  );
}

function Totals({ videos, views }: { videos: number; views: number }) {
  return (
    <dl className="mt-5 grid grid-cols-2 divide-x divide-line border-t border-line pt-4">
      <div>
        <dd className="tabular font-mono text-heading text-ink">
          <CountUp value={videos} />
        </dd>
        <dt className="text-caption text-ink-2">videos analysed</dt>
      </div>
      <div className="pl-4">
        <dd className="tabular font-mono text-heading text-ink">
          <CountUp value={views} compact />
        </dd>
        <dt className="text-caption text-ink-2">views analysed</dt>
      </div>
    </dl>
  );
}

/** Counts up from 0 once in view. The final text is always the exact formatted value. */
function CountUp({ value, compact = false }: { value: number; compact?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduced = useReducedMotion();
  const final = compact ? (formatCount(value) ?? "") : String(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || !inView || reduced) return;
    const controls = animate(0, value, {
      ...spring.gentle,
      onUpdate: (v) => {
        el.textContent = compact ? (formatCount(Math.round(v)) ?? "") : String(Math.round(v));
      },
      onComplete: () => {
        el.textContent = final;
      },
    });
    return () => controls.stop();
  }, [inView, reduced, value, compact, final]);
  return <span ref={ref}>{final}</span>;
}

function MeterRow({ label, meter }: { label: string; meter: Meter | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });
  const score = meter?.score ?? null;
  const tone = score != null ? TONE[toneOf(score)] : null;
  return (
    <div ref={ref}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2 text-label text-ink">
          {label}
          {meter?.source === "llm" ? (
            <span className="rounded-chip bg-surface-2 px-2 py-0.5 text-caption text-ink-2">Scored by AI</span>
          ) : null}
        </p>
        <p className="tabular font-mono text-heading text-ink">
          {score != null ? <CountUp value={score} /> : <span className="text-ink-3">&ndash;</span>}
          {score != null ? <span className="text-caption text-ink-3"> / 100</span> : null}
        </p>
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={score ?? undefined}
      >
        {score != null && tone ? (
          <motion.div
            className={`h-full w-full origin-left rounded-full ${tone.dot}`}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: inView ? score / 100 : 0 }}
            transition={spring.gentle}
          />
        ) : null}
      </div>
      {meter ? (
        <p className="mt-1.5 text-caption font-normal text-ink-3">
          {score == null
            ? "No signal in these videos"
            : `From ${meter.sampleSize} ${meter.sampleSize === 1 ? "video" : "videos"}`}
        </p>
      ) : null}
    </div>
  );
}

function SplitBar({ organic, sponsored }: { organic: number; sponsored: number }) {
  const total = organic + sponsored;
  if (total === 0) return null;
  return (
    <div className="mx-5 mt-4 flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
      <span className="rounded-full bg-accent" style={{ flexGrow: organic }} />
      <span className="rounded-full bg-sponsored" style={{ flexGrow: sponsored }} />
    </div>
  );
}

function SplitRow({ label, side, dot }: { label: string; side: SplitSide; dot: string }) {
  return (
    <div className="flex items-center gap-3 px-5 py-4">
      <span className={`size-2 shrink-0 rounded-full ${dot}`} />
      <div className="min-w-0 flex-1">
        <p className="text-label text-ink">{label}</p>
        <p className="tabular text-caption font-normal text-ink-2">
          {side.videos} {side.videos === 1 ? "video" : "videos"} · {formatCount(side.views)} views
        </p>
      </div>
      <p className="text-right">
        <span className="tabular block font-mono text-body text-ink">
          {side.creatorsScore != null ? side.creatorsScore : <span className="text-ink-3">&ndash;</span>}
        </span>
        <span className="block text-caption font-normal text-ink-3">creators score</span>
      </p>
    </div>
  );
}

function ClaimList({ title, kind, claims, index }: { title: string; kind: "pro" | "con"; claims: Claim[]; index: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...spring.smooth, delay: index * STAGGER_SECONDS }}
    >
      <h3 className="px-1 text-heading text-ink">{title}</h3>
      {claims.length === 0 ? (
        <p className="mt-2 rounded-card bg-surface p-5 text-label font-normal text-ink-2 shadow-e1">
          {kind === "pro" ? "Nobody in these videos said anything clearly positive." : "Nobody in these videos said anything clearly negative."}
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {claims.map((c, i) => (
            <li key={`${c.videoId}-${i}`}>
              <ClaimCard claim={c} kind={kind} />
            </li>
          ))}
        </ul>
      )}
    </motion.section>
  );
}

function ClaimCard({ claim, kind }: { claim: Claim; kind: "pro" | "con" }) {
  return (
    <motion.a
      href={claim.url}
      target="_blank"
      rel="noopener noreferrer"
      whileTap={{ scale: 0.97 }}
      transition={spring.snappy}
      className="block rounded-card bg-surface p-4 shadow-e1"
    >
      <p className="flex items-start gap-3 text-body font-medium text-ink">
        <span
          className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ${
            kind === "pro" ? "bg-good/15 text-good" : "bg-bad/15 text-bad"
          }`}
        >
          <Icon name={kind === "pro" ? "plus" : "minus"} size={14} strokeWidth={2.4} />
        </span>
        {claim.text}
      </p>
      <blockquote className="ml-8 mt-2 border-l-2 border-line pl-3 text-label font-normal text-ink-2">
        &ldquo;{claim.quote}&rdquo;
      </blockquote>
      <p className="ml-8 mt-3 flex items-center gap-1.5 text-caption text-ink-2">
        <span className="min-w-0 truncate">
          @{claim.profileHandle} · {PLATFORM_LABEL[claim.platform]} ·{" "}
          {claim.source === "comment" ? (
            "comment"
          ) : claim.timestampSeconds != null ? (
            <span className="tabular font-mono">{formatTime(claim.timestampSeconds)}</span>
          ) : (
            "transcript"
          )}
        </span>
        <Icon name="external" size={13} className="shrink-0 text-ink-3" />
      </p>
    </motion.a>
  );
}

function VerdictSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <div className="rounded-card bg-surface p-5 shadow-e1">
        <Skeleton className="h-4 w-20 rounded-chip" />
        <Skeleton className="mt-4 h-7 w-full rounded-chip" />
        <Skeleton className="mt-2 h-7 w-2/3 rounded-chip" />
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4">
          <Skeleton className="h-10 rounded-tile" />
          <Skeleton className="h-10 rounded-tile" />
        </div>
      </div>
      <div className="rounded-card bg-surface p-5 shadow-e1">
        {[0, 1].map((i) => (
          <div key={i} className={i ? "mt-5" : ""}>
            <div className="flex justify-between">
              <Skeleton className="h-5 w-28 rounded-chip" />
              <Skeleton className="h-5 w-12 rounded-chip" />
            </div>
            <Skeleton className="mt-3 h-1.5 w-full rounded-full" />
          </div>
        ))}
      </div>
      <Skeleton className="h-32 rounded-card" />
    </div>
  );
}
