import Link from "next/link";

import {
  buildHomeArticlesFeed,
  splitFeaturedHomeArticles,
  type HomeArticleFeedItem,
} from "@/lib/homeArticlesFeed";
import {
  siteArticlesCatalog,
  type SiteArticleCatalogItem,
} from "@/lib/siteArticlesCatalog";
import type { NewsletterPostV0 } from "@/types/newsletter_posts.v0";

import styles from "./HomeNewsletterPosts.module.css";

/** Grid rows under the full-width featured card on home. */
export const HOME_NEWSLETTER_PREVIEW_COUNT = 6;

export function fmtNewsletterPostDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

export function newsletterSourceLabel(p: NewsletterPostV0): string {
  return (
    p.source_label ||
    (p.source === "beehiiv" ? "Field of Themes" : "Alt Data Observer")
  );
}

type Props = {
  posts: NewsletterPostV0[];
  maxNewsletterCards?: number;
  siteArticles?: SiteArticleCatalogItem[];
  showViewAll?: boolean;
  showHeading?: boolean;
  /** Home: newest full-width, then six in the grid. Archive: flat list. */
  featuredLayout?: boolean;
};

function feedItemKey(entry: HomeArticleFeedItem): string {
  return entry.kind === "site" ? `site:${entry.item.slug}` : entry.post.id;
}

function ArticleCardBody({
  source,
  dateLabel,
  dateTime,
  title,
  preview,
  featured,
}: {
  source: string;
  dateLabel: string;
  dateTime?: string;
  title: string;
  preview: string;
  featured?: boolean;
}) {
  return (
    <div className={featured ? styles.featuredBody : styles.body}>
      <span className={styles.meta}>
        <span className={styles.source}>{source}</span>
        {dateLabel ? (
          <>
            <span className={styles.dot} aria-hidden="true">
              ·
            </span>
            {dateTime ? <time dateTime={dateTime}>{dateLabel}</time> : <span>{dateLabel}</span>}
          </>
        ) : null}
      </span>
      <span className={featured ? styles.featuredTitle : styles.title}>{title}</span>
      {preview ? (
        <span className={featured ? styles.featuredPreview : styles.preview}>{preview}</span>
      ) : null}
    </div>
  );
}

function SiteArticleMedia({
  item,
  featured,
}: {
  item: SiteArticleCatalogItem;
  featured?: boolean;
}) {
  const img = String(item.image || "").trim();
  return (
    <div
      className={`${featured ? styles.featuredMedia : styles.media} ${img ? "" : styles.mediaFallback}`}
      data-source="site"
    >
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element -- static hero art
        <img src={img} alt="" className={styles.thumb} loading="lazy" decoding="async" />
      ) : (
        <span className={styles.mediaLabel}>stockthemes.ai</span>
      )}
    </div>
  );
}

function NewsletterMedia({
  post,
  featured,
}: {
  post: NewsletterPostV0;
  featured?: boolean;
}) {
  const source = newsletterSourceLabel(post);
  const img = String(post.image_url || "").trim();
  return (
    <div
      className={`${featured ? styles.featuredMedia : styles.media} ${img ? "" : styles.mediaFallback}`}
      data-source={post.source}
    >
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element -- external Substack/Beehiiv CDN
        <img src={img} alt="" className={styles.thumb} loading="lazy" decoding="async" />
      ) : (
        <span className={styles.mediaLabel}>{source}</span>
      )}
    </div>
  );
}

function FeaturedArticleCard({ entry }: { entry: HomeArticleFeedItem }) {
  if (entry.kind === "site") {
    const item = entry.item;
    const preview = (item.summary || "").trim();
    return (
      <div className={styles.featuredWrap}>
        <Link href={`/articles/${item.slug}`} className={styles.featuredCard}>
          <SiteArticleMedia item={item} featured />
          <ArticleCardBody
            featured
            source={item.byline || "stockthemes.ai"}
            dateLabel={item.date}
            title={item.title}
            preview={preview}
          />
        </Link>
      </div>
    );
  }
  const p = entry.post;
  const dateLabel = fmtNewsletterPostDate(p.published_at);
  const preview = (p.subtitle || "").trim();
  const source = newsletterSourceLabel(p);
  return (
    <div className={styles.featuredWrap}>
      <a
        href={p.url}
        className={styles.featuredCard}
        target="_blank"
        rel="noopener noreferrer"
      >
        <NewsletterMedia post={p} featured />
        <ArticleCardBody
          featured
          source={source}
          dateLabel={dateLabel}
          dateTime={p.published_at || undefined}
          title={p.title}
          preview={preview}
        />
      </a>
    </div>
  );
}

function CompactArticleCard({ entry }: { entry: HomeArticleFeedItem }) {
  if (entry.kind === "site") {
    const item = entry.item;
    const preview = (item.summary || "").trim();
    return (
      <li className={styles.cardItem}>
        <Link href={`/articles/${item.slug}`} className={styles.card}>
          <SiteArticleMedia item={item} />
          <ArticleCardBody
            source={item.byline || "stockthemes.ai"}
            dateLabel={item.date}
            title={item.title}
            preview={preview}
          />
        </Link>
      </li>
    );
  }
  const p = entry.post;
  const dateLabel = fmtNewsletterPostDate(p.published_at);
  const source = newsletterSourceLabel(p);
  const preview = (p.subtitle || "").trim();
  return (
    <li className={styles.cardItem}>
      <a
        href={p.url}
        className={styles.card}
        target="_blank"
        rel="noopener noreferrer"
      >
        <NewsletterMedia post={p} />
        <ArticleCardBody
          source={source}
          dateLabel={dateLabel}
          dateTime={p.published_at || undefined}
          title={p.title}
          preview={preview}
        />
      </a>
    </li>
  );
}

export function HomeNewsletterPosts({
  posts,
  maxNewsletterCards = HOME_NEWSLETTER_PREVIEW_COUNT,
  siteArticles,
  showViewAll = true,
  showHeading = true,
  featuredLayout = false,
}: Props) {
  const onSite = siteArticles ?? [];
  const publisherPool =
    featuredLayout || onSite.length > 0
      ? posts
      : posts.slice(0, maxNewsletterCards);

  const feed = buildHomeArticlesFeed(onSite, publisherPool);
  const { featured, grid } = featuredLayout
    ? splitFeaturedHomeArticles(feed)
    : { featured: null, grid: feed.slice(0, maxNewsletterCards) };

  if (!featured && grid.length === 0) return null;

  return (
    <section
      className={`${styles.section} ${showHeading ? "" : styles.sectionFlush}`}
      aria-labelledby={showHeading ? "home-articles-heading" : undefined}
      aria-label={showHeading ? undefined : "Articles from publishers"}
    >
      <div className={styles.header}>
        {showHeading ? (
          <h2 id="home-articles-heading">Articles</h2>
        ) : (
          <span className={styles.headerSpacer} aria-hidden="true" />
        )}
        <div className={styles.links}>
          <a
            href="https://field-of-themes.beehiiv.com"
            className={styles.extLink}
            target="_blank"
            rel="noopener noreferrer"
            title="Longer essays that dig into history and connect it back to today’s themes."
          >
            Field of Themes
          </a>
          <span className={styles.sep} aria-hidden="true">
            ·
          </span>
          <a
            href="https://altadataobserver.substack.com"
            className={styles.extLink}
            target="_blank"
            rel="noopener noreferrer"
            title="Alt-data charts that surface theme inflection points before they show up in the tape."
          >
            Alt Data Observer
          </a>
          {showViewAll ? (
            <>
              <span className={styles.sep} aria-hidden="true">
                ·
              </span>
              <Link href="/articles" className={styles.viewAll}>
                View all →
              </Link>
            </>
          ) : null}
        </div>
      </div>
      {featured ? <FeaturedArticleCard entry={featured} /> : null}
      {grid.length > 0 ? (
        <ul className={styles.grid}>
          {grid.map((entry) => (
            <CompactArticleCard key={feedItemKey(entry)} entry={entry} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** Home band: featured latest + six more. */
export function HomeArticlesBand(props: Omit<Props, "siteArticles" | "featuredLayout">) {
  return (
    <HomeNewsletterPosts
      {...props}
      siteArticles={siteArticlesCatalog()}
      featuredLayout
    />
  );
}