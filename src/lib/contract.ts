/**
 * The contract between the interface and the server routes.
 * The UI imports only from this file; server code produces exactly these shapes.
 *
 * Routes
 *   GET  /api/chips        -> ChipsResponse           (the example chips)
 *   GET  /api/chips/:id    -> SearchResult            (served from committed fixtures, < 1s)
 *   POST /api/search       -> NDJSON stream of SearchEvent, one JSON object per line
 *                             body: SearchRequest
 */

export type Platform = "tiktok" | "instagram" | "youtube";

/** "seen" = visual match. "mentioned" = said, captioned, or on-screen text. */
export type MatchKind = "seen" | "mentioned";

export interface SearchRequest {
  /** Free text: a product name or a description of a video. */
  text?: string;
  /** Photo or screenshot as base64 without the data: prefix. */
  imageBase64?: string;
  imageMediaType?: "image/jpeg" | "image/png" | "image/webp";
  /** Set when the user edits the detected-name chip and re-runs. */
  nameOverride?: string;
}

export interface Understanding {
  input: "image" | "text";
  /** Detected thing name, shown as an editable chip. Null when nothing specific. */
  name: string | null;
  brand: string | null;
  category: string | null;
  /** Spelling variants searched, including speech-to-text misspellings. */
  variants: string[];
  visualDescription: string;
  /** True when the user is hunting one specific video rather than a thing. */
  isVideoHunt: boolean;
  keyPhrases: string[];
}

export interface Frame {
  url: string;
  timestampSeconds: number;
  /** 0..1, null when the search had no visual component. */
  visualScore: number | null;
}

export interface MatchLine {
  text: string;
  source: "transcript" | "caption" | "onScreenText";
  /** Null for captions. */
  startSeconds: number | null;
}

export interface VideoMatch {
  id: string;
  platform: Platform;
  platformId: string;
  profileHandle: string;
  profileDisplayName: string | null;
  profilePictureUrl: string | null;
  /** Canonical post URL on the platform; always present. */
  url: string;
  /** Official embed URL, or null when the platform has none for this post. */
  embedUrl: string | null;
  thumbnailUrl: string | null;
  title: string | null;
  caption: string | null;
  publishedAt: string | null;
  durationSeconds: number | null;
  viewsCount: number | null;
  likesCount: number | null;
  commentsCount: number | null;
  /** Why it matched. At least one entry. */
  match: MatchKind[];
  visualScore: number | null;
  sponsored: boolean;
  /** Human-readable reasons, e.g. "#ad", "use code", "mentions @brand". */
  sponsoredReasons: string[];
  /** The line that made it match. Present for the pinned card when available. */
  matchLine: MatchLine | null;
  /** Only filled for the top results (full projection). Empty otherwise. */
  frames: Frame[];
}

export type Tone = "good" | "mixed" | "bad";

export interface Meter {
  /** 0..100, null when there is no signal. */
  score: number | null;
  /** "oriane" = Oriane sentiment fields. "llm" = scored by the LLM; label it in the UI. */
  source: "oriane" | "llm";
  /** Number of videos behind the score. */
  sampleSize: number;
}

export interface Claim {
  /** Short pro or con, written only from the quote. */
  text: string;
  /** Verbatim quote from the transcript or comment. */
  quote: string;
  source: "transcript" | "comment";
  videoId: string;
  /** Null for comments. */
  timestampSeconds: number | null;
  /** Opens the source video, at the timestamp where the platform supports it. */
  url: string;
  profileHandle: string;
  platform: Platform;
}

export interface SplitSide {
  videos: number;
  views: number;
  /** 0..100 creators score for this side, null when no signal. */
  creatorsScore: number | null;
}

export type Verdict =
  | {
      status: "ok";
      line: string;
      tone: Tone;
      creators: Meter;
      comments: Meter;
      split: { organic: SplitSide; sponsored: SplitSide };
      pros: Claim[];
      cons: Claim[];
      totals: { videos: number; views: number };
    }
  | {
      /** Fewer than 5 matching videos. */
      status: "insufficient";
      totals: { videos: number; views: number };
    }
  | {
      /** The matches are not about a thing (e.g. a hunt for one video). */
      status: "not_applicable";
    };

/** The thing's product page, found and read through Context.dev. */
export interface ProductInfo {
  url: string;
  /** Hostname without "www.". */
  site: string;
  /** True when the page is on the brand's own site. */
  official: boolean;
  name: string | null;
  /** Null unless the page states both an amount and a currency. */
  price: number | null;
  /** ISO 4217. */
  currency: string | null;
  /** List price, only when it is higher than `price`. */
  regularPrice: number | null;
  availability: string | null;
}

export interface SearchMeta {
  source: "fixture" | "cache" | "live";
  creditsConsumed: number;
  tookMs: number;
}

export interface SearchResult {
  id: string;
  understanding: Understanding;
  /** Best match: "Is this the one you saw?". Null when there are no matches. */
  pinned: VideoMatch | null;
  /** Other matches, ranked. Does not include the pinned one. */
  matches: VideoMatch[];
  verdict: Verdict;
  /** Absent or null when no product page was found. */
  product?: ProductInfo | null;
  meta: SearchMeta;
}

export interface Chip {
  id: string;
  label: string;
  kind: "thing" | "describe";
  /** Text put in the input when the chip runs. */
  query: string;
}

export interface ChipsResponse {
  chips: Chip[];
}

export type StepId = "understand" | "asset" | "search" | "details" | "verdict";

export const STEP_LABELS: Record<StepId, string> = {
  understand: "Working out what it is",
  asset: "Building a visual reference",
  search: "Searching TikTok, Instagram and YouTube",
  details: "Reading transcripts and comments",
  verdict: "Weighing creators against comments",
};

export type ErrorCode = "bad_input" | "upstream" | "rate_limited" | "internal";

/** One NDJSON line from POST /api/search. Events arrive in this order. */
export type SearchEvent =
  | { type: "step"; step: StepId; status: "start" | "done" }
  | { type: "understanding"; understanding: Understanding }
  | { type: "results"; pinned: VideoMatch | null; matches: VideoMatch[] }
  | { type: "product"; product: ProductInfo | null }
  | { type: "verdict"; verdict: Verdict }
  | { type: "done"; result: SearchResult }
  | { type: "error"; code: ErrorCode; message: string };

export const CHIPS: Chip[] = [
  { id: "stanley-quencher", label: "Stanley Quencher", kind: "thing", query: "Stanley Quencher" },
  { id: "dyson-airwrap", label: "Dyson Airwrap", kind: "thing", query: "Dyson Airwrap" },
  { id: "dubai-chocolate", label: "Dubai chocolate bar", kind: "thing", query: "Dubai chocolate bar" },
  { id: "labubu", label: "Labubu", kind: "thing", query: "Labubu" },
  { id: "owala-bottle", label: "Owala bottle", kind: "thing", query: "Owala bottle" },
  { id: "ninja-creami", label: "Ninja Creami", kind: "thing", query: "The Ninja Creami ice cream maker" },
  { id: "meta-rayban", label: "Meta Ray-Ban glasses", kind: "thing", query: "Meta Ray-Ban glasses that record video" },
  { id: "red-light-mask", label: "Red light face mask", kind: "thing", query: "That viral red light face mask everyone is wearing" },
  { id: "sol-de-janeiro", label: "Sol de Janeiro mist", kind: "thing", query: "The pink Sol de Janeiro body mist" },
  {
    id: "describe-it",
    label: "That video where…",
    kind: "describe",
    query: "the cat that finally gets to knock a glass off the table",
  },
];
