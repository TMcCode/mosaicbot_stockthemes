"use client";

import { useEffect, useState } from "react";

import { HomeNewsletterPosts } from "@/components/HomeNewsletterPosts";
import { siteArticlesCatalog, type SiteArticleCatalogItem } from "@/lib/siteArticlesCatalog";
import { stockthemesBrowserSidecarFetchBase } from "@/lib/stockthemesPublicBase";
import type { NewsletterPostV0, NewsletterPostsV0 } from "@/types/newsletter_posts.v0";

type Props = {
  posts: NewsletterPostV0[];
  maxNewsletterCards?: number;
  siteArticles?: SiteArticleCatalogItem[];
  showViewAll?: boolean;
  showHeading?: boolean;
  featuredLayout?: boolean;
};

function parsePosts(raw: unknown): NewsletterPostV0[] | null {
  const data = raw as NewsletterPostsV0;
  if (!data || data.schema_version !== 0 || !Array.isArray(data.posts)) return null;
  return data.posts.length > 0 ? data.posts : null;
}

/**
 * SSR posts from build cache, then one client fetch of `newsletter_posts.v0.json`
 * so a scheduled bake → R2 can refresh `/articles` without a Pages redeploy.
 */
export function HomeNewsletterPostsLive({
  posts,
  maxNewsletterCards,
  siteArticles,
  showViewAll,
  showHeading,
  featuredLayout,
}: Props) {
  const [livePosts, setLivePosts] = useState(posts);

  useEffect(() => {
    const base = stockthemesBrowserSidecarFetchBase();
    if (!base) return;
    const url = `${base.replace(/\/$/, "")}/newsletter_posts.v0.json`;
    let cancelled = false;
    void fetch(url, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((raw) => {
        if (cancelled) return;
        const next = parsePosts(raw);
        if (next) setLivePosts(next);
      })
      .catch(() => {
        /* keep SSR posts */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <HomeNewsletterPosts
      posts={livePosts}
      maxNewsletterCards={maxNewsletterCards}
      siteArticles={siteArticles}
      showViewAll={showViewAll}
      showHeading={showHeading}
      featuredLayout={featuredLayout}
    />
  );
}

/** Home: manual catalog articles + live publisher posts. */
export function HomeArticlesBandLive(props: Omit<Props, "siteArticles" | "featuredLayout">) {
  return (
    <HomeNewsletterPostsLive
      {...props}
      siteArticles={siteArticlesCatalog()}
      featuredLayout
    />
  );
}