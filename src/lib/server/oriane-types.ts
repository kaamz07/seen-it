import type { Platform } from "@/lib/contract";

export type Projection = "basic" | "default" | "full";

export interface TextFilter {
  includesExactly?: { values: string[]; operator?: "and" | "or" };
  includesFuzzy?: { values: string[]; operator?: "and" | "or" };
}

export interface OrianeFilters {
  id?: { includes: string[]; operator?: "and" | "or" };
  visualSimilarity?: {
    includes: { values: { assetId: string; minScore?: number }[]; operator?: "and" | "or" };
  };
  transcript?: TextFilter;
  caption?: TextFilter;
  onScreenText?: TextFilter;
  hashtags?: TextFilter;
  transcriptLanguage?: { includes: string[] };
}

export interface OrianeQuery {
  name?: string;
  operator: "and" | "or";
  filters?: OrianeFilters;
  queries?: OrianeQuery[];
}

export interface OrianeFrame {
  url: string;
  timestampSeconds: number;
  visualSimilarityScore?: number | null;
}

export interface OrianeChunk {
  startSeconds: number;
  endSeconds?: number;
  text: string;
}

export interface OrianeMedia {
  type: string;
  duration: number | null;
  caption?: string | null;
  onScreenText?: string[] | null;
  transcript?: string | null;
  transcriptSentimentPolarity?: number | null;
  transcriptSentimentPolarityConfidence?: number | null;
  transcriptLanguage?: string | null;
  transcriptChunks?: OrianeChunk[] | null;
  frames?: OrianeFrame[] | null;
}

export interface OrianeComment {
  platformId?: string;
  profileHandle?: string | null;
  content: string;
  likesCount?: number | null;
  sentimentPolarity?: number | null;
  sentimentPolarityConfidence?: number | null;
}

export interface OrianeContent {
  id: string;
  matchedQueries: string[];
  platform: Platform;
  profileHandle: string;
  profileDisplayName: string | null;
  platformType: string | null;
  title: string | null;
  caption: string | null;
  thumbnailMediaUrl: string | null;
  publishedAt: string | null;
  viewsCount: number | null;
  likesCount: number | null;
  commentsCount: number | null;
  hashtags: string[];
  mentions: { profileHandle: string }[];
  platformId: string;
  profilePictureUrl: string | null;
  media: OrianeMedia[];
  commentsGlobalSentimentPolarity?: number | null;
  commentsGlobalSentimentPolarityConfidence?: number | null;
  popularComments?: OrianeComment[] | null;
}

export interface OrianeSearchResponse {
  data: { results: OrianeContent[]; aggregations?: Record<string, number> };
  metadata: {
    creditsConsumed?: number;
    pagination?: { totalCount?: number; aiSearchAnchor?: string };
  };
}

export interface OrianeAssetResponse {
  data: { id: string };
  metadata: { creditsConsumed?: number };
}
