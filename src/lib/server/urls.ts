import type { Platform } from "@/lib/contract";

interface PostRef {
  platform: Platform;
  platformId: string;
  profileHandle: string;
  platformType?: string | null;
}

/** Canonical post URL built from platform ids. */
export function postUrl(ref: PostRef): string {
  const id = encodeURIComponent(ref.platformId);
  switch (ref.platform) {
    case "youtube":
      return ref.platformType === "short"
        ? `https://www.youtube.com/shorts/${id}`
        : `https://www.youtube.com/watch?v=${id}`;
    case "tiktok":
      return `https://www.tiktok.com/@${encodeURIComponent(ref.profileHandle)}/video/${id}`;
    case "instagram":
      return ref.platformType === "reel"
        ? `https://www.instagram.com/reel/${id}/`
        : `https://www.instagram.com/p/${id}/`;
  }
}

/** Official embeds: YouTube iframe, TikTok embed player, Instagram post embed. */
export function embedUrl(ref: PostRef): string | null {
  if (!ref.platformId) return null;
  const id = encodeURIComponent(ref.platformId);
  switch (ref.platform) {
    case "youtube":
      return `https://www.youtube.com/embed/${id}`;
    case "tiktok":
      return `https://www.tiktok.com/player/v1/${id}`;
    case "instagram":
      return ref.platformType === "reel"
        ? `https://www.instagram.com/reel/${id}/embed/`
        : `https://www.instagram.com/p/${id}/embed/`;
  }
}

/**
 * URL that opens the post at a timestamp. Only YouTube supports a start time in
 * the link; TikTok and Instagram open the post from the beginning.
 */
export function urlAtTimestamp(ref: PostRef, seconds: number | null): string {
  const base = postUrl(ref);
  if (ref.platform !== "youtube" || seconds === null || !Number.isFinite(seconds) || seconds < 1) return base;
  const t = Math.floor(seconds);
  return base.includes("?") ? `${base}&t=${t}s` : `${base}?t=${t}s`;
}
