import "server-only";
import type { ProductInfo, Understanding } from "@/lib/contract";
import { cacheGet, cacheSet, requestHash } from "./cache";
import { normalize, squash } from "./text";

const BASE = "https://api.context.dev/v1";
const TIMEOUT_MS = 20_000;
/** The whole lookup settles for a link without a price after this long. */
const BUDGET_MS = Number(process.env.SEEN_IT_PRODUCT_BUDGET_MS) || 28_000;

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

/**
 * The brand's domain when Context.dev does not know the brand: only an exact
 * "<brand>.com" that the search itself returned.
 */
export function guessBrandDomain(results: WebSearchResult[], brand: string): string | null {
  const guess = `${brand.toLowerCase().replace(/[^a-z0-9]/g, "")}.com`;
  return guess.length >= 7 && results.some((r) => hostOf(r.url) === guess) ? guess : null;
}

export interface ProductPage {
  url: string;
  site: string;
  title: string | null;
  official: boolean;
}

const looksLikeProduct = (url: string) => /\/(products?|p|dp|shop)\//i.test(url);

/**
 * Candidate pages, best first. Pages on the brand's own domain are official and
 * come first; a brand name inside some other hostname proves nothing, since
 * look-alike shops use it. Without a known domain, nothing is called official.
 */
export function rankProductPages(results: WebSearchResult[], brandDomain: string | null): ProductPage[] {
  const domain = brandDomain?.replace(/^www\./, "").toLowerCase() || null;
  const pages = results.flatMap((r) => {
    const site = hostOf(r.url);
    if (!site || !r.url.startsWith("https://")) return [];
    const official = domain != null && (site === domain || site.endsWith(`.${domain}`));
    return official || r.relevance === "high" ? [{ url: r.url, site, title: r.title ?? null, official }] : [];
  });
  const rank = (p: ProductPage) => (p.official ? 2 : 0) + (looksLikeProduct(p.url) ? 1 : 0);
  return pages
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rank(b.p) - rank(a.p) || a.i - b.i)
    .map(({ p }) => p);
}

const GENERIC = new Set(["the", "and", "for", "with", "new", "official", "product", "page", "series", "edition", "tool", "set"]);
const stem = (word: string) => word.replace(/(?:ing|ers|er|es|s)$/, "");
const words = (text: string) => normalize(text).split(" ").filter((w) => w.length > 2 && !GENERIC.has(w)).map(stem);

/**
 * True only when the page plausibly is the thing: its site, title or product
 * name carries the brand, and its title, product name or address carries a word
 * of the category or of the thing's own name. A shared brand word alone is not
 * enough: "Prime" the drink is not Prime Video.
 */
export function matchesThing(
  u: Pick<Understanding, "name" | "brand" | "category">,
  page: Pick<ProductPage, "url" | "site" | "title">,
  scraped: ScrapedProduct | null,
): boolean {
  if (!u.brand) return false;
  const brand = squash(u.brand);
  let path = "";
  try {
    path = decodeURIComponent(new URL(page.url).pathname);
  } catch {
    return false;
  }
  const text = [page.title, scraped?.name].filter(Boolean).join(" ");
  if (brand.length < 2 || !(squash(page.site).includes(brand) || squash(text).includes(brand))) return false;
  const brandWords = new Set(words(u.brand));
  const wanted = words(`${u.category ?? ""} ${u.name ?? ""}`).filter((w) => !brandWords.has(w));
  const found = new Set(words(`${text} ${path}`));
  return wanted.some((w) => found.has(w));
}

/** A product card saved before the guard existed is checked again before it is shown. */
export function recheckProduct(u: Understanding, product: ProductInfo | null | undefined): ProductInfo | null {
  return product && matchesThing(u, { ...product, title: null }, { name: product.name }) ? product : null;
}

function toNumber(v: number | string | null | undefined): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Price fields are kept only when the page states both an amount and a currency. */
export function toProductInfo(
  page: ProductPage,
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

async function call<T>(path: string, body: unknown | null, key: string, timeoutMs = TIMEOUT_MS): Promise<T> {
  const hash = requestHash({ path, body });
  const hit = cacheGet<T>("contextdev", hash);
  if (hit) return hit;
  const res = await fetch(`${BASE}${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Context.dev ${path} returned ${res.status}`);
  const json = (await res.json()) as T;
  cacheSet("contextdev", hash, { path, body }, json);
  return json;
}

type ScrapeResponse = { product?: { data?: { isProductPage?: boolean; product?: ScrapedProduct | null } | null } };

async function brandDomain(brand: string, key: string): Promise<string | null> {
  try {
    const res = await call<{ brand?: { domain?: string | null } }>(
      `/brand/retrieve-by-name?name=${encodeURIComponent(brand)}`,
      null,
      key,
    );
    return res.brand?.domain ?? null;
  } catch {
    return null;
  }
}

const search = async (query: string, key: string) =>
  (await call<{ results?: WebSearchResult[] }>("/web/search", { query, numResults: 5 }, key)).results ?? [];

/** How many candidate pages are read for a price before settling for a link alone. */
const SCRAPE_ATTEMPTS = 2;

/**
 * Official page and price for a named thing, through Context.dev. Null when
 * there is no key, no named brand, no page that matches the brand and category, or the lookup fails: the verdict never waits on it.
 */
export async function findProduct(u: Understanding): Promise<ProductInfo | null> {
  const key = process.env.CONTEXT_DEV_API_KEY;
  // Without a brand there is no one page for the thing, only whichever shop ranks first.
  if (!key || !u.name || !u.brand || u.isVideoHunt) return null;
  const deadline = Date.now() + BUDGET_MS;
  try {
    const [known, open] = await Promise.all([
      brandDomain(u.brand, key),
      search(`${u.name} official product page`, key),
    ]);
    const domain = known ?? guessBrandDomain(open, u.brand);
    let pages = rankProductPages(open, domain);
    if (domain && !pages.some((p) => p.official && looksLikeProduct(p.url))) {
      pages = rankProductPages([...(await search(`${u.name} site:${domain}`, key)), ...open], domain);
    }
    if (pages.length === 0) return null;
    const pool = pages[0].official ? pages.filter((p) => p.official) : pages;
    for (const page of pool.slice(0, SCRAPE_ATTEMPTS)) {
      const left = deadline - Date.now();
      if (left < 3_000) break;
      try {
        const res = await call<ScrapeResponse>(
          "/web/scrape",
          { url: page.url, formats: { product: true } },
          key,
          Math.min(left, BUDGET_MS),
        );
        const scraped = res.product?.data?.isProductPage ? (res.product.data.product ?? null) : null;
        if (scraped && matchesThing(u, page, scraped)) return toProductInfo(page, scraped);
      } catch (error) {
        console.error("[product] scrape failed", String(error));
      }
    }
    const fallback = pool.find((p) => matchesThing(u, p, null));
    return fallback ? toProductInfo(fallback, null) : null;
  } catch (error) {
    console.error("[product] lookup failed", error);
    return null;
  }
}
