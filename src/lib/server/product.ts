import "server-only";
import type { ProductInfo, Understanding } from "@/lib/contract";
import { cacheGet, cacheSet, requestHash } from "./cache";

const BASE = "https://api.context.dev/v1";
const TIMEOUT_MS = 20_000;

export interface WebSearchResult {
  url: string;
  title?: string | null;
  relevance?: "high" | "medium" | "low" | null;
}

export interface ScrapedProduct {
  name?: string | null;
  price?: number | string | null;
  regularPrice?: number | string | null;
  currency?: string | null;
  availability?: string | null;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * The brand's own site when one is in the results (hostname contains the brand),
 * otherwise the most relevant page, marked as not official.
 */
export function pickProductPage(
  results: WebSearchResult[],
  brand: string | null,
): { url: string; site: string; title: string | null; official: boolean } | null {
  const usable = results.flatMap((r) => {
    const site = hostOf(r.url);
    return site && r.url.startsWith("https://") ? [{ ...r, site }] : [];
  });
  const key = brand ? squash(brand) : "";
  const own = key.length >= 3 ? usable.find((r) => squash(r.site).includes(key)) : undefined;
  const pick = own ?? usable.find((r) => r.relevance === "high");
  return pick ? { url: pick.url, site: pick.site, title: pick.title ?? null, official: Boolean(own) } : null;
}

function toNumber(v: number | string | null | undefined): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Price fields are kept only when the page states both an amount and a currency. */
export function toProductInfo(
  page: { url: string; site: string; title: string | null; official: boolean },
  scraped: ScrapedProduct | null,
): ProductInfo {
  const price = toNumber(scraped?.price);
  const currency = scraped?.currency && /^[A-Z]{3}$/.test(scraped.currency) ? scraped.currency : null;
  const regular = toNumber(scraped?.regularPrice);
  const priced = price != null && currency != null;
  return {
    url: page.url,
    site: page.site,
    official: page.official,
    name: scraped?.name ?? page.title,
    price: priced ? price : null,
    currency: priced ? currency : null,
    regularPrice: priced && regular != null && regular > price ? regular : null,
    availability: scraped?.availability ?? null,
  };
}

async function call<T>(path: string, body: unknown, key: string): Promise<T> {
  const hash = requestHash({ path, body });
  const hit = cacheGet<T>("contextdev", hash);
  if (hit) return hit;
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Context.dev ${path} returned ${res.status}`);
  const json = (await res.json()) as T;
  cacheSet("contextdev", hash, { path, body }, json);
  return json;
}

/**
 * Official page and price for a named thing, through Context.dev. Null when
 * there is no key, no named thing, or the lookup fails: the verdict never waits on it.
 */
export async function findProduct(u: Understanding): Promise<ProductInfo | null> {
  const key = process.env.CONTEXT_DEV_API_KEY;
  if (!key || !u.name || u.isVideoHunt) return null;
  try {
    const search = await call<{ results?: WebSearchResult[] }>(
      "/web/search",
      { query: `${u.name} official product page`, numResults: 5 },
      key,
    );
    const page = pickProductPage(search.results ?? [], u.brand);
    if (!page) return null;
    let scraped: ScrapedProduct | null = null;
    try {
      const res = await call<{ product?: { data?: { isProductPage?: boolean; product?: ScrapedProduct | null } | null } }>(
        "/web/scrape",
        { url: page.url, formats: { product: true } },
        key,
      );
      scraped = res.product?.data?.isProductPage ? (res.product.data.product ?? null) : null;
    } catch (error) {
      console.error("[product] scrape failed", error);
    }
    return toProductInfo(page, scraped);
  } catch (error) {
    console.error("[product] lookup failed", error);
    return null;
  }
}
