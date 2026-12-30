import type { SiteArticleCatalogItem } from "@/lib/siteArticlesCatalog";
import type { NewsletterPostV0 } from "@/types/newsletter_posts.v0";

export const HOME_ARTICLE_GRID_AFTER_FEATURED = 6;

export type HomeArticleFeedItem =
  | { kind: "site"; item: SiteArticleCatalogItem; sortMs: number }
  | { kind: "newsletter"; post: NewsletterPostV0; sortMs: number };

export function siteArticleSortMs(date: string | undefined): number {
  if (!date?.trim()) return 0;
  const t = Date.parse(date.trim());
  return Number.isNaN(t) ? 0 : t;
}

/** Newest first — on-site catalog + publisher posts. */
export function buildHomeArticlesFeed(
  siteArticles: SiteArticleCatalogItem[],
  posts: NewsletterPostV0[],
): HomeArticleFeedItem[] {
  const rows: HomeArticleFeedItem[] = [
    ...siteArticles.map((item) => ({
      kind: "site" as const,
      item,
      sortMs: siteArticleSortMs(item.date),
    })),
    ...posts.map((post) => ({
      kind: "newsletter" as const,
      post,
      sortMs: post.published_at ? new Date(post.published_at).getTime() : 0,
    })),
  ];
  rows.sort((a, b) => b.sortMs - a.sortMs);
  return rows;
}

export function splitFeaturedHomeArticles(feed: HomeArticleFeedItem[]): {
  featured: HomeArticleFeedItem | null;
  grid: HomeArticleFeedItem[];
} {
  if (feed.length === 0) return { featured: null, grid: [] };
  return {
    featured: feed[0] ?? null,
    grid: feed.slice(1, 1 + HOME_ARTICLE_GRID_AFTER_FEATURED),
  };
}