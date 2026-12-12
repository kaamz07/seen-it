/** Lowercase, strip accents, turn every run of non-alphanumerics into one space. */
export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Letters and digits only, for comparing against hashtags and handles. */
export function squash(text: string): string {
  return normalize(text).replace(/ /g, "");
}

/** Whole-phrase match on word boundaries after normalisation. */
export function containsPhrase(haystack: string, phrase: string): boolean {
  const h = ` ${normalize(haystack)} `;
  const p = normalize(phrase);
  return p.length > 0 && h.includes(` ${p} `);
}

export function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function dedupe(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const key = normalize(v);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(v.trim());
  }
  return out;
}
