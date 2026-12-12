import type { SearchResult } from "@/lib/contract";

/**
 * Committed pipeline output for the six example chips, keyed by chip id.
 * Add one static JSON import per chip so fixtures are bundled and served without I/O.
 */
export const CHIP_FIXTURES: Record<string, SearchResult> = {};
