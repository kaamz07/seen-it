import "server-only";
import type { SearchResult } from "@/lib/contract";
import { CHIP_FIXTURES } from "../../fixtures/chips";

export function loadChipFixture(id: string): SearchResult | null {
  return CHIP_FIXTURES[id] ?? null;
}
