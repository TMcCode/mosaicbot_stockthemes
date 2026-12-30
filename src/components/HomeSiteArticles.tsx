import Link from "next/link";

import catalog from "@/data/articles/index.json";

import styles from "./HomeSiteArticles.module.css";

export const HOME_SITE_ARTICLE_PREVIEW_COUNT = 6;

export type SiteArticleCatalogItem = (typeof catalog.articles)[number];

type Props = {
  maxCards?: number;
  /** Home: link to Beehiiv/Substack archive on `/articles`. */
  showMoreArticlesLink?: boolean;
};

export function HomeSiteArticles({
  maxCards = HOME_SITE_ARTICLE_PREVIEW_COUNT,
  showMoreArticlesLink = true,
}: Props) {
  const cards = catalog.articles.slice(0, maxCards);
  if (cards.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="home-site-articles-heading">
      <div className={styles.header}>
        <h2 id="home-site-articles-heading">Outlook</h2>
        {showMoreArticlesLink ? (
          <Link href="/articles" className={styles.moreArticles}>
            More articles →
          </Link>
        ) : null}
      </div>
      <ul className={styles.grid}>
        {cards.map((item) => (
          <li key={item.slug} className={styles.cardItem}>
            <Link href={`/articles/${item.slug}`} className={styles.card}>
              <div className={styles.media}>
                {/* eslint-disable-next-line @next/next/no-img-element -- static hero art */}
                <img src={item.image} alt="" className={styles.thumb} loading="lazy" decoding="async" />
              </div>
              <div className={styles.body}>
                <span className={styles.meta}>
                  {item.byline} · {item.date}
                </span>
                <span className={styles.title}>{item.title}</span>
                {item.summary ? <span className={styles.preview}>{item.summary}</span> : null}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}