import { squash } from "./text";

export interface SponsoredInput {
  caption: string | null;
  title?: string | null;
  transcript?: string | null;
  onScreenText?: string[] | null;
  hashtags: string[];
  mentions: string[];
  profileHandle: string;
  /** Brand of the searched thing, when known. */
  brand: string | null;
}

const AD_HASHTAGS = new Set([
  "ad", "ads", "advert", "advertisement", "sponsored", "sponsoredpost", "sponsor", "spon", "sp",
  "gifted", "giftedproduct", "prgift", "pr", "prpackage", "prhaul", "paidpartnership", "paidad", "partner",
  "partnership", "brandpartner", "ambassador", "brandambassador", "collab", "collaboration",
  "anzeige", "werbung", "publi", "publicidad", "publicidade", "pubblicita", "reklam", "isbirligi",
]);

const PHRASES: [RegExp, string][] = [
  [/\bpaid partnership\b/i, "paid partnership"],
  [/\bin partnership with\b/i, "in partnership with"],
  [/\b(?:sponsored by|this (?:video|post|reel) is sponsored)\b/i, "sponsored by"],
  [/\buse (?:my |the |our )?(?:promo |discount |coupon )?code\b/i, "use code"],
  [/\b(?:promo|discount|coupon) code\b/i, "discount code"],
  [/\b(?:gifted by|kindly gifted|pr gift|pr package)\b/i, "gifted"],
  [/\baffiliate link\b/i, "affiliate link"],
  [/(?:^|\s)(?:anzeige|werbung)\s*[/|:•-]/i, "Anzeige"],
];

/**
 * Sponsored = ad / gifted / partner hashtags, "use code" or paid-partnership
 * wording, or the brand's own handle (mentioned, or posting it itself).
 */
export function detectSponsored(input: SponsoredInput): { sponsored: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const add = (r: string) => {
    if (!reasons.includes(r)) reasons.push(r);
  };

  for (const raw of input.hashtags) {
    const tag = squash(raw);
    if (AD_HASHTAGS.has(tag) || (tag.length > 7 && /(partner|ambassador)$/.test(tag))) {
      add(`#${raw.replace(/^#/, "")}`);
    }
  }

  const text = [input.title, input.caption, input.transcript, ...(input.onScreenText ?? [])]
    .filter(Boolean)
    .join("\n");
  for (const [re, label] of PHRASES) if (re.test(text)) add(label);

  const brand = input.brand ? squash(input.brand) : "";
  if (brand.length >= 3) {
    for (const handle of input.mentions) {
      if (squash(handle).includes(brand)) add(`mentions @${handle}`);
    }
    if (squash(input.profileHandle).includes(brand)) add(`posted by @${input.profileHandle}`);
  }

  // A bare "ad" disclosure label: not part of a sentence ("saw an ad"), so the
  // character before it must not be a word and a new clause must follow.
  if (input.caption && /(?:^|[^\p{L}\p{N}'’\s])\s*(?:ad|AD|Ad)(?:\s*$|\s*[|:/•·\n-]|\s+[\p{Lu}\p{Extended_Pictographic}@#])/u.test(input.caption)) {
    add("ad");
  }

  return { sponsored: reasons.length > 0, reasons };
}
