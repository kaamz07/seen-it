import type { Understanding } from "@/lib/contract";
import type { OrianeFilters, OrianeQuery, TextFilter } from "./oriane-types";

/**
 * Thresholds tuned on the `basic` projection (see the PR description).
 * SEEN: visual-only matches must be close. LOOSE: a spoken or written mention
 * of a named thing only counts when the video also loosely looks like it, which
 * removes homonyms (the hockey "Stanley Cup" for the tumbler).
 */
export const SEEN_MIN_SCORE = { image: 0.8, text: 0.9 } as const;
export const MENTION_VISUAL_MIN_SCORE = 0.6;
/** The app and its verdict quotes are English, so mentions of a named thing are searched in English speech. */
export const MENTION_LANGUAGE = "en";

function visual(assetId: string, minScore: number): OrianeFilters {
  return { visualSimilarity: { includes: { values: [{ assetId, minScore }], operator: "or" } } };
}

function textFilters(filter: TextFilter): OrianeFilters {
  return { transcript: filter, caption: filter, onScreenText: filter };
}

export interface BuiltQuery {
  query: OrianeQuery;
  sort: string;
}

/** The one search per user request: named `seen` and `mentioned` subqueries. */
export function buildSearchQuery(u: Understanding, assetId: string, ids?: string[]): BuiltQuery {
  const idFilter: OrianeFilters = ids ? { id: { includes: ids, operator: "or" } } : {};
  const seen: OrianeQuery = {
    name: "seen",
    operator: "and",
    filters: { ...idFilter, ...visual(assetId, SEEN_MIN_SCORE[u.input]) },
  };
  const queries: OrianeQuery[] = [seen];

  if (u.name && u.variants.length > 0) {
    queries.push({
      name: "mentioned",
      operator: "and",
      filters: { ...idFilter, ...visual(assetId, MENTION_VISUAL_MIN_SCORE), transcriptLanguage: { includes: [MENTION_LANGUAGE] } },
      queries: [{ operator: "or", filters: textFilters({ includesExactly: { values: u.variants, operator: "or" } }) }],
    });
  } else if (u.keyPhrases.length > 0) {
    // A described scene is found by how it looks. Words alone are too loose
    // ("table" is said everywhere), so a mention must also loosely look right.
    queries.push({
      name: "mentioned",
      operator: "and",
      filters: { ...idFilter, ...visual(assetId, MENTION_VISUAL_MIN_SCORE) },
      queries: [{ operator: "or", filters: textFilters({ includesExactly: { values: u.keyPhrases, operator: "or" } }) }],
    });
  }

  // A named thing, typed or photographed, is ordered by how clearly videos talk
  // about it, then by look. Only an unnamed photo or scene is ordered by look alone.
  const sort = u.name ? "transcriptRelevance:desc,visualSimilarity:desc" : "visualSimilarity:desc";
  return { query: { operator: "or", queries }, sort };
}
